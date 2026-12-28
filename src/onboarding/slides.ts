/**
 * Slide deck data & live interactive HTML/CSS/SVG/JS demonstrations for KiberBAZA Onboarding.
 * Decoupled from the modal shell so future "What's New" decks can reuse the exact same modal engine.
 */

import { renderCategoryIcon } from '../components/Icons.ts';
import { assetUrl } from '../utils/assetUrl.ts';
import { ONBOARDING_VERSION } from './storage.ts';
import type {
  SlideAnimationController,
  SlideMountContext,
  TourDeckConfig
} from './types.ts';

/**
 * Lightweight pausable timeline scheduler for choreographed slide micro-demos.
 * Guarantees zero timer leaks on slide switch, close, or tab hide.
 */
class SlideTimeline {
  private steps: { delayMs: number; fn: () => void }[] = [];
  private cursor = 0;
  private timerId: number | null = null;
  private paused = false;
  private running = false;
  private stepStartTs = 0;
  private remainingMs = 0;
  private onComplete?: () => void;

  constructor(onComplete?: () => void) {
    this.onComplete = onComplete;
  }

  at(delayFromPrevMs: number, fn: () => void): this {
    this.steps.push({ delayMs: delayFromPrevMs, fn });
    return this;
  }

  start(): void {
    this.stop();
    this.cursor = 0;
    this.paused = false;
    this.running = true;
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (!this.running || this.paused) return;
    if (this.cursor >= this.steps.length) {
      this.running = false;
      this.onComplete?.();
      return;
    }
    const step = this.steps[this.cursor];
    this.remainingMs = step.delayMs;
    this.stepStartTs = performance.now();
    this.timerId = window.setTimeout(() => {
      this.timerId = null;
      if (!this.running || this.paused) return;
      this.cursor++;
      step.fn();
      this.scheduleNext();
    }, step.delayMs);
  }

  pause(): void {
    if (!this.running || this.paused) return;
    this.paused = true;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
      const elapsed = performance.now() - this.stepStartTs;
      this.remainingMs = Math.max(20, this.remainingMs - elapsed);
    }
  }

  resume(): void {
    if (!this.running || !this.paused) return;
    this.paused = false;
    if (this.cursor >= this.steps.length) {
      this.running = false;
      return;
    }
    const step = this.steps[this.cursor];
    this.stepStartTs = performance.now();
    this.timerId = window.setTimeout(() => {
      this.timerId = null;
      if (!this.running || this.paused) return;
      this.cursor++;
      step.fn();
      this.scheduleNext();
    }, this.remainingMs);
  }

  stop(): void {
    this.running = false;
    this.paused = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}

function dualLogoHtml(
  darkSrc: string,
  lightSrc: string,
  alt: string,
  cls: string,
  extraCls = ''
): string {
  const extra = extraCls ? ` ${extraCls}` : '';
  return `
    <img class="${cls} ${cls}--dark${extra}" src="${darkSrc}" alt="${alt}" decoding="async" />
    <img class="${cls} ${cls}--light${extra}" src="${lightSrc}" alt="${alt}" decoding="async" />
  `;
}

// ============================================================================
// SLIDE 1: Welcome — Authentic Logo + Prominent Animated Romchik Figurine
// ============================================================================
function mountWelcomeStage(ctx: SlideMountContext): SlideAnimationController {
  const { stageEl, reducedMotion } = ctx;
  const mascotSrc = reducedMotion
    ? assetUrl('media/romchik-static.webp')
    : assetUrl('media/romchik-animated.webp');

  stageEl.innerHTML = `
    <div class="onb-welcome" data-phase="idle">
      <div class="onb-welcome__grid" aria-hidden="true"></div>
      <div class="onb-welcome__glow" aria-hidden="true"></div>
      <div class="onb-welcome__content">
        <div class="onb-welcome__brand">
          <div class="onb-welcome__logo-wrap">
            ${dualLogoHtml(
              assetUrl('media/logo-kiberbaza-dark.png'),
              assetUrl('media/logo-kiberbaza-light.png'),
              'KiberБАЗА',
              'onb-welcome__logo'
            )}
          </div>
          <div class="onb-welcome__meta" aria-hidden="true">
            <span class="onb-welcome__tag">KIBERone</span>
            <span class="onb-welcome__dot"></span>
            <span class="onb-welcome__tag">База знаний тьюторов</span>
          </div>
        </div>
        <div class="onb-welcome__figure-wrap">
          <div class="onb-welcome__pedestal-shadow" aria-hidden="true"></div>
          <img
            class="onb-welcome__figure"
            src="${mascotSrc}"
            alt="Статуэтка Ромчик с сертификатом KIBERone"
            width="440"
            height="473"
            decoding="async"
          />
        </div>
      </div>
    </div>
  `;

  const root = stageEl.querySelector<HTMLElement>('.onb-welcome')!;
  let rafId: number | null = null;

  const start = () => {
    ctx.onReplayVisibilityChange(false);
    if (reducedMotion) {
      root.dataset.phase = 'ready';
      return;
    }
    root.dataset.phase = 'idle';
    rafId = requestAnimationFrame(() => {
      rafId = requestAnimationFrame(() => {
        root.dataset.phase = 'ready';
      });
    });
  };

  return {
    start,
    pause: () => {},
    resume: () => {},
    replay: start,
    destroy: () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    }
  };
}

// ============================================================================
// SLIDE 2: Smart Search — Interactive Live Mini-Search Demo
// Real query: "не запускается роблокс" -> Real article: Roblox Studio
// ============================================================================
function mountSearchStage(ctx: SlideMountContext): SlideAnimationController {
  const { stageEl, reducedMotion } = ctx;
  const demoQuery = 'не запускается роблокс';
  const warnIcon = renderCategoryIcon('problemy-s-zapuskom-programm', { size: 15 });
  const gameIcon = renderCategoryIcon('razrabotka-igr', { size: 15 });

  stageEl.innerHTML = `
    <div class="onb-search-demo" data-view="search">
      <div class="onb-search-shell">
        <div class="onb-search-bar">
          <svg class="onb-search-bar__icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
          </svg>
          <span class="onb-search-bar__field">
            <span class="onb-search-bar__typed"></span><span class="onb-search-bar__caret" aria-hidden="true"></span>
          </span>
          <kbd class="onb-kbd-pill">Ctrl K</kbd>
        </div>

        <div class="onb-search-stage">
          <div class="onb-search-results">
            <div class="onb-search-hit" data-hit="1">
              <div class="onb-search-hit__top">
                <span class="onb-search-hit__ico">${warnIcon}</span>
                <span class="onb-search-hit__title"><mark>Roblox</mark> <mark>Studio</mark></span>
                <span class="onb-search-hit__badge">§ раздел</span>
              </div>
              <div class="onb-search-hit__crumb">Решение технических проблем / Проблемы с запуском</div>
              <div class="onb-search-hit__snip">
                Если не удаётся войти или открыть проект, проверьте статус сервисов <mark>Roblox</mark> и перезапустите <mark>Studio</mark>…
              </div>
            </div>

            <div class="onb-search-hit" data-hit="2">
              <div class="onb-search-hit__top">
                <span class="onb-search-hit__ico">${gameIcon}</span>
                <span class="onb-search-hit__title"><mark>Roblox</mark> <mark>Studio</mark> — установка и настройка</span>
              </div>
              <div class="onb-search-hit__crumb">Установка программ / Разработка игр</div>
            </div>
          </div>

          <div class="onb-search-article" aria-hidden="true">
            <div class="onb-search-article__crumb">
              ${warnIcon}
              <span>Типичные проблемы Unity, Roblox Studio и Blender</span>
            </div>
            <div class="onb-search-article__heading">Roblox Studio</div>
            <ul class="onb-search-article__steps">
              <li>Проверьте статус сервисов Roblox и интернет-подключение</li>
              <li>Перезапустите Studio и проверьте другой пустой проект</li>
              <li>Сохраните локальную копию файла <code>.rbxl</code></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;

  const demoEl = stageEl.querySelector<HTMLElement>('.onb-search-demo')!;
  const typedEl = stageEl.querySelector<HTMLElement>('.onb-search-bar__typed')!;
  const caretEl = stageEl.querySelector<HTMLElement>('.onb-search-bar__caret')!;
  const kbdEl = stageEl.querySelector<HTMLElement>('.onb-kbd-pill')!;
  const hit1 = stageEl.querySelector<HTMLElement>('[data-hit="1"]')!;
  const hit2 = stageEl.querySelector<HTMLElement>('[data-hit="2"]')!;

  let timeline: SlideTimeline | null = null;

  const setStaticFinal = () => {
    demoEl.dataset.view = 'article';
    typedEl.textContent = demoQuery;
    caretEl.classList.remove('is-blinking');
    kbdEl.classList.remove('is-pressed');
    hit1.classList.add('is-visible', 'is-selected');
    hit2.classList.add('is-visible');
  };

  const resetVisuals = () => {
    demoEl.dataset.view = 'search';
    typedEl.textContent = '';
    caretEl.classList.add('is-blinking');
    kbdEl.classList.remove('is-pressed');
    hit1.classList.remove('is-visible', 'is-selected', 'is-clicked');
    hit2.classList.remove('is-visible');
  };

  const start = () => {
    timeline?.stop();
    if (reducedMotion) {
      setStaticFinal();
      ctx.onReplayVisibilityChange(false);
      return;
    }

    resetVisuals();
    ctx.onReplayVisibilityChange(false);

    const tl = new SlideTimeline(() => {
      caretEl.classList.remove('is-blinking');
      ctx.onReplayVisibilityChange(true);
    });

    // 1. Ctrl+K highlight press
    tl.at(260, () => kbdEl.classList.add('is-pressed'));
    tl.at(320, () => kbdEl.classList.remove('is-pressed'));

    // 2. Natural typing character by character
    for (let i = 1; i <= demoQuery.length; i++) {
      const ch = demoQuery[i - 1];
      const stepDelay = ch === ' ' ? 75 : i <= 3 ? 68 : 48 + ((i * 13) % 24);
      const slice = demoQuery.slice(0, i);
      tl.at(stepDelay, () => {
        typedEl.textContent = slice;
      });
    }

    // 3. Results appear
    tl.at(260, () => {
      hit1.classList.add('is-visible');
    });
    tl.at(120, () => {
      hit2.classList.add('is-visible');
    });

    // 4. First result highlighted & selected
    tl.at(520, () => {
      hit1.classList.add('is-selected');
    });
    tl.at(480, () => {
      hit1.classList.add('is-clicked');
    });
    tl.at(220, () => {
      hit1.classList.remove('is-clicked');
      demoEl.dataset.view = 'article';
    });

    timeline = tl;
    tl.start();
  };

  return {
    start,
    pause: () => timeline?.pause(),
    resume: () => timeline?.resume(),
    replay: start,
    destroy: () => {
      timeline?.stop();
      timeline = null;
    }
  };
}

// ============================================================================
// SLIDE 3: Navigation — Animated 3-Column KiberBAZA Miniature
// Real branch: Установка программ -> Разработка игр -> Unity 2020.3.27f1 -> Шаг 2
// ============================================================================
function mountNavigationStage(ctx: SlideMountContext): SlideAnimationController {
  const { stageEl, reducedMotion } = ctx;
  const icoNet = renderCategoryIcon('01-internet-i-dostup-k-servisam', { size: 12 });
  const icoInst = renderCategoryIcon('02-ustanovka-programm', { size: 12 });
  const icoGames = renderCategoryIcon('razrabotka-igr', { size: 11, subtle: true });
  const icoUtils = renderCategoryIcon('03-poleznye-programmy', { size: 12 });

  stageEl.innerHTML = `
    <div class="onb-nav-demo" data-step="0">
      <div class="onb-mini-app">
        <div class="onb-mini-header">
          <span class="onb-mini-brand">
            <span class="onb-mini-brand__dot"></span>
            <span class="onb-mini-brand__text">Kiber<strong>БАЗА</strong></span>
          </span>
          <span class="onb-mini-searchbar"></span>
          <span class="onb-mini-theme"></span>
        </div>

        <div class="onb-mini-body">
          <div class="onb-mini-sidebar">
            <div class="onb-mini-node">${icoNet}<span>Интернет и доступ</span></div>

            <div class="onb-mini-branch" data-branch="install">
              <div class="onb-mini-node onb-mini-node--parent" data-target="install">
                <span class="onb-mini-chev"></span>
                ${icoInst}
                <span>Установка программ</span>
              </div>
              <div class="onb-mini-children">
                <div class="onb-mini-branch" data-branch="games">
                  <div class="onb-mini-node onb-mini-node--sub" data-target="games">
                    <span class="onb-mini-chev"></span>
                    ${icoGames}
                    <span>Разработка игр</span>
                  </div>
                  <div class="onb-mini-children">
                    <div class="onb-mini-leaf" data-target="unity">Unity 2020.3.27f1</div>
                    <div class="onb-mini-leaf">Roblox Studio</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="onb-mini-node">${icoUtils}<span>Полезные программы</span></div>
          </div>

          <div class="onb-mini-main">
            <div class="onb-mini-placeholder">
              <span class="onb-skel onb-skel--h"></span>
              <span class="onb-skel onb-skel--l1"></span>
              <span class="onb-skel onb-skel--l2"></span>
              <div class="onb-mini-cards">
                <span class="onb-mini-card"></span>
                <span class="onb-mini-card"></span>
              </div>
            </div>

            <div class="onb-mini-doc">
              <div class="onb-mini-doc__track">
                <div class="onb-mini-doc__crumb">Установка программ / Разработка игр</div>
                <div class="onb-mini-doc__title">Unity 2020.3.27f1</div>
                <div class="onb-mini-doc__block">
                  <span class="onb-skel onb-skel--l1"></span>
                  <span class="onb-skel onb-skel--l2"></span>
                </div>
                <div class="onb-mini-doc__section">
                  <div class="onb-mini-doc__h2">Шаг 1. Установка Hub</div>
                  <span class="onb-skel onb-skel--l1"></span>
                  <span class="onb-skel onb-skel--l3"></span>
                </div>
                <div class="onb-mini-doc__section onb-mini-doc__section--target">
                  <div class="onb-mini-doc__h2">Шаг 2. Установка редактора</div>
                  <span class="onb-skel onb-skel--l1"></span>
                  <span class="onb-skel onb-skel--l2"></span>
                  <span class="onb-skel onb-skel--l3"></span>
                </div>
              </div>
            </div>
          </div>

          <div class="onb-mini-toc">
            <div class="onb-mini-toc__title">На этой странице</div>
            <div class="onb-mini-toc__list">
              <div class="onb-mini-toc__item" data-toc="0">Для чего нужна</div>
              <div class="onb-mini-toc__item" data-toc="1">Шаг 1. Установка Hub</div>
              <div class="onb-mini-toc__item" data-toc="2">Шаг 2. Редактор</div>
              <div class="onb-mini-toc__item" data-toc="3">Шаг 3. Проверка</div>
            </div>
          </div>
        </div>

        <!-- Animated pointer cursor -->
        <div class="onb-cursor" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M5.5 3.2L18.8 12.2L12.3 13.4L9.2 19.6L5.5 3.2Z" fill="var(--ink-primary)" stroke="var(--bg-canvas)" stroke-width="1.6" stroke-linejoin="round"/>
          </svg>
          <span class="onb-cursor__ripple"></span>
        </div>
      </div>
    </div>
  `;

  const demoEl = stageEl.querySelector<HTMLElement>('.onb-nav-demo')!;
  const appEl = stageEl.querySelector<HTMLElement>('.onb-mini-app')!;
  const cursorEl = stageEl.querySelector<HTMLElement>('.onb-cursor')!;
  const branchInstall = stageEl.querySelector<HTMLElement>('[data-branch="install"]')!;
  const branchGames = stageEl.querySelector<HTMLElement>('[data-branch="games"]')!;
  const nodeInstall = stageEl.querySelector<HTMLElement>('[data-target="install"]')!;
  const nodeGames = stageEl.querySelector<HTMLElement>('[data-target="games"]')!;
  const nodeUnity = stageEl.querySelector<HTMLElement>('[data-target="unity"]')!;
  const tocItem0 = stageEl.querySelector<HTMLElement>('[data-toc="0"]')!;
  const tocItem2 = stageEl.querySelector<HTMLElement>('[data-toc="2"]')!;
  const targetSection = stageEl.querySelector<HTMLElement>('.onb-mini-doc__section--target')!;

  let timeline: SlideTimeline | null = null;

  const moveCursorTo = (el: HTMLElement | null) => {
    if (!el) return;
    const appRect = appEl.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    if (appRect.width === 0 || elRect.width === 0) return;
    const x = elRect.left - appRect.left + Math.min(elRect.width * 0.52, 76);
    const y = elRect.top - appRect.top + elRect.height * 0.58;
    cursorEl.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  };

  const pulseClick = () => {
    cursorEl.classList.remove('is-clicking');
    void cursorEl.offsetWidth;
    cursorEl.classList.add('is-clicking');
  };

  const setStaticFinal = () => {
    demoEl.classList.add('is-doc-open', 'is-scrolled-step2');
    branchInstall.classList.add('is-open');
    branchGames.classList.add('is-open');
    nodeUnity.classList.add('is-active');
    tocItem0.classList.remove('is-active');
    tocItem2.classList.add('is-active');
    targetSection.classList.add('is-highlighted');
    cursorEl.classList.remove('is-visible');
  };

  const resetVisuals = () => {
    demoEl.classList.remove('is-doc-open', 'is-scrolled-step2');
    branchInstall.classList.remove('is-open');
    branchGames.classList.remove('is-open');
    nodeInstall.classList.remove('is-hover');
    nodeGames.classList.remove('is-hover');
    nodeUnity.classList.remove('is-active', 'is-hover');
    tocItem0.classList.remove('is-active');
    tocItem2.classList.remove('is-active', 'is-hover');
    targetSection.classList.remove('is-highlighted');
    cursorEl.classList.remove('is-visible', 'is-clicking');
    cursorEl.style.transform = 'translate3d(240px, 165px, 0)';
  };

  const start = () => {
    timeline?.stop();
    if (reducedMotion) {
      setStaticFinal();
      ctx.onReplayVisibilityChange(false);
      return;
    }

    resetVisuals();
    ctx.onReplayVisibilityChange(false);

    const tl = new SlideTimeline(() => {
      cursorEl.classList.remove('is-visible');
      ctx.onReplayVisibilityChange(true);
    });

    // 1. Show cursor & move to "Установка программ"
    tl.at(320, () => {
      cursorEl.classList.add('is-visible');
      moveCursorTo(nodeInstall);
    });
    tl.at(520, () => {
      nodeInstall.classList.add('is-hover');
      pulseClick();
      branchInstall.classList.add('is-open');
    });

    // 2. Move to "Разработка игр" & expand
    tl.at(480, () => {
      nodeInstall.classList.remove('is-hover');
      moveCursorTo(nodeGames);
    });
    tl.at(460, () => {
      nodeGames.classList.add('is-hover');
      pulseClick();
      branchGames.classList.add('is-open');
    });

    // 3. Move to "Unity 2020.3.27f1" & open article
    tl.at(460, () => {
      nodeGames.classList.remove('is-hover');
      moveCursorTo(nodeUnity);
    });
    tl.at(460, () => {
      pulseClick();
      nodeUnity.classList.add('is-active');
      demoEl.classList.add('is-doc-open');
      tocItem0.classList.add('is-active');
    });

    // 4. Move across to right TOC -> click "Шаг 2. Редактор"
    tl.at(760, () => {
      moveCursorTo(tocItem2);
    });
    tl.at(560, () => {
      tocItem2.classList.add('is-hover');
      pulseClick();
      tocItem0.classList.remove('is-active');
      tocItem2.classList.add('is-active');
      demoEl.classList.add('is-scrolled-step2');
      targetSection.classList.add('is-highlighted');
    });
    tl.at(480, () => {
      tocItem2.classList.remove('is-hover');
    });

    timeline = tl;
    tl.start();
  };

  return {
    start,
    pause: () => timeline?.pause(),
    resume: () => timeline?.resume(),
    replay: start,
    destroy: () => {
      timeline?.stop();
      timeline = null;
    }
  };
}

// ============================================================================
// SLIDE 4: Tutor Tools — Spotlight Switcher for Отчёты, Доктор & Арена
// Uses authentic logos + real purposeful micro-demonstrations
// ============================================================================
interface ToolSpotlightSpec {
  key: 'otchety' | 'doktor' | 'arena';
  label: string;
  desc: string;
  darkLogo: string;
  lightLogo: string;
}

const TOOL_SPECS: ToolSpotlightSpec[] = [
  {
    key: 'otchety',
    label: 'KiberБАЗА | Отчёты',
    desc: 'Создавай персональные сообщения для родителей по итогам занятий.',
    darkLogo: assetUrl('media/logo-tool-otchety-dark.png'),
    lightLogo: assetUrl('media/logo-tool-otchety-light.png')
  },
  {
    key: 'doktor',
    label: 'KiberБАЗА | Доктор',
    desc: 'Проверяй работу компьютеров и находи технические проблемы перед занятием.',
    darkLogo: assetUrl('media/logo-tool-doktor-dark.png'),
    lightLogo: assetUrl('media/logo-tool-doktor-light.png')
  },
  {
    key: 'arena',
    label: 'KiberБАЗА | Арена',
    desc: 'Проводи интерактивные игры и соревнования вместе с ребятами.',
    darkLogo: assetUrl('media/logo-tool-arena-dark.png'),
    lightLogo: assetUrl('media/logo-tool-arena-light.png')
  }
];

function mountToolsStage(ctx: SlideMountContext): SlideAnimationController {
  const { stageEl, reducedMotion } = ctx;

  stageEl.innerHTML = `
    <div class="onb-tools">
      <div class="onb-tools__tabs" role="tablist" aria-label="Сервисы KiberБАЗЫ">
        ${TOOL_SPECS.map(
          (t, i) => `
          <button
            type="button"
            class="onb-tools__tab${i === 0 ? ' is-active' : ''}"
            role="tab"
            aria-selected="${i === 0 ? 'true' : 'false'}"
            data-tool-idx="${i}"
            aria-label="${t.label}"
          >
            ${dualLogoHtml(
              t.darkLogo,
              t.lightLogo,
              t.label,
              'onb-tools__logo',
              t.key === 'arena' ? 'onb-tools__logo--arena' : ''
            )}
          </button>
        `
        ).join('')}
      </div>

      <div class="onb-tools__stage">
        <!-- Panel 0: Отчёты -->
        <div class="onb-tool-panel is-active" data-tool-panel="0" role="tabpanel">
          <p class="onb-tool-panel__desc">${TOOL_SPECS[0].desc}</p>
          <div class="onb-demo-otchety">
            <div class="onb-msg-bubble">
              <div class="onb-msg-bubble__meta">
                <span>Сообщение для родителя</span>
                <span class="onb-msg-bubble__tag">MAX · Telegram</span>
              </div>
              <div class="onb-msg-bubble__line" data-otc="1">Добрый день! Сегодня на занятии Артём собрал сцену в Roblox Studio</div>
              <div class="onb-msg-bubble__line" data-otc="2">и самостоятельно настроил скрипт телепорта. Отличный прогресс!</div>
              <div class="onb-msg-bubble__foot" data-otc="3">
                <span class="onb-status-pill onb-status-pill--ok">Готово к отправке</span>
                <span class="onb-status-pill">Мой стиль</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Panel 1: Доктор -->
        <div class="onb-tool-panel" data-tool-panel="1" role="tabpanel" hidden>
          <p class="onb-tool-panel__desc">${TOOL_SPECS[1].desc}</p>
          <div class="onb-demo-doktor">
            <div class="onb-check-row" data-doc="1">
              <span class="onb-check-row__dot"></span>
              <span class="onb-check-row__name">Проектор и второй экран</span>
              <span class="onb-check-row__state">Норма</span>
            </div>
            <div class="onb-check-row" data-doc="2">
              <span class="onb-check-row__dot"></span>
              <span class="onb-check-row__name">Звук и наушники</span>
              <span class="onb-check-row__state">Норма</span>
            </div>
            <div class="onb-check-row" data-doc="3">
              <span class="onb-check-row__dot"></span>
              <span class="onb-check-row__name">Wi-Fi и Zapret</span>
              <span class="onb-check-row__state">Скрипт готов</span>
            </div>
          </div>
        </div>

        <!-- Panel 2: Арена -->
        <div class="onb-tool-panel" data-tool-panel="2" role="tabpanel" hidden>
          <p class="onb-tool-panel__desc">${TOOL_SPECS[2].desc}</p>
          <div class="onb-demo-arena">
            <div class="onb-wheel-wrap">
              <div class="onb-wheel-pointer" aria-hidden="true"></div>
              <svg class="onb-wheel-svg" viewBox="0 0 120 120" width="96" height="96" aria-hidden="true">
                <g class="onb-wheel-rotor">
                  <circle cx="60" cy="60" r="54" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="2" />
                  <path d="M60,60 L60,8 A52,52 0 0,1 105,34 Z" fill="rgba(56,189,248,0.22)" />
                  <path d="M60,60 L105,34 A52,52 0 0,1 105,86 Z" fill="rgba(100,173,148,0.22)" />
                  <path d="M60,60 L105,86 A52,52 0 0,1 60,112 Z" fill="rgba(158,145,200,0.22)" />
                  <path d="M60,60 L60,112 A52,52 0 0,1 15,86 Z" fill="rgba(200,162,102,0.22)" />
                  <path d="M60,60 L15,86 A52,52 0 0,1 15,34 Z" fill="rgba(130,152,207,0.22)" />
                  <path d="M60,60 L15,34 A52,52 0 0,1 60,8 Z" fill="rgba(56,189,248,0.12)" />
                  <line x1="60" y1="8" x2="60" y2="112" stroke="var(--border-subtle)" stroke-width="1" />
                  <line x1="15" y1="34" x2="105" y2="86" stroke="var(--border-subtle)" stroke-width="1" />
                  <line x1="105" y1="34" x2="15" y2="86" stroke="var(--border-subtle)" stroke-width="1" />
                  <circle cx="60" cy="60" r="11" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="2" />
                  <circle cx="60" cy="60" r="3.5" fill="var(--accent)" />
                </g>
              </svg>
            </div>
            <div class="onb-arena-info">
              <div class="onb-arena-result" data-arena-res>
                <span class="onb-arena-result__label">Барабан · Раунд</span>
                <strong class="onb-arena-result__val">+20 киберонов</strong>
              </div>
              <div class="onb-arena-modes" aria-hidden="true">
                <span>Барабан</span>
                <span>Кейсы</span>
                <span>Сражения</span>
                <span>Контракты</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const tabs = Array.from(stageEl.querySelectorAll<HTMLButtonElement>('.onb-tools__tab'));
  const panels = Array.from(stageEl.querySelectorAll<HTMLElement>('.onb-tool-panel'));

  let timeline: SlideTimeline | null = null;
  let manualMode = false;

  const resetPanelState = (idx: number) => {
    if (idx === 0) {
      stageEl.querySelectorAll('[data-otc]').forEach((el) => el.classList.remove('is-shown'));
    } else if (idx === 1) {
      stageEl.querySelectorAll('[data-doc]').forEach((el) => el.classList.remove('is-done'));
    } else if (idx === 2) {
      stageEl.querySelector('.onb-wheel-rotor')?.classList.remove('is-spun');
      stageEl.querySelector('[data-arena-res]')?.classList.remove('is-shown');
    }
  };

  const revealPanelStatic = (idx: number) => {
    if (idx === 0) {
      stageEl.querySelectorAll('[data-otc]').forEach((el) => el.classList.add('is-shown'));
    } else if (idx === 1) {
      stageEl.querySelectorAll('[data-doc]').forEach((el) => el.classList.add('is-done'));
    } else if (idx === 2) {
      stageEl.querySelector('.onb-wheel-rotor')?.classList.add('is-spun');
      stageEl.querySelector('[data-arena-res]')?.classList.add('is-shown');
    }
  };

  const selectTab = (idx: number) => {
    tabs.forEach((tab, i) => {
      const isAct = i === idx;
      tab.classList.toggle('is-active', isAct);
      tab.setAttribute('aria-selected', String(isAct));
    });
    panels.forEach((panel, i) => {
      const isAct = i === idx;
      panel.hidden = !isAct;
      panel.classList.toggle('is-active', isAct);
    });
  };

  const playPanelMicroDemo = (idx: number, chainNext: boolean) => {
    timeline?.stop();
    selectTab(idx);

    if (reducedMotion) {
      revealPanelStatic(idx);
      return;
    }

    resetPanelState(idx);
    const tl = new SlideTimeline(() => {
      if (chainNext && !manualMode && idx < 2) {
        playPanelMicroDemo(idx + 1, true);
      } else if (chainNext && !manualMode && idx === 2) {
        ctx.onReplayVisibilityChange(true);
      }
    });

    if (idx === 0) {
      tl.at(160, () => stageEl.querySelector('[data-otc="1"]')?.classList.add('is-shown'));
      tl.at(320, () => stageEl.querySelector('[data-otc="2"]')?.classList.add('is-shown'));
      tl.at(320, () => stageEl.querySelector('[data-otc="3"]')?.classList.add('is-shown'));
      if (chainNext) tl.at(1450, () => {});
    } else if (idx === 1) {
      tl.at(180, () => stageEl.querySelector('[data-doc="1"]')?.classList.add('is-done'));
      tl.at(340, () => stageEl.querySelector('[data-doc="2"]')?.classList.add('is-done'));
      tl.at(340, () => stageEl.querySelector('[data-doc="3"]')?.classList.add('is-done'));
      if (chainNext) tl.at(1450, () => {});
    } else {
      tl.at(120, () => stageEl.querySelector('.onb-wheel-rotor')?.classList.add('is-spun'));
      tl.at(980, () => stageEl.querySelector('[data-arena-res]')?.classList.add('is-shown'));
      if (chainNext) tl.at(1200, () => {});
    }

    timeline = tl;
    tl.start();
  };

  const onTabClick = (ev: Event) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    const idx = Number(btn.dataset.toolIdx || 0);
    manualMode = true;
    ctx.onReplayVisibilityChange(true);
    playPanelMicroDemo(idx, false);
  };

  tabs.forEach((tab) => tab.addEventListener('click', onTabClick));

  const start = () => {
    manualMode = false;
    ctx.onReplayVisibilityChange(false);
    if (reducedMotion) {
      selectTab(0);
      revealPanelStatic(0);
      revealPanelStatic(1);
      revealPanelStatic(2);
      return;
    }
    playPanelMicroDemo(0, true);
  };

  return {
    start,
    pause: () => timeline?.pause(),
    resume: () => timeline?.resume(),
    replay: () => {
      manualMode = false;
      ctx.onReplayVisibilityChange(false);
      playPanelMicroDemo(0, true);
    },
    destroy: () => {
      timeline?.stop();
      timeline = null;
      tabs.forEach((tab) => tab.removeEventListener('click', onTabClick));
    }
  };
}

// ============================================================================
// SLIDE 5: Finish — Restrained Architectural SVG Knowledge Composition
// Zero confetti, zero fireworks, zero giant checkmarks, zero neon glow.
// ============================================================================
function mountFinishStage(ctx: SlideMountContext): SlideAnimationController {
  const { stageEl, reducedMotion } = ctx;

  stageEl.innerHTML = `
    <div class="onb-finish" data-phase="idle">
      <svg class="onb-finish__svg" viewBox="0 0 520 220" fill="none" aria-hidden="true">
        <!-- Precision architectural rings -->
        <circle class="onb-finish__ring onb-finish__ring--outer" cx="260" cy="110" r="88" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="4 6" />
        <circle class="onb-finish__ring onb-finish__ring--inner" cx="260" cy="110" r="64" stroke="var(--accent-border)" stroke-width="1.25" />

        <!-- Connecting knowledge traces -->
        <path class="onb-finish__trace" d="M116 64 H168 L194 90" stroke="var(--branch-2)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        <path class="onb-finish__trace" d="M404 64 H352 L326 90" stroke="var(--branch-1)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        <path class="onb-finish__trace" d="M116 156 H168 L194 130" stroke="var(--branch-3)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />
        <path class="onb-finish__trace" d="M404 156 H352 L326 130" stroke="var(--branch-6)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Node 1: Code (top-left) -->
        <g class="onb-finish__node" style="--node-delay: 180ms">
          <rect x="76" y="44" width="40" height="40" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2" />
          <polyline points="92 59 87 64 92 69" stroke="var(--branch-2)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <polyline points="100 59 105 64 100 69" stroke="var(--branch-2)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          <line x1="97.5" y1="57.5" x2="94.5" y2="70.5" stroke="var(--branch-2)" stroke-width="1.6" stroke-linecap="round" />
        </g>

        <!-- Node 2: Documentation / Book (top-right) -->
        <g class="onb-finish__node" style="--node-delay: 260ms">
          <rect x="404" y="44" width="40" height="40" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2" />
          <path d="M415 57h6a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2h-7V57z" stroke="var(--branch-1)" stroke-width="1.65" stroke-linejoin="round" />
          <path d="M433 57h-6a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h7V57z" stroke="var(--branch-1)" stroke-width="1.65" stroke-linejoin="round" />
        </g>

        <!-- Node 3: Diagnostics Pulse (bottom-left) -->
        <g class="onb-finish__node" style="--node-delay: 340ms">
          <rect x="76" y="136" width="40" height="40" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2" />
          <polyline points="85 156 90 156 93 149 97 163 100 156 107 156" stroke="var(--branch-3)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" />
        </g>

        <!-- Node 4: Compass / Guidance (bottom-right) -->
        <g class="onb-finish__node" style="--node-delay: 420ms">
          <rect x="404" y="136" width="40" height="40" rx="10" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.2" />
          <circle cx="424" cy="156" r="8.5" stroke="var(--branch-6)" stroke-width="1.65" />
          <polygon points="427.5 152.5 425.6 157.6 420.5 159.5 422.4 154.4" stroke="var(--branch-6)" stroke-width="1.4" stroke-linejoin="round" />
        </g>
      </svg>

      <div class="onb-finish__center">
        ${dualLogoHtml(
          assetUrl('media/logo-kiberbaza-dark.png'),
          assetUrl('media/logo-kiberbaza-light.png'),
          'KiberБАЗА',
          'onb-finish__logo'
        )}
      </div>
    </div>
  `;

  const root = stageEl.querySelector<HTMLElement>('.onb-finish')!;
  let rafId: number | null = null;

  const start = () => {
    ctx.onReplayVisibilityChange(false);
    if (reducedMotion) {
      root.dataset.phase = 'ready';
      return;
    }
    root.dataset.phase = 'idle';
    rafId = requestAnimationFrame(() => {
      rafId = requestAnimationFrame(() => {
        root.dataset.phase = 'ready';
      });
    });
  };

  return {
    start,
    pause: () => {},
    resume: () => {},
    replay: start,
    destroy: () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    }
  };
}

export const ONBOARDING_DECK: TourDeckConfig = {
  deckId: 'kiberbaza-onboarding',
  version: ONBOARDING_VERSION,
  ariaLabel: 'Знакомство с KiberБАЗОЙ',
  slides: [
    {
      id: 'welcome',
      title: 'Добро пожаловать в KiberБАЗУ!',
      description:
        'Здесь собраны инструкции, полезные программы и инструменты, которые помогут подготовиться к занятиям и разобраться с техническими проблемами.',
      authorSign: 'Создано тьютором для тьюторов 💙',
      primaryCta: 'Познакомиться',
      showSkip: true,
      mountStage: mountWelcomeStage
    },
    {
      id: 'search',
      title: 'Найди нужное за пару секунд',
      description:
        'Не обязательно знать точное название программы или ошибки. Просто опиши проблему своими словами, и умный поиск поможет найти подходящую инструкцию.',
      primaryCta: 'Далее',
      showSkip: true,
      supportsReplay: true,
      mountStage: mountSearchStage
    },
    {
      id: 'navigation',
      title: 'Всё разложено по разделам',
      description:
        'Используй боковое меню, чтобы найти нужную инструкцию. А оглавление поможет сразу перейти к интересующему шагу.',
      primaryCta: 'Далее',
      showSkip: true,
      supportsReplay: true,
      mountStage: mountNavigationStage
    },
    {
      id: 'tools',
      title: 'Твои помощники на занятиях',
      description:
        'В КиберБАЗЕ есть собственные сервисы, которые помогут с повседневными задачами тьютора.',
      primaryCta: 'Далее',
      showSkip: true,
      supportsReplay: true,
      mountStage: mountToolsStage
    },
    {
      id: 'finish',
      title: 'Приятной работы!',
      description:
        'КиберБАЗА постоянно развивается и пополняется новыми материалами. Если заметишь ошибку или захочешь предложить свою идею, буду рад обратной связи.',
      authorSign: 'Создано тьютором для тьюторов 💙',
      primaryCta: 'Начать работу',
      showSkip: false,
      mountStage: mountFinishStage
    }
  ]
};
