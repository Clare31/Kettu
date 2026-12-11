import {
  displayTitle,
  type CatalogServer,
  type CatalogSkill,
  type MarketCatalog,
  type MarketSkills,
} from '@shared/marketplace'
import { nativePluginLocaleText, type NativePluginRecord } from '@shared/native-plugins'
import type { WireWorkflowEntry } from '@shared/workflow'
import { currentLocale } from '@renderer/lib/i18n'
import type { MarketSearchState } from '@renderer/stores/marketplace'
import {
  catalogServers,
  fromCatalog,
  itemKey,
  matchesQuery,
  matchesText,
  skillMatches,
} from './model'
import { nativePluginItemKey } from './native-plugin-hooks'
import {
  kettuPluginSubject,
  serverSubject,
  skillSubject,
  workflowSubject,
  type TileSubject,
} from './tile-art'
import {
  kettuPublisher,
  workflowDescription,
  workflowMatches,
  workflowName,
} from './workflow-model'

export type DiscoverKind = 'all' | 'plugins' | 'skills' | 'mcp' | 'workflow'
export type DiscoverUseGroup = 'development' | 'design' | 'documents' | 'bots'
export const DISCOVER_USE_ORDER: readonly DiscoverUseGroup[] = [
  'development',
  'design',
  'documents',
  'bots',
]

export type DiscoverEntry =
  | { kind: 'mcp'; key: string; title: string; subject: TileSubject; server: CatalogServer }
  | { kind: 'skill'; key: string; title: string; subject: TileSubject; skill: CatalogSkill }
  | {
      kind: 'workflow'
      key: string
      title: string
      subject: TileSubject
      workflow: WireWorkflowEntry
    }
  | { kind: 'native'; key: string; title: string; subject: TileSubject; plugin: NativePluginRecord }

export interface DiscoverSources {
  catalog: MarketCatalog | null
  catalogPending: boolean
  skills: MarketSkills | null
  skillsPending: boolean
  workflows: WireWorkflowEntry[]
  workflowsPending: boolean
  nativePlugins: NativePluginRecord[]
  search: MarketSearchState | null
}

export interface DiscoverSectionModel {
  id: string
  titleKey: string
  subtitleKey?: string
  showCount?: boolean
  previewLimit?: number
  entries: DiscoverEntry[]
  pending: number
}

export const mcpEntry = (server: CatalogServer): DiscoverEntry => ({
  kind: 'mcp',
  key: itemKey({ kind: 'mcp', id: server.id }),
  title: server.title,
  subject: serverSubject(server),
  server,
})

export const skillEntry = (skill: CatalogSkill): DiscoverEntry => ({
  kind: 'skill',
  key: itemKey({ kind: 'skill', id: skill.id }),
  title: displayTitle(skill.name),
  subject: skillSubject(skill.name),
  skill,
})

export const workflowEntry = (
  workflow: WireWorkflowEntry,
  locale: string = currentLocale(),
): DiscoverEntry => ({
  kind: 'workflow',
  key: itemKey({ kind: 'workflow', id: workflow.id }),
  title: workflowName(workflow, locale),
  subject: workflowSubject(workflow),
  workflow,
})

export const nativePluginEntry = (
  plugin: NativePluginRecord,
  locale: string = currentLocale(),
): DiscoverEntry => ({
  kind: 'native',
  key: nativePluginItemKey(plugin.id),
  title: nativePluginLocaleText(plugin.manifest, locale).title,
  subject: kettuPluginSubject({ name: plugin.manifest.name }),
  plugin,
})

export function isVerifiedPublisher(entry: DiscoverEntry): boolean {
  switch (entry.kind) {
    case 'mcp':
      return entry.server.official
    case 'skill':
      return (
        entry.skill.official || entry.skill.trust === 'official' || entry.skill.trust === 'verified'
      )
    case 'native':
      return entry.plugin.manifest.official
    case 'workflow':
      return kettuPublisher(entry.workflow) !== null
  }
}

export function formatPublisherLabel(handle: string, official: boolean): string {
  if (official && (handle === 'kettu-labs' || handle === 'kettu')) return 'Kettu'
  return handle.startsWith('@') ? handle : `@${handle}`
}

function mcpUseGroup(sectionId: string, server: CatalogServer): DiscoverUseGroup {
  const text = `${server.id} ${server.title} ${server.description}`.toLowerCase()
  if (/(slack|discord|telegram|feishu|lark|ntfy|pagerduty|bot|alert|webhook|notify)/.test(text)) {
    return 'bots'
  }
  if (sectionId === 'design' || /(figma|canva|framer|sketch|shadcn|storybook|ui\b)/.test(text)) {
    return 'design'
  }
  if (
    sectionId === 'data' ||
    sectionId === 'productivity' ||
    /(notion|pdf|docx|xlsx|pptx|sheet|airtable|postgres|sqlite|mysql|snowflake|bigquery|drive|confluence|docs)/.test(
      text,
    )
  ) {
    return 'documents'
  }
  return 'development'
}

function skillUseGroup(skill: CatalogSkill): DiscoverUseGroup {
  const cat = skill.category
  if (cat === 'design' || cat === 'frontend') return 'design'
  if (cat === 'documents' || cat === 'research') return 'documents'
  if (cat === 'automation') return 'bots'
  const text = `${skill.name} ${skill.description}`.toLowerCase()
  if (/(figma|design|shadcn|ui|css|tailwind|frontend|brand)/.test(text)) return 'design'
  if (/(pdf|docx|xlsx|pptx|spreadsheet|document|word|excel|slides|notion|csv)/.test(text))
    return 'documents'
  if (/(bot|alert|telegram|discord|feishu|slack|notify|webhook)/.test(text)) return 'bots'
  return 'development'
}

function buildFeatured(src: DiscoverSources, locale: string): DiscoverEntry[] {
  const buckets = [
    (
      src.catalog?.sections.find((s) => s.id === 'featured')?.items ??
      catalogServers(src.catalog).filter((s) => s.official)
    ).map(mcpEntry),
    src.nativePlugins.filter((p) => p.manifest.official).map((p) => nativePluginEntry(p, locale)),
    (src.skills?.catalog ?? []).filter((s) => s.official || s.trust === 'official').map(skillEntry),
    src.workflows.filter((w) => kettuPublisher(w) !== null).map((w) => workflowEntry(w, locale)),
  ]
  const indices = buckets.map(() => 0)
  const picks: DiscoverEntry[] = []
  const seen = new Set<string>()
  while (picks.length < 6) {
    let progressed = false
    for (let b = 0; b < buckets.length && picks.length < 6; b++) {
      const bucket = buckets[b]!
      while (indices[b]! < bucket.length) {
        const entry = bucket[indices[b]!]!
        indices[b]!++
        if (seen.has(entry.key)) continue
        seen.add(entry.key)
        picks.push(entry)
        progressed = true
        break
      }
    }
    if (!progressed) break
  }
  return picks
}

export function buildDiscoverAllSections(
  src: DiscoverSources,
  locale: string = currentLocale(),
): DiscoverSectionModel[] {
  const featured = buildFeatured(src, locale)
  const featuredKeys = new Set(featured.map((entry) => entry.key))
  const groups: Record<DiscoverUseGroup, DiscoverEntry[]> = {
    development: [],
    design: [],
    documents: [],
    bots: [],
  }
  const seenMcp = new Set<string>()
  for (const section of src.catalog?.sections ?? []) {
    for (const server of section.items) {
      if (seenMcp.has(server.id)) continue
      seenMcp.add(server.id)
      const entry = mcpEntry(server)
      if (!featuredKeys.has(entry.key)) groups[mcpUseGroup(section.id, server)].push(entry)
    }
  }
  for (const plugin of src.nativePlugins) {
    const entry = nativePluginEntry(plugin, locale)
    if (!featuredKeys.has(entry.key)) groups.bots.push(entry)
  }
  const orderedSkills = [...(src.skills?.catalog ?? [])].sort(
    (a, b) => Number(b.official) - Number(a.official) || a.name.localeCompare(b.name),
  )
  for (const skill of orderedSkills) {
    const entry = skillEntry(skill)
    if (!featuredKeys.has(entry.key)) groups[skillUseGroup(skill)].push(entry)
  }
  const sections: DiscoverSectionModel[] = []
  if (featured.length || src.catalogPending || src.skillsPending) {
    sections.push({
      id: 'featured',
      titleKey: 'redesign.sections.featured',
      subtitleKey: 'redesign.sections.featuredSub',
      entries: featured,
      pending: featured.length === 0 ? 6 : 0,
      previewLimit: 6,
    })
  }
  const meta: Record<
    DiscoverUseGroup,
    { titleKey: string; subtitleKey?: string; preview: number }
  > = {
    development: { titleKey: 'redesign.sections.development', preview: 6 },
    design: { titleKey: 'redesign.sections.design', preview: 3 },
    documents: { titleKey: 'redesign.sections.documents', preview: 3 },
    bots: {
      titleKey: 'redesign.sections.bots',
      subtitleKey: 'redesign.sections.botsSub',
      preview: 3,
    },
  }
  for (const group of DISCOVER_USE_ORDER) {
    if (!groups[group].length) continue
    sections.push({
      id: `use-${group}`,
      titleKey: meta[group].titleKey,
      subtitleKey: meta[group].subtitleKey,
      showCount: true,
      previewLimit: meta[group].preview,
      entries: groups[group],
      pending: 0,
    })
  }
  const workflows = src.workflows
    .map((w) => workflowEntry(w, locale))
    .filter((w) => !featuredKeys.has(w.key))
  if (workflows.length) {
    sections.push({
      id: 'workflows',
      titleKey: 'kind.workflow',
      showCount: true,
      previewLimit: 6,
      entries: workflows,
      pending: 0,
    })
  }
  return sections
}

export function buildWorkflowDiscoverSections(
  src: DiscoverSources,
  locale: string = currentLocale(),
): DiscoverSectionModel[] {
  return [
    {
      id: 'workflows',
      titleKey: 'kind.workflow',
      showCount: true,
      previewLimit: 6,
      entries: src.workflows.map((w) => workflowEntry(w, locale)),
      pending: src.workflowsPending ? 6 : 0,
    },
  ]
}

export function buildKindDiscoverSections(
  src: DiscoverSources,
  kind: Exclude<DiscoverKind, 'all' | 'workflow'>,
  locale: string = currentLocale(),
): DiscoverSectionModel[] {
  if (kind === 'plugins') {
    return [
      {
        id: 'plugins-kettu',
        titleKey: 'sections.plugins',
        showCount: true,
        entries: src.nativePlugins.map((p) => nativePluginEntry(p, locale)),
        pending: 0,
      },
    ]
  }
  if (kind === 'skills') {
    const catalog = [...(src.skills?.catalog ?? [])].sort(
      (a, b) => Number(b.official) - Number(a.official) || a.name.localeCompare(b.name),
    )
    return [
      {
        id: 'skills-catalog',
        titleKey: 'sections.skills',
        showCount: true,
        entries: catalog.map(skillEntry),
        pending: !src.skills && src.skillsPending ? 6 : 0,
      },
    ]
  }
  return [
    {
      id: 'mcp-catalog',
      titleKey: 'sections.mcp',
      showCount: true,
      entries: catalogServers(src.catalog).map(mcpEntry),
      pending: !src.catalog && src.catalogPending ? 6 : 0,
    },
  ]
}

export interface SearchBuckets {
  byKind: Record<Exclude<DiscoverKind, 'all'>, DiscoverEntry[]>
  all: DiscoverEntry[]
  counts: Record<DiscoverKind, number>
  pending: boolean
}

export function buildSearchBuckets(
  src: DiscoverSources,
  query: string,
  registry: string | null,
  locale: string = currentLocale(),
): SearchBuckets {
  const plugins = src.nativePlugins
    .filter((plugin) => {
      const text = nativePluginLocaleText(plugin.manifest, locale)
      return matchesText(
        [plugin.manifest.name, text.title, text.description, plugin.manifest.publisher],
        query,
      )
    })
    .map((p) => nativePluginEntry(p, locale))
  const skills = (src.skills?.catalog ?? [])
    .filter((skill) => skillMatches(skill, query))
    .map(skillEntry)
  const mcp: DiscoverEntry[] = []
  const seenMcp = new Set<string>()
  for (const server of catalogServers(src.catalog)) {
    if (!matchesQuery(fromCatalog(server), query)) continue
    seenMcp.add(server.id)
    mcp.push(mcpEntry(server))
  }
  if (registry !== null) {
    const search = src.search?.query === registry ? src.search : null
    for (const server of search?.result?.items ?? search?.previousResult?.items ?? []) {
      if (seenMcp.has(server.id)) continue
      seenMcp.add(server.id)
      mcp.push(mcpEntry(server))
    }
  }
  const workflow = src.workflows
    .filter((w) => workflowMatches(w, query, locale))
    .map((w) => workflowEntry(w, locale))
  const all = [...mcp, ...plugins, ...skills, ...workflow].sort(
    (a, b) => Number(isVerifiedPublisher(b)) - Number(isVerifiedPublisher(a)),
  )
  return {
    byKind: { plugins, skills, mcp, workflow },
    all,
    counts: {
      all: all.length,
      plugins: plugins.length,
      skills: skills.length,
      mcp: mcp.length,
      workflow: workflow.length,
    },
    pending: Boolean(src.search?.query === registry && src.search.loading && all.length === 0),
  }
}

export function entryDescription(
  entry: DiscoverEntry,
  locale: string = currentLocale(),
): string | null {
  switch (entry.kind) {
    case 'mcp':
      return entry.server.description || null
    case 'skill':
      return entry.skill.description || null
    case 'workflow':
      return entry.workflow.workflow
        ? workflowDescription(entry.workflow, locale)
        : (entry.workflow.problems[0]?.message ?? null)
    case 'native': {
      const text = nativePluginLocaleText(entry.plugin.manifest, locale)
      return text.summary ?? text.description ?? null
    }
  }
}
