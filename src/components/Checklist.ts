import type { DocPayload, GroupPage } from '../types';
import { SafeStorage } from '../onboarding/storage';

const storage = new SafeStorage();
const prefix = 'kiberbaza-checklist:v1:';
const marker = /^\s*(?:☐|\[ *\])\s+/u;

export const checklistGroup = 'chek-listy';

function icon(path: string) {
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

const cards: Record<string, [string, string, string]> = {
  'pered-nachalom-zanyatiya': [
    'Рабочее место, показ экрана и компьютеры учеников', 'accent',
    'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4M8 21h8M9 10l2 2 4-4'
  ],
  'pered-nachalom-novogo-modulya': [
    'Установка программ, доступы и пробный урок', 'branch-6',
    'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'
  ],
  'pered-otkrytym-zanyatiem': [
    'Сценарий, техника и показ работ родителям', 'branch-4',
    'M2 3h20M4 3v12h16V3M12 15v6M7 21l5-4 5 4M8 11l3-3 2 2 3-3'
  ],
  'posle-zaversheniya-zanyatiya': [
    'Сохранение проектов и подготовка к следующей группе', 'branch-3',
    'M3 5a2 2 0 012-2h10l6 6v10a2 2 0 01-2 2H5a2 2 0 01-2-2ZM8 3v6h7V3M8 21v-7h8v7'
  ],
  'pered-nachalom-rabochego-dnya': [
    'Расписание, материалы групп и проверка оборудования', 'branch-5',
    'M2 17h20M5 21h14M6 17a6 6 0 0112 0M12 2v6m-3-3 3-3 3 3M3 8l2 2M21 8l-2 2'
  ]
};

// Use the text, not the position. Reordering steps must not transfer a tick.
function readTasks(root: ParentNode) {
  const repeats = new Map<string, number>();
  return Array.from(root.querySelectorAll('ul > li > p:first-child')).flatMap(p => {
    const first = p.firstChild;
    if (!(first instanceof Text) || !marker.test(first.data)) return [];
    const text = p.textContent.replace(marker, '').replace(/\s+/g, ' ').trim();
    if (!text) return [];
    const n = repeats.get(text) ?? 0;
    repeats.set(text, n + 1);
    return [{ p, first, id: n + ':' + text }];
  });
}

function saved(key: string) {
  try {
    const data = JSON.parse(storage.getItem(key) ?? '[]');
    return new Set<string>(Array.isArray(data) ? data : []);
  } catch {
    return new Set<string>();
  }
}

// Subscribe only mounted views. The browser may also report a full storage clear.
window.addEventListener('storage', event => {
  if (event.key && !event.key.startsWith(prefix)) return;
  document.querySelectorAll<HTMLElement>('[data-checklist-key]').forEach(el => {
    if (!event.key || el.dataset.checklistKey === event.key) el.dispatchEvent(new Event('checklist-sync'));
  });
});

export function mountChecklistCards(root: HTMLElement, group: GroupPage, loadDoc: (slug: string) => Promise<DocPayload>) {
  root.querySelectorAll<HTMLElement>('.group-item-card').forEach((card, index) => {
    const item = group.items[index];
    if (item.type !== 'doc') return;
    const design = cards[item.slug];
    if (design) {
      const [summary, color, path] = design;
      const title = card.querySelector('.group-item-card__title')!;
      card.classList.add('check-card');
      card.style.setProperty('--card-color', `var(--${color})`);
      card.innerHTML = `<span class="check-card__icon">${icon(path)}</span>
        <span class="check-card__copy"><span class="group-item-card__summary">${summary}</span></span>
        <span class="check-card__progress"></span>${icon('M9 6l6 6-6 6')}`;
      card.querySelector('.check-card__copy')!.prepend(title);
    }
    const progress = card.querySelector<HTMLElement>('.check-card__progress');
    if (!progress) return;
    // Keep links usable independently of the optional count. Reuse the article cache.
    void loadDoc(item.slug).then(doc => {
      if (!card.isConnected) return;
      const template = document.createElement('template');
      template.innerHTML = doc.html;
      const ids = readTasks(template.content).map(t => t.id);
      if (!ids.length) return;
      const key = prefix + doc.uid;
      card.dataset.checklistKey = key;
      function update() {
        const done = saved(key);
        const count = ids.filter(id => done.has(id)).length;
        const complete = count === ids.length;
        progress!.classList.toggle('is-complete', complete);
        progress!.innerHTML = `<span>${count} из ${ids.length}</span>
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" fill="none" stroke-width="3">
            <circle cx="13" cy="13" r="10.5" stroke="var(--border-strong)"/>
            <circle cx="13" cy="13" r="10.5" stroke="currentColor" transform="rotate(-90 13 13)" pathLength="100" stroke-dasharray="${count * 100 / ids.length} 100"/>
            ${complete ? '<path stroke="currentColor" stroke-width="2" d="M8 13l3 3 6-6"/>' : ''}
          </svg>`;
      }
      card.addEventListener('checklist-sync', update);
      update();
    }, () => { /* An offline card remains a normal article link. */ });
  });
}

export function mountChecklist(prose: HTMLElement, doc: DocPayload) {
  if (!doc.html.includes('☐') && !/\[ *\]/.test(doc.html)) return;
  const tasks = readTasks(prose);
  if (!tasks.length) return;
  const key = prefix + doc.uid;
  const dedicated = doc.breadcrumbs.some(b => b.slug === checklistGroup);
  const firstList = tasks[0].p.closest('ul')!;
  const heading = firstList.previousElementSibling;
  const start = dedicated && heading?.matches('.doc-heading') ? heading : firstList;
  const panel = document.createElement('div');
  panel.className = 'check-panel';
  panel.dataset.checklistKey = key;
  panel.innerHTML = `<div class="check-panel__row">
    <strong role="status" aria-atomic="true"></strong>
    <button type="button">${icon('M3 4v6h6M3 10a9 9 0 119 11 9 9 0 01-8-5')}<span></span></button>
    </div><div class="check-panel__track" aria-hidden="true">${'<i></i>'.repeat(tasks.length)}</div>
    <small hidden>Отметки сохраняются только до перезагрузки страницы.</small>`;
  start.before(panel);
  const status = panel.querySelector('strong')!;
  const reset = panel.querySelector('button')!;
  const segments = panel.querySelectorAll('i');
  const sections = new Map<HTMLUListElement, HTMLInputElement[]>();
  const inputs = tasks.map(({ p, first }) => {
    const list = p.closest('ul')!;
    list.classList.add('check-list');
    p.parentElement!.classList.add('check-item');
    const label = document.createElement('label');
    label.innerHTML = `<input type="checkbox" autocomplete="off"><span class="check-box">${icon('M5 12l5 5L19 7')}</span><span></span>`;
    first.data = first.data.replace(marker, '');
    label.lastElementChild!.append(...p.childNodes);
    p.replaceWith(label);
    const input = label.querySelector('input')!;
    if (!sections.has(list)) sections.set(list, []);
    sections.get(list)!.push(input);
    return input;
  });
  const counters: Array<{ counter: HTMLElement; group: HTMLInputElement[] }> = [];
  if (sections.size > 1) sections.forEach((group, list) => {
    const h = list.previousElementSibling;
    if (!h?.matches('.doc-heading')) return;
    const counter = document.createElement('span');
    counter.className = 'check-count';
    h.append(counter);
    counters.push({ counter, group });
  });

  let undo: string[] | null = null;
  const checkedIds = () => tasks.filter((_, i) => inputs[i].checked).map(t => t.id);
  function paint() {
    const done = checkedIds().length;
    const complete = done === inputs.length;
    panel.classList.toggle('is-complete', complete);
    status.textContent = `${complete ? 'Всё готово!' : 'Выполнено'} ${done} из ${inputs.length}`;
    reset.disabled = !done && !undo;
    reset.querySelector('span')!.textContent = undo ? 'Отменить сброс' : 'Сбросить';
    panel.querySelector('small')!.hidden = storage.isPersistent;
    segments.forEach((part, i) => part.classList.toggle('filled', i < done));
    counters.forEach(({ counter, group }) => {
      const count = group.filter(i => i.checked).length;
      counter.textContent = `${count} / ${group.length}`;
      counter.classList.toggle('is-complete', count === group.length);
    });
  }
  function apply(ids: Set<string>) {
    inputs.forEach((input, i) => { input.checked = ids.has(tasks[i].id); });
    paint();
  }
  function save() {
    const ids = checkedIds();
    if (ids.length) storage.setItem(key, JSON.stringify(ids));
    else storage.removeItem(key);
    paint();
  }
  inputs.forEach(input => input.addEventListener('change', () => {
    undo = null;
    save();
  }));
  reset.addEventListener('click', () => {
    const restore = undo;
    undo = restore ? null : checkedIds();
    apply(new Set(restore ?? []));
    save();
  });
  panel.addEventListener('checklist-sync', () => {
    undo = null;
    apply(saved(key));
  });
  apply(saved(key));
}
