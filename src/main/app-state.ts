import { join } from 'node:path'
import { JsonFileWriter, quarantineFile, readJsonFile } from './json-file'
import { createLogger } from './log'

const log = createLogger('app-state')

export interface AppState {
  askedClients: string[] // the account's clients already asked about turning remote access on for
}

interface AppStateFile extends AppState {
  version: 1
}

function parseAppState(raw: unknown): AppState | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { version, askedClients = [] } = raw as Record<string, unknown>
  if (version !== 1) return null
  return {
    askedClients: clientIds(askedClients),
  }
}

/** The most clients kept as asked about, the newest kept. */
const MAX_ASKED = 200

function clientIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 128)
    .slice(-MAX_ASKED)
}

/** Owns app-state.json: small facts main remembers between launches. */
export class AppStateStore {
  private constructor(
    private state: AppState,
    private readonly writer: JsonFileWriter,
  ) {}

  static async load(userDataPath: string): Promise<AppStateStore> {
    const path = join(userDataPath, 'app-state.json')
    const empty: AppState = {
      askedClients: [],
    }
    const read = await readJsonFile(path)
    let state = empty
    if (read.kind === 'ok') state = parseAppState(read.value) ?? empty
    if (read.kind === 'unreadable' || (read.kind === 'ok' && state === empty)) {
      log.warn(`app-state.json is invalid${read.kind === 'unreadable' ? `: ${read.reason}` : ''}`)
      try {
        log.warn(`Moved the invalid file to ${await quarantineFile(path)}`)
      } catch (error) {
        log.error('Could not move the invalid app-state.json aside', error)
      }
    }
    return new AppStateStore(state, new JsonFileWriter(path, log))
  }

  get(): AppState {
    return this.state
  }

  update(changes: Partial<AppState>): void {
    const next = { ...this.state, ...changes }
    if (next.askedClients === this.state.askedClients) {
      return
    }
    this.state = { ...next, askedClients: next.askedClients.slice(-MAX_ASKED) }
    const file: AppStateFile = { version: 1, ...this.state }
    this.writer.schedule(file)
  }

  flush(): Promise<void> {
    return this.writer.flush()
  }
}
