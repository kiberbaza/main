import type { DocPayload, GroupPage, Manifest, TocItem } from '../types';
import { checklistGroup, mountChecklist, mountChecklistCards } from './Checklist';
import { renderCategoryIcon } from './Icons';
import { assetUrl } from '../utils/assetUrl';

const MASCOT_PAUSED_KEY = 'kiberbaza-mascot-paused';

const PAUSE_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
const PLAY_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z"/></svg>';
const BOOK_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2V5z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8V5z"/></svg>';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pluralRu(n: number, forms: [string, string, string]): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return forms[2];
  if (last === 1) return forms[0];
  if (last >= 2 && last <= 4) return forms[1];
  return forms[2];
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

let toastTimer: number | null = null;

function showCopyToast(message: string) {
  const toast = document.getElementById('copy-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  requestAnimationFrame(() => {
    toast.classList.add('is-visible');
  });
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => {
      if (!toast.classList.contains('is-visible')) {
        toast.hidden = true;
      }
    }, 220);
  }, 1900);
}

export function renderDashboard(
  container: HTMLElement,
  manifest: Manifest,
  onOpenSearch: (trigger?: HTMLElement | null) => void,
  onPreloadSearch?: () => void
) {
  const isLightTheme = document.documentElement.getAttribute('data-theme') === 'light';
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let savedPaused = false;
  try {
    savedPaused = localStorage.getItem(MASCOT_PAUSED_KEY) === '1';
  } catch {
    savedPaused = false;
  }
  let isPaused = prefersReduced || savedPaused;

  const flagshipTools = [
    {
      key: 'otchety',
      title: 'KiberБАЗА | Отчеты',
      desc: 'Собери живые сообщения родителям в MAX и Telegram за пару минут: впиши наблюдения с урока, сохрани свой стиль и выгрузи пачку в один клик.',
      guideSlug: 'kiberbaza-otchety',
      externalUrl: 'https://kiberbaza.github.io/otchety/'
    },
    {
      key: 'doktor',
      title: 'KiberБАЗА | Доктор',
      desc: 'Быстро почини проектор, звук, Wi-Fi или Zapret прямо перед уроком: пошаговый разбор симптома, готовые .bat-скрипты и работа даже без интернета.',
      guideSlug: 'kiberbaza-doktor',
      externalUrl: 'https://kiberbaza.github.io/doctor/'
    },
    {
      key: 'arena',
      title: 'KiberБАЗА | Арена',
      desc: 'Проведи интерактив на проекторе и ноутбуках учеников без регистрации: Барабан, кейсы с киберонами, Сражения, Контракты и онлайн-комнаты.',
      guideSlug: 'kiberbaza-arena',
      externalUrl: 'https://kiberbaza.github.io/arena/'
    }
  ];

  const quickTasks = [
    { label: 'Подготовить класс', href: '#/doc/proverka-gotovnosti-kompyuterov-k-zanyatiyu' },
    { label: 'Установить программу', href: '#/doc/02-ustanovka-programm' },
    { label: 'Программа не запускается', href: '#/doc/programma-ne-otkryvaetsya-ili-srazu-zakryvaetsya' }
  ];

  const mascotSrc = isPaused
    ? assetUrl('media/romchik-static.webp')
    : assetUrl('media/romchik-animated.webp');
  const mascotTooltip = isPaused ? 'Запустить анимацию' : 'Остановить анимацию';

  container.innerHTML = `
    <div class="dashboard">
      <section class="dash-hero" aria-labelledby="dash-title">
        <div class="dash-hero__main">
          <div>
            <h1 id="dash-title" class="dash-hero__title">База знаний для тьюторов</h1>
            <p class="dash-hero__subtitle">
              Быстрый поиск инструкций по установке программ, настройке классов и решению проблем на занятии.
            </p>
          </div>

          <button type="button" class="dash-search-bar" id="dash-search-trigger">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.2" y2="16.2" />
            </svg>
            <span class="dash-search-bar__text">Найти программу, ошибку, команду или чек-лист…</span>
            <kbd class="kbd-badge">Ctrl K</kbd>
          </button>

          <div class="dash-tasks" aria-label="Частые задачи тьютора">
            <span class="dash-tasks__label">Быстрый старт:</span>
            ${quickTasks
              .map(
                (t) => `<a class="dash-task-link" href="${escapeHtml(t.href)}">${escapeHtml(t.label)}</a>`
              )
              .join('')}
          </div>

          <div class="dash-stats-line" aria-label="Статистика базы знаний">
            <span><strong>${manifest.stats.totalDocs}</strong> ${pluralRu(manifest.stats.totalDocs, ['статья', 'статьи', 'статей'])}</span>
            <span aria-hidden="true">·</span>
            <span><strong>${manifest.stats.totalSections}</strong> ${pluralRu(manifest.stats.totalSections, ['раздел', 'раздела', 'разделов'])}</span>
            <span aria-hidden="true">·</span>
            <span><strong>${manifest.stats.totalSubgroups}</strong> ${pluralRu(manifest.stats.totalSubgroups, ['подраздел', 'подраздела', 'подразделов'])}</span>
          </div>
        </div>

        <div class="dash-hero__mascot">
          <div class="mascot-stage">
            <img
              id="romchik-mascot"
              class="mascot-img"
              src="${mascotSrc}"
              alt="Фигурка Ромчик с сертификатом KIBERone"
              width="440"
              height="473"
              decoding="async"
            />
            <button
              type="button"
              id="mascot-toggle-btn"
              class="mascot-toggle"
              aria-pressed="${String(isPaused)}"
              aria-label="${mascotTooltip}"
              title="${mascotTooltip}"
              data-tooltip="${mascotTooltip}"
            >
              ${isPaused ? PLAY_SVG : PAUSE_SVG}
            </button>
          </div>
        </div>
      </section>

      <section aria-labelledby="tools-heading">
        <div class="dash-section-head">
          <h2 id="tools-heading">Инструменты тьютора</h2>
        </div>
        <div class="tools-grid">
          ${flagshipTools
            .map(
              (t) => `
            <article class="tool-card">
              <div class="tool-card__body">
                <h3 class="sr-only">${escapeHtml(t.title)}</h3>
                <div class="tool-card__logo-wrap">
                  <img
                    class="tool-card__logo${t.key === 'arena' ? ' tool-card__logo--arena' : ''}"
                    src="${assetUrl(`media/logo-tool-${t.key}-${isLightTheme ? 'light' : 'dark'}.png`)}"
                    data-theme-src-dark="${assetUrl(`media/logo-tool-${t.key}-dark.png`)}"
                    data-theme-src-light="${assetUrl(`media/logo-tool-${t.key}-light.png`)}"
                    alt="${escapeHtml(t.title)}"
                    width="220"
                    height="34"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <p class="tool-card__desc">${escapeHtml(t.desc)}</p>
              </div>
              <div class="tool-card__actions">
                <a class="btn-chip btn-chip--primary" href="${escapeHtml(t.externalUrl)}" target="_blank" rel="noopener noreferrer">Открыть сервис ↗</a>
                <a class="tool-guide-link" href="#/doc/${escapeHtml(t.guideSlug)}">${BOOK_SVG}<span>Инструкция</span></a>
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </section>

      <section aria-labelledby="categories-heading">
        <div class="dash-section-head">
          <h2 id="categories-heading">Разделы базы знаний</h2>
        </div>
        <div class="categories-grid">
          ${manifest.sections
            .map(
              (sec) => `
            <article class="category-card">
              <div class="category-card__header">
                <a class="category-card__title-link" href="#/doc/${escapeHtml(sec.slug)}">
                  ${renderCategoryIcon(sec.slug, { size: 22 })}
                  <span>${escapeHtml(sec.title)}</span>
                </a>
                <span class="category-card__count" title="${sec.articleCount} ${pluralRu(sec.articleCount, ['статья', 'статьи', 'статей'])}">${sec.articleCount}</span>
              </div>
              <ul class="category-card__list">
                ${sec.subgroups
                  .map(
                    (sg) => `
                  <li>
                    <a class="category-card__sublink" href="#/group/${escapeHtml(sg.slug)}">
                      ${renderCategoryIcon(sg.slug, { size: 17, subtle: true })}
                      <span>${escapeHtml(sg.title)}</span>
                    </a>
                  </li>
                `
                  )
                  .join('')}
              </ul>
            </article>
          `
            )
            .join('')}
        </div>
      </section>
    </div>
  `;

  const searchBtn = container.querySelector<HTMLButtonElement>('#dash-search-trigger');
  if (searchBtn) {
    searchBtn.addEventListener('click', () => onOpenSearch(searchBtn));
    if (onPreloadSearch) {
      searchBtn.addEventListener('pointerenter', onPreloadSearch, { once: true, passive: true });
      searchBtn.addEventListener('focus', onPreloadSearch, { once: true, passive: true });
    }
  }

  const mascotImg = container.querySelector<HTMLImageElement>('#romchik-mascot');
  const mascotBtn = container.querySelector<HTMLButtonElement>('#mascot-toggle-btn');
  mascotBtn?.addEventListener('click', () => {
    isPaused = !isPaused;
    const tip = isPaused ? 'Запустить анимацию' : 'Остановить анимацию';
    if (mascotImg) {
      mascotImg.src = isPaused
        ? assetUrl('media/romchik-static.webp')
        : assetUrl('media/romchik-animated.webp');
    }
    mascotBtn.setAttribute('aria-pressed', String(isPaused));
    mascotBtn.setAttribute('aria-label', tip);
    mascotBtn.setAttribute('title', tip);
    mascotBtn.setAttribute('data-tooltip', tip);
    mascotBtn.innerHTML = isPaused ? PLAY_SVG : PAUSE_SVG;
    try {
      localStorage.setItem(MASCOT_PAUSED_KEY, isPaused ? '1' : '0');
    } catch {
      // ignore
    }
  });
}

export function renderGroupView(container: HTMLElement, group: GroupPage, loadDoc: (slug: string) => Promise<DocPayload>) {
  const isChecklistGroup = group.slug === checklistGroup;
  const crumbsHtml = [
    `<a href="#/">Главная</a>`,
    ...group.breadcrumbs.map((b) => {
      const href = b.type === 'document_group' ? `#/group/${b.slug}` : `#/doc/${b.slug}`;
      return `<span class="breadcrumbs__sep" aria-hidden="true">/</span><a href="${escapeHtml(href)}">${escapeHtml(b.title)}</a>`;
    })
  ].join('');

  if (group.items.length === 0) {
    container.innerHTML = `
      <div class="article-view">
        <nav class="breadcrumbs" aria-label="Хлебные крошки">${crumbsHtml}</nav>
        <div class="empty-view">
          <h1>${escapeHtml(group.title)}</h1>
          <p>В этом разделе пока нет опубликованных статей.</p>
          <a class="btn-chip btn-chip--primary" href="#/">Вернуться к каталогу разделов</a>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="article-view">
      <nav class="breadcrumbs" aria-label="Хлебные крошки">${crumbsHtml}</nav>
      <header class="article-header">
        <h1 class="article-title">${escapeHtml(group.title)}</h1>
        <div class="article-meta">
          <span class="article-meta__time">${group.items.length} ${pluralRu(group.items.length, isChecklistGroup ? ['чек-лист', 'чек-листа', 'чек-листов'] : ['статья', 'статьи', 'статей'])}</span>
        </div>
      </header>

      <div class="group-list">
        ${group.items
          .map((item) => {
            const href = item.type === 'group' ? `#/group/${item.slug}` : `#/doc/${item.slug}`;
            return `
              <a class="group-item-card" href="${escapeHtml(href)}">
                <span class="group-item-card__title">${escapeHtml(item.title)}</span>
                ${item.summary ? `<p class="group-item-card__summary">${escapeHtml(item.summary)}</p>` : ''}
              </a>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
  if (isChecklistGroup) mountChecklistCards(container, group, loadDoc);
}

export function renderNotFound(container: HTMLElement, missingPath: string) {
  container.innerHTML = `
    <div class="empty-view">
      <h1>Материал не найден</h1>
      <p>Раздел или статья «${escapeHtml(missingPath)}» отсутствует в базе знаний или была перемещена.</p>
      <a class="btn-chip btn-chip--primary" href="#/">Вернуться к каталогу разделов</a>
    </div>
  `;
}

let activeTocCleanup: (() => void) | null = null;

export function clearTocRail(tocRail: HTMLElement, tocNav: HTMLElement, contentColumns: HTMLElement) {
  if (activeTocCleanup) {
    activeTocCleanup();
    activeTocCleanup = null;
  }
  tocNav.innerHTML = '';
  tocRail.hidden = true;
  contentColumns.classList.remove('has-toc');
}

interface TocGroup {
  parent: TocItem;
  children: TocItem[];
}

function groupTocItems(toc: TocItem[]): TocGroup[] {
  const groups: TocGroup[] = [];
  for (const item of toc) {
    if (item.level === 2 || groups.length === 0) {
      groups.push({ parent: item, children: [] });
    } else {
      groups[groups.length - 1].children.push(item);
    }
  }
  return groups;
}

function keepLinkVisibleInToc(link: HTMLElement, tocScroll: HTMLElement | null) {
  if (!tocScroll) return;
  const linkTop = link.offsetTop;
  const linkBottom = linkTop + link.offsetHeight;
  const viewTop = tocScroll.scrollTop;
  const viewBottom = viewTop + tocScroll.clientHeight;
  const pad = 28;
  if (linkTop < viewTop + pad) {
    tocScroll.scrollTop = Math.max(0, linkTop - pad);
  } else if (linkBottom > viewBottom - pad) {
    tocScroll.scrollTop = linkBottom - tocScroll.clientHeight + pad;
  }
}

function setupTocRail(
  toc: TocItem[],
  slug: string,
  articleEl: HTMLElement,
  tocRail: HTMLElement,
  tocNav: HTMLElement,
  contentColumns: HTMLElement
) {
  clearTocRail(tocRail, tocNav, contentColumns);
  if (toc.length < 2) return;

  const tocScroll = document.getElementById('toc-scroll');
  const groups = groupTocItems(toc);
  const hasNestedH3 = groups.some((g) => g.children.length > 0);
  const collapseByDefault = toc.length > 14 && hasNestedH3;

  const chevSvg =
    '<svg class="toc-group__chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  tocNav.innerHTML = groups
    .map((group, gIdx) => {
      const p = group.parent;
      const pLink = `<a class="toc-link ${p.level === 3 ? 'toc-link--h3' : ''}" href="#/doc/${escapeHtml(slug)}?s=${escapeHtml(p.id)}" data-toc-target="${escapeHtml(p.id)}">${escapeHtml(p.text)}</a>`;
      if (group.children.length === 0) {
        return pLink;
      }
      const openInit = !collapseByDefault || gIdx === 0;
      const childrenHtml = group.children
        .map(
          (c) => `
          <a class="toc-link toc-link--h3" href="#/doc/${escapeHtml(slug)}?s=${escapeHtml(c.id)}" data-toc-target="${escapeHtml(c.id)}">${escapeHtml(c.text)}</a>`
        )
        .join('');
      return `
        <div class="toc-group${openInit ? ' is-open' : ''}" data-toc-group="${escapeHtml(p.id)}">
          <div class="toc-group__row">
            ${pLink}
            <button type="button" class="toc-group__toggle" aria-expanded="${String(openInit)}" aria-label="Свернуть или раскрыть подразделы «${escapeHtml(p.text)}»">${chevSvg}</button>
          </div>
          <div class="toc-group__children" aria-hidden="${String(!openInit)}">
            <div class="toc-group__children-inner">${childrenHtml}</div>
          </div>
        </div>
      `;
    })
    .join('');

  tocRail.hidden = false;
  contentColumns.classList.add('has-toc');

  // Toggle individual TOC H2 groups
  tocNav.querySelectorAll<HTMLButtonElement>('.toc-group__toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const groupEl = btn.closest<HTMLElement>('.toc-group');
      if (!groupEl) return;
      const nextOpen = !groupEl.classList.contains('is-open');
      groupEl.classList.toggle('is-open', nextOpen);
      btn.setAttribute('aria-expanded', String(nextOpen));
      groupEl.querySelector('.toc-group__children')?.setAttribute('aria-hidden', String(!nextOpen));
    });
  });

  const tocLinks = Array.from(tocNav.querySelectorAll<HTMLAnchorElement>('[data-toc-target]'));
  const headings = toc
    .map((item) => articleEl.querySelector<HTMLElement>(`#${CSS.escape(item.id)}`))
    .filter((el): el is HTMLElement => Boolean(el));

  let currentActiveId = '';

  function markActive(id: string) {
    if (!id || id === currentActiveId) return;
    currentActiveId = id;
    let activeLink: HTMLAnchorElement | null = null;
    tocLinks.forEach((link) => {
      const isMatch = link.dataset.tocTarget === id;
      link.classList.toggle('is-active', isMatch);
      if (isMatch) activeLink = link;
    });

    if (activeLink) {
      // Auto-expand parent group if nested H3 or H2 becomes active
      const parentGroup = (activeLink as HTMLElement).closest<HTMLElement>('.toc-group');
      if (parentGroup && !parentGroup.classList.contains('is-open')) {
        parentGroup.classList.add('is-open');
        parentGroup.querySelector('.toc-group__toggle')?.setAttribute('aria-expanded', 'true');
        parentGroup.querySelector('.toc-group__children')?.setAttribute('aria-hidden', 'false');
      }
      keepLinkVisibleInToc(activeLink, tocScroll);
    }
  }

  const onTocClick = (e: Event) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-toc-target]');
    if (!link) return;
    e.preventDefault();
    const id = link.dataset.tocTarget!;
    const target = articleEl.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (target) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      markActive(id);
      history.replaceState(null, '', `#/doc/${slug}?s=${id}`);
    }
  };
  tocNav.addEventListener('click', onTocClick);

  if (headings.length > 0) {
    let spyTicking = false;

    const updateActiveHeading = () => {
      spyTicking = false;
      const docEl = document.documentElement;
      const atBottom =
        window.innerHeight + window.scrollY >= docEl.scrollHeight - 24;

      if (atBottom) {
        markActive(headings[headings.length - 1].id);
        return;
      }

      const thresholdY = 112;
      let activeId = headings[0].id;
      for (const h of headings) {
        if (h.getBoundingClientRect().top <= thresholdY) {
          activeId = h.id;
        } else {
          break;
        }
      }
      markActive(activeId);
    };

    const onScrollOrResize = () => {
      if (!spyTicking) {
        spyTicking = true;
        requestAnimationFrame(updateActiveHeading);
      }
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    updateActiveHeading();

    activeTocCleanup = () => {
      tocNav.removeEventListener('click', onTocClick);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  } else {
    activeTocCleanup = () => {
      tocNav.removeEventListener('click', onTocClick);
    };
  }
}

export interface FeedbackContext {
  articleTitle: string;
  articleUrl: string;
}

export function renderArticleView(params: {
  container: HTMLElement;
  doc: DocPayload;
  tocRail: HTMLElement;
  tocNav: HTMLElement;
  contentColumns: HTMLElement;
  feedbackContext?: FeedbackContext | null;
  onOpenLightbox: (src: string, alt: string, trigger: HTMLElement) => void;
}) {
  const { container, doc, tocRail, tocNav, contentColumns, feedbackContext, onOpenLightbox } = params;

  const crumbsHtml = [
    `<a href="#/">Главная</a>`,
    ...doc.breadcrumbs.map((b) => {
      const href = b.type === 'document_group' ? `#/group/${b.slug}` : `#/doc/${b.slug}`;
      return `<span class="breadcrumbs__sep" aria-hidden="true">/</span><a href="${escapeHtml(href)}">${escapeHtml(b.title)}</a>`;
    })
  ].join('');

  const dateOrVerifyHtml = doc.verificationNote
    ? `<span class="article-meta__verify">${escapeHtml(doc.verificationNote)}</span>`
    : doc.updated
      ? `<span>Обновлено ${escapeHtml(formatDate(doc.updated))}</span>`
      : '';

  const specsHtml =
    doc.specs && doc.specs.length > 0
      ? `
      <dl class="doc-specs" aria-label="Что потребуется">
        ${doc.specs
          .map(
            (s) => `
          <div class="doc-specs__row">
            <dt>${escapeHtml(s.label)}</dt>
            <dd>${escapeHtml(s.value)}</dd>
          </div>`
          )
          .join('')}
      </dl>`
      : '';

  const quickStartHtml = doc.quickStart
    ? `
      <div class="doc-quickstart" role="note">
        <div class="doc-quickstart__title">${escapeHtml(doc.quickStart.title)}</div>
        <p class="doc-quickstart__text">${escapeHtml(doc.quickStart.text)}</p>
        <a
          class="doc-quickstart__link"
          href="#/doc/${escapeHtml(doc.slug)}?s=${escapeHtml(doc.quickStart.anchorId)}"
          data-quickstart-jump="${escapeHtml(doc.quickStart.anchorId)}"
        >${escapeHtml(doc.quickStart.anchorLabel)} →</a>
      </div>`
    : '';

  let feedbackBannerHtml = '';
  if (doc.slug === 'obratnaya-svyaz' && feedbackContext?.articleTitle) {
    const mailSubject = `KiberБАЗА — Ошибка в статье: ${feedbackContext.articleTitle}`;
    const mailBody = [
      'Тип обращения: ошибка',
      `Статья: ${feedbackContext.articleTitle}`,
      `Ссылка: ${feedbackContext.articleUrl}`,
      'Описание проблемы: '
    ].join('\n');
    const mailtoHref = `mailto:romank2863@gmail.com?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(mailBody)}`;
    feedbackBannerHtml = `
      <div class="feedback-context" role="region" aria-label="Подготовленное обращение">
        <p class="feedback-context__title">Сообщение об ошибке по статье «${escapeHtml(feedbackContext.articleTitle)}»</p>
        <p class="feedback-context__meta">Ссылка: ${escapeHtml(feedbackContext.articleUrl)}</p>
        <div class="feedback-context__actions">
          <a class="btn-chip btn-chip--primary" href="${escapeHtml(mailtoHref)}">Открыть письмо с подстановкой</a>
          <button type="button" class="btn-chip" id="copy-feedback-template">Скопировать шаблон для Telegram</button>
          <a class="btn-chip" href="https://t.me/yasudaexe" target="_blank" rel="noopener noreferrer">Открыть @yasudaexe ↗</a>
        </div>
      </div>
    `;
  }

  const mobileTocHtml =
    doc.toc.length >= 2
      ? `
      <details class="mobile-toc">
        <summary class="mobile-toc__summary">
          <span>Содержание (${doc.toc.length})</span>
          <svg class="mobile-toc__chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </summary>
        <div class="mobile-toc__list">
          ${doc.toc
            .map(
              (item) => `
            <a
              class="mobile-toc__link ${item.level === 3 ? 'mobile-toc__link--h3' : ''}"
              href="#/doc/${escapeHtml(doc.slug)}?s=${escapeHtml(item.id)}"
              data-mobile-toc-target="${escapeHtml(item.id)}"
            >${escapeHtml(item.text)}</a>`
            )
            .join('')}
        </div>
      </details>`
      : '';

  const publicArticleUrl = `${window.location.origin}${window.location.pathname}#/doc/${doc.slug}`;
  const reportHref = `#/doc/obratnaya-svyaz?from=${encodeURIComponent(doc.slug)}&title=${encodeURIComponent(doc.title)}&url=${encodeURIComponent(publicArticleUrl)}`;

  const actionsBarHtml =
    doc.slug !== 'obratnaya-svyaz'
      ? `
      <div class="article-actions-bar">
        <a class="report-error-link" href="${escapeHtml(reportHref)}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          <span>Сообщить об ошибке</span>
        </a>
      </div>`
      : '';

  const prevNextHtml =
    doc.prev || doc.next
      ? `
      <nav class="prev-next" aria-label="Навигация по соседним статьям">
        ${
          doc.prev
            ? `<a class="prev-next__card" href="#/doc/${escapeHtml(doc.prev.slug)}">
                <span class="prev-next__label">← Предыдущий гайд</span>
                <span class="prev-next__title">${escapeHtml(doc.prev.title)}</span>
              </a>`
            : '<div></div>'
        }
        ${
          doc.next
            ? `<a class="prev-next__card prev-next__card--next" href="#/doc/${escapeHtml(doc.next.slug)}">
                <span class="prev-next__label">Следующий гайд →</span>
                <span class="prev-next__title">${escapeHtml(doc.next.title)}</span>
              </a>`
            : '<div></div>'
        }
      </nav>`
      : '';

  container.innerHTML = `
    <article class="article-view">
      <nav class="breadcrumbs" aria-label="Хлебные крошки">${crumbsHtml}</nav>

      <header class="article-header">
        <h1 class="article-title">${escapeHtml(doc.title)}</h1>
        <div class="article-meta">
          <span class="article-meta__time">${doc.breadcrumbs.some(b => b.slug === checklistGroup) ? 'Чек-лист' : `Чтение: ~${doc.readingMinutes} мин`}</span>
          ${dateOrVerifyHtml}
        </div>
      </header>

      ${feedbackBannerHtml}
      ${specsHtml}
      ${quickStartHtml}
      ${mobileTocHtml}

      <div class="prose" id="article-prose">${doc.html.replace(/src="\.\/media\//g, `src="${assetUrl('media/')}`)}</div>

      ${actionsBarHtml}
      ${prevNextHtml}
    </article>
  `;

  const articleEl = container.querySelector<HTMLElement>('.article-view')!;
  const prose = articleEl.querySelector<HTMLElement>('#article-prose')!;
  if (doc.updated && !doc.verificationNote && doc.html.includes('Последнее обновление:')) {
    const date = formatDate(doc.updated).replace(/\s+г\.$/u, '');
    const stamp = `Последнее обновление: ${date} года.`;
    for (const p of prose.querySelectorAll(':scope > p')) {
      if (!p.childElementCount && p.textContent.trim().replace(/\s+/g, ' ') === stamp) p.remove();
    }
  }
  mountChecklist(prose, doc);

  const copyTemplateBtn = articleEl.querySelector<HTMLButtonElement>('#copy-feedback-template');
  if (copyTemplateBtn && feedbackContext) {
    copyTemplateBtn.addEventListener('click', async () => {
      const tpl = [
        'Тип обращения: ошибка',
        `Статья: ${feedbackContext.articleTitle}`,
        `Ссылка: ${feedbackContext.articleUrl}`,
        'Описание: '
      ].join('\n');
      try {
        await navigator.clipboard.writeText(tpl);
        copyTemplateBtn.textContent = 'Шаблон скопирован';
        showCopyToast('Шаблон скопирован');
        window.setTimeout(() => {
          copyTemplateBtn.textContent = 'Скопировать шаблон для Telegram';
        }, 2000);
      } catch {
        copyTemplateBtn.textContent = 'Скопируйте ссылку вручную';
      }
    });
  }

  articleEl.querySelectorAll<HTMLButtonElement>('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const codeEl = btn.closest('.code-block')?.querySelector<HTMLElement>('pre code');
      const text = codeEl?.textContent || '';
      const labelSpan = btn.querySelector('span');
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) {
          throw new Error('Clipboard API unavailable');
        }
        await navigator.clipboard.writeText(text);
        btn.classList.remove('is-error');
        btn.classList.add('is-copied');
        if (labelSpan) labelSpan.textContent = 'Скопировано';
        window.setTimeout(() => {
          btn.classList.remove('is-copied');
          if (labelSpan) labelSpan.textContent = 'Копировать';
        }, 1800);
      } catch {
        if (codeEl) {
          const range = document.createRange();
          range.selectNodeContents(codeEl);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
        btn.classList.remove('is-copied');
        btn.classList.add('is-error');
        if (labelSpan) labelSpan.textContent = 'Выделите вручную (Ctrl+C)';
        window.setTimeout(() => {
          btn.classList.remove('is-error');
          if (labelSpan) labelSpan.textContent = 'Копировать';
        }, 3200);
      }
    });
  });

  // Chain-link anchor: scroll + update URL + copy direct link + show toast
  articleEl.querySelectorAll<HTMLAnchorElement>('[data-anchor]').forEach((anchor) => {
    anchor.addEventListener('click', async (e) => {
      e.preventDefault();
      const id = anchor.dataset.anchor!;
      const target = articleEl.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      const nextHash = `#/doc/${doc.slug}?s=${id}`;
      history.replaceState(null, '', nextHash);
      if (target) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
      try {
        const fullUrl = `${window.location.origin}${window.location.pathname}${nextHash}`;
        await navigator.clipboard.writeText(fullUrl);
        anchor.classList.add('is-copied');
        showCopyToast('Ссылка скопирована');
        window.setTimeout(() => anchor.classList.remove('is-copied'), 1600);
      } catch {
        showCopyToast('Ссылка обновлена в адресной строке');
      }
    });
  });

  articleEl.querySelector<HTMLAnchorElement>('[data-quickstart-jump]')?.addEventListener('click', (e) => {
    e.preventDefault();
    const id = (e.currentTarget as HTMLAnchorElement).dataset.quickstartJump!;
    const target = articleEl.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (target) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', `#/doc/${doc.slug}?s=${id}`);
    }
  });

  articleEl.querySelectorAll<HTMLAnchorElement>('[data-mobile-toc-target]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const id = link.dataset.mobileTocTarget!;
      const target = articleEl.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      const details = link.closest('details');
      if (details) details.open = false;
      if (target) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
        history.replaceState(null, '', `#/doc/${doc.slug}?s=${id}`);
      }
    });
  });

  articleEl.querySelectorAll<HTMLButtonElement>('[data-lightbox-src]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onOpenLightbox(btn.dataset.lightboxSrc || '', btn.dataset.lightboxAlt || '', btn);
    });
  });

  setupTocRail(doc.toc, doc.slug, articleEl, tocRail, tocNav, contentColumns);
}
