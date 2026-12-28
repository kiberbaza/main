/**
 * Resolves static assets placed in public/ cleanly across both
 * Vite dev (base '/') and GitHub Pages production (base '/main/').
 */
export function assetUrl(relativePath: string): string {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\.?\//, '')}`;
}
