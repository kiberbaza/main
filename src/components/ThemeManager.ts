const THEME_STORAGE_KEY = 'kiberbaza-theme';

export type ThemeMode = 'dark' | 'light';

export function getTheme(): ThemeMode {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/**
 * Synchronizes single-<img> theme-aware logos (header + tool cards) so inactive-theme
 * PNGs are never downloaded on initial page load.
 */
export function syncThemeImages(theme: ThemeMode) {
  const attr = theme === 'light' ? 'themeSrcLight' : 'themeSrcDark';
  document.querySelectorAll<HTMLImageElement>('img[data-theme-src-dark][data-theme-src-light]').forEach((img) => {
    const nextSrc = img.dataset[attr];
    if (nextSrc && img.getAttribute('src') !== nextSrc) {
      img.src = nextSrc;
    }
  });
}

let alternatePreloadedFor: ThemeMode | null = null;

function preloadAlternateThemeLogos(currentTheme: ThemeMode) {
  const target: ThemeMode = currentTheme === 'dark' ? 'light' : 'dark';
  if (alternatePreloadedFor === target) return;
  alternatePreloadedFor = target;
  const attr = target === 'light' ? 'themeSrcLight' : 'themeSrcDark';
  document.querySelectorAll<HTMLImageElement>('img[data-theme-src-dark][data-theme-src-light]').forEach((img) => {
    const src = img.dataset[attr];
    if (src) {
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = src;
    }
  });
}

export function applyTheme(theme: ThemeMode, toggleBtn: HTMLButtonElement | null) {
  document.documentElement.setAttribute('data-theme', theme);
  syncThemeImages(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  if (toggleBtn) {
    const label =
      theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('title', label);
  }
}

export function initThemeManager(toggleBtn: HTMLButtonElement | null, kbdBadge: HTMLElement | null) {
  const current = getTheme();
  applyTheme(current, toggleBtn);

  if (toggleBtn) {
    const warmAlternate = () => preloadAlternateThemeLogos(getTheme());
    toggleBtn.addEventListener('pointerenter', warmAlternate, { passive: true });
    toggleBtn.addEventListener('focus', warmAlternate, { passive: true });
    toggleBtn.addEventListener('click', () => {
      const next: ThemeMode = getTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next, toggleBtn);
    });
  }

  if (kbdBadge) {
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    kbdBadge.textContent = isMac ? '⌘ K' : 'Ctrl K';
  }
}
