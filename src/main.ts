import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/prose.css';
import './styles/checklists.css';

import type { DocPayload, Manifest } from './types';
import { initReactiveMatrix } from './components/ReactiveMatrix';
import { initThemeManager } from './components/ThemeManager';
import { initBackToTop } from './components/BackToTop';
import { initSidebar, type SidebarController } from './components/SidebarTree';
import { initSearchDialog, recordRecentVisit, type SearchController } from './components/SearchDialog';
import { OnboardingStore } from './onboarding/storage';
import {
  OnboardingAnalytics,
  resolveProductionAnalyticsEndpoint
} from './onboarding/analytics';
import type { OnboardingController } from './onboarding/OnboardingModal';
import { assetUrl } from './utils/assetUrl';
import {
  clearTocRail,
  renderArticleView,
  renderDashboard,
  renderGroupView,
  renderNotFound,
  type FeedbackContext
} from './components/ArticleView';

interface ParsedRoute {
  kind: 'home' | 'doc' | 'group';
  slug: string;
  sectionId: string | null;
  feedbackContext: FeedbackContext | null;
  baseHash: string;
}

function parseHash(rawHash: string): ParsedRoute {
  const hash = rawHash || '#/';
  const clean = hash.replace(/^#/, '');
  const [pathPart, queryPart] = clean.split('?');
  const params = new URLSearchParams(queryPart || '');
  const sectionId = params.get('s');

  const titleParam = params.get('title');
  const urlParam = params.get('url');
  const feedbackContext: FeedbackContext | null =
    titleParam && urlParam ? { articleTitle: titleParam, articleUrl: urlParam } : null;

  const trimmed = pathPart.replace(/^\/+|\/+$/g, '');
  if (!trimmed) {
    return { kind: 'home', slug: '', sectionId: null, feedbackContext: null, baseHash: '#/' };
  }

  const [prefix, ...rest] = trimmed.split('/');
  const slug = decodeURIComponent(rest.join('/'));

  if (prefix === 'doc' && slug) {
    return { kind: 'doc', slug, sectionId, feedbackContext, baseHash: `#/doc/${slug}` };
  }
  if (prefix === 'group' && slug) {
    return { kind: 'group', slug, sectionId: null, feedbackContext: null, baseHash: `#/group/${slug}` };
  }
  return { kind: 'home', slug: '', sectionId: null, feedbackContext: null, baseHash: '#/' };
}

async function bootstrap() {
  const canvas = document.getElementById('reactive-matrix') as HTMLCanvasElement | null;
  const matrix = canvas ? initReactiveMatrix(canvas) : null;

  initThemeManager(
    document.getElementById('theme-toggle-btn') as HTMLButtonElement | null,
    document.getElementById('search-kbd')
  );

  const backToTop = initBackToTop(
    document.getElementById('back-to-top') as HTMLButtonElement | null,
    document.getElementById('back-to-top-progress') as SVGCircleElement | null
  );

  // Lazy-load Footer Easter Egg chunk only if user clicks the footer signature
  const easterBtn = document.getElementById('footer-easter-egg') as HTMLButtonElement | null;
  if (easterBtn) {
    let easterInitPromise: Promise<void> | null = null;
    easterBtn.addEventListener(
      'click',
      () => {
        if (easterInitPromise) return;
        easterInitPromise = import('./components/FooterEasterEgg').then(({ initFooterEasterEgg }) => {
          initFooterEasterEgg(easterBtn);
          easterBtn.click();
        });
      },
      { once: true }
    );
  }

  const headerSearchBtn = document.getElementById('header-search-btn') as HTMLButtonElement;
  const pageRoot = document.getElementById('page-root')!;
  const tocRail = document.getElementById('toc-rail')!;
  const tocNav = document.getElementById('toc-nav')!;
  const workspaceLayout = document.getElementById('workspace-layout')!;
  const contentColumns = document.getElementById('content-columns')!;
  const appShell = document.getElementById('app-shell')!;

  // Smart header search visibility (hidden on Home while Hero Search is visible)
  let heroSearchCleanup: (() => void) | null = null;

  function setHeaderSearchHidden(hidden: boolean) {
    headerSearchBtn.classList.toggle('is-header-search-hidden', hidden);
    headerSearchBtn.tabIndex = hidden ? -1 : 0;
    headerSearchBtn.setAttribute('aria-hidden', String(hidden));
  }

  function disconnectHeroSearchObserver() {
    if (heroSearchCleanup) {
      heroSearchCleanup();
      heroSearchCleanup = null;
    }
    setHeaderSearchHidden(false);
  }

  function observeHeroSearch() {
    disconnectHeroSearchObserver();
    const heroSearchEl = document.getElementById('dash-search-trigger');
    if (!heroSearchEl) return;

    let ticking = false;
    const syncNow = () => {
      ticking = false;
      const rect = heroSearchEl.getBoundingClientRect();
      const visible = rect.bottom > 64 && rect.top < window.innerHeight;
      setHeaderSearchHidden(visible);
    };

    const onScrollOrResize = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(syncNow);
      }
    };

    syncNow();
    requestAnimationFrame(syncNow);

    const io = new IntersectionObserver(
      () => syncNow(),
      {
        rootMargin: '-60px 0px 0px 0px',
        threshold: [0, 0.05, 0.5]
      }
    );
    io.observe(heroSearchEl);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    heroSearchCleanup = () => {
      io.disconnect();
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }

  // Native <dialog> lightbox setup with focus & scroll restore on close
  const lightboxDialog = document.getElementById('lightbox-dialog') as HTMLDialogElement;
  const lightboxImg = document.getElementById('lightbox-img') as HTMLImageElement;
  const lightboxCaption = document.getElementById('lightbox-caption')!;
  const lightboxCloseBtn = document.getElementById('lightbox-close-btn') as HTMLButtonElement;
  let lastLightboxTrigger: HTMLElement | null = null;
  let savedScrollY = 0;

  function openLightbox(src: string, alt: string, trigger: HTMLElement) {
    if (!src) return;
    lastLightboxTrigger = trigger;
    savedScrollY = window.scrollY;
    lightboxImg.src = src;
    lightboxImg.alt = alt;
    lightboxCaption.textContent = alt || 'Иллюстрация';
    if (!lightboxDialog.open) lightboxDialog.showModal();
  }

  lightboxCloseBtn.addEventListener('click', () => lightboxDialog.close());
  lightboxDialog.addEventListener('click', (e) => {
    if (e.target === lightboxDialog) lightboxDialog.close();
  });
  lightboxDialog.addEventListener('close', () => {
    window.scrollTo({ top: savedScrollY, behavior: 'auto' });
    if (lastLightboxTrigger && document.contains(lastLightboxTrigger)) {
      lastLightboxTrigger.focus({ preventScroll: true });
    }
  });

  // Load manifest (matches <link rel="preload" as="fetch" crossorigin="anonymous"> cleanly)
  let manifest: Manifest;
  try {
    const res = await fetch(assetUrl('data/manifest.json'), {
      mode: 'cors',
      credentials: 'same-origin'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    manifest = (await res.json()) as Manifest;
  } catch (err) {
    pageRoot.innerHTML = `
      <div class="empty-view" role="alert">
        <h1>Не удалось загрузить базу знаний</h1>
        <p>Ошибка загрузки манифеста данных (${String(err)}). Проверьте доступность файлов и обновите страницу.</p>
        <button type="button" class="btn-chip btn-chip--primary" onclick="location.reload()">Обновить страницу</button>
      </div>
    `;
    return;
  }

  const onboardingStore = new OnboardingStore({ totalSlides: 5 });
  const analyticsEndpoint = resolveProductionAnalyticsEndpoint(
    import.meta.env.VITE_ANALYTICS_ENDPOINT,
    window.location,
    import.meta.env.PROD
  );
  const onboardingAnalytics = new OnboardingAnalytics({
    config: {
      enabled: true,
      endpoint: analyticsEndpoint
    }
  });

  // Background retry of an unconfirmed event ONLY on the live production origin/path
  if (onboardingAnalytics.isRemoteActive()) {
    void onboardingAnalytics.retryPendingIfNeeded().catch(() => {});
    window.addEventListener('online', () => {
      void onboardingAnalytics.retryPendingIfNeeded().catch(() => {});
    });
  }

  const onboardingDialog = document.getElementById('onboarding-dialog') as HTMLDialogElement | null;
  let onboardingCtrl: OnboardingController | null = null;
  let onboardingLoadPromise: Promise<OnboardingController | null> | null = null;

  async function ensureOnboardingLoaded(): Promise<OnboardingController | null> {
    if (onboardingCtrl) return onboardingCtrl;
    if (!onboardingDialog) return null;
    if (!onboardingLoadPromise) {
      onboardingLoadPromise = import('./onboarding/lazyOnboarding').then(
        ({ mountOnboardingExperience }) => {
          onboardingCtrl = mountOnboardingExperience({
            dialog: onboardingDialog,
            store: onboardingStore,
            analytics: onboardingAnalytics,
            appShell
          });
          return onboardingCtrl;
        }
      );
    }
    return onboardingLoadPromise;
  }

  // Convenient dev/QA helper for inspecting or resetting onboarding state
  (window as unknown as Record<string, unknown>).__kiberbazaOnboarding = {
    reset: () => {
      onboardingStore.reset();
      onboardingAnalytics.reset();
    },
    resetTourOnly: () => onboardingStore.reset(),
    openReplay: () => {
      void ensureOnboardingLoaded().then((ctrl) => ctrl?.open({ replay: true }));
    },
    getState: () => onboardingStore.load(),
    getAnalyticsState: () => onboardingAnalytics.loadState()
  };

  const sidebar: SidebarController = initSidebar({
    tree: manifest.tree,
    desktopContainer: document.getElementById('sidebar-tree')!,
    desktopScrollContainer: document.getElementById('sidebar-scroll')!,
    mobileContainer: document.getElementById('mobile-sidebar-tree')!,
    mobileDialog: document.getElementById('mobile-nav-dialog') as HTMLDialogElement,
    mobileOpenBtn: document.getElementById('mobile-menu-btn') as HTMLButtonElement,
    mobileCloseBtn: document.getElementById('mobile-menu-close') as HTMLButtonElement,
    collapseBtn: document.getElementById('sidebar-collapse-btn') as HTMLButtonElement,
    collapseAllBtns: [
      document.getElementById('sidebar-collapse-all') as HTMLButtonElement | null,
      document.getElementById('mobile-collapse-all') as HTMLButtonElement | null
    ],
    workspaceLayout,
    appShell,
    onOpenOnboarding: (trigger) => {
      void ensureOnboardingLoaded().then((ctrl) => ctrl?.open({ replay: true, trigger }));
    }
  });

  const search: SearchController = initSearchDialog({
    dialog: document.getElementById('search-dialog') as HTMLDialogElement,
    input: document.getElementById('search-input') as HTMLInputElement,
    resultsEl: document.getElementById('search-results')!,
    clearBtn: document.getElementById('search-clear-btn') as HTMLButtonElement,
    closeBtn: document.getElementById('search-close-btn') as HTMLButtonElement,
    openTriggers: [headerSearchBtn],
    manifest,
    onNavigate: (route) => {
      window.location.hash = route;
    }
  });

  // Bounded LRU cache (max 30 articles) to keep RAM predictable during long sessions
  const MAX_DOC_CACHE = 30;
  const docCache = new Map<string, DocPayload>();
  function cacheDoc(slug: string, payload: DocPayload) {
    if (docCache.has(slug)) docCache.delete(slug);
    docCache.set(slug, payload);
    if (docCache.size > MAX_DOC_CACHE) {
      const oldestKey = docCache.keys().next().value;
      if (oldestKey !== undefined) docCache.delete(oldestKey);
    }
  }
  const pending = new Map<string, Promise<DocPayload>>();
  function loadDoc(slug: string): Promise<DocPayload> {
    const cached = docCache.get(slug);
    if (cached) return Promise.resolve(cached);
    const loading = pending.get(slug);
    if (loading) return loading;
    const request = fetch(assetUrl(`data/docs/${encodeURIComponent(slug)}.json`))
      .then(async res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const doc = (await res.json()) as DocPayload;
        cacheDoc(slug, doc);
        return doc;
      })
      .finally(() => pending.delete(slug));
    pending.set(slug, request);
    return request;
  }

  let renderSeq = 0;
  let isFirstRender = true;

  async function renderRoute() {
    const seq = ++renderSeq;
    const initialLoad = isFirstRender;
    isFirstRender = false;
    const parsed = parseHash(window.location.hash);

    if (parsed.kind === 'home' || (parsed.kind === 'doc' && parsed.slug === manifest.homeSlug)) {
      clearTocRail(tocRail, tocNav, contentColumns);
      renderDashboard(
        pageRoot,
        manifest,
        (trigger) => search.open(trigger),
        () => search.preload()
      );
      sidebar.setActiveRoute('#/', initialLoad);
      matrix?.setEnabled(true);
      document.title = 'KiberБАЗА — База знаний тьюторов KIBERone';
      window.scrollTo({ top: 0, behavior: 'auto' });
      observeHeroSearch();
      backToTop?.refresh();
      return;
    }

    // Non-home routes: calm solid background (matrix off) and permanent header search
    matrix?.setEnabled(false);
    disconnectHeroSearchObserver();

    if (parsed.kind === 'group') {
      clearTocRail(tocRail, tocNav, contentColumns);
      const group = manifest.groups[parsed.slug];
      if (!group) {
        renderNotFound(pageRoot, parsed.slug);
        document.title = 'Раздел не найден — KiberБАЗА';
      } else {
        renderGroupView(pageRoot, group, loadDoc);
        sidebar.setActiveRoute(parsed.baseHash, initialLoad);
        recordRecentVisit(parsed.baseHash, group.title, group.slug);
        document.title = `${group.title} — KiberБАЗА`;
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      backToTop?.refresh();
      return;
    }

    let doc = docCache.get(parsed.slug);
    if (!doc) {
      pageRoot.innerHTML = `<div class="loading-state" aria-live="polite">Загрузка статьи…</div>`;
      try {
        doc = await loadDoc(parsed.slug);
      } catch {
        if (seq !== renderSeq) return;
        clearTocRail(tocRail, tocNav, contentColumns);
        renderNotFound(pageRoot, parsed.slug);
        sidebar.setActiveRoute('', initialLoad);
        document.title = 'Статья не найдена — KiberБАЗА';
        backToTop?.refresh();
        return;
      }
    }

    if (seq !== renderSeq) return;

    renderArticleView({
      container: pageRoot,
      doc,
      tocRail,
      tocNav,
      contentColumns,
      feedbackContext: parsed.feedbackContext,
      onOpenLightbox: openLightbox
    });
    sidebar.setActiveRoute(parsed.baseHash, initialLoad);
    const iconSlug = doc.breadcrumbs[1]?.slug || doc.breadcrumbs[0]?.slug || doc.slug;
    recordRecentVisit(parsed.baseHash, doc.title, iconSlug);
    document.title = `${doc.title} — KiberБАЗА`;

    if (parsed.sectionId) {
      // Older column heading links used an extra -2 suffix.
      const target = document.getElementById(parsed.sectionId) ??
        (parsed.sectionId.endsWith('-2')
          ? pageRoot.querySelector<HTMLElement>('.doc-column .doc-heading#' + CSS.escape(parsed.sectionId.slice(0, -2)))
          : null);
      if (target) {
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        target.classList.remove('is-target-highlight');
        void target.offsetWidth;
        target.classList.add('is-target-highlight');
        window.setTimeout(() => target.classList.remove('is-target-highlight'), 1900);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    backToTop?.refresh();
  }

  window.addEventListener('hashchange', () => {
    renderRoute();
  });

  await renderRoute();

  // Auto-open interactive onboarding on first visit AFTER initial route/anchor renders
  // Returning users skip downloading the onboarding chunk completely!
  if (onboardingStore.shouldAutoOpen()) {
    void ensureOnboardingLoaded().then((ctrl) => ctrl?.maybeAutoOpen());
  }
}

bootstrap();
