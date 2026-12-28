const THEME_STORAGE_KEY = 'kiberbaza-theme';

export type ThemeMode = 'dark' | 'light';

export function getTheme(): ThemeMode {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

export function applyTheme(theme: ThemeMode, toggleBtn: HTMLButtonElement | null) {
  document.documentElement.setAttribute('data-theme', theme);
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

  toggleBtn?.addEventListener('click', () => {
    const next: ThemeMode = getTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, toggleBtn);
  });

  if (kbdBadge) {
    const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    kbdBadge.textContent = isMac ? '⌘ K' : 'Ctrl K';
  }
}
