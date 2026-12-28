/**
 * Reusable interactive multi-slide Tour / Onboarding Modal built on native <dialog>.
 *
 * Architectural notes:
 * - Accepts any TourDeckConfig (reusable for future "What's New" release tours).
 * - Lazy-builds its inner DOM only when opened -> zero overhead for returning visitors.
 * - Never closes on backdrop click; allows intentional Escape or "Пропустить".
 * - Preserves exact page route and scroll position when opened over deep-linked articles.
 * - Cleanly stops timers & animations on slide switch, tab hide, and close.
 */

import { ANALYTICS_STORAGE_KEY, OnboardingAnalytics } from './analytics.ts';
import { ONBOARDING_STORAGE_KEY, OnboardingStore } from './storage.ts';
import type {
  OnboardingCompletionMethod,
  SlideAnimationController,
  TourDeckConfig
} from './types.ts';

export interface OnboardingController {
  open(options?: { replay?: boolean; trigger?: HTMLElement | null }): void;
  maybeAutoOpen(): boolean;
  close(): void;
  isOpen(): boolean;
  destroy(): void;
}

const REPLAY_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';

const INFO_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8.2" r="0.6" fill="currentColor"/></svg>';

const CHEV_LEFT_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>';

const CHEV_RIGHT_SVG =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

export function initOnboardingModal(params: {
  dialog: HTMLDialogElement;
  deck: TourDeckConfig;
  store: OnboardingStore;
  analytics: OnboardingAnalytics;
  appShell?: HTMLElement | null;
}): OnboardingController {
  const { dialog, deck, store, analytics, appShell } = params;
  const totalSlides = deck.slides.length;

  let mounted = false;
  let isClosing = false;
  let isReplayMode = false;
  let currentIndex = 0;
  let activeSlideCtrl: SlideAnimationController | null = null;
  let transitionTimer: number | null = null;
  let closeTimer: number | null = null;
  let savedScrollY = 0;
  let lastTrigger: HTMLElement | null = null;
  let privacyOpen = false;
  let finishLock = false;

  // DOM refs initialized lazily on first open
  let panelEl!: HTMLElement;
  let stepLabelEl!: HTMLElement;
  let skipBtn!: HTMLButtonElement;
  let slideViewportEl!: HTMLElement;
  let stageSlotEl!: HTMLElement;
  let replayBtn!: HTMLButtonElement;
  let textSlotEl!: HTMLElement;
  let titleEl!: HTMLHeadingElement;
  let descEl!: HTMLParagraphElement;
  let authorEl!: HTMLParagraphElement;
  let backBtn!: HTMLButtonElement;
  let dotsEl!: HTMLElement;
  let primaryBtn!: HTMLButtonElement;
  let privacyToggleBtn!: HTMLButtonElement;
  let privacySheetEl!: HTMLElement;
  let privacyCloseBtn!: HTMLButtonElement;
  let optOutCheckbox!: HTMLInputElement;
  let optOutStatusEl!: HTMLElement;

  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mountDomIfNeeded() {
    if (mounted) return;
    mounted = true;

    dialog.setAttribute('aria-label', deck.ariaLabel);
    dialog.setAttribute('aria-modal', 'true');

    dialog.innerHTML = `
      <div class="onb-panel" role="document">
        <div class="onb-top">
          <span class="onb-step-label" id="onb-step-label" aria-live="polite">1 из ${totalSlides}</span>
          <div class="onb-top__actions">
            <button type="button" class="onb-skip-btn" id="onb-skip-btn">Пропустить</button>
          </div>
        </div>

        <div class="onb-body" id="onb-slide-viewport">
          <div class="onb-stage-frame">
            <div class="onb-stage-slot" id="onb-stage-slot"></div>
            <button
              type="button"
              class="onb-replay-btn"
              id="onb-replay-btn"
              aria-label="Повторить демонстрацию"
              title="Повторить демонстрацию"
              hidden
            >
              ${REPLAY_SVG}
              <span>Повторить</span>
            </button>
          </div>

          <div class="onb-copy" id="onb-copy-slot">
            <h2 class="onb-title" id="onb-title"></h2>
            <p class="onb-desc" id="onb-desc"></p>
            <p class="onb-author" id="onb-author" hidden></p>
          </div>
        </div>

        <div class="onb-footer">
          <div class="onb-nav-row">
            <div class="onb-nav-side onb-nav-side--left">
              <button type="button" class="onb-btn-ghost" id="onb-back-btn">
                ${CHEV_LEFT_SVG}
                <span>Назад</span>
              </button>
            </div>

            <div class="onb-dots" id="onb-dots" role="tablist" aria-label="Слайды знакомства">
              ${deck.slides
                .map(
                  (s, i) => `
                <button
                  type="button"
                  class="onb-dot"
                  role="tab"
                  aria-label="Слайд ${i + 1}: ${s.title}"
                  aria-selected="${i === 0 ? 'true' : 'false'}"
                  data-slide-idx="${i}"
                ></button>
              `
                )
                .join('')}
            </div>

            <div class="onb-nav-side onb-nav-side--right">
              <button type="button" class="onb-btn-primary" id="onb-primary-btn">
                <span class="onb-btn-primary__label">Познакомиться</span>
                <span class="onb-btn-primary__arrow">${CHEV_RIGHT_SVG}</span>
              </button>
            </div>
          </div>

          <div class="onb-meta-row">
            <button
              type="button"
              class="onb-privacy-trigger"
              id="onb-privacy-trigger"
              aria-expanded="false"
              aria-controls="onb-privacy-sheet"
            >
              ${INFO_SVG}
              <span>О статистике</span>
            </button>
          </div>
        </div>

        <div
          class="onb-privacy-sheet"
          id="onb-privacy-sheet"
          role="region"
          aria-label="Информация о статистике"
          hidden
        >
          <div class="onb-privacy-sheet__head">
            <span class="onb-privacy-sheet__title">О статистике</span>
            <button
              type="button"
              class="onb-privacy-sheet__close"
              id="onb-privacy-close"
              aria-label="Закрыть пояснение"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </div>
          <p class="onb-privacy-sheet__text">
            При первом завершении или пропуске знакомства в Yandex Cloud отправляются случайные ID профиля и события, результат, версия и время. В таблице сохраняются хеш ID профиля, первый результат и дата получения. Технические данные запроса обрабатываются инфраструктурой при доставке, но IP-адрес для подсчёта не используется.
          </p>
          <label class="onb-privacy-optout">
            <input type="checkbox" id="onb-optout-checkbox" />
            <span class="onb-privacy-optout__box" aria-hidden="true"></span>
            <span class="onb-privacy-optout__label">Отказаться от участия в статистике</span>
          </label>
          <p class="onb-privacy-sheet__status" id="onb-optout-status" aria-live="polite"></p>
        </div>
      </div>
    `;

    panelEl = dialog.querySelector<HTMLElement>('.onb-panel')!;
    stepLabelEl = dialog.querySelector<HTMLElement>('#onb-step-label')!;
    skipBtn = dialog.querySelector<HTMLButtonElement>('#onb-skip-btn')!;
    slideViewportEl = dialog.querySelector<HTMLElement>('#onb-slide-viewport')!;
    stageSlotEl = dialog.querySelector<HTMLElement>('#onb-stage-slot')!;
    replayBtn = dialog.querySelector<HTMLButtonElement>('#onb-replay-btn')!;
    textSlotEl = dialog.querySelector<HTMLElement>('#onb-copy-slot')!;
    titleEl = dialog.querySelector<HTMLHeadingElement>('#onb-title')!;
    descEl = dialog.querySelector<HTMLParagraphElement>('#onb-desc')!;
    authorEl = dialog.querySelector<HTMLParagraphElement>('#onb-author')!;
    backBtn = dialog.querySelector<HTMLButtonElement>('#onb-back-btn')!;
    dotsEl = dialog.querySelector<HTMLElement>('#onb-dots')!;
    primaryBtn = dialog.querySelector<HTMLButtonElement>('#onb-primary-btn')!;
    privacyToggleBtn = dialog.querySelector<HTMLButtonElement>('#onb-privacy-trigger')!;
    privacySheetEl = dialog.querySelector<HTMLElement>('#onb-privacy-sheet')!;
    privacyCloseBtn = dialog.querySelector<HTMLButtonElement>('#onb-privacy-close')!;
    optOutCheckbox = dialog.querySelector<HTMLInputElement>('#onb-optout-checkbox')!;
    optOutStatusEl = dialog.querySelector<HTMLElement>('#onb-optout-status')!;

    dialog.setAttribute('aria-labelledby', 'onb-title');

    bindModalEvents();
  }

  function updatePrivacyUi() {
    if (!mounted) return;
    const optedOut = analytics.isOptedOut();
    optOutCheckbox.checked = optedOut;
    optOutStatusEl.textContent = optedOut
      ? 'Участие в статистике отключено в этом браузере. Все материалы доступны без ограничений.'
      : 'Отказаться можно до завершения знакомства — выбор сохраняется для всех вкладок.';
  }

  function setPrivacySheetOpen(open: boolean) {
    privacyOpen = open;
    privacySheetEl.hidden = !open;
    privacyToggleBtn.setAttribute('aria-expanded', String(open));
    panelEl.classList.toggle('is-privacy-open', open);
    if (open) {
      updatePrivacyUi();
      privacyCloseBtn.focus({ preventScroll: true });
    } else {
      privacyToggleBtn.focus({ preventScroll: true });
    }
  }

  function destroyActiveSlide() {
    if (activeSlideCtrl) {
      activeSlideCtrl.destroy();
      activeSlideCtrl = null;
    }
  }

  function renderSlide(index: number, direction: 'forward' | 'backward' | 'none') {
    const clamped = Math.max(0, Math.min(totalSlides - 1, index));
    currentIndex = clamped;
    const slide = deck.slides[clamped];

    // Save in-progress slide for initial run (never overwrites completed/skipped or replay)
    store.recordSlideProgress(clamped, isReplayMode);

    if (transitionTimer !== null) {
      window.clearTimeout(transitionTimer);
      transitionTimer = null;
    }

    destroyActiveSlide();
    replayBtn.hidden = true;

    // Update stable chrome controls
    stepLabelEl.textContent = `${clamped + 1} из ${totalSlides}`;
    skipBtn.hidden = !slide.showSkip;
    backBtn.classList.toggle('is-invisible', clamped === 0);
    backBtn.tabIndex = clamped === 0 ? -1 : 0;
    backBtn.setAttribute('aria-hidden', String(clamped === 0));

    const primaryLabel = primaryBtn.querySelector<HTMLElement>('.onb-btn-primary__label')!;
    const primaryArrow = primaryBtn.querySelector<HTMLElement>('.onb-btn-primary__arrow')!;
    primaryLabel.textContent = slide.primaryCta;
    primaryArrow.hidden = clamped === totalSlides - 1;

    dotsEl.querySelectorAll<HTMLButtonElement>('.onb-dot').forEach((dot, i) => {
      const active = i === clamped;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-selected', String(active));
    });

    // Update slide copy
    titleEl.textContent = slide.title;
    descEl.textContent = slide.description;
    if (slide.authorSign) {
      authorEl.textContent = slide.authorSign;
      authorEl.hidden = false;
    } else {
      authorEl.textContent = '';
      authorEl.hidden = true;
    }

    // Mount live interactive visual stage
    stageSlotEl.innerHTML = '';
    const ctrl = slide.mountStage({
      stageEl: stageSlotEl,
      reducedMotion: prefersReducedMotion(),
      onReplayVisibilityChange: (visible) => {
        if (slide.supportsReplay) {
          replayBtn.hidden = !visible;
        } else {
          replayBtn.hidden = true;
        }
      }
    });
    activeSlideCtrl = ctrl;

    // Directional transition (cancelled cleanly on rapid switching)
    slideViewportEl.classList.remove(
      'is-enter-forward',
      'is-enter-backward',
      'is-enter-fade'
    );
    textSlotEl.classList.remove('is-enter-forward', 'is-enter-backward');

    if (!prefersReducedMotion() && direction !== 'none') {
      void slideViewportEl.offsetWidth;
      const cls = direction === 'forward' ? 'is-enter-forward' : 'is-enter-backward';
      slideViewportEl.classList.add(cls);
      textSlotEl.classList.add(cls);
      transitionTimer = window.setTimeout(() => {
        slideViewportEl.classList.remove(cls);
        textSlotEl.classList.remove(cls);
        transitionTimer = null;
      }, 310);
    }

    ctrl.start();
  }

  function goToSlide(targetIdx: number) {
    if (isClosing) return;
    if (privacyOpen) setPrivacySheetOpen(false);
    const clamped = Math.max(0, Math.min(totalSlides - 1, targetIdx));
    if (clamped === currentIndex) return;
    const dir = clamped > currentIndex ? 'forward' : 'backward';
    renderSlide(clamped, dir);
  }

  function finishAndClose(method: OnboardingCompletionMethod) {
    if (finishLock || isClosing || !dialog.open) return;
    finishLock = true;

    const { wasFirstCompletion } = store.finish(method, isReplayMode);
    if (wasFirstCompletion) {
      const eventName =
        method === 'completed' ? 'onboarding_completed' : 'onboarding_skipped';
      // Fire-and-forget: analytics must NEVER block or delay closing the modal
      void analytics.trackFirstInteraction(eventName, deck.version).catch(() => {});
    }

    closeModalSmoothly();
  }

  function closeModalSmoothly() {
    if (isClosing || !dialog.open) return;
    isClosing = true;
    destroyActiveSlide();
    if (privacyOpen) {
      privacyOpen = false;
      privacySheetEl.hidden = true;
      panelEl.classList.remove('is-privacy-open');
    }

    const finalizeClose = () => {
      if (closeTimer !== null) {
        window.clearTimeout(closeTimer);
        closeTimer = null;
      }
      dialog.classList.remove('is-closing', 'is-open');
      if (dialog.open) dialog.close();
      document.documentElement.classList.remove('is-onboarding-open');
      if (appShell) appShell.inert = false;
      window.scrollTo({ top: savedScrollY, behavior: 'auto' });
      if (lastTrigger && document.contains(lastTrigger)) {
        lastTrigger.focus({ preventScroll: true });
      }
      isClosing = false;
      finishLock = false;
    };

    if (prefersReducedMotion()) {
      finalizeClose();
      return;
    }

    dialog.classList.add('is-closing');
    closeTimer = window.setTimeout(finalizeClose, 230);
  }

  function bindModalEvents() {
    skipBtn.addEventListener('click', () => finishAndClose('skipped'));

    backBtn.addEventListener('click', () => {
      if (currentIndex > 0) goToSlide(currentIndex - 1);
    });

    primaryBtn.addEventListener('click', () => {
      if (currentIndex < totalSlides - 1) {
        goToSlide(currentIndex + 1);
      } else {
        finishAndClose('completed');
      }
    });

    replayBtn.addEventListener('click', () => {
      activeSlideCtrl?.replay();
    });

    dotsEl.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('.onb-dot');
      if (!btn) return;
      const idx = Number(btn.dataset.slideIdx);
      if (Number.isFinite(idx)) goToSlide(idx);
    });

    privacyToggleBtn.addEventListener('click', () => {
      setPrivacySheetOpen(!privacyOpen);
    });

    privacyCloseBtn.addEventListener('click', () => {
      setPrivacySheetOpen(false);
    });

    optOutCheckbox.addEventListener('change', () => {
      analytics.setOptOut(optOutCheckbox.checked);
      updatePrivacyUi();
    });

    // Requirement #8: Do NOT close on accidental click on the dimmed backdrop!
    dialog.addEventListener('click', (ev) => {
      if (ev.target === dialog) {
        ev.preventDefault();
        // Subtle tactile nudge so user understands backdrop is non-dismissive
        if (!prefersReducedMotion()) {
          panelEl.classList.remove('is-nudge');
          void panelEl.offsetWidth;
          panelEl.classList.add('is-nudge');
        }
      }
    });

    // Intercept native Escape key on <dialog>
    dialog.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      if (privacyOpen) {
        setPrivacySheetOpen(false);
        return;
      }
      finishAndClose('skipped');
    });

    // Keyboard navigation (ArrowLeft / ArrowRight / Enter)
    dialog.addEventListener('keydown', (ev) => {
      if (!dialog.open || isClosing) return;

      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (privacyOpen) setPrivacySheetOpen(false);
        else finishAndClose('skipped');
        return;
      }

      if (privacyOpen) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const insideToolTabs = Boolean(activeEl?.closest('.onb-tools__tabs'));

      if (ev.key === 'ArrowRight' && !insideToolTabs) {
        ev.preventDefault();
        if (currentIndex < totalSlides - 1) goToSlide(currentIndex + 1);
      } else if (ev.key === 'ArrowLeft' && !insideToolTabs) {
        ev.preventDefault();
        if (currentIndex > 0) goToSlide(currentIndex - 1);
      } else if (ev.key === 'Enter') {
        const tag = activeEl?.tagName;
        // Let focused buttons/inputs handle Enter natively; otherwise advance with Enter
        if (tag !== 'BUTTON' && tag !== 'A' && tag !== 'INPUT') {
          ev.preventDefault();
          if (currentIndex < totalSlides - 1) goToSlide(currentIndex + 1);
          else finishAndClose('completed');
        }
      }
    });

    // Touch swipe left/right on mobile devices
    let touchStartX = 0;
    let touchStartY = 0;
    let trackingSwipe = false;

    panelEl.addEventListener(
      'touchstart',
      (ev) => {
        if (privacyOpen || ev.touches.length !== 1) return;
        touchStartX = ev.touches[0].clientX;
        touchStartY = ev.touches[0].clientY;
        trackingSwipe = true;
      },
      { passive: true }
    );

    panelEl.addEventListener(
      'touchend',
      (ev) => {
        if (!trackingSwipe || ev.changedTouches.length !== 1) return;
        trackingSwipe = false;
        const dx = ev.changedTouches[0].clientX - touchStartX;
        const dy = ev.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
        if (dx < 0 && currentIndex < totalSlides - 1) {
          goToSlide(currentIndex + 1);
        } else if (dx > 0 && currentIndex > 0) {
          goToSlide(currentIndex - 1);
        }
      },
      { passive: true }
    );
  }

  // Pause active slide animations when browser tab becomes hidden
  const onVisibilityChange = () => {
    if (!dialog.open) return;
    if (document.hidden) activeSlideCtrl?.pause();
    else activeSlideCtrl?.resume();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Multi-tab sync: close initial onboarding if finished in another tab, and sync opt-out UI
  const onStorageSync = (ev: StorageEvent) => {
    if (ev.key === ANALYTICS_STORAGE_KEY) {
      updatePrivacyUi();
      return;
    }
    if (ev.key !== ONBOARDING_STORAGE_KEY || !dialog.open || isReplayMode) return;
    const latest = store.load();
    if (latest.status === 'completed' || latest.status === 'skipped') {
      closeModalSmoothly();
    }
  };
  window.addEventListener('storage', onStorageSync);

  function open(options?: { replay?: boolean; trigger?: HTMLElement | null }) {
    if (dialog.open) return;
    mountDomIfNeeded();

    isReplayMode = Boolean(options?.replay);
    lastTrigger = options?.trigger ?? (document.activeElement as HTMLElement | null);
    savedScrollY = window.scrollY;
    isClosing = false;
    finishLock = false;
    privacyOpen = false;
    privacySheetEl.hidden = true;
    panelEl.classList.remove('is-privacy-open', 'is-nudge');
    updatePrivacyUi();

    const startSlide = isReplayMode ? 0 : store.getResumeSlideIndex();

    document.documentElement.classList.add('is-onboarding-open');
    if (appShell) appShell.inert = true;
    dialog.classList.remove('is-closing');
    dialog.showModal();

    // Ensure crisp entrance animation
    if (prefersReducedMotion()) {
      dialog.classList.add('is-open');
    } else {
      requestAnimationFrame(() => {
        dialog.classList.add('is-open');
      });
    }

    renderSlide(startSlide, 'none');
    primaryBtn.focus({ preventScroll: true });
  }

  function maybeAutoOpen(): boolean {
    if (!store.shouldAutoOpen()) return false;
    open({ replay: false });
    return true;
  }

  return {
    open,
    maybeAutoOpen,
    close: closeModalSmoothly,
    isOpen: () => dialog.open,
    destroy: () => {
      destroyActiveSlide();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('storage', onStorageSync);
      if (transitionTimer !== null) window.clearTimeout(transitionTimer);
      if (closeTimer !== null) window.clearTimeout(closeTimer);
    }
  };
}
