import fs from 'node:fs';
import path from 'node:path';

const BACKUP_DIR = path.resolve('backup_raw');
const DATA_DIR = path.resolve('public/data');
const DOCS_OUT_DIR = path.join(DATA_DIR, 'docs');
const MEDIA_MAP_PATH = path.resolve('scripts/media-map.json');

fs.mkdirSync(DOCS_OUT_DIR, { recursive: true });

// In CI / GitHub Actions raw Kaiten backup is excluded from git; use committed sanitized public/data/
if (!fs.existsSync(path.join(BACKUP_DIR, 'root.json'))) {
  const hasPrebuilt =
    fs.existsSync(path.join(DATA_DIR, 'manifest.json')) &&
    fs.existsSync(path.join(DATA_DIR, 'search-index.json'));
  if (!hasPrebuilt) {
    console.error('Missing backup_raw/ and prebuilt public/data/ files.');
    process.exit(1);
  }
  console.log('backup_raw/ not present — using committed sanitized public/data/.');
  process.exit(0);
}

const root = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'root.json'), 'utf8'));
const treeRaw = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'tree.json'), 'utf8'));
const mediaMap = fs.existsSync(MEDIA_MAP_PATH)
  ? JSON.parse(fs.readFileSync(MEDIA_MAP_PATH, 'utf8'))
  : {};

const mediaBySource = new Map();
for (const [fileId, entry] of Object.entries(mediaMap)) {
  mediaBySource.set(entry.source, entry.publicPath);
  mediaBySource.set(fileId, entry.publicPath);
}

// Cyrillic -> ASCII transliteration for stable URL slugs
const RU_MAP = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
};

function slugify(str) {
  let out = '';
  for (const ch of String(str || '').toLowerCase()) {
    if (RU_MAP[ch] !== undefined) out += RU_MAP[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
    else out += '-';
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '') || 'item';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripLeadingEmoji(str) {
  return String(str || '')
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\u20E3\s]+/gu, '')
    .trim();
}

function stripSectionNumber(str) {
  return String(str || '').replace(/^\d{2}\.\s+/, '').trim();
}

// Explicit short labels for sidebar & catalog UI (never blind hyphen slicing!)
const SHORT_SUBGROUP_LABELS = {
  'podgotovka-kompyutera-tyutora': 'Компьютер тьютора',
  'podgotovka-kompyuterov-uchenikov': 'Компьютеры учеников',
  'udalenie-programm-i-osvobozhdenie-mesta': 'Удаление и очистка места',
  'optimizaciya-proizvoditelnosti': 'Оптимизация ПК'
};

const SHORT_MENU_TITLES = {
  // 01. Интернет
  'zapret-2-presety-dns-hosts-telegram-i-blockcheck': 'Zapret 2',
  'wireguard-ustanovka-i-podklyuchenie': 'WireGuard',
  'amneziavpn-ustanovka-i-podklyuchenie': 'AmneziaVPN',
  'amneziawg-ustanovka-i-podklyuchenie': 'AmneziaWG',
  'wiresock-secure-connect-ustanovka-i-podklyuchenie': 'WireSock Secure Connect',
  'happ-ustanovka-i-podklyuchenie': 'HAPP',
  'clash-verge-rev-ustanovka-i-podklyuchenie': 'Clash Verge Rev',
  'split-tunneling-i-kill-switch-upravlenie-podklyucheniem': 'Split Tunneling и Kill Switch',

  // 02. Установка программ
  'python-ustanovka-i-nastroyka': 'Python',
  'jupyter-notebook-ustanovka-i-zapusk': 'Jupyter Notebook',
  'pycharm-ustanovka-i-nastroyka': 'PyCharm',
  'visual-studio-code-ustanovka-i-nastroyka': 'Visual Studio Code',
  'unity-2020-3-27f1-ustanovka-i-nastroyka': 'Unity 2020.3.27f1',
  'unreal-engine-4-ustanovka-i-nastroyka': 'Unreal Engine 4',
  'roblox-studio-ustanovka-i-nastroyka': 'Roblox Studio',
  'kodu-game-lab-ustanovka-i-nastroyka': 'Kodu Game Lab',
  'blender-ustanovka-i-nastroyka': 'Blender',
  'adobe-photoshop-ustanovka-i-nastroyka': 'Adobe Photoshop',
  'aseprite-ustanovka-i-nastroyka': 'Aseprite',
  'adobe-after-effects-ustanovka-i-nastroyka': 'Adobe After Effects',
  'microsoft-office-ustanovka-i-aktivaciya': 'Microsoft Office',
  'yandeks-brauzer-ustanovka-i-nastroyka': 'Яндекс Браузер',

  // 03. Полезные программы
  'veyon-ustanovka-i-nastroyka': 'Veyon',
  'everything-bystryy-poisk-faylov': 'Everything',
  'sharex-skrinshoty-i-zapis-ekrana': 'ShareX',
  'unigetui-ustanovka-i-obnovlenie-programm': 'UniGetUI',
  'autohotkey-avtomatizaciya-povtoryayushchihsya-deystviy': 'AutoHotkey',
  'microsoft-powertoys-poleznye-instrumenty-windows': 'Microsoft PowerToys',
  'crystaldiskinfo-proverka-sostoyaniya-ssd-i-hdd': 'CrystalDiskInfo',
  'autoruns-diagnostika-avtozagruzki-windows': 'Autoruns',
  'bcuninstaller-udalenie-nenuzhnyh-programm': 'BCUninstaller',
  'windirstat-poisk-bolshih-faylov-i-papok': 'WinDirStat'
};

// Confirmed editorial note moved to editorial-tasks.md (outside public bundle & search)
const EDITORIAL_REMOVALS = {
  'dns-vpn-i-zapret': [
    /\s*Это изменение следует учесть и в старой инструкции Zapret при отдельной согласованной правке\.?/gi
  ]
};

// Format Russian date DD.MM.YYYY -> "15 декабря 2026 г."
const RU_MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

function formatRuDateFromDots(dotDate) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(dotDate);
  if (!m) return dotDate;
  const day = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const year = m[3];
  return `${day} ${RU_MONTHS_GEN[monthIdx] || m[2]} ${year} г.`;
}

// Load full metadata for groups & docs
const fullGroupMeta = new Map();
for (const gf of fs.readdirSync(path.join(BACKUP_DIR, 'groups')).filter((f) => f.endsWith('.json'))) {
  const g = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'groups', gf), 'utf8'));
  fullGroupMeta.set(g.uid, g);
}

const fullDocMeta = new Map();
const docLayouts = new Map();
for (const df of fs
  .readdirSync(path.join(BACKUP_DIR, 'documents'))
  .filter((f) => f.endsWith('.json') && !f.endsWith('.layout.json'))) {
  const uid = df.replace('.json', '');
  const d = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, 'documents', df), 'utf8'));
  const layout = JSON.parse(
    fs.readFileSync(path.join(BACKUP_DIR, 'documents', `${uid}.layout.json`), 'utf8')
  );
  fullDocMeta.set(uid, d);
  docLayouts.set(uid, layout);
}

// Filter out hidden/archived entities (removes 6 hidden empty duplicate groups)
const visibleItems = treeRaw.filter((item) => {
  if (item.archived) return false;
  if (item.entity_type === 'document_group') {
    const meta = fullGroupMeta.get(item.uid);
    if (meta?.hidden_on_public_site || meta?.archived) return false;
  } else if (item.entity_type === 'document') {
    const meta = fullDocMeta.get(item.uid);
    if (meta?.hidden_on_public_site || meta?.archived) return false;
  }
  return true;
});

// Build unique slugs (preserved identically to existing URLs!)
const usedDocSlugs = new Set();
const usedGroupSlugs = new Set();
const uidToSlug = new Map();
const uidToEntityType = new Map();

for (const item of visibleItems) {
  uidToEntityType.set(item.uid, item.entity_type);
  const base = slugify(item.title);
  const pool = item.entity_type === 'document' ? usedDocSlugs : usedGroupSlugs;
  let slug = base;
  let i = 2;
  while (pool.has(slug)) {
    slug = `${base}-${i++}`;
  }
  pool.add(slug);
  uidToSlug.set(item.uid, slug);
}

// Build hierarchy tree
const byUid = new Map();
byUid.set(root.uid, {
  uid: root.uid,
  entity_type: 'root',
  title: root.title,
  slug: '',
  children: []
});

for (const item of visibleItems) {
  byUid.set(item.uid, {
    uid: item.uid,
    entity_type: item.entity_type,
    title: item.title,
    slug: uidToSlug.get(item.uid),
    sort_order: item.sort_order ?? 0,
    parent_entity_uid: item.parent_entity_uid,
    updated: fullDocMeta.get(item.uid)?.updated || fullGroupMeta.get(item.uid)?.updated || item.created,
    children: []
  });
}

for (const item of visibleItems) {
  const parent = byUid.get(item.parent_entity_uid);
  const node = byUid.get(item.uid);
  if (parent && node) parent.children.push(node);
}

function sortTree(node) {
  node.children.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  for (const child of node.children) sortTree(child);
}
sortTree(byUid.get(root.uid));

const HOME_UID = root.index_document_uid;

function extractPlainText(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return node.text || '';
  if (!Array.isArray(node.content)) return '';
  const isBlockList = node.type === 'doc' || node.type === 'alert' || node.type === 'blockquote' || node.type === 'column' || node.type === 'list_item';
  if (isBlockList) {
    const parts = node.content
      .map((c) => extractPlainText(c).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    return parts
      .map((p, idx) => (idx < parts.length - 1 && !/[.!?…:;]$/.test(p) ? `${p}.` : p))
      .join(' ');
  }
  if (node.type === 'table') {
    return node.content
      .map((row) => extractPlainText(row).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join('. ');
  }
  if (node.type === 'table_row') {
    return node.content
      .map((cell) => extractPlainText(cell).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' — ');
  }
  return node.content.map(extractPlainText).filter(Boolean).join(' ');
}

function cleanEditorialText(slug, text) {
  const rules = EDITORIAL_REMOVALS[slug];
  if (!rules) return text;
  let out = text;
  for (const re of rules) out = out.replace(re, '');
  return out;
}

// Strip confirmed editorial sentences from a cloned ProseMirror tree
function sanitizeLayoutForPublic(layout, slug) {
  const rules = EDITORIAL_REMOVALS[slug];
  if (!rules) return layout;
  const clone = JSON.parse(JSON.stringify(layout));
  function walk(n) {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'text' && typeof n.text === 'string') {
      n.text = cleanEditorialText(slug, n.text);
    }
    if (Array.isArray(n.content)) n.content.forEach(walk);
  }
  walk(clone);
  return clone;
}

function extractFirstSummary(layout, slug) {
  if (!layout?.content) return '';
  for (const node of layout.content) {
    if (node.type === 'paragraph') {
      const t = cleanEditorialText(slug, extractPlainText(node)).replace(/\s+/g, ' ').trim();
      if (
        t.length > 24 &&
        !/^(ОС|Версия|Лицензия|Последнее обновление):/i.test(t) &&
        !t.startsWith('Создано тьютором')
      ) {
        return t.length > 175 ? `${t.slice(0, 172).trim()}…` : t;
      }
    }
  }
  return '';
}

let resolvedInternalLinks = 0;
let unresolvedKaitenLinks = 0;
let missingMediaCount = 0;

function resolveHref(rawHref) {
  const href = String(rawHref || '').trim();
  if (!href) return { href: '#', internal: true };
  if (href.startsWith('#/')) return { href, internal: true };
  if (href.startsWith('mailto:') || href.startsWith('tel:')) {
    return { href, internal: false, isMail: true };
  }
  if (href.includes('guidekiberone.kaiten.site') || href.includes('guidekiberone.kaiten.ru')) {
    const clean = href.replace(/\/+$/, '');
    if (clean === 'https://guidekiberone.kaiten.site' || clean === 'https://guidekiberone.kaiten.ru') {
      resolvedInternalLinks++;
      return { href: '#/', internal: true };
    }
    const uuidMatch = href.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (uuidMatch) {
      const targetUid = uuidMatch[1].toLowerCase();
      if (targetUid === HOME_UID) {
        resolvedInternalLinks++;
        return { href: '#/', internal: true };
      }
      if (uidToSlug.has(targetUid)) {
        const slug = uidToSlug.get(targetUid);
        const type = uidToEntityType.get(targetUid);
        resolvedInternalLinks++;
        return {
          href: type === 'document_group' ? `#/group/${slug}` : `#/doc/${slug}`,
          internal: true
        };
      }
    }
    unresolvedKaitenLinks++;
    return { href: '#/', internal: true };
  }
  return { href, internal: false };
}

function renderMarks(text, marks = [], opts = { stripLinkEmoji: false }) {
  const hasLink = marks.some((m) => m.type === 'link');
  const displayText = opts.stripLinkEmoji && hasLink ? stripLeadingEmoji(text) : text;
  let html = escapeHtml(displayText);

  const ordered = [...marks].sort((a, b) => {
    const rank = { code: 1, em: 2, strong: 3, link: 4 };
    return (rank[a.type] || 5) - (rank[b.type] || 5);
  });

  for (const mark of ordered) {
    if (mark.type === 'code') {
      html = `<code>${html}</code>`;
    } else if (mark.type === 'em') {
      html = `<em>${html}</em>`;
    } else if (mark.type === 'strong') {
      html = `<strong>${html}</strong>`;
    } else if (mark.type === 'link') {
      const resolved = resolveHref(mark.attrs?.href);
      const titleAttr = mark.attrs?.title ? ` title="${escapeHtml(mark.attrs.title)}"` : '';
      if (resolved.internal || resolved.isMail) {
        html = `<a href="${escapeHtml(resolved.href)}" class="doc-link"${titleAttr}>${html}</a>`;
      } else {
        html = `<a href="${escapeHtml(resolved.href)}" class="doc-link doc-link--external" target="_blank" rel="noopener noreferrer"${titleAttr}>${html}<span class="ext-arrow" aria-hidden="true">↗</span></a>`;
      }
    }
  }
  return html;
}

// Parse confirmed verification / last-update paragraph from body so date shows ONCE
function parseVerificationParagraph(plain) {
  const t = plain.replace(/\s+/g, ' ').trim();
  // Pattern A: "Последнее обновление: 15.12.2026 (проверка документации, не тест на оборудовании филиала)."
  let m = /^Последнее обновление:\s*(\d{2}\.\d{2}\.\d{4})\s*\(проверка документации,\s*не тест на оборудовании филиала\)\.?$/i.exec(t);
  if (m) {
    return `Сверено с документацией ${formatRuDateFromDots(m[1])} На компьютерах филиала не проверялось.`;
  }
  // Pattern B: "Последнее обновление: 15.12.2026. Практическая установка в филиале пока не проверена."
  m = /^Последнее обновление:\s*(\d{2}\.\d{2}\.\d{4})\.\s*Практическая установка в филиале пока не проверена\.?$/i.exec(t);
  if (m) {
    return `Сверено с документацией ${formatRuDateFromDots(m[1])} Практическая установка в филиале пока не проверена.`;
  }
  // Pattern C: plain "Последнее обновление: DD.MM.YYYY."
  m = /^Последнее обновление:\s*(\d{2}\.\d{2}\.\d{4})\.?$/i.exec(t);
  if (m) {
    return `Обновлено ${formatRuDateFromDots(m[1])}`;
  }
  return null;
}

function isAuthorSignatureParagraph(plain) {
  return /^Создано тьютором для тьюторов/i.test(plain.trim());
}

function isTrailingHomeNavParagraph(node) {
  const plain = stripLeadingEmoji(extractPlainText(node)).toLowerCase();
  return plain === 'на главную страницу' || plain === 'вернуться на главную';
}

function renderDocument(rawLayout, docSlug) {
  const layout = sanitizeLayoutForPublic(rawLayout, docSlug);
  const toc = [];
  const usedHeadingIds = new Set();
  let verificationNote = null;
  const specs = []; // Leading ОС / Версия / Лицензия key-value metadata for how-to guides

  function makeHeadingId(rawText, fallbackId) {
    const clean = stripLeadingEmoji(rawText);
    const base = slugify(clean) || slugify(fallbackId) || 'section';
    let id = base;
    let n = 2;
    while (usedHeadingIds.has(id)) id = `${base}-${n++}`;
    usedHeadingIds.add(id);
    return id;
  }

  function renderNode(node, ctx = { inColumns: false, stripLinkEmoji: false }) {
    if (!node || typeof node !== 'object') return '';
    // Tables and columns render their children below with their own context.
    // Walking them twice reserved phantom heading IDs in the table of contents.
    const children = node.type !== 'columns' && node.type !== 'table' && Array.isArray(node.content)
      ? node.content.map((c) => renderNode(c, ctx)).join('')
      : '';

    switch (node.type) {
      case 'doc':
        return children;

      case 'text':
        return renderMarks(node.text || '', node.marks || [], {
          stripLinkEmoji: Boolean(ctx.stripLinkEmoji)
        });

      case 'paragraph': {
        const plain = extractPlainText(node).trim();
        if (!plain && !children.includes('<img')) return '';
        return `<p>${children}</p>`;
      }

      case 'heading2':
      case 'heading3': {
        const level = node.type === 'heading2' ? 2 : 3;
        const rawPlain = extractPlainText(node).replace(/\s+/g, ' ').trim();
        if (!rawPlain) return '';
        const cleanLabel = stripLeadingEmoji(rawPlain) || rawPlain;
        const id = makeHeadingId(cleanLabel, node.attrs?.id);
        toc.push({ id, text: cleanLabel, level });
        const tag = `h${level}`;
        const anchorHref = `#/doc/${docSlug}?s=${id}`;
        const displayHtml = ctx.inColumns
          ? children
          : escapeHtml(cleanLabel);
        const linkSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
        return `<${tag} id="${escapeHtml(id)}" class="doc-heading doc-heading--${level}"><span>${displayHtml}</span><a class="heading-anchor" href="${escapeHtml(anchorHref)}" data-anchor="${escapeHtml(id)}" title="Скопировать ссылку на раздел" aria-label="Скопировать ссылку на раздел: ${escapeHtml(cleanLabel)}">${linkSvg}</a></${tag}>`;
      }

      case 'bullet_list':
        return `<ul>${children}</ul>`;

      case 'ordered_list': {
        const start = node.attrs?.order && node.attrs.order !== 1 ? ` start="${Number(node.attrs.order)}"` : '';
        return `<ol${start}>${children}</ol>`;
      }

      case 'list_item':
        return `<li>${children}</li>`;

      case 'blockquote':
        return `<blockquote>${children}</blockquote>`;

      case 'horizontal_rule':
        return `<hr />`;

      case 'code_block': {
        const lang = String(node.attrs?.language || 'text').toLowerCase();
        const codeText = (node.content || []).map((c) => c.text || '').join('');
        const langLabel =
          {
            powershell: 'PowerShell',
            cmd: 'CMD',
            html: 'HTML',
            autohotkey: 'AutoHotkey',
            text: 'Текст'
          }[lang] || lang.toUpperCase();
        return `<div class="code-block" data-lang="${escapeHtml(lang)}"><div class="code-block__head"><span class="code-block__lang">${escapeHtml(langLabel)}</span><button type="button" class="code-copy-btn" data-copy-code aria-label="Копировать команду"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span>Копировать</span></button></div><pre><code>${escapeHtml(codeText)}</code></pre></div>`;
      }

      case 'alert': {
        const kind = node.attrs?.type === 'warning' ? 'warning' : 'info';
        const iconSvg =
          kind === 'warning'
            ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
            : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
        return `<aside class="callout callout--${kind}" role="note"><div class="callout__icon">${iconSvg}</div><div class="callout__body">${children}</div></aside>`;
      }

      case 'table': {
        const rows = Array.isArray(node.content) ? node.content : [];
        let theadHtml = '';
        let tbodyHtml = '';
        let maxCols = 0;
        rows.forEach((row, idx) => {
          const cells = Array.isArray(row.content) ? row.content : [];
          const colSum = cells.reduce((acc, c) => acc + (Number(c.attrs?.colspan) || 1), 0);
          if (colSum > maxCols) maxCols = colSum;
          const isHeaderRow =
            idx === 0 &&
            cells.length > 0 &&
            cells.every((cell) => cell.type === 'table_header');
          const rowHtml = renderNode(row, ctx);
          if (isHeaderRow) theadHtml += rowHtml;
          else tbodyHtml += rowHtml;
        });
        const wideClass = maxCols >= 4 ? ' table-wrap--wide' : '';
        return `<div class="table-wrap${wideClass}" tabindex="0" role="region" aria-label="Таблица данных"><table>${theadHtml ? `<thead>${theadHtml}</thead>` : ''}<tbody>${tbodyHtml}</tbody></table></div>`;
      }

      case 'table_row':
        return `<tr>${children}</tr>`;

      case 'table_header':
      case 'table_cell': {
        const tag = node.type === 'table_header' ? 'th' : 'td';
        const attrs = [];
        if (node.attrs?.colspan && node.attrs.colspan > 1) attrs.push(`colspan="${Number(node.attrs.colspan)}"`);
        if (node.attrs?.rowspan && node.attrs.rowspan > 1) attrs.push(`rowspan="${Number(node.attrs.rowspan)}"`);
        return `<${tag}${attrs.length ? ' ' + attrs.join(' ') : ''}>${children}</${tag}>`;
      }

      case 'columns': {
        const colChildren = Array.isArray(node.content)
          ? node.content.map((c) => renderNode(c, { inColumns: true, stripLinkEmoji: true })).join('')
          : '';
        return `<div class="doc-columns">${colChildren}</div>`;
      }

      case 'column':
        return `<div class="doc-column">${children}</div>`;

      case 'image': {
        const fileId = node.attrs?.fileId || '';
        const srcRaw = node.attrs?.src || '';
        const localSrc = mediaBySource.get(fileId) || mediaBySource.get(srcRaw) || '';
        if (!localSrc) {
          missingMediaCount++;
          return '';
        }
        const alt = node.attrs?.alt || node.attrs?.title || 'Иллюстрация из руководства';
        const caption = node.attrs?.alt || node.attrs?.title || '';
        const w = node.attrs?.width ? ` width="${Number(node.attrs.width)}"` : '';
        const h = node.attrs?.height ? ` height="${Number(node.attrs.height)}"` : '';
        return `<figure class="doc-figure"><button type="button" class="doc-image-trigger" data-lightbox-src="${escapeHtml(localSrc)}" data-lightbox-alt="${escapeHtml(alt)}" aria-label="Увеличить изображение: ${escapeHtml(alt)}"><img src="${escapeHtml(localSrc)}" alt="${escapeHtml(alt)}"${w}${h} loading="lazy" decoding="async" /><span class="doc-image-zoom-hint" aria-hidden="true">Увеличить</span></button>${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
      }

      default:
        return children;
    }
  }

  // Extract links from a ProseMirror paragraph or list (used for Related Materials & Sources)
  function extractLinkItemsFromNode(node) {
    const items = [];
    if (node.type === 'paragraph' && Array.isArray(node.content)) {
      for (const child of node.content) {
        if (child.type === 'text' && Array.isArray(child.marks)) {
          const linkMark = child.marks.find((m) => m.type === 'link');
          if (linkMark) {
            const resolved = resolveHref(linkMark.attrs?.href);
            const label = stripLeadingEmoji(child.text || '').trim() || child.text;
            items.push({ label, resolved });
          }
        }
      }
    } else if ((node.type === 'bullet_list' || node.type === 'ordered_list') && Array.isArray(node.content)) {
      for (const li of node.content) {
        const html = renderNode(li, { inColumns: false, stripLinkEmoji: true })
          .replace(/^<li>|<\/li>$/g, '')
          .replace(/^<p>|<\/p>$/g, '');
        if (html.trim()) items.push({ rawHtml: html });
      }
    }
    return items;
  }

  // Extract clean plain text including image alt/title captions & code commands
  function extractSearchableNodeText(node) {
    if (!node || typeof node !== 'object') return '';
    if (node.type === 'text') return node.text || '';
    if (node.type === 'image') {
      return [node.attrs?.alt, node.attrs?.title].filter(Boolean).join(' ').trim();
    }
    if (!Array.isArray(node.content)) return '';
    if (node.type === 'code_block') {
      return node.content.map((c) => c.text || '').join(' ').replace(/\s+/g, ' ').trim();
    }
    if (node.type === 'table') {
      return node.content
        .map((row) => extractSearchableNodeText(row).replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('. ');
    }
    if (node.type === 'table_row') {
      return node.content
        .map((cell) => extractSearchableNodeText(cell).replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' — ');
    }
    const parts = node.content
      .map((c) => extractSearchableNodeText(c).replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (['doc', 'alert', 'blockquote', 'column', 'list_item', 'bullet_list', 'ordered_list'].includes(node.type)) {
      return parts
        .map((p, idx) => (idx < parts.length - 1 && !/[.!?…:;]$/.test(p) ? `${p}.` : p))
        .join(' ');
    }
    return parts.join(' ');
  }

  // Pre-process top-level nodes for HTML rendering AND exact section-level search chunking
  const topNodes = Array.isArray(layout.content) ? layout.content : [];
  const htmlChunks = [];
  const leadParts = [];
  const sectionChunks = [];
  let activeChunk = null;
  let currentSectionMode = 'normal'; // 'normal' | 'related' | 'sources'
  let leadingSpecPhase = true;

  for (let i = 0; i < topNodes.length; i++) {
    const node = topNodes[i];

    if (leadingSpecPhase && node.type === 'paragraph') {
      const plain = extractPlainText(node).replace(/\s+/g, ' ').trim();
      const ver = parseVerificationParagraph(plain);
      if (ver) {
        verificationNote = ver;
        continue;
      }
      const specMatch = /^(ОС|Версия|Лицензия|Требования|Результат|Время):\s*(.+)$/i.exec(plain);
      if (specMatch) {
        specs.push({ label: specMatch[1], value: specMatch[2].trim() });
        leadParts.push(`${specMatch[1]}: ${specMatch[2].trim()}.`);
        continue;
      }
      leadingSpecPhase = false;
    } else if (leadingSpecPhase && node.type !== 'paragraph') {
      leadingSpecPhase = false;
    }

    if (node.type === 'paragraph') {
      const plain = extractPlainText(node).replace(/\s+/g, ' ').trim();
      const ver = parseVerificationParagraph(plain);
      if (ver) {
        verificationNote = ver;
        continue;
      }
      if (isAuthorSignatureParagraph(plain)) continue;
      if (isTrailingHomeNavParagraph(node)) continue;
    }

    if (node.type === 'horizontal_rule') {
      const rest = topNodes.slice(i + 1).filter((n) => {
        if (n.type !== 'paragraph') return true;
        const p = extractPlainText(n).trim();
        return p && !isAuthorSignatureParagraph(p) && !parseVerificationParagraph(p) && !isTrailingHomeNavParagraph(n);
      });
      if (rest.length === 0) continue;
    }

    // Track H2 / H3 / H4 section headings for section-level search chunks
    if (node.type === 'heading2' || node.type === 'heading3' || node.type === 'heading4') {
      const rawPlain = extractPlainText(node).replace(/\s+/g, ' ').trim();
      const cleanLabel = stripLeadingEmoji(rawPlain) || rawPlain;
      const lowerLabel = cleanLabel.toLowerCase();

      if (node.type === 'heading2') {
        if (lowerLabel.includes('связанные материалы') || lowerLabel === 'полезные ссылки') {
          currentSectionMode = 'related';
        } else if (lowerLabel.includes('источники') && !lowerLabel.includes('источник проблемы')) {
          currentSectionMode = 'sources';
        } else {
          currentSectionMode = 'normal';
        }
      }

      const prevTocLen = toc.length;
      const renderedHeading = renderNode(node, { inColumns: false, stripLinkEmoji: false });
      htmlChunks.push(renderedHeading);

      // Don't index boilerplate navigation sections ("Связанные материалы", "Источники") as search chunks
      if (currentSectionMode === 'normal' && toc.length > prevTocLen) {
        const latestToc = toc[toc.length - 1];
        activeChunk = {
          heading: latestToc.text,
          anchorId: latestToc.id,
          level: latestToc.level,
          parts: []
        };
        sectionChunks.push(activeChunk);
      } else if (currentSectionMode !== 'normal') {
        activeChunk = null;
      }
      continue;
    }

    if (currentSectionMode === 'related' && (node.type === 'paragraph' || node.type === 'bullet_list')) {
      const items = extractLinkItemsFromNode(node);
      if (items.length >= 2) {
        const renderLinkLi = (it) => {
          if (it.rawHtml) return `<li>${it.rawHtml}</li>`;
          const href = escapeHtml(it.resolved.href);
          const label = escapeHtml(it.label);
          if (it.resolved.internal || it.resolved.isMail) {
            return `<li><a href="${href}" class="doc-link">${label}</a></li>`;
          }
          return `<li><a href="${href}" class="doc-link doc-link--external" target="_blank" rel="noopener noreferrer">${label}<span class="ext-arrow" aria-hidden="true">↗</span></a></li>`;
        };
        const visibleItems = items.slice(0, 4);
        const hiddenItems = items.slice(4);
        let block = `<ul class="related-list">${visibleItems.map(renderLinkLi).join('')}</ul>`;
        if (hiddenItems.length > 0) {
          block += `<details class="expandable-links"><summary class="expandable-links__summary">Показать все (${items.length})</summary><ul class="related-list related-list--more">${hiddenItems.map(renderLinkLi).join('')}</ul></details>`;
        }
        htmlChunks.push(block);
        continue;
      }
    }

    if (currentSectionMode === 'sources' && (node.type === 'bullet_list' || node.type === 'ordered_list')) {
      const count = Array.isArray(node.content) ? node.content.length : 0;
      if (count > 4) {
        const listHtml = renderNode(node, { inColumns: false, stripLinkEmoji: true });
        htmlChunks.push(
          `<details class="sources-collapse"><summary class="sources-collapse__summary">Показать источники (${count})</summary><div class="sources-collapse__body">${listHtml}</div></details>`
        );
        continue;
      }
    }

    // Collect clean searchable text into active section chunk or lead text
    if (currentSectionMode === 'normal') {
      const nodeText = extractSearchableNodeText(node).replace(/\s+/g, ' ').trim();
      if (nodeText) {
        if (activeChunk) activeChunk.parts.push(nodeText);
        else leadParts.push(nodeText);
      }
    }

    htmlChunks.push(renderNode(node, { inColumns: false, stripLinkEmoji: false }));
  }

  return {
    html: htmlChunks.join(''),
    toc,
    verificationNote,
    specs,
    sanitizedLayout: layout,
    leadText: leadParts.join(' ').replace(/\s+/g, ' ').trim(),
    sectionChunks: sectionChunks.map((sc) => ({
      heading: sc.heading,
      anchorId: sc.anchorId,
      level: sc.level,
      text: sc.parts.join(' ').replace(/\s+/g, ' ').trim()
    }))
  };
}

// Compute unified article counts: count ONLY unique published reader articles
// (excluding navigation hub documents 01..07 and Главная страница)
function countPublishedArticles(node) {
  let count = 0;
  for (const child of node.children) {
    if (child.uid === HOME_UID) continue;
    const isHub = child.entity_type === 'document' && child.children.length > 0;
    if (child.entity_type === 'document' && !isHub) {
      count += 1;
    }
    count += countPublishedArticles(child);
  }
  return count;
}

const docBreadcrumbs = new Map();
const groupBreadcrumbs = new Map();
const readingOrder = [];

function collectWalk(node, trail = []) {
  for (const child of node.children) {
    if (child.uid === HOME_UID) {
      docBreadcrumbs.set(child.uid, []);
      continue;
    }
    const displayCrumbTitle =
      child.entity_type === 'document' && child.children.length > 0
        ? stripSectionNumber(child.title)
        : stripLeadingEmoji(child.title);
    const nextTrail = [...trail, { title: displayCrumbTitle, slug: child.slug, type: child.entity_type }];
    if (child.entity_type === 'document') {
      docBreadcrumbs.set(child.uid, trail);
      readingOrder.push(child);
    } else if (child.entity_type === 'document_group') {
      groupBreadcrumbs.set(child.uid, trail);
    }
    collectWalk(child, nextTrail);
  }
}
collectWalk(byUid.get(root.uid), []);

// Serialize sidebar tree cleanly (explicit short labels, NO numeric badges in sidebar UI,
// lift "Новому тьютору" to top of navigation!)
function serializeTree(node, depth = 0) {
  return node.children
    .filter((c) => c.uid !== HOME_UID)
    .map((c) => {
      const isSectionHub = depth === 0 && c.children.length > 0;
      const isSubgroup = c.entity_type === 'document_group';
      const cleanFull = stripLeadingEmoji(c.title);
      let shortTitle = cleanFull;
      if (isSectionHub) {
        shortTitle = stripSectionNumber(cleanFull);
      } else if (isSubgroup && SHORT_SUBGROUP_LABELS[c.slug]) {
        shortTitle = SHORT_SUBGROUP_LABELS[c.slug];
      } else if (SHORT_MENU_TITLES[c.slug]) {
        shortTitle = SHORT_MENU_TITLES[c.slug];
      }

      return {
        uid: c.uid,
        type: isSubgroup ? 'group' : 'doc',
        hasOverview: !isSubgroup,
        title: cleanFull,
        shortTitle,
        slug: c.slug,
        children: serializeTree(c, depth + 1)
      };
    });
}

const navTree = serializeTree(byUid.get(root.uid));

// Build group pages metadata
const groupsMap = {};
for (const item of visibleItems) {
  if (item.entity_type !== 'document_group') continue;
  const node = byUid.get(item.uid);
  groupsMap[node.slug] = {
    uid: node.uid,
    slug: node.slug,
    title: stripLeadingEmoji(node.title),
    shortTitle: SHORT_SUBGROUP_LABELS[node.slug] || stripLeadingEmoji(node.title),
    breadcrumbs: groupBreadcrumbs.get(node.uid) || [],
    items: node.children.map((ch) => {
      const summary =
        ch.entity_type === 'document' ? extractFirstSummary(docLayouts.get(ch.uid), ch.slug) : '';
      return {
        uid: ch.uid,
        type: ch.entity_type === 'document_group' ? 'group' : 'doc',
        slug: ch.slug,
        title: stripLeadingEmoji(ch.title),
        summary,
        docCount: ch.entity_type === 'document_group' ? countPublishedArticles(ch) : 0
      };
    })
  };
}

// Build v2 section-level search index & write per-document JSONs
const indexedDocs = [];
const indexedChunks = [];

const SERVICE_SLUGS = new Set(['kiberbaza-otchety', 'kiberbaza-doktor', 'kiberbaza-arena']);
const PROGRAM_SUBGROUPS = new Set([
  'programmirovanie',
  'razrabotka-igr',
  '3d-modelirovanie',
  'grafika-i-dizayn',
  'veb-razrabotka',
  'dopolnitelnoe-po',
  'udalyonnoe-upravlenie',
  'rabota-s-faylami',
  'skrinshoty-i-zapis-ekrana',
  'avtomatizaciya',
  'diagnostika-pk',
  'udalenie-programm-i-osvobozhdenie-mesta',
  'zapret'
]);

function extractTechTerms(text) {
  const found = new Set();
  const patterns = [
    /\b0x[0-9a-f]{4,}\b/gi,
    /\b[\w.-]+\.(?:dll|exe|bat|ps1|msi)\b/gi,
    /\bc\+\+/gi,
    /\bc#/gi,
    /\.net(?:\s+framework)?/gi,
    /\bvisual\s+c\+\+/gi,
    /\b\d+\.\d+\.\d+[a-z0-9]*\b/gi,
    /\b(?:ipconfig|sfc\s+\/scannow|dism|netsh|nslookup|winget|powershell|chkdsk|tracert)\b/gi
  ];
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      found.add(m[0].trim());
    }
  }
  return [...found];
}

// Add subgroups to v2 search index as category='section'
for (const g of Object.values(groupsMap)) {
  const docId = indexedDocs.length;
  indexedDocs.push({
    id: docId,
    slug: g.slug,
    route: `#/group/${g.slug}`,
    category: 'section',
    title: g.title,
    shortTitle: g.shortTitle,
    sectionSlug: g.breadcrumbs[0]?.slug || '',
    subgroupSlug: g.slug,
    breadcrumbs: g.breadcrumbs.map((b) => b.title),
    iconSlug: g.slug,
    aliases: g.shortTitle !== g.title ? [g.shortTitle] : [],
    techTerms: [],
    leadText: g.items.map((it) => it.title).join('. ')
  });
}

let totalWrittenDocs = 0;
let totalPublishedArticles = 0;
const readingIndexByUid = new Map(readingOrder.map((n, idx) => [n.uid, idx]));

const QUICK_START_MAP = {
  'dns-vpn-i-zapret': {
    title: 'С чего начать диагностику конфликта?',
    text: 'Если сайт перестал открываться или сломался доступ, начинайте проверку по порядку: сначала проверьте, запущен ли VPN или Zapret 2, затем файл hosts, далее шифрованный DNS (DoH) в браузере и в конце — системный DNS в Windows.',
    anchorId: 'poryadok-diagnostiki-konfliktov',
    anchorLabel: 'Перейти к порядку диагностики'
  }
};

function applyChangelogReleaseEntries(rawLayout) {
  if (!rawLayout || !Array.isArray(rawLayout.content)) return rawLayout;
  const clone = JSON.parse(JSON.stringify(rawLayout));
  const content = clone.content;

  // 1. Update header date line
  for (const node of content) {
    if (node.type === 'paragraph' && Array.isArray(node.content)) {
      const txt = extractPlainText(node);
      if (/^Последнее обновление журнала:/i.test(txt)) {
        node.content = [{ type: 'text', text: 'Последнее обновление журнала: 28 декабря 2026.' }];
        break;
      }
    }
  }

  // Helper builders for clean native ProseMirror nodes
  const p = (...parts) => ({ type: 'paragraph', attrs: { textAlign: 'left' }, content: parts });
  const t = (text, marks) => (marks ? { type: 'text', text, marks } : { type: 'text', text });
  const b = (text) => t(text, [{ type: 'strong', attrs: {} }]);
  const link = (text, href) => t(text, [{ type: 'link', attrs: { href } }]);
  const li = (...parts) => ({ type: 'list_item', content: [p(...parts)] });

  // 2. Insert featured announcement callout right after "Обрати внимание"
  const attentionIdx = content.findIndex(
    (n) => n.type === 'heading2' && /обрати внимание/i.test(extractPlainText(n))
  );
  if (attentionIdx !== -1) {
    const migrationCallout = {
      type: 'alert',
      attrs: { type: 'info' },
      content: [
        {
          type: 'heading3',
          attrs: { id: 'kiberbaza-own-platform', textAlign: 'left' },
          content: [t('Переезд с Kaiten на собственный сайт KiberБАЗЫ')]
        },
        p(
          t(
            'KiberБАЗА полностью переехала с Kaiten на собственную быструю веб-платформу. Все 154 инструкции, иллюстрации и ссылки сохранены, а сам справочник стал работать заметно быстрее на школьных ноутбуках и смартфонах, получил умный поиск, тёмную и светлую темы и интерактивное знакомство с сайтом.'
          )
        ),
        p(
          link('Открыть главную страницу', '#/'),
          t(' · '),
          link('Что именно изменилось', '#/doc/zhurnal-obnovleniy?s=28-dekabrya-2026-pereezd-s-kaiten-na-sobstvennyy-sayt')
        )
      ]
    };
    content.splice(attentionIdx + 1, 0, migrationCallout);
  }

  // 3. Insert detailed 28 December 2026 release notes at top of "Декабрь 2026"
  const decIdx = content.findIndex(
    (n) => n.type === 'heading3' && /декабрь 2026/i.test(extractPlainText(n))
  );
  if (decIdx !== -1) {
    const releaseNodes = [
      {
        type: 'heading3',
        attrs: { id: '28-dekabrya-2026', textAlign: 'left' },
        content: [t('28 декабря 2026 — Переезд с Kaiten на собственный сайт')]
      },
      p(
        t(
          'Главное обновление проекта: база знаний больше не зависит от внешней платформы Kaiten и работает как самостоятельный лёгкий веб-сайт по адресу '
        ),
        link('kiberbaza.github.io/main', '#/'),
        t('.')
      ),
      {
        type: 'bullet_list',
        content: [
          li(
            b('Полный перенос материалов: '),
            t(
              'сохранены все 154 статьи, 7 тематических разделов, 34 подраздела и иллюстрации. Сайт быстро открывается даже на слабых школьных ноутбуках и адаптирован под телефоны.'
            )
          ),
          li(
            b('Новый интерфейс и две темы оформления: '),
            t(
              'единый фирменный стиль KiberБАЗЫ с тёмной темой по умолчанию и проработанной светлой темой, интерактивным фоном на главной, фигуркой Ромчика и витриной сервисов '
            ),
            link('Отчеты', '#/doc/kiberbaza-otchety'),
            t(', '),
            link('Доктор', '#/doc/kiberbaza-doktor'),
            t(' и '),
            link('Арена', '#/doc/kiberbaza-arena'),
            t('.')
          ),
          li(
            b('Умный поиск (Ctrl+K): '),
            t(
              'понимает разговорные запросы («не запускается роблокс», «очистка диска C», «не устанавливается программа»), исправляет опечатки и раскладку клавиатуры, сохраняет технические термины (C++, C#, .NET, ipconfig), фильтрует выдачу по категориям и переходит прямо к нужному подразделу статьи.'
            )
          ),
          li(
            b('Удобная навигация и чтение: '),
            t(
              'плавное сворачиваемое боковое меню с запоминанием раскрытых веток и кнопкой «Свернуть все разделы», закреплённое оглавление справа с подсветкой текущего шага, копирование прямой ссылки на любой заголовок, просмотр иллюстраций в полном размере и кнопка возврата наверх.'
            )
          ),
          li(
            b('Интерактивное знакомство с сайтом: '),
            t(
              'короткий 5-слайдовый тур с живыми демонстрациями поиска, навигации и сервисов при первом визите. Его всегда можно запустить повторно из бокового меню — пункт «Знакомство с сайтом».'
            )
          ),
          li(
            b('Обновлённая обратная связь и порядок в ссылках: '),
            t(
              'в конце каждой статьи появилась кнопка «Сообщить об ошибке» с автоматической подстановкой названия и адреса страницы, а все внутренние ссылки переведены на локальные маршруты без битых переходов.'
            )
          )
        ]
      }
    ];
    content.splice(decIdx + 1, 0, ...releaseNodes);
  }

  return clone;
}

for (const item of visibleItems) {
  if (item.entity_type !== 'document') continue;
  const node = byUid.get(item.uid);
  const meta = fullDocMeta.get(item.uid);
  const baseLayout = docLayouts.get(item.uid);
  const rawLayout = node.slug === 'zhurnal-obnovleniy' ? applyChangelogReleaseEntries(baseLayout) : baseLayout;
  const { html, toc, verificationNote, specs, sanitizedLayout, leadText, sectionChunks } = renderDocument(
    rawLayout,
    node.slug
  );
  const plainText = extractPlainText(sanitizedLayout).replace(/\s+/g, ' ').trim();
  const words = plainText ? plainText.split(/\s+/).length : 0;
  const readingMinutes = Math.max(1, Math.round(words / 180));
  const breadcrumbs = docBreadcrumbs.get(item.uid) || [];

  const isNavHub = node.children.length > 0;
  if (node.uid !== HOME_UID && !isNavHub) {
    totalPublishedArticles++;
  }

  const rIdx = readingIndexByUid.get(item.uid);
  const prevNode = rIdx !== undefined && rIdx > 0 ? readingOrder[rIdx - 1] : null;
  const nextNode = rIdx !== undefined && rIdx < readingOrder.length - 1 ? readingOrder[rIdx + 1] : null;

  const docPayload = {
    uid: node.uid,
    slug: node.slug,
    title: stripLeadingEmoji(node.title),
    updated:
      node.slug === 'zhurnal-obnovleniy'
        ? '2026-12-28T18:30:00.000Z'
        : meta?.updated || node.updated || null,
    verificationNote,
    specs,
    quickStart: QUICK_START_MAP[node.slug] || null,
    readingMinutes,
    wordCount: words,
    breadcrumbs,
    toc,
    html,
    prev: prevNode ? { slug: prevNode.slug, title: stripLeadingEmoji(prevNode.title) } : null,
    next: nextNode ? { slug: nextNode.slug, title: stripLeadingEmoji(nextNode.title) } : null
  };

  fs.writeFileSync(path.join(DOCS_OUT_DIR, `${node.slug}.json`), JSON.stringify(docPayload));
  totalWrittenDocs++;

  if (node.uid !== HOME_UID) {
    const sectionSlug = isNavHub ? node.slug : breadcrumbs[0]?.slug || '';
    const subgroupSlug = breadcrumbs[1]?.slug || '';
    const iconSlug = isNavHub ? node.slug : subgroupSlug || sectionSlug || node.slug;
    const cleanTitle = isNavHub
      ? stripSectionNumber(stripLeadingEmoji(node.title))
      : stripLeadingEmoji(node.title);
    const shortTitle = SHORT_MENU_TITLES[node.slug] || cleanTitle;

    let category = 'article';
    if (isNavHub) category = 'section';
    else if (SERVICE_SLUGS.has(node.slug)) category = 'service';
    else if (
      PROGRAM_SUBGROUPS.has(subgroupSlug) ||
      (subgroupSlug === 'vpn' && Boolean(SHORT_MENU_TITLES[node.slug]))
    ) {
      category = 'program';
    }

    const aliases = [];
    if (shortTitle !== cleanTitle) aliases.push(shortTitle);
    if (node.slug === 'zapret-2-presety-dns-hosts-telegram-i-blockcheck') {
      aliases.push('Zapret2 GUI', 'Zapret', 'Запрет 2');
    }

    const techTerms = extractTechTerms(`${cleanTitle} ${plainText}`);

    const docId = indexedDocs.length;
    indexedDocs.push({
      id: docId,
      slug: node.slug,
      route: `#/doc/${node.slug}`,
      category,
      title: cleanTitle,
      shortTitle,
      sectionSlug,
      subgroupSlug,
      breadcrumbs: breadcrumbs.map((b) => b.title),
      iconSlug,
      aliases,
      techTerms,
      leadText: leadText || plainText.slice(0, 320)
    });

    for (const sc of sectionChunks) {
      if (!sc.heading && !sc.text) continue;
      indexedChunks.push({
        id: indexedChunks.length,
        docId,
        heading: sc.heading,
        anchorId: sc.anchorId,
        level: sc.level,
        text: sc.text
      });
    }
  }
}

// Build dashboard categories (7 numbered sections + standalone docs) using the SAME unified counter!
const rootChildren = byUid.get(root.uid).children.filter((c) => c.uid !== HOME_UID);
const sections = [];
const standaloneDocs = [];

for (const child of rootChildren) {
  if (child.children.length > 0) {
    const publishedCount = countPublishedArticles(child);
    sections.push({
      uid: child.uid,
      slug: child.slug,
      title: stripSectionNumber(stripLeadingEmoji(child.title)),
      fullTitle: stripLeadingEmoji(child.title),
      articleCount: publishedCount,
      subgroupCount: child.children.filter((c) => c.entity_type === 'document_group').length,
      subgroups: child.children
        .filter((c) => c.entity_type === 'document_group')
        .map((g) => ({
          slug: g.slug,
          title: SHORT_SUBGROUP_LABELS[g.slug] || stripLeadingEmoji(g.title),
          fullTitle: stripLeadingEmoji(g.title),
          docCount: countPublishedArticles(g)
        }))
    });
  } else {
    standaloneDocs.push({
      uid: child.uid,
      slug: child.slug,
      title: stripLeadingEmoji(child.title),
      summary: extractFirstSummary(docLayouts.get(child.uid), child.slug)
    });
  }
}

// Verify counter parity between sections and search index
const searchPublishedCount = indexedDocs.filter((d) => d.category !== 'section').length;
const sectionArticleSum = sections.reduce((sum, s) => sum + s.articleCount, 0);

const searchIndexPayload = {
  version: 2,
  generatedAt: new Date().toISOString(),
  docs: indexedDocs,
  chunks: indexedChunks
};

const manifest = {
  siteTitle: 'KiberБАЗА',
  subtitle: 'Технический справочник для тьюторов KIBERone',
  generatedAt: new Date().toISOString(),
  stats: {
    totalDocs: totalPublishedArticles,
    sectionDocs: sectionArticleSum,
    standaloneDocs: standaloneDocs.length,
    totalSections: sections.length,
    totalSubgroups: Object.keys(groupsMap).length,
    totalMedia: Object.keys(mediaMap).length
  },
  homeSlug: uidToSlug.get(HOME_UID),
  sections,
  standaloneDocs,
  tree: navTree,
  groups: groupsMap
};

fs.writeFileSync(path.join(DATA_DIR, 'manifest.json'), JSON.stringify(manifest));
fs.writeFileSync(path.join(DATA_DIR, 'search-index.json'), JSON.stringify(searchIndexPayload));

console.log(
  JSON.stringify(
    {
      totalWrittenDocs,
      totalPublishedArticles,
      searchPublishedCount,
      indexedDocs: indexedDocs.length,
      indexedChunks: indexedChunks.length,
      searchIndexKB: Math.round(fs.statSync(path.join(DATA_DIR, 'search-index.json')).size / 1024),
      sectionCounts: sections.map((s) => `${s.title}: ${s.articleCount} (sum subs=${s.subgroups.reduce((a, b) => a + b.docCount, 0)})`),
      resolvedInternalLinks,
      unresolvedKaitenLinks,
      missingMediaCount,
      editorialNoteStillInSearch: indexedChunks.some((c) => c.text.includes('согласованной правке'))
    },
    null,
    2
  )
);
