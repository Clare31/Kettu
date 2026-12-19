// Where each harness keeps when it compacts, and how the value is held there: tokens or a whole
// percent as is, or a fraction of the window. Claude Code's per-model windows and Codex's config
// go through their own paths.

import type { HarnessId } from '@shared/thread'
import { t } from '../i18n'
import { isObject } from '../settings-file'
import {
  readConfig,
  setConfigValue,
  valueAt,
  type ConfigFormat,
  type KeyPath,
} from './config-files'

export interface FileTarget {
  format: ConfigFormat
  key: KeyPath
  /** `fraction` when the file holds 0.85 for 85%. */
  stored?: 'fraction'
  /** The key of one model's value, for a harness that sets one per model. */
  modelKey?: (model: string) => KeyPath
  /** The object of per-model entries `modelKey` reads under, to list the models the file names. */
  modelsAt?: KeyPath
}

export const FILE_TARGETS: Readonly<Partial<Record<HarnessId, FileTarget>>> = {
  omp: { format: 'yaml', key: ['compaction', 'thresholdTokens'] },
  gemini: { format: 'json', key: ['model', 'compressionThreshold'], stored: 'fraction' },
  pi: {
    format: 'json',
    key: ['compaction', 'reserveTokens'],
    modelKey: (model) => ['compaction', 'modelOverrides', model, 'reserveTokens'],
    modelsAt: ['compaction', 'modelOverrides'],
  },
}

/** A value as the file holds it: a number in the setting's unit, or text Kettu shows as written. */
export type HeldValue = { value: number } | { other: string } | null

/** The unit's value from what the file holds; text such as OpenCode's `"15%"` is shown as is. */
export function heldValue(raw: unknown, stored: FileTarget['stored']): HeldValue {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return { value: stored === 'fraction' ? Math.round(raw * 1000) / 10 : raw }
  }
  if (typeof raw === 'bigint') return { value: Number(raw) }
  if (typeof raw === 'string' && raw.trim() !== '') return { other: raw.trim() }
  return null
}

/** What the file is given for a value of the unit. */
export function storedValue(value: number, stored: FileTarget['stored']): number {
  return stored === 'fraction' ? Math.round(value) / 100 : value
}

export interface FileRead {
  all: HeldValue
  /** Each model the file names and what it holds for it; absent for a harness without models. */
  models?: Map<string, HeldValue>
}

export async function readFileTarget(file: string, target: FileTarget): Promise<FileRead> {
  const config = await readConfig(file, target.format)
  const read: FileRead = { all: heldValue(valueAt(config, target.key), target.stored) }
  if (target.modelKey && target.modelsAt) {
    const models = new Map<string, HeldValue>()
    const entries = valueAt(config, target.modelsAt)
    if (isObject(entries)) {
      for (const model of Object.keys(entries)) {
        const held = heldValue(valueAt(config, target.modelKey(model)), target.stored)
        if (held) models.set(model, held)
      }
    }
    read.models = models
  }
  return read
}

export async function writeFileTarget(
  file: string,
  target: FileTarget,
  model: string | null,
  value: number | null,
): Promise<void> {
  const key = model === null ? target.key : target.modelKey?.(model)
  if (!key) throw new Error(t('agentConfig.oneValue'))
  await setConfigValue(
    file,
    target.format,
    key,
    value === null ? undefined : storedValue(value, target.stored),
  )
}
