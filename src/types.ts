export interface BreadcrumbItem {
  title: string;
  slug: string;
  type: 'document' | 'document_group';
}

export interface TreeNode {
  uid: string;
  type: 'group' | 'doc';
  hasOverview: boolean;
  title: string;
  shortTitle: string;
  slug: string;
  children: TreeNode[];
}

export interface DashboardSubgroup {
  slug: string;
  title: string;
  fullTitle: string;
  docCount: number;
}

export interface DashboardSection {
  uid: string;
  slug: string;
  title: string;
  fullTitle: string;
  articleCount: number;
  subgroupCount: number;
  subgroups: DashboardSubgroup[];
}

export interface StandaloneDoc {
  uid: string;
  slug: string;
  title: string;
  summary: string;
}

export interface GroupItem {
  uid: string;
  type: 'group' | 'doc';
  slug: string;
  title: string;
  summary: string;
  docCount: number;
}

export interface GroupPage {
  uid: string;
  slug: string;
  title: string;
  shortTitle: string;
  breadcrumbs: BreadcrumbItem[];
  items: GroupItem[];
}

export interface Manifest {
  siteTitle: string;
  subtitle: string;
  generatedAt: string;
  stats: {
    totalDocs: number;
    sectionDocs: number;
    standaloneDocs: number;
    totalSections: number;
    totalSubgroups: number;
    totalMedia: number;
  };
  homeSlug: string;
  sections: DashboardSection[];
  standaloneDocs: StandaloneDoc[];
  tree: TreeNode[];
  groups: Record<string, GroupPage>;
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface NavLinkRef {
  slug: string;
  title: string;
}

export interface DocSpecRow {
  label: string;
  value: string;
}

export interface DocQuickStart {
  title: string;
  text: string;
  anchorId: string;
  anchorLabel: string;
}

export interface DocPayload {
  uid: string;
  slug: string;
  title: string;
  updated: string | null;
  verificationNote: string | null;
  specs: DocSpecRow[];
  quickStart: DocQuickStart | null;
  readingMinutes: number;
  wordCount: number;
  breadcrumbs: BreadcrumbItem[];
  toc: TocItem[];
  html: string;
  prev: NavLinkRef | null;
  next: NavLinkRef | null;
}

export interface SearchEntry {
  kind: 'group' | 'doc';
  isSectionHub?: boolean;
  slug: string;
  iconSlug?: string;
  title: string;
  section: string;
  breadcrumbs: string[];
  headings: string[];
  text: string;
}
