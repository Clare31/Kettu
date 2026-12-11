import type { ReportPrepareResult } from '@shared/ipc'
import type { PreparedReport, ReportRequest } from '@shared/report'
import type { ProblemReportOutcome } from '@shared/thread'
import { host } from '@renderer/lib/host'
import type { ReportEntryRef } from '@renderer/stores/report'
import { answeredBy } from '../session/entries/helpers'

/** A bundle as this window keeps it; `ref` is the bundle as another host keeps it, or null. */
export type Bundle = { report: PreparedReport; ref: string | null }

export async function prepare(
  _hostId: string | null,
  request: ReportRequest,
): Promise<{ result: ReportPrepareResult; ref: string | null }> {
  return { result: await window.kettu.report.prepare(request), ref: null }
}

/** Records what became of a drafted report; one answered elsewhere first keeps that answer. */
export function answerReportEntry(entry: ReportEntryRef, outcome: ProblemReportOutcome): void {
  host('sessions.answerReport', { ...entry, outcome }).catch((error: unknown) => {
    if (answeredBy(error) === undefined) console.warn('Could not record the report', error)
  })
}
