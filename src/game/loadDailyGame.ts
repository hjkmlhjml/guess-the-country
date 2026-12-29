import { loadDaily, loadDailyIndex } from '../engine/daily.ts'
import type { DailySchedule, LoadDailyOptions } from '../engine/daily.ts'

export type DailyLoadOutcome =
  | { readonly status: 'ready'; readonly schedule: DailySchedule }
  | { readonly status: 'unavailable'; readonly dayKey: string }
  | { readonly status: 'error'; readonly dayKey: string }

function isHttpNotFound(error: unknown): boolean {
  return error instanceof Error && /\(HTTP 404\)/.test(error.message)
}

/**
 * Loads the daily schedule for `dayKey` and distinguishes between a missing
 * schedule file (`unavailable`) and a transient network or parse failure (`error`).
 */
export async function loadDailyGame(
  dayKey: string,
  options: LoadDailyOptions = {},
): Promise<DailyLoadOutcome> {
  try {
    const schedule = await loadDaily(dayKey, options)
    return { status: 'ready', schedule }
  } catch (error) {
    if (isHttpNotFound(error)) {
      return { status: 'unavailable', dayKey }
    }

    // Some static dev servers rewrite unknown JSON routes to index.html (200),
    // which surfaces as a JSON parse error rather than HTTP 404. Cross-check
    // the daily index to report missing schedule dates honestly.
    try {
      const index = await loadDailyIndex(options)
      if (!index.days.includes(dayKey)) {
        return { status: 'unavailable', dayKey }
      }
    } catch {
      // Fall through to generic load error when the index also cannot be read.
    }

    return { status: 'error', dayKey }
  }
}
