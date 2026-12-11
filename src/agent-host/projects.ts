// Recent project folders, kept in state/projects.json.

import { realpath as fsRealpath, stat } from 'node:fs/promises'
import path from 'node:path'
import {
  MAX_PINNED_PROJECT_ORDER,
  MAX_SESSION_ORDER,
  PINNED_NO_PROJECT_KEY,
  type NoProject,
  type PinnedSessionSortMode,
  type Project,
  type SessionSortMode,
} from '@shared/agent-host'
import { validateProjectIcon, type ProjectIcon } from '@shared/project-icon'
import { validateProjectScripts, type ProjectScript } from '@shared/project-scripts'
import type { Platform } from '@shared/platform'
import { invalidParams, notFound } from './errors'
import { t } from './i18n'
import { canonicalizePath, folderName, isAbsolutePath, pathKey } from './paths'
import type { JsonFile, ProjectRecord, ProjectsFile } from './storage'

export const PROJECT_NAME_MAX = 200
export const MAX_PROJECT_FOLDERS = 50

export interface ProjectsDeps {
  file: JsonFile<ProjectsFile>
  platform: Platform
  now?: () => number
  realpath?: (value: string) => Promise<string>
  isDirectory?: (value: string) => Promise<boolean>
}

export interface ProjectUpdate {
  name?: string | null
  folders?: string[]
  icon?: ProjectIcon | null
  scripts?: ProjectScript[]
}

async function isDirectory(value: string): Promise<boolean> {
  try {
    return (await stat(value)).isDirectory()
  } catch {
    return false
  }
}

export class Projects {
  private records: ProjectRecord[] = []
  private noProjectPinnedAt: number | undefined
  private noProjectSessionSort: SessionSortMode | undefined
  private noProjectSessionOrder: string[] | undefined
  private pinnedSessionSort: PinnedSessionSortMode | undefined
  private pinnedSessionOrder: string[] | undefined
  private pinnedProjectOrder: string[] | undefined
  private missing = new Map<string, boolean>()
  private listeners = new Set<(projects: Project[], noProject: NoProject) => void>()
  private readonly now: () => number
  private readonly realpath: (value: string) => Promise<string>
  private readonly isDirectory: (value: string) => Promise<boolean>
  constructor(private readonly deps: ProjectsDeps) {
    this.now = deps.now ?? Date.now
    this.realpath = deps.realpath ?? ((value) => fsRealpath(value))
    this.isDirectory = deps.isDirectory ?? isDirectory
  }

  async load(): Promise<void> {
    const file = await this.deps.file.load()
    this.records = file.projects.map((record) => {
      const seen = new Set<string>([this.key(record.path)])
      const folders = (record.folders ?? []).filter((folder) => {
        const key = this.key(folder)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      return {
        ...record,
        folders,
      }
    })
    for (const record of this.records) {
      if (record.folders && record.folders.length === 0) delete record.folders
    }
    this.noProjectPinnedAt = file.noProjectPinnedAt
    this.noProjectSessionSort = file.noProjectSessionSort
    this.noProjectSessionOrder = file.noProjectSessionOrder
      ? [...file.noProjectSessionOrder]
      : undefined
    this.pinnedSessionSort = file.pinnedSessionSort
    this.pinnedSessionOrder = file.pinnedSessionOrder ? [...file.pinnedSessionOrder] : undefined
    const loadedPinnedOrder = this.normalizePinnedProjectOrder(file.pinnedProjectOrder ?? [])
    this.pinnedProjectOrder = loadedPinnedOrder.length > 0 ? loadedPinnedOrder : undefined
    await this.refreshMissing(false)
  }

  private key(value: string): string {
    return pathKey(value, this.deps.platform)
  }

  private toProject(record: ProjectRecord): Project {
    const extra = record.folders ?? []
    const all = [record.path, ...extra]
    const missingFolders =
      extra.length > 0 ? all.filter((folder) => this.missing.get(this.key(folder)) ?? false) : []
    return {
      path: record.path,
      name: record.name,
      ...(record.customName ? { customName: true as const } : {}),
      ...(record.icon ? { icon: { ...record.icon } } : {}),
      ...(extra.length > 0 ? { folders: all } : {}),
      ...(missingFolders.length > 0 ? { missingFolders } : {}),
      missing: this.missing.get(this.key(record.path)) ?? false,
      lastOpenedAt: record.lastOpenedAt,
      pinnedAt: record.pinnedAt ?? null,
      archivedAt: record.archivedAt ?? null,
      order: record.order ?? null,
      sessionSort: record.sessionSort ?? 'activity',
      ...(record.sessionOrder && record.sessionOrder.length > 0
        ? { sessionOrder: [...record.sessionOrder] }
        : {}),
      ...(record.scripts && record.scripts.length > 0
        ? { scripts: record.scripts.map((script) => ({ ...script })) }
        : {}),
    }
  }

  list(): Project[] {
    return this.ordered().map((record) => this.toProject(record))
  }

  async matchOpen(value: string): Promise<ProjectRecord> {
    const record = this.find(value)
    if (!record) throw notFound(t('project.noProject', { path: value }))
    return record
  }

  /** The user's order once they moved a project, the latest opened first until then. */
  private ordered(): ProjectRecord[] {
    if (!this.records.some((record) => record.order !== undefined)) {
      return [...this.records].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
    }
    // A record without a place, such as one an older version added, goes after the others.
    return [...this.records].sort(
      (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.addedAt - b.addedAt,
    )
  }

  /** The No project group, which holds the sessions started without a project. */
  noProject(): NoProject {
    return {
      pinnedAt: this.noProjectPinnedAt ?? null,
      sessionSort: this.noProjectSessionSort ?? 'activity',
      ...(this.noProjectSessionOrder && this.noProjectSessionOrder.length > 0
        ? { sessionOrder: [...this.noProjectSessionOrder] }
        : {}),
      pinnedSessionSort: this.pinnedSessionSort ?? 'pin',
      ...(this.pinnedSessionOrder && this.pinnedSessionOrder.length > 0
        ? { pinnedSessionOrder: [...this.pinnedSessionOrder] }
        : {}),
      pinnedProjectOrder:
        this.pinnedProjectOrder && this.pinnedProjectOrder.length > 0
          ? [...this.pinnedProjectOrder]
          : null,
    }
  }

  /** All folders associated with a project record, primary folder first. */
  foldersOf(record: ProjectRecord): string[] {
    return record.folders && record.folders.length > 0
      ? [record.path, ...record.folders]
      : [record.path]
  }

  /** All folders across every registered project (primary + additional), deduplicated. */
  paths(): string[] {
    const out = new Map<string, string>()
    for (const record of this.records) {
      for (const folder of this.foldersOf(record)) {
        const key = this.key(folder)
        if (!out.has(key)) out.set(key, folder)
      }
    }
    return [...out.values()]
  }

  terminalPaths(): string[] {
    return this.paths()
  }

  /** Matches a project strictly by its primary path. */
  findPrimary(value: string): ProjectRecord | undefined {
    const key = this.key(value)
    return this.records.find((record) => this.key(record.path) === key)
  }

  /** Matches a project by its primary path or any of its associated source folders. */
  find(value: string): ProjectRecord | undefined {
    const key = this.key(value)
    return (
      this.records.find((record) => this.key(record.path) === key) ??
      this.records.find((record) => record.folders?.some((folder) => this.key(folder) === key))
    )
  }

  /**
   * The canonical path of an existing folder, for any request that names one. Rejects
   * relative paths, missing paths and files with `invalid_params`.
   */
  async resolveDirectory(value: string): Promise<string> {
    if (!isAbsolutePath(value, this.deps.platform)) {
      throw invalidParams(t('project.notAbsolute'))
    }
    let canonical: string
    try {
      canonical = await canonicalizePath(value, this.deps.platform, this.realpath)
    } catch {
      throw invalidParams(t('project.notExist', { path: value }))
    }
    if (!(await this.isDirectory(canonical)))
      throw invalidParams(t('project.notFolder', { path: value }))
    return canonical
  }

  /** Adds a folder, or marks an existing project (primary or additional folder) as opened now. */
  async add(value: string): Promise<Project> {
    const canonical = await this.resolveDirectory(value)
    const existing = this.find(canonical)
    if (existing) {
      existing.lastOpenedAt = this.now()
      // Re-opening an archived project restores it to the sidebar while keeping its settings.
      delete existing.archivedAt
      this.missing.set(this.key(canonical), false)
      this.changed()
      return this.toProject(existing)
    }
    const now = this.now()
    const places = this.records.flatMap((record) => record.order ?? [])
    const created: ProjectRecord = {
      path: canonical,
      name: folderName(canonical, this.deps.platform),
      addedAt: now,
      lastOpenedAt: now,
      // Once the user has an order, a new project goes to its end.
      ...(places.length > 0 ? { order: Math.max(...places) + 1 } : {}),
    }
    this.records.push(created)
    this.missing.set(this.key(canonical), false)
    this.changed()
    return this.toProject(created)
  }

  /** The stored project for a primary path that may no longer exist, matched without realpath. */
  matchPrimary(value: string): ProjectRecord {
    if (!isAbsolutePath(value, this.deps.platform)) {
      throw invalidParams('path must be an absolute path')
    }
    const api = this.deps.platform === 'win32' ? path.win32 : path.posix
    const record = this.findPrimary(api.resolve(value))
    if (!record) throw notFound(t('project.noProject', { path: value }))
    return record
  }

  /** The stored project for a path (primary or additional) that may no longer exist. */
  match(value: string): ProjectRecord {
    if (!isAbsolutePath(value, this.deps.platform)) {
      throw invalidParams('path must be an absolute path')
    }
    const api = this.deps.platform === 'win32' ? path.win32 : path.posix
    const record = this.find(api.resolve(value))
    if (!record) throw notFound(t('project.noProject', { path: value }))
    return record
  }

  /**
   * Updates a project's display name and/or associated source folders.
   * Clearing `name` (empty or null) restores the primary folder basename.
   * `folders` must retain the primary folder, reject duplicates, invalid paths, and folders
   * already belonging to another project.
   */
  async update(record: ProjectRecord, changes: ProjectUpdate): Promise<Project> {
    const api = this.deps.platform === 'win32' ? path.win32 : path.posix
    const primaryKey = this.key(record.path)
    let nextFolders: string[] | undefined
    const nextMissing = new Map<string, boolean>()

    if (changes.folders !== undefined) {
      if (changes.folders.length === 0) {
        throw invalidParams(t('project.atLeastOneFolder'))
      }
      if (changes.folders.length > MAX_PROJECT_FOLDERS) {
        throw invalidParams(`folders holds more than ${MAX_PROJECT_FOLDERS}`)
      }
      const existingByKey = new Map<string, string>(
        this.foldersOf(record).map((folder) => [this.key(folder), folder]),
      )
      const seen = new Set<string>()
      const resolvedList: string[] = []
      for (const raw of changes.folders) {
        if (!isAbsolutePath(raw, this.deps.platform)) {
          throw invalidParams(t('project.notAbsolute'))
        }
        const resolved = api.resolve(raw)
        const existing = existingByKey.get(this.key(resolved))
        let canonical: string
        let isMissing = false
        try {
          canonical = await this.resolveDirectory(raw)
        } catch (error) {
          // Keep an already-associated folder that is currently unmounted/missing so renaming or
          // editing other folders still succeeds; newly added folders must exist on disk.
          if (existing !== undefined) {
            canonical = existing
            isMissing = true
          } else {
            throw error
          }
        }
        const key = this.key(canonical)
        if (seen.has(key)) {
          throw invalidParams(t('project.duplicateFolder', { path: raw }))
        }
        const owner = this.find(canonical)
        if (owner && owner !== record) {
          throw invalidParams(t('project.folderInOtherProject', { path: raw, name: owner.name }))
        }
        seen.add(key)
        nextMissing.set(key, isMissing)
        resolvedList.push(canonical)
      }
      if (!seen.has(primaryKey)) {
        throw invalidParams(t('project.primaryFolderRequired'))
      }
      nextFolders = resolvedList.filter((folder) => this.key(folder) !== primaryKey)
    }

    let nextIcon: ProjectIcon | null | undefined
    if (changes.icon !== undefined) {
      if (changes.icon === null) {
        nextIcon = null
      } else {
        const checked = validateProjectIcon(changes.icon)
        if (!checked.ok) throw invalidParams(checked.reason)
        nextIcon = checked.icon
      }
    }

    let nextScripts: ProjectScript[] | undefined
    if (changes.scripts !== undefined) {
      const checked = validateProjectScripts(changes.scripts)
      if (!checked.ok) throw invalidParams(checked.reason)
      nextScripts = checked.scripts
    }

    if (changes.name !== undefined) {
      const trimmed = changes.name === null ? '' : changes.name.trim()
      if (trimmed.length > PROJECT_NAME_MAX) {
        throw invalidParams(t('project.nameTooLong', { max: PROJECT_NAME_MAX }))
      }
      const fallback = folderName(record.path, this.deps.platform)
      if (trimmed === '' || trimmed === fallback) {
        record.name = fallback
        delete record.customName
      } else {
        record.name = trimmed
        record.customName = true
      }
    }

    if (nextIcon !== undefined) {
      if (nextIcon === null) delete record.icon
      else record.icon = nextIcon
    }

    if (nextFolders !== undefined) {
      for (const oldFolder of record.folders ?? []) {
        const oldKey = this.key(oldFolder)
        if (!nextMissing.has(oldKey)) this.missing.delete(oldKey)
      }
      for (const [key, isMissing] of nextMissing) {
        this.missing.set(key, isMissing)
      }
      if (nextFolders.length > 0) record.folders = nextFolders
      else delete record.folders
    }

    if (nextScripts !== undefined) {
      if (nextScripts.length > 0) record.scripts = nextScripts.map((script) => ({ ...script }))
      else delete record.scripts
    }

    this.changed()
    return this.toProject(record)
  }

  remove(record: ProjectRecord): void {
    this.records = this.records.filter((item) => item !== record)
    this.removePinnedProjectOrderEntry(record.path)
    for (const folder of this.foldersOf(record)) {
      this.missing.delete(this.key(folder))
    }
    this.changed()
  }

  /** Hides a project from the sidebar while keeping its record, settings and history. */
  archive(record: ProjectRecord): Project {
    if (record.archivedAt !== undefined) return this.toProject(record)
    delete record.pinnedAt
    this.removePinnedProjectOrderEntry(record.path)
    record.archivedAt = this.now()
    this.changed()
    return this.toProject(record)
  }

  /** Restores an archived project back to the sidebar. */
  unarchive(record: ProjectRecord): Project {
    if (record.archivedAt === undefined) return this.toProject(record)
    delete record.archivedAt
    record.lastOpenedAt = this.now()
    this.changed()
    return this.toProject(record)
  }

  touch(record: ProjectRecord): void {
    record.lastOpenedAt = this.now()
    this.changed()
  }

  pin(record: ProjectRecord, pinned: boolean): void {
    if (pinned && record.archivedAt !== undefined) return
    if (pinned === (record.pinnedAt !== undefined)) return
    if (pinned) {
      record.pinnedAt = this.now()
      this.appendPinnedProjectOrderEntry(record.path)
    } else {
      delete record.pinnedAt
      this.removePinnedProjectOrderEntry(record.path)
    }
    this.changed()
  }

  /** Puts a project just before `before`, or last with null; every project then has a place. */
  move(record: ProjectRecord, before: ProjectRecord | null): void {
    if (before === record) throw invalidParams(t('project.moveBeforeItself'))
    const ordered = this.ordered().filter((item) => item !== record)
    ordered.splice(before ? ordered.indexOf(before) : ordered.length, 0, record)
    for (const [index, item] of ordered.entries()) item.order = index
    this.changed()
  }

  pinNoProject(pinned: boolean): void {
    if (pinned === (this.noProjectPinnedAt !== undefined)) return
    if (pinned) {
      this.noProjectPinnedAt = this.now()
      this.appendPinnedProjectOrderEntry(PINNED_NO_PROJECT_KEY)
    } else {
      this.noProjectPinnedAt = undefined
      this.removePinnedProjectOrderEntry(PINNED_NO_PROJECT_KEY)
    }
    this.changed()
  }

  /** Saves the user's custom order for pinned projects and No project groups. */
  setPinnedProjectOrder(order: readonly string[]): void {
    const normalized = this.normalizePinnedProjectOrder(order)
    const nextOrder = normalized.length > 0 ? normalized : undefined
    if (sameOrder(this.pinnedProjectOrder, nextOrder)) return
    this.pinnedProjectOrder = nextOrder
    this.changed()
  }

  private canonicalPinnedOrderEntry(entry: string): string {
    if (isSpecialPinnedKey(entry)) return entry
    const api = this.deps.platform === 'win32' ? path.win32 : path.posix
    const resolved = isAbsolutePath(entry, this.deps.platform) ? api.resolve(entry) : entry
    return this.findPrimary(resolved)?.path ?? resolved
  }

  private pinnedOrderKey(entry: string): string {
    return isSpecialPinnedKey(entry) ? entry : this.key(entry)
  }

  private normalizePinnedProjectOrder(order: readonly string[]): string[] {
    const seen = new Set<string>()
    const out: string[] = []
    for (const raw of order) {
      if (!raw) continue
      const entry = this.canonicalPinnedOrderEntry(raw)
      const dedupKey = this.pinnedOrderKey(entry)
      if (seen.has(dedupKey)) continue
      seen.add(dedupKey)
      out.push(entry)
      if (out.length >= MAX_PINNED_PROJECT_ORDER) break
    }
    return out
  }

  private appendPinnedProjectOrderEntry(entry: string): void {
    if (!this.pinnedProjectOrder || this.pinnedProjectOrder.length === 0) return
    const target = this.pinnedOrderKey(entry)
    const next = this.pinnedProjectOrder.filter((item) => this.pinnedOrderKey(item) !== target)
    next.push(entry)
    this.pinnedProjectOrder = next.slice(-MAX_PINNED_PROJECT_ORDER)
  }

  private removePinnedProjectOrderEntry(entry: string): void {
    if (!this.pinnedProjectOrder || this.pinnedProjectOrder.length === 0) return
    const target = this.pinnedOrderKey(entry)
    const next = this.pinnedProjectOrder.filter((item) => this.pinnedOrderKey(item) !== target)
    this.pinnedProjectOrder = next.length > 0 ? next : undefined
  }

  /** Updates how a project orders its sessions and tasks, optionally saving a custom row order. */
  setSessionSort(record: ProjectRecord, sort: SessionSortMode, order?: readonly string[]): void {
    const nextSort = sort === 'activity' ? undefined : sort
    const nextOrder = order !== undefined ? normalizeOrder(order) : record.sessionOrder
    if (record.sessionSort === nextSort && sameOrder(record.sessionOrder, nextOrder)) return
    if (nextSort === undefined) delete record.sessionSort
    else record.sessionSort = nextSort
    if (!nextOrder || nextOrder.length === 0) delete record.sessionOrder
    else record.sessionOrder = nextOrder
    this.changed()
  }

  /** Updates how the No project group orders its sessions, optionally saving a custom row order. */
  setNoProjectSessionSort(sort: SessionSortMode, order?: readonly string[]): void {
    const nextSort = sort === 'activity' ? undefined : sort
    const nextOrder = order !== undefined ? normalizeOrder(order) : this.noProjectSessionOrder
    if (
      this.noProjectSessionSort === nextSort &&
      sameOrder(this.noProjectSessionOrder, nextOrder)
    ) {
      return
    }
    this.noProjectSessionSort = nextSort
    this.noProjectSessionOrder = nextOrder && nextOrder.length > 0 ? nextOrder : undefined
    this.changed()
  }

  /** Updates how the Pinned group orders its sessions and tasks, optionally saving a custom row order. */
  setPinnedSessionSort(sort: PinnedSessionSortMode, order?: readonly string[]): void {
    const nextSort = sort === 'pin' ? undefined : sort
    const nextOrder = order !== undefined ? normalizeOrder(order) : this.pinnedSessionOrder
    if (this.pinnedSessionSort === nextSort && sameOrder(this.pinnedSessionOrder, nextOrder)) {
      return
    }
    this.pinnedSessionSort = nextSort
    this.pinnedSessionOrder = nextOrder && nextOrder.length > 0 ? nextOrder : undefined
    this.changed()
  }

  /** Marks projects whose folders are gone; they stay listed, so an unmounted drive loses nothing. */
  async refreshMissing(notify = true): Promise<void> {
    let changed = false
    await Promise.all(
      this.records.flatMap((record) =>
        this.foldersOf(record).map(async (folder) => {
          const missing = !(await this.isDirectory(folder))
          const key = this.key(folder)
          if (this.missing.get(key) !== missing) {
            this.missing.set(key, missing)
            changed = true
          }
        }),
      ),
    )
    if (changed && notify) this.notify()
  }

  onChange(listener: (projects: Project[], noProject: NoProject) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private changed(): void {
    this.deps.file.save({
      version: 1,
      projects: this.records.map((record) => ({
        ...record,
        ...(record.folders ? { folders: [...record.folders] } : {}),
        ...(record.sessionOrder ? { sessionOrder: [...record.sessionOrder] } : {}),
        ...(record.scripts && record.scripts.length > 0
          ? { scripts: record.scripts.map((script) => ({ ...script })) }
          : {}),
      })),
      ...(this.noProjectPinnedAt === undefined
        ? {}
        : { noProjectPinnedAt: this.noProjectPinnedAt }),
      ...(this.noProjectSessionSort === undefined
        ? {}
        : { noProjectSessionSort: this.noProjectSessionSort }),
      ...(this.noProjectSessionOrder && this.noProjectSessionOrder.length > 0
        ? { noProjectSessionOrder: [...this.noProjectSessionOrder] }
        : {}),
      ...(this.pinnedSessionSort === undefined
        ? {}
        : { pinnedSessionSort: this.pinnedSessionSort }),
      ...(this.pinnedSessionOrder && this.pinnedSessionOrder.length > 0
        ? { pinnedSessionOrder: [...this.pinnedSessionOrder] }
        : {}),
      ...(this.pinnedProjectOrder && this.pinnedProjectOrder.length > 0
        ? { pinnedProjectOrder: [...this.pinnedProjectOrder] }
        : {}),
    })
    this.notify()
  }

  private notify(): void {
    const projects = this.list()
    const noProject = this.noProject()
    for (const listener of this.listeners) listener(projects, noProject)
  }

  flush(): Promise<void> {
    return this.deps.file.flush()
  }
}

const REMOTE_HOST_PATH_KEY = /^kettu-host:[0-9a-f]{32}:[\s\S]+$/
const REMOTE_NO_PROJECT_KEY = /^no-project:[0-9a-f]{32}$/

function isSpecialPinnedKey(entry: string): boolean {
  return (
    entry === PINNED_NO_PROJECT_KEY ||
    REMOTE_NO_PROJECT_KEY.test(entry) ||
    REMOTE_HOST_PATH_KEY.test(entry)
  )
}

function normalizeOrder(order: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of order) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_SESSION_ORDER) break
  }
  return out
}

function sameOrder(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  const listA = a ?? []
  const listB = b ?? []
  if (listA.length !== listB.length) return false
  for (let i = 0; i < listA.length; i++) {
    if (listA[i] !== listB[i]) return false
  }
  return true
}
