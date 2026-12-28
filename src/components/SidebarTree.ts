import type { TreeNode } from '../types';
import { renderCategoryIcon } from './Icons';

const OPEN_BRANCHES_KEY = 'kiberbaza-open-branches';
const COLLAPSED_KEY = 'kiberbaza-sidebar-collapsed';

function loadOpenBranches(): Set<string> {
  try {
    const raw = localStorage.getItem(OPEN_BRANCHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    }
  } catch {
    // ignore
  }
  return new Set();
}

function saveOpenBranches(set: Set<string>) {
  try {
    localStorage.setItem(OPEN_BRANCHES_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

function findAncestorUids(nodes: TreeNode[], targetRoute: string, trail: string[] = []): string[] | null {
  for (const node of nodes) {
    const nodeRoute = node.type === 'group' ? `#/group/${node.slug}` : `#/doc/${node.slug}`;
    if (nodeRoute === targetRoute) return trail;
    if (node.children.length > 0) {
      const found = findAncestorUids(node.children, targetRoute, [...trail, node.uid]);
      if (found) return found;
    }
  }
  return null;
}

function createChevronSvg(): string {
  return '<svg class="nav-branch__chev-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
}

function isElementVisibleInScrollContainer(el: HTMLElement, container: HTMLElement): boolean {
  const elRect = el.getBoundingClientRect();
  const cRect = container.getBoundingClientRect();
  return elRect.top >= cRect.top + 8 && elRect.bottom <= cRect.bottom - 8;
}

export interface SidebarController {
  setActiveRoute(route: string, isInitialOrDirect?: boolean): void;
  closeMobileDrawer(): void;
  collapseAllBranches(): void;
}

export function initSidebar(params: {
  tree: TreeNode[];
  desktopContainer: HTMLElement;
  desktopScrollContainer: HTMLElement;
  mobileContainer: HTMLElement;
  mobileDialog: HTMLDialogElement;
  mobileOpenBtn: HTMLButtonElement;
  mobileCloseBtn: HTMLButtonElement;
  collapseBtn: HTMLButtonElement;
  collapseAllBtns: (HTMLButtonElement | null)[];
  workspaceLayout: HTMLElement;
  appShell: HTMLElement;
  onOpenOnboarding?: (trigger?: HTMLElement | null) => void;
}): SidebarController {
  const {
    tree,
    desktopContainer,
    desktopScrollContainer,
    mobileContainer,
    mobileDialog,
    mobileOpenBtn,
    mobileCloseBtn,
    collapseBtn,
    collapseAllBtns,
    workspaceLayout,
    appShell,
    onOpenOnboarding
  } = params;

  const openBranches = loadOpenBranches();
  const desktopMq = window.matchMedia('(min-width: 1024px)');
  let desktopRendered = false;
  let mobileRendered = false;
  let currentActiveRoute = '#/';

  const sectionNodes = tree.filter((n) => n.children.length > 0);
  const standaloneNodes = tree.filter((n) => n.children.length === 0 && n.slug !== 'novomu-tyutoru');

  function getMountedRoots(): HTMLElement[] {
    const roots: HTMLElement[] = [];
    if (desktopRendered) roots.push(desktopContainer);
    if (mobileRendered) roots.push(mobileContainer);
    return roots;
  }

  function updateCollapseAllButtons() {
    const hasOpen = openBranches.size > 0;
    for (const btn of collapseAllBtns) {
      if (btn) btn.disabled = !hasOpen;
    }
  }

  function setBranchState(uid: string, open: boolean) {
    if (open) openBranches.add(uid);
    else openBranches.delete(uid);
    saveOpenBranches(openBranches);

    const selector = `.nav-branch[data-uid="${CSS.escape(uid)}"]`;
    for (const rootEl of getMountedRoots()) {
      const branch = rootEl.querySelector<HTMLElement>(selector);
      if (!branch) continue;
      branch.classList.toggle('is-open', open);
      const toggleBtn = branch.querySelector<HTMLButtonElement>(':scope > .nav-branch__row button[aria-expanded]');
      if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(open));
      const collapse = branch.querySelector<HTMLElement>(':scope > .nav-branch__collapse');
      if (collapse) collapse.setAttribute('aria-hidden', String(!open));
    }
    updateCollapseAllButtons();
  }

  function collapseAllBranches() {
    if (openBranches.size === 0) return;
    openBranches.clear();
    saveOpenBranches(openBranches);

    for (const rootEl of getMountedRoots()) {
      rootEl.querySelectorAll<HTMLElement>('.nav-branch.is-open').forEach((branch) => {
        branch.classList.remove('is-open');
        const toggleBtn = branch.querySelector<HTMLButtonElement>(':scope > .nav-branch__row button[aria-expanded]');
        if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
        const collapse = branch.querySelector<HTMLElement>(':scope > .nav-branch__collapse');
        if (collapse) collapse.setAttribute('aria-hidden', 'true');
      });
    }
    updateCollapseAllButtons();
  }

  function renderNodes(container: HTMLElement, isMobile: boolean) {
    container.innerHTML = '';

    function buildBranch(node: TreeNode, depth: number): HTMLElement {
      const route = node.type === 'group' ? `#/group/${node.slug}` : `#/doc/${node.slug}`;

      if (node.children.length > 0) {
        const isOpen = openBranches.has(node.uid);
        const branch = document.createElement('div');
        branch.className = `nav-branch${isOpen ? ' is-open' : ''}`;
        branch.dataset.uid = node.uid;

        const row = document.createElement('div');
        row.className = 'nav-branch__row';
        row.dataset.route = route;

        const iconHtml = renderCategoryIcon(node.slug, {
          size: depth === 0 ? 17 : 15,
          subtle: depth > 0
        });

        if (node.hasOverview) {
          const chevBtn = document.createElement('button');
          chevBtn.type = 'button';
          chevBtn.className = 'nav-branch__chev-btn';
          chevBtn.setAttribute('aria-expanded', String(isOpen));
          chevBtn.setAttribute('aria-label', `Раскрыть раздел «${node.shortTitle}»`);
          chevBtn.innerHTML = createChevronSvg();
          chevBtn.addEventListener('click', () => {
            setBranchState(node.uid, !openBranches.has(node.uid));
          });

          const link = document.createElement('a');
          link.className = 'nav-branch__link';
          link.href = route;
          link.title = node.title;
          link.innerHTML = `${iconHtml}<span></span>`;
          link.querySelector('span')!.textContent = node.shortTitle;
          link.addEventListener('click', () => {
            if (!openBranches.has(node.uid)) {
              setBranchState(node.uid, true);
            }
            if (isMobile) closeMobileDrawer();
          });

          row.append(chevBtn, link);
        } else {
          const fullBtn = document.createElement('button');
          fullBtn.type = 'button';
          fullBtn.className = 'nav-branch__toggle-full';
          fullBtn.setAttribute('aria-expanded', String(isOpen));
          fullBtn.title = node.title;
          fullBtn.innerHTML = `${createChevronSvg()}${iconHtml}<span></span>`;
          fullBtn.querySelector('span')!.textContent = node.shortTitle;
          fullBtn.addEventListener('click', () => {
            setBranchState(node.uid, !openBranches.has(node.uid));
          });
          row.append(fullBtn);
        }

        const collapse = document.createElement('div');
        collapse.className = 'nav-branch__collapse';
        collapse.setAttribute('aria-hidden', String(!isOpen));

        const collapseInner = document.createElement('div');
        collapseInner.className = 'nav-branch__collapse-inner';

        const childrenWrap = document.createElement('div');
        childrenWrap.className = 'nav-branch__children';
        for (const child of node.children) {
          childrenWrap.appendChild(buildBranch(child, depth + 1));
        }

        collapseInner.appendChild(childrenWrap);
        collapse.appendChild(collapseInner);
        branch.append(row, collapse);
        return branch;
      }

      const leaf = document.createElement('a');
      leaf.className = 'nav-leaf';
      leaf.href = route;
      leaf.dataset.route = route;
      leaf.title = node.title;

      if (depth === 0) {
        leaf.innerHTML = `${renderCategoryIcon(node.slug, { size: 16, subtle: true })}<span></span>`;
        leaf.querySelector('span')!.textContent = node.shortTitle;
      } else {
        leaf.textContent = node.shortTitle;
      }

      if (isMobile) {
        leaf.addEventListener('click', () => closeMobileDrawer());
      }
      return leaf;
    }

    for (const node of sectionNodes) {
      container.appendChild(buildBranch(node, 0));
    }

    if (standaloneNodes.length > 0) {
      const divider = document.createElement('div');
      divider.className = 'nav-divider';
      divider.textContent = 'Справочник и сервисы';
      container.appendChild(divider);

      for (const node of standaloneNodes) {
        container.appendChild(buildBranch(node, 0));
      }

      if (onOpenOnboarding) {
        const tourBtn = document.createElement('button');
        tourBtn.type = 'button';
        tourBtn.className = 'nav-leaf nav-leaf--action';
        tourBtn.dataset.onboardingTrigger = '1';
        tourBtn.title = 'Открыть интерактивное знакомство с KiberБАЗОЙ';
        tourBtn.innerHTML = `${renderCategoryIcon('znakomstvo-s-saytom', { size: 16, subtle: true })}<span>Знакомство с сайтом</span>`;
        tourBtn.addEventListener('click', () => {
          if (isMobile) closeMobileDrawer();
          onOpenOnboarding(tourBtn);
        });
        container.appendChild(tourBtn);
      }
    }
  }

  function syncActiveClassInRoot(rootEl: HTMLElement, normalized: string) {
    rootEl.querySelectorAll('.is-active').forEach((el) => el.classList.remove('is-active'));
    if (normalized !== '#/') {
      const escaped = CSS.escape(normalized);
      rootEl.querySelectorAll<HTMLElement>(`[data-route="${escaped}"]`).forEach((el) => {
        el.classList.add('is-active');
      });
    }
  }

  function ensureDesktopRendered() {
    if (desktopRendered) return;
    desktopRendered = true;
    renderNodes(desktopContainer, false);
    syncActiveClassInRoot(desktopContainer, currentActiveRoute);
  }

  function ensureMobileRendered() {
    if (mobileRendered) return;
    mobileRendered = true;
    renderNodes(mobileContainer, true);
    syncActiveClassInRoot(mobileContainer, currentActiveRoute);
  }

  // Lazy DOM optimization: mount ONLY the desktop tree on desktop;
  // mobile drawer tree mounts on demand when opened (saves ~722 DOM nodes on desktop, ~1444 on initial mobile!)
  if (desktopMq.matches) {
    ensureDesktopRendered();
  }

  desktopMq.addEventListener('change', (ev) => {
    if (ev.matches) {
      ensureDesktopRendered();
      setActiveRoute(currentActiveRoute, true);
    }
  });

  updateCollapseAllButtons();

  for (const btn of collapseAllBtns) {
    btn?.addEventListener('click', collapseAllBranches);
  }

  // Desktop Smooth Sidebar Collapse (edge toggle button)
  let isCollapsed = false;
  try {
    isCollapsed = localStorage.getItem(COLLAPSED_KEY) === '1';
  } catch {
    isCollapsed = false;
  }

  function applyCollapsed(collapsed: boolean) {
    isCollapsed = collapsed;
    workspaceLayout.classList.toggle('is-sidebar-collapsed', collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute(
      'aria-label',
      collapsed ? 'Раскрыть боковое меню' : 'Свернуть боковое меню'
    );
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }

  applyCollapsed(isCollapsed);
  collapseBtn.addEventListener('click', () => applyCollapsed(!isCollapsed));

  // Mobile drawer using native <dialog> + inert background
  function openMobileDrawer() {
    if (mobileDialog.open) return;
    ensureMobileRendered();
    appShell.inert = true;
    mobileOpenBtn.setAttribute('aria-expanded', 'true');
    mobileDialog.showModal();
  }

  function closeMobileDrawer() {
    if (!mobileDialog.open) return;
    mobileDialog.close();
  }

  mobileDialog.addEventListener('close', () => {
    appShell.inert = false;
    mobileOpenBtn.setAttribute('aria-expanded', 'false');
    mobileOpenBtn.focus();
  });

  mobileDialog.addEventListener('click', (e) => {
    if (e.target === mobileDialog) closeMobileDrawer();
  });

  mobileOpenBtn.addEventListener('click', openMobileDrawer);
  mobileCloseBtn.addEventListener('click', closeMobileDrawer);

  mobileDialog.querySelectorAll<HTMLAnchorElement>('.sidebar__home-link').forEach((a) => {
    a.addEventListener('click', closeMobileDrawer);
  });

  function setActiveRoute(route: string, isInitialOrDirect = false) {
    const normalized = route || '#/';
    currentActiveRoute = normalized;
    const ancestors = findAncestorUids(tree, normalized) || [];

    for (const uid of ancestors) {
      if (!openBranches.has(uid)) {
        setBranchState(uid, true);
      }
    }

    document
      .querySelectorAll('.sidebar__home-link.is-active')
      .forEach((el) => el.classList.remove('is-active'));

    for (const rootEl of getMountedRoots()) {
      syncActiveClassInRoot(rootEl, normalized);
    }

    document.querySelectorAll<HTMLElement>('[data-nav-home]').forEach((el) => {
      el.classList.toggle('is-active', normalized === '#/');
    });

    if (normalized !== '#/') {
      const escaped = CSS.escape(normalized);
      document
        .querySelectorAll<HTMLElement>(`.sidebar__home-link[data-route="${escaped}"]`)
        .forEach((el) => el.classList.add('is-active'));

      if (desktopRendered) {
        const desktopActive = desktopScrollContainer.querySelector<HTMLElement>(
          `[data-route="${escaped}"]`
        );
        if (
          desktopActive &&
          (isInitialOrDirect || !isElementVisibleInScrollContainer(desktopActive, desktopScrollContainer))
        ) {
          desktopActive.scrollIntoView({ block: 'nearest' });
        }
      }
    }
  }

  return { setActiveRoute, closeMobileDrawer, collapseAllBranches };
}
