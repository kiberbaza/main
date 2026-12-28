/**
 * Unified lightweight SVG icon set for KiberBAZA sections, subgroups, and utility pages.
 * Consistent geometry: 24x24 viewBox, 1.75px stroke, rounded caps/joins.
 * Muted semantic palette per branch (controlled via CSS variables in tokens.css).
 */

export type BranchTone =
  | 'branch-1'
  | 'branch-2'
  | 'branch-3'
  | 'branch-4'
  | 'branch-5'
  | 'branch-6'
  | 'branch-7'
  | 'branch-neutral';

interface IconSpec {
  tone: BranchTone;
  paths: string;
}

const ICONS: Record<string, IconSpec> = {
  // === 7 Main Sections ===
  '01-internet-i-dostup-k-servisam': {
    tone: 'branch-1',
    paths: '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 0 0 18M12 3a13 13 0 0 1 0 18"/>'
  },
  '02-ustanovka-programm': {
    tone: 'branch-2',
    paths: '<path d="M12 3v12"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'
  },
  '03-poleznye-programmy': {
    tone: 'branch-3',
    paths: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/><path d="M10 12v2h4v-2"/>'
  },
  '04-nastroyka-i-optimizaciya-pk': {
    tone: 'branch-4',
    paths: '<line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="10" cy="17" r="2.2"/>'
  },
  '05-reshenie-tehnicheskih-problem': {
    tone: 'branch-5',
    paths: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a5.5 5.5 0 0 1-7.5 7.5L6.7 20.3a2.1 2.1 0 0 1-3-3l6.6-6.6a5.5 5.5 0 0 1 7.5-7.5l-3.1 3.1z"/>'
  },
  '06-podgotovka-k-zanyatiyam': {
    tone: 'branch-6',
    paths: '<path d="M2 9.5L12 4l10 5.5L12 15 2 9.5z"/><path d="M6 11.7V17c0 1.5 2.7 3 6 3s6-1.5 6-3v-5.3"/><path d="M21 10v5"/>'
  },
  '07-poleznye-resursy': {
    tone: 'branch-7',
    paths: '<path d="M10 13a5 5 0 0 0 7.1.4l2.4-2.4a5 5 0 0 0-7.1-7.1L11 5.3"/><path d="M14 11a5 5 0 0 0-7.1-.4L4.5 13a5 5 0 0 0 7.1 7.1L13 18.7"/>'
  },

  // === Subgroups: 01. Интернет и доступ к сервисам ===
  zapret: {
    tone: 'branch-1',
    paths: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9.5 12l2 2 3.5-4"/>'
  },
  vpn: {
    tone: 'branch-1',
    paths: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.2"/>'
  },
  dns: {
    tone: 'branch-1',
    paths: '<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><circle cx="7" cy="7" r="0.8"/><circle cx="7" cy="17" r="0.8"/><line x1="11" y1="7" x2="17" y2="7"/><line x1="11" y1="17" x2="17" y2="17"/>'
  },
  'reshenie-problem-s-dostupom': {
    tone: 'branch-1',
    paths: '<path d="M5 12.5a10 10 0 0 1 14 0"/><path d="M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/><path d="M18.5 5.5l-3 3M15.5 5.5l3 3"/>'
  },

  // === Subgroups: 02. Установка программ ===
  programmirovanie: {
    tone: 'branch-2',
    paths: '<polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="13.5" y1="5" x2="10.5" y2="19"/>'
  },
  'razrabotka-igr': {
    tone: 'branch-2',
    paths: '<rect x="3" y="7" width="18" height="10" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="0.9"/><circle cx="17.5" cy="13" r="0.9"/>'
  },
  '3d-modelirovanie': {
    tone: 'branch-2',
    paths: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'
  },
  'grafika-i-dizayn': {
    tone: 'branch-2',
    paths: '<path d="M12 3l7 7-9 9H3v-7l9-9z"/><path d="M15 6l3 3"/>'
  },
  'veb-razrabotka': {
    tone: 'branch-2',
    paths: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><path d="M10 13l-2 2 2 2M14 13l2 2-2 2"/>'
  },
  'dopolnitelnoe-po': {
    tone: 'branch-2',
    paths: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13.5v6M13.5 16.5h6"/>'
  },

  // === Subgroups: 03. Полезные программы ===
  'udalyonnoe-upravlenie': {
    tone: 'branch-3',
    paths: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/><circle cx="12" cy="10" r="2"/>'
  },
  'rabota-s-faylami': {
    tone: 'branch-3',
    paths: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>'
  },
  'skrinshoty-i-zapis-ekrana': {
    tone: 'branch-3',
    paths: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>'
  },
  avtomatizaciya: {
    tone: 'branch-3',
    paths: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>'
  },
  'diagnostika-pk': {
    tone: 'branch-3',
    paths: '<polyline points="3 12 7 12 10 5 14 19 17 12 21 12"/>'
  },
  'udalenie-programm-i-osvobozhdenie-mesta': {
    tone: 'branch-3',
    paths: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>'
  },

  // === Subgroups: 04. Настройка и оптимизация ПК ===
  'nastroyka-windows': {
    tone: 'branch-4',
    paths: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1"/><rect x="13" y="13" width="7.5" height="7.5" rx="1"/>'
  },
  'optimizaciya-proizvoditelnosti': {
    tone: 'branch-4',
    paths: '<path d="M4.5 16.5a9 9 0 1 1 15 0"/><path d="M12 13l4-4"/><circle cx="12" cy="13" r="1.5"/>'
  },
  drayvery: {
    tone: 'branch-4',
    paths: '<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>'
  },
  'nastroyka-seti': {
    tone: 'branch-4',
    paths: '<circle cx="12" cy="5" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M12 7v5M12 12l-5 4M12 12l5 4"/>'
  },
  bezopasnost: {
    tone: 'branch-4',
    paths: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M12 8v4"/><circle cx="12" cy="15.5" r="0.8"/>'
  },

  // === Subgroups: 05. Решение технических проблем ===
  'problemy-s-windows': {
    tone: 'branch-5',
    paths: '<rect x="3" y="4" width="18" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="18" x2="12" y2="21"/><path d="M12 8v3"/><circle cx="12" cy="14" r="0.7"/>'
  },
  'oshibki-ustanovki-programm': {
    tone: 'branch-5',
    paths: '<path d="M10.3 3.9L2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13.5"/><circle cx="12" cy="17" r="0.7"/>'
  },
  'problemy-s-zapuskom-programm': {
    tone: 'branch-5',
    paths: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>'
  },
  'problemy-s-internetom': {
    tone: 'branch-5',
    paths: '<path d="M4 10a11 11 0 0 1 16 0"/><path d="M7.5 14a6.5 6.5 0 0 1 9 0"/><circle cx="12" cy="18.5" r="1"/><line x1="4" y1="4" x2="20" y2="20"/>'
  },
  'zvuk-i-periferiya': {
    tone: 'branch-5',
    paths: '<polygon points="4 9 9 9 14 5 14 19 9 15 4 15 4 9"/><path d="M17.5 8.5a5 5 0 0 1 0 7"/><path d="M20 6a8.5 8.5 0 0 1 0 12"/>'
  },

  // === Subgroups: 06. Подготовка к занятиям ===
  'podgotovka-kompyutera-tyutora': {
    tone: 'branch-6',
    paths: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>'
  },
  'podgotovka-kompyuterov-uchenikov': {
    tone: 'branch-6',
    paths: '<rect x="2.5" y="5" width="9" height="7" rx="1.5"/><rect x="12.5" y="5" width="9" height="7" rx="1.5"/><path d="M5 16h4M15 16h4"/><path d="M7 12v4M17 12v4"/>'
  },
  'podgotovka-k-uchebnym-modulyam': {
    tone: 'branch-6',
    paths: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13A2.5 2.5 0 0 1 6.5 3z"/>'
  },
  'chek-listy': {
    tone: 'branch-6',
    paths: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1.2 1.2L7 5.2M4 12l1.2 1.2L7 11.2M4 18l1.2 1.2L7 17.2"/>'
  },

  // === Subgroups: 07. Полезные ресурсы ===
  'obrazovatelnye-resursy': {
    tone: 'branch-7',
    paths: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2V5z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8V5z"/>'
  },
  'onlayn-instrumenty': {
    tone: 'branch-7',
    paths: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><circle cx="6.5" cy="6.5" r="0.6"/><circle cx="9.5" cy="6.5" r="0.6"/>'
  },
  neyroseti: {
    tone: 'branch-7',
    paths: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/>'
  },
  'oficialnye-sayty-programm': {
    tone: 'branch-7',
    paths: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'
  },

  // === Standalone Utility / Service Guides ===
  'novomu-tyutoru': {
    tone: 'branch-6',
    paths: '<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/>'
  },
  'kiberbaza-otchety': {
    tone: 'branch-neutral',
    paths: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><polyline points="14 3 14 8 19 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/>'
  },
  'kiberbaza-doktor': {
    tone: 'branch-neutral',
    paths: '<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/>'
  },
  'kiberbaza-arena': {
    tone: 'branch-neutral',
    paths: '<path d="M6 9H4a2 2 0 0 1 0-4h2"/><path d="M18 9h2a2 2 0 0 0 0-4h-2"/><path d="M6 4h12v6a6 6 0 0 1-12 0V4z"/><path d="M12 16v4M8 20h8"/>'
  },
  'zhurnal-obnovleniy': {
    tone: 'branch-neutral',
    paths: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>'
  },
  'obratnaya-svyaz': {
    tone: 'branch-neutral',
    paths: '<path d="M21 12a8 8 0 0 1-8 8H5l-2 2 1-4.8A8 8 0 1 1 21 12z"/>'
  },
  'znakomstvo-s-saytom': {
    tone: 'branch-neutral',
    paths: '<path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2V5z"/><path d="M22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8V5z"/>'
  }
};

const FALLBACK_ICON: IconSpec = {
  tone: 'branch-neutral',
  paths: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>'
};

export function renderCategoryIcon(
  slug: string,
  opts: { size?: number; subtle?: boolean; className?: string } = {}
): string {
  const spec = ICONS[slug] || FALLBACK_ICON;
  const size = opts.size ?? 17;
  const subtleClass = opts.subtle ? ' cat-icon--subtle' : '';
  const extraClass = opts.className ? ` ${opts.className}` : '';
  return `<svg class="cat-icon cat-icon--${spec.tone}${subtleClass}${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${spec.paths}</svg>`;
}

export function getBranchTone(slug: string): BranchTone {
  return (ICONS[slug] || FALLBACK_ICON).tone;
}
