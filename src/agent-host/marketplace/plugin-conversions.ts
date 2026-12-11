// Turning a Claude Code or Codex plugin into a Kettu plugin to publish: from a folder, or from one
// of the account's own listings of such a plugin, whose files the service still serves. What a
// conversion left out is kept for the publish card of the folder it wrote.

import path from 'node:path'
import type { Platform } from '@shared/platform'
import type { PluginConversion, PluginConverted } from '@shared/plugin-convert'
import { pathKey } from '../paths'
import { convertFolder } from '../plugins/convert'

export interface PluginConverterDeps {
  /** Makes an API call through main or the daemon; throws `MarketCallError`. */
  appVersion: string
  /** Where a listing's conversion is written, in a folder of its own for each. */
  folder: string
  platform?: Platform
}

export class PluginConverter {
  /** What each written folder's conversion left out, by the folder's path. */
  private readonly made = new Map<string, PluginConversion>()
  private readonly platform: Platform

  constructor(private readonly deps: PluginConverterDeps) {
    this.platform = deps.platform ?? (process.platform as Platform)
  }

  private keyOf(folder: string): string {
    const resolved = (this.platform === 'win32' ? path.win32 : path.posix).resolve(folder)
    return pathKey(resolved, this.platform)
  }

  /** What the conversion that wrote `folder` carried and left out; null for any other folder. */
  conversionOf(folder: string): PluginConversion | null {
    return this.made.get(this.keyOf(folder)) ?? null
  }

  /** Writes a Kettu plugin next to a harness plugin's folder, which stays as it is. */
  async folder(source: string): Promise<PluginConverted> {
    return this.remember(await convertFolder(source, this.deps.appVersion))
  }

  /** Writes a Kettu plugin from the files of a listing the account published as a harness plugin. */

  /** A version's files, each checked against the size and SHA-256 the service lists. */

  private remember(converted: PluginConverted): PluginConverted {
    this.made.set(this.keyOf(converted.path), converted.conversion)
    return converted
  }
}
