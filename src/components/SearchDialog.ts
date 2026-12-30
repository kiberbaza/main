import type { Manifest } from '../types';
import { renderCategoryIcon } from './Icons';
import type { KiberSearchEngine } from '../search/engine';
import {
  clearSearchHistory,
  isSearchHistoryEnabled,
  loadSearchHistory,
  removeSearchQuery,
  saveSearchQuery,
  setSearchHistoryEnabled
} from '../search/history';
import { assetUrl } from '../utils/assetUrl';
import type {
  SearchCategory,
  SearchHit,
  SearchIndexPayload,
  SearchResponse
} from '../search/types';

const RECENT_VISITS_KEY = 'kiberbaza-recent-docs';

const FILTER_LABELS: { id: SearchCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'article', label: 'Статьи' },
  { id: 'program', label: 'Программы' },
  { id: 'section', label: 'Разделы' },
  { id: 'service', label: 'Сервисы' }
];

function cleanSectionPrefix(title: string): string {
  return String(title || '').replace(/^\d{2}\.\s+/, '').trim();
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * XSS-safe highlighting: escapes raw text first, then wraps matched whole words cleanly
 * (avoiding mid-word slices like "[программ]ы" or "[дис]к").
 */
function highlightSafe(text: string, terms: string[]): string {
  const safe = escapeHtml(text);
  const cleanTerms = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))]
    .sort((a, b) => b.length - a.length)
    .slice(0, 8);
  if (cleanTerms.length === 0) return safe;

  const parts = cleanTerms.map((t) => {
    const escaped = escapeRegExp(escapeHtml(t)).replace(/[её]/gi, '[её]');
    // Preserve exact technical symbols like c++, c#, .net without trailing word expansion
    if (/^[.#]|[\+#]$/.test(t)) return escaped;
    return `(?<![a-zа-яё0-9])(?:${escaped})[a-zа-яё0-9]{0,5}(?![a-zа-яё0-9])`;
  });
  try {
    const re = new RegExp(`(${parts.join('|')})`, 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  } catch {
    return safe;
  }
}

export function recordRecentVisit(route: string, title: string, iconSlug?: string) {
  try {
    const cleanTitle = cleanSectionPrefix(title);
    const raw = localStorage.getItem(RECENT_VISITS_KEY);
    const list: { route: string; title: string; iconSlug?: string }[] = raw ? JSON.parse(raw) : [];
    const filtered = list.filter((it) => it.route !== route);
    filtered.unshift({ route, title: cleanTitle, iconSlug });
    localStorage.setItem(RECENT_VISITS_KEY, JSON.stringify(filtered.slice(0, 5)));
  } catch {
    // ignore
  }
}

function clearRecentVisits() {
  try {
    localStorage.removeItem(RECENT_VISITS_KEY);
  } catch {
    // ignore
  }
}

function loadRecentVisits(): { route: string; title: string; iconSlug?: string }[] {
  try {
    const raw = localStorage.getItem(RECENT_VISITS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 5).map((item) => ({
      route: String(item.route || '#/'),
      title: cleanSectionPrefix(String(item.title || '')),
      iconSlug: item.iconSlug ? String(item.iconSlug) : undefined
    }));
  } catch {
    return [];
  }
}

export interface SearchController {
  open(trigger?: HTMLElement | null): void;
  close(restoreFocus?: boolean): void;
  preload(): void;
}

export function initSearchDialog(params: {
  dialog: HTMLDialogElement;
  input: HTMLInputElement;
  resultsEl: HTMLElement;
  clearBtn: HTMLButtonElement;
  closeBtn: HTMLButtonElement;
  openTriggers: HTMLElement[];
  manifest: Manifest;
  onNavigate(route: string): void;
}): SearchController {
  const { dialog, input, resultsEl, clearBtn, closeBtn, openTriggers, manifest, onNavigate } = params;

  let engine: KiberSearchEngine | null = null;
  let loadState: 'idle' | 'loading' | 'ready' | 'error' = 'idle';
  let activeCategory: SearchCategory = 'all';
  let forceLiteral = false;
  let selectedIdx = 0;
  let lastTriggerEl: HTMLElement | null = null;
  let shouldRestoreFocusOnClose = true;
  let querySeq = 0;
  let lastPointerPos = { x: -1, y: -1 };

  // Set up accessible combobox semantics on the input
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');

  // Update footer keyboard hints to include Ctrl+Enter
  const footer = dialog.querySelector('.search-modal__footer');
  if (footer) {
    footer.innerHTML = `
      <span><kbd class="kbd-mini">↑</kbd> <kbd class="kbd-mini">↓</kbd> выбор</span>
      <span><kbd class="kbd-mini">Enter</kbd> открыть</span>
      <span><kbd class="kbd-mini">Ctrl+Enter</kbd> в новой вкладке</span>
      <span><kbd class="kbd-mini">Esc</kbd> закрыть</span>
    `;
  }

  async function ensureIndexLoaded(renderUi = true) {
    if (loadState === 'ready' || loadState === 'loading') return;
    loadState = 'loading';
    if (renderUi && dialog.open) render();
    try {
      // Load search engine chunk & search index JSON concurrently
      const [{ KiberSearchEngine: EngineCtor }, res] = await Promise.all([
        import('../search/engine'),
        fetch(assetUrl('data/search-index.json'))
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as SearchIndexPayload;
      engine = new EngineCtor(payload);
      loadState = 'ready';
    } catch {
      loadState = 'error';
    }
    if (dialog.open) render();
  }

  function getFocusableItems(): HTMLAnchorElement[] {
    return Array.from(resultsEl.querySelectorAll<HTMLAnchorElement>('.search-item'));
  }

  function updateSelection(nextIndex: number, scrollIntoView = true) {
    const items = getFocusableItems();
    if (items.length === 0) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    selectedIdx = ((nextIndex % items.length) + items.length) % items.length;
    items.forEach((el, idx) => {
      const active = idx === selectedIdx;
      el.classList.toggle('is-selected', active);
      el.setAttribute('aria-selected', String(active));
      if (active) {
        if (!el.id) el.id = `search-opt-${idx}`;
        input.setAttribute('aria-activedescendant', el.id);
        if (scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function navigateToResult(route: string, inNewTab: boolean, queryToSave?: string) {
    if (queryToSave) saveSearchQuery(queryToSave);
    if (inNewTab) {
      const fullUrl = `${window.location.origin}${window.location.pathname}${route}`;
      window.open(fullUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    close(false);
    onNavigate(route);
  }

  function renderHitCard(hit: SearchHit, idx: number): string {
    const iconHtml = renderCategoryIcon(hit.iconSlug, {
      size: 17,
      subtle: hit.category === 'article',
      className: 'search-item__icon'
    });

    const crumbsText = hit.breadcrumbs.join(' / ');
    const sectionTag = hit.isSectionHit
      ? `<span class="search-item__sec-tag" title="Переход к разделу внутри статьи">§ раздел</span>`
      : '';

    const subLinksHtml =
      hit.subHits.length > 0
        ? `<div class="search-item__subhits">
            ${hit.subHits
              .map(
                (sh) =>
                  `<button type="button" class="search-subhit-btn" data-sub-route="${escapeHtml(sh.route)}">§ ${escapeHtml(sh.heading)}</button>`
              )
              .join('')}
          </div>`
        : '';

    return `
      <a
        id="search-opt-${idx}"
        class="search-item"
        role="option"
        href="${escapeHtml(hit.route)}"
        data-search-route="${escapeHtml(hit.route)}"
      >
        ${iconHtml}
        <div class="search-item__content">
          <div class="search-item__top">
            <span class="search-item__title">${highlightSafe(hit.displayTitle, hit.highlightTerms)}</span>
            ${sectionTag}
          </div>
          ${crumbsText ? `<div class="search-item__crumbs">${highlightSafe(crumbsText, hit.highlightTerms)}</div>` : ''}
          ${hit.snippet ? `<div class="search-item__snippet">${highlightSafe(hit.snippet.replace(/(?:☐|\[ \])\s+/gu, ''), hit.highlightTerms)}</div>` : ''}
          ${subLinksHtml}
        </div>
      </a>
    `;
  }

  function renderInitialState() {
    const queryHistory = loadSearchHistory();
    const historyEnabled = isSearchHistoryEnabled();
    const recents = loadRecentVisits();
    const parts: string[] = [];

    // 1. Separate local search query history (with opt-out toggle & per-item delete)
    parts.push(`
      <div class="search-group">
        <div class="search-group__head">
          <span class="search-group__label">История запросов</span>
          <div class="search-group__controls">
            <button
              type="button"
              class="search-group__action"
              id="search-toggle-history"
              aria-pressed="${String(historyEnabled)}"
            >${historyEnabled ? 'Сохранять: вкл' : 'Сохранять: выкл'}</button>
            ${
              queryHistory.length > 0
                ? '<button type="button" class="search-group__action" id="search-clear-queries">Очистить</button>'
                : ''
            }
          </div>
        </div>
        ${
          queryHistory.length > 0
            ? `<div class="search-history-chips">
                ${queryHistory
                  .map(
                    (hq) => `
                  <span class="history-chip">
                    <button type="button" class="history-chip__query" data-fill-query="${escapeHtml(hq)}">${escapeHtml(hq)}</button>
                    <button type="button" class="history-chip__del" data-del-query="${escapeHtml(hq)}" aria-label="Удалить запрос «${escapeHtml(hq)}»">×</button>
                  </span>`
                  )
                  .join('')}
              </div>`
            : `<p class="search-history-empty">${
                historyEnabled
                  ? 'Здесь появятся ваши последние успешные запросы.'
                  : 'Сохранение истории запросов отключено (удобно для общего ПК).'
              }</p>`
        }
      </div>
    `);

    // 2. Recently viewed articles (strictly separate from query history)
    if (recents.length > 0) {
      parts.push(`
        <div class="search-group">
          <div class="search-group__head">
            <span class="search-group__label">Недавно просмотренные</span>
            <button type="button" class="search-group__action" id="search-clear-recent">Очистить</button>
          </div>
          <div class="search-group__list">
            ${recents
              .map((r, idx) => {
                const slugFromRoute = r.route.replace(/^#\/(doc|group)\//, '').split('?')[0];
                const iconHtml = renderCategoryIcon(r.iconSlug || slugFromRoute, {
                  size: 16,
                  subtle: true,
                  className: 'search-item__icon'
                });
                return `
                  <a id="search-opt-${idx}" class="search-item" role="option" href="${escapeHtml(r.route)}" data-search-route="${escapeHtml(r.route)}">
                    ${iconHtml}
                    <div class="search-item__content">
                      <div class="search-item__top">
                        <span class="search-item__title">${escapeHtml(r.title)}</span>
                      </div>
                    </div>
                  </a>`;
              })
              .join('')}
          </div>
        </div>
      `);
    }

    // 3. Quick jumps to sections
    const offset = recents.length;
    parts.push(`
      <div class="search-group">
        <div class="search-group__head">
          <span class="search-group__label">Разделы базы знаний</span>
        </div>
        <div class="search-group__list">
          ${manifest.sections
            .map(
              (sec, i) => `
            <a id="search-opt-${offset + i}" class="search-item" role="option" href="#/doc/${escapeHtml(sec.slug)}" data-search-route="#/doc/${escapeHtml(sec.slug)}">
              ${renderCategoryIcon(sec.slug, { size: 17, className: 'search-item__icon' })}
              <div class="search-item__content">
                <div class="search-item__top">
                  <span class="search-item__title">${escapeHtml(sec.title)}</span>
                  <span class="search-item__count">${sec.articleCount}</span>
                </div>
              </div>
            </a>`
            )
            .join('')}
        </div>
      </div>
    `);

    resultsEl.innerHTML = parts.join('');

    resultsEl.querySelector('#search-clear-recent')?.addEventListener('click', () => {
      clearRecentVisits();
      render();
      input.focus();
    });
    resultsEl.querySelector('#search-clear-queries')?.addEventListener('click', () => {
      clearSearchHistory();
      render();
      input.focus();
    });
    resultsEl.querySelector('#search-toggle-history')?.addEventListener('click', () => {
      setSearchHistoryEnabled(!isSearchHistoryEnabled());
      render();
      input.focus();
    });

    selectedIdx = 0;
    updateSelection(0, false);
  }

  function renderFilterBar(res: SearchResponse): string {
    if (res.countsByCategory.all === 0) return '';
    const visibleFilters = FILTER_LABELS.filter(
      (f) => f.id === 'all' || f.id === activeCategory || res.countsByCategory[f.id] > 0
    );
    if (visibleFilters.length <= 2 && activeCategory === 'all') return '';

    return `
      <div class="search-filters" role="tablist" aria-label="Фильтр по категориям">
        ${visibleFilters
          .map((f) => {
            const count = res.countsByCategory[f.id];
            const isActive = f.id === activeCategory;
            return `
              <button
                type="button"
                role="tab"
                aria-selected="${String(isActive)}"
                class="search-filter-btn${isActive ? ' is-active' : ''}"
                data-filter-cat="${f.id}"
              >
                <span>${f.label}</span>
                <span class="search-filter-btn__count">${count}</span>
              </button>`;
          })
          .join('')}
      </div>
    `;
  }

  function renderSearchResponse(res: SearchResponse) {
    const blocks: string[] = [];

    // Screen-reader live summary
    const totalShown = res.primaryHits.length + res.relatedHits.length;
    blocks.push(
      `<div class="sr-only" aria-live="polite">Найдено результатов: ${totalShown}</div>`
    );

    // Filter bar
    const filtersHtml = renderFilterBar(res);
    if (filtersHtml) blocks.push(filtersHtml);

    // Non-intrusive typo or keyboard layout correction banner
    if (res.correction) {
      const c = res.correction;
      if (c.kind === 'layout') {
        blocks.push(`
          <div class="search-correction">
            <span>Показаны результаты для <strong>«${escapeHtml(c.displayLabel)}»</strong> (раскладка)</span>
            <button type="button" class="search-correction__btn" data-force-literal="1">Искать «${escapeHtml(c.originalQuery)}»</button>
          </div>
        `);
      } else {
        blocks.push(`
          <div class="search-correction">
            <span>Возможно, вы имели в виду <button type="button" class="search-correction__link" data-fill-query="${escapeHtml(c.suggestedQuery)}">${escapeHtml(c.displayLabel)}</button>?</span>
            <button type="button" class="search-correction__btn" data-force-literal="1">Искать «${escapeHtml(c.originalQuery)}»</button>
          </div>
        `);
      }
    }

    // Dynamic autocomplete suggestions (non-duplicated)
    if (res.suggestions.length > 0 && res.query.length >= 2) {
      blocks.push(`
        <div class="search-suggestions" aria-label="Подсказки">
          ${res.suggestions
            .map(
              (s) =>
                `<button type="button" class="search-suggest-chip" data-fill-query="${escapeHtml(s.query)}">${escapeHtml(s.label)}</button>`
            )
            .join('')}
        </div>
      `);
    }

    // Empty state
    if (totalShown === 0) {
      const displayQuery = res.query.length > 64 ? `${res.query.slice(0, 61)}…` : res.query;
      const missingHref = `#/doc/obratnaya-svyaz?from=search&title=${encodeURIComponent(`Запрос: ${displayQuery}`)}&url=${encodeURIComponent(`${window.location.origin}${window.location.pathname}#/`)}`;

      const reasonText = res.exactTechMissing
        ? `Точного упоминания «${escapeHtml(res.exactTechMissing)}» в текущей базе знаний нет. Попробуйте поискать по названию программы или типу ошибки.`
        : activeCategory !== 'all' && res.countsByCategory.all > 0
          ? 'В выбранной категории совпадений нет — переключитесь на «Все», чтобы увидеть найденные материалы.'
          : 'Проверьте написание, попробуйте другое название программы или сократите запрос до 1–2 слов.';

      blocks.push(`
        <div class="search-state" role="status">
          <p class="search-state__title">По запросу «${escapeHtml(displayQuery)}» ничего не найдено</p>
          <p class="search-state__text">${reasonText}</p>
          <div class="search-state__actions">
            ${
              activeCategory !== 'all' && res.countsByCategory.all > 0
                ? '<button type="button" class="btn-chip btn-chip--primary" data-filter-cat="all">Показать все результаты</button>'
                : '<button type="button" class="btn-chip" id="search-reset-btn">Сбросить запрос</button>'
            }
            <a class="btn-chip btn-chip--primary" href="#/doc/05-reshenie-tehnicheskih-problem" data-search-route="#/doc/05-reshenie-tehnicheskih-problem">Решение технических проблем</a>
            <a class="btn-chip" href="#/" data-search-route="#/">Каталог разделов</a>
            <a class="btn-chip" href="${escapeHtml(missingHref)}" data-search-route="${escapeHtml(missingHref)}">Сообщить об отсутствии инструкции</a>
          </div>
        </div>
      `);

      resultsEl.innerHTML = blocks.join('');
      resultsEl.querySelector('#search-reset-btn')?.addEventListener('click', () => {
        input.value = '';
        activeCategory = 'all';
        forceLiteral = false;
        input.focus();
        render();
      });
      input.removeAttribute('aria-activedescendant');
      return;
    }

    let optIndex = 0;

    if (res.primaryHits.length > 0) {
      blocks.push(`
        <div class="search-group">
          <div class="search-group__list">
            ${res.primaryHits.map((h) => renderHitCard(h, optIndex++)).join('')}
          </div>
        </div>
      `);
    }

    if (res.relatedHits.length > 0) {
      blocks.push(`
        <div class="search-group search-group--related">
          <div class="search-group__head">
            <span class="search-group__label">Возможно, пригодится</span>
          </div>
          <div class="search-group__list">
            ${res.relatedHits.map((h) => renderHitCard(h, optIndex++)).join('')}
          </div>
        </div>
      `);
    }

    resultsEl.innerHTML = blocks.join('');
    selectedIdx = 0;
    updateSelection(0, false);
  }

  function render() {
    const seq = ++querySeq;
    const query = input.value.trim();
    clearBtn.hidden = query.length === 0;

    if (loadState === 'error') {
      resultsEl.innerHTML = `
        <div class="search-state" role="alert">
          <p class="search-state__title">Не удалось загрузить поисковый индекс</p>
          <p class="search-state__text">Вы по-прежнему можете пользоваться каталогом разделов и боковым меню.</p>
          <div class="search-state__actions">
            <button type="button" class="btn-chip btn-chip--primary" id="search-retry-btn">Повторить загрузку</button>
            <a class="btn-chip" href="#/" data-search-route="#/">Открыть каталог</a>
          </div>
        </div>
      `;
      resultsEl.querySelector('#search-retry-btn')?.addEventListener('click', () => {
        loadState = 'idle';
        ensureIndexLoaded();
      });
      return;
    }

    if (!query) {
      activeCategory = 'all';
      forceLiteral = false;
      renderInitialState();
      return;
    }

    if (loadState === 'loading' || !engine) {
      resultsEl.innerHTML = `
        <div class="search-state" aria-live="polite">
          <p class="search-state__title">Подготовка поиска…</p>
          <p class="search-state__text">Индексируем разделы и статьи KiberБАЗА.</p>
        </div>
      `;
      return;
    }

    const response = engine.search(query, {
      category: activeCategory,
      forceLiteral,
      historyQueries: loadSearchHistory()
    });

    if (seq !== querySeq) return;
    renderSearchResponse(response);
  }

  function open(trigger?: HTMLElement | null) {
    if (dialog.open) return;
    lastTriggerEl = trigger || (document.activeElement as HTMLElement | null);
    shouldRestoreFocusOnClose = true;
    dialog.showModal();
    input.focus();
    input.select();
    ensureIndexLoaded();
    render();
  }

  function close(restoreFocus = true) {
    if (!dialog.open) return;
    shouldRestoreFocusOnClose = restoreFocus;
    dialog.close();
  }

  dialog.addEventListener('close', () => {
    if (shouldRestoreFocusOnClose && lastTriggerEl && document.contains(lastTriggerEl)) {
      lastTriggerEl.focus();
    }
    shouldRestoreFocusOnClose = true;
  });

  input.addEventListener('input', () => {
    forceLiteral = false;
    render();
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    activeCategory = 'all';
    forceLiteral = false;
    input.focus();
    render();
  });

  closeBtn.addEventListener('click', () => close(true));

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close(true);
  });

  // Delegated click handler inside results area
  resultsEl.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;

    // 1. Sub-section direct jump inside card
    const subBtn = target.closest<HTMLButtonElement>('[data-sub-route]');
    if (subBtn) {
      e.preventDefault();
      e.stopPropagation();
      const route = subBtn.dataset.subRoute || '#/';
      navigateToResult(route, e.ctrlKey || e.metaKey, input.value.trim());
      return;
    }

    // 2. Category filter switch
    const filterBtn = target.closest<HTMLButtonElement>('[data-filter-cat]');
    if (filterBtn) {
      e.preventDefault();
      activeCategory = (filterBtn.dataset.filterCat as SearchCategory) || 'all';
      render();
      input.focus();
      return;
    }

    // 3. Force literal original query
    const literalBtn = target.closest<HTMLButtonElement>('[data-force-literal]');
    if (literalBtn) {
      e.preventDefault();
      forceLiteral = true;
      render();
      input.focus();
      return;
    }

    // 4. Fill query from suggestion / correction / query history chip
    const fillBtn = target.closest<HTMLButtonElement>('[data-fill-query]');
    if (fillBtn) {
      e.preventDefault();
      input.value = fillBtn.dataset.fillQuery || '';
      activeCategory = 'all';
      forceLiteral = false;
      render();
      input.focus();
      return;
    }

    // 5. Delete individual search history item
    const delBtn = target.closest<HTMLButtonElement>('[data-del-query]');
    if (delBtn) {
      e.preventDefault();
      removeSearchQuery(delBtn.dataset.delQuery || '');
      render();
      input.focus();
      return;
    }

    // 6. Navigate to main search hit
    const link = target.closest<HTMLAnchorElement>('[data-search-route]');
    if (!link) return;
    e.preventDefault();
    const route = link.dataset.searchRoute || '#/';
    navigateToResult(route, e.ctrlKey || e.metaKey, input.value.trim());
  });

  // Sync mouse selection ONLY when cursor actually moves (prevents keyboard/mouse conflict during scroll!)
  resultsEl.addEventListener('mousemove', (e) => {
    if (Math.abs(e.clientX - lastPointerPos.x) < 3 && Math.abs(e.clientY - lastPointerPos.y) < 3) {
      return;
    }
    lastPointerPos = { x: e.clientX, y: e.clientY };
    const item = (e.target as HTMLElement).closest<HTMLAnchorElement>('.search-item');
    if (!item) return;
    const items = getFocusableItems();
    const idx = items.indexOf(item);
    if (idx !== -1 && idx !== selectedIdx) {
      updateSelection(idx, false);
    }
  });

  input.addEventListener('keydown', (e) => {
    const items = getFocusableItems();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateSelection(selectedIdx + 1, true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateSelection(selectedIdx - 1, true);
    } else if (e.key === 'Enter' && items.length > 0) {
      e.preventDefault();
      const chosen = items[selectedIdx] || items[0];
      const route = chosen?.dataset.searchRoute;
      if (route) {
        navigateToResult(route, e.ctrlKey || e.metaKey, input.value.trim());
      }
    }
  });

  for (const trigger of openTriggers) {
    trigger.addEventListener('click', () => open(trigger));
    trigger.addEventListener('pointerenter', () => void ensureIndexLoaded(false), { once: true, passive: true });
    trigger.addEventListener('focus', () => void ensureIndexLoaded(false), { once: true, passive: true });
  }

  window.addEventListener('keydown', (e) => {
    const onboardingOpen = Boolean(document.getElementById('onboarding-dialog')?.hasAttribute('open'));
    if (onboardingOpen) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) close(true);
      else open();
      return;
    }

    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !dialog.open) {
      const active = document.activeElement as HTMLElement | null;
      const isTyping =
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.isContentEditable);
      if (!isTyping) {
        e.preventDefault();
        open(active);
      }
    }
  });

  return {
    open,
    close,
    preload: () => {
      void ensureIndexLoaded(false);
    }
  };
}
