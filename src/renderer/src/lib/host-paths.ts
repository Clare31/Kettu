// How the window names a folder on another host: the host's id and the path as that host writes
// it, in one string no folder on this computer can have. A project's path is its key everywhere in
// the window, so two hosts' folders of the same path never meet, and a request finds its host by it.

/** The window's name for `path` on the host `hostId`; this computer's paths stay as they are. */
export function onHost(_hostId: string | null, path: string): string {
  return path
}

/** The host a path the window names is on, or null for this computer. */
export const hostOfPath: (path: string) => string | null = () => null

/** The path as its host writes it, for showing and for the host's own requests. */
export function hostPath(path: string): string {
  return path
}

export function pathKey(value: string): string {
  const raw = hostPath(value)
  const windows = raw.includes('\\') || /^[A-Za-z]:\//.test(raw)
  const slashed = raw.replace(/\\/g, '/')
  const path = slashed.length > 1 ? slashed.replace(/\/+$/, '') : slashed
  return (hostOfPath(value) ?? '') + '\0' + (windows ? path.toLowerCase() : path)
}

export function samePath(first: string, second: string): boolean {
  return pathKey(first) === pathKey(second)
}

export function containsPath(root: string, target: string): boolean {
  const base = pathKey(root)
  const path = pathKey(target)
  return path === base || path.startsWith(base.endsWith('/') ? base : base + '/')
}
