export const HANDLE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/

export const LISTING_ID = /^[a-z2-7]{10}$/

export const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$/

export interface PublishAdds {
  label: string
  items: string[]
}

export type MarketIconType = 'image/png' | 'image/webp' | 'image/jpeg'

export const MARKET_ICON_LIMITS = { bytes: 512 * 1024, min: 256, max: 1024 } as const

export interface MarketProblem {
  path?: string
  /** In English, as agents read it. */
  message: string
  /** The same in the user's language when that is not English; the interface shows it first. */
  text?: string
}

type Parts = [number, number, number, string | null]

function versionParts(version: string): Parts | null {
  const match = VERSION.exec(version)
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4]?.slice(1) ?? null]
}

export function compareVersions(a: string, b: string): number {
  const x = versionParts(a)
  const y = versionParts(b)
  if (!x || !y) return a.localeCompare(b)
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number)
  }
  if (x[3] === y[3]) return 0
  if (x[3] === null) return 1
  if (y[3] === null) return -1
  return x[3].localeCompare(y[3], 'en', { numeric: true })
}

const KETTU_PREFIX = 'kettu:'

export function kettuId(listingId: string): string {
  return `${KETTU_PREFIX}${listingId}`
}

export function listingIdOf(id: string): string | null {
  if (!id.startsWith(KETTU_PREFIX)) return null
  const rest = id.slice(KETTU_PREFIX.length)
  return LISTING_ID.test(rest) ? rest : null
}

export type BundleType = 'node' | 'python' | 'uv' | 'binary'

export interface BundleInput {
  /** Its key in the manifest. */
  key: string
  title: string
  description?: string
  type: 'string' | 'number' | 'boolean' | 'directory' | 'file'
  secret: boolean
  required: boolean
  multiple: boolean
  default?: string
  min?: number
  max?: number
  /** The environment variable it fills, whose value the key store keeps; null when it fills none. */
  env: string | null
  /** Whether it is written into the stored arguments; never for a secret. */
  args: boolean
}

export interface BundlePlan {
  /** Names the unpacked folder for bundleCommit or bundleCancel; null when it cannot install. */
  token: string | null
  name: string
  version: string
  type: BundleType
  /** What will run, without any value the user fills in. */
  runs: string
  inputs: BundleInput[]
  /** Why it cannot run on this host; Install stays off. */
  blocked: string | null
  /** The values the arguments were given last time, by key, for an update. */
  previous: Record<string, string> | null
}
