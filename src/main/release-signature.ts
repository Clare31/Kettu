import { createPublicKey, verify, type KeyObject } from 'node:crypto'
import KEYS from './update-keys.json'

export const DOWNLOADS_URL = 'https://download.kettu.sh'
export interface UpdateSource {
  id: string
  url: string
}
export type SourceChoice = 'auto' | 'github'
export const GITHUB_SOURCE: UpdateSource = {
  id: 'github',
  url: 'https://github.com/KettuAI/Kettu/releases',
}
export const RELEASE_KEYS: readonly string[] = [KEYS.release.current, KEYS.release.next]
const publicKeys = new Map<string, KeyObject>()

function publicKey(raw: string): KeyObject {
  let key = publicKeys.get(raw)
  if (!key) {
    const x = Buffer.from(raw, 'base64').toString('base64url')
    key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x }, format: 'jwk' })
    publicKeys.set(raw, key)
  }
  return key
}

export function verifySignature(
  message: Uint8Array,
  signature: Uint8Array,
  keys: readonly string[],
): boolean {
  if (signature.length !== 64) return false
  return keys.some((raw) => {
    try {
      return verify(null, message, publicKey(raw), signature)
    } catch {
      return false
    }
  })
}

export function updateFileMessage(name: string, file: Uint8Array): Buffer {
  return Buffer.concat([Buffer.from(`${name}\n`, 'utf8'), file])
}

export function releaseFileUrl(source: UpdateSource, version: string, name: string): string {
  return `${source.url}/download/v${encodeURIComponent(version)}/${encodeURIComponent(name)}`
}

export function updaterUserAgent(version: string, platform: string, arch: string): string {
  return `Kettu/${version} (${platform}; ${arch})`
}
