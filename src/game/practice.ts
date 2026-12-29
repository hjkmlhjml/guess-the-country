import type { Clue } from '../data/clueTypes.ts'
import { CLUES } from '../data/clues.ts'
import type { DailySchedule } from '../engine/daily.ts'
import { ROUNDS_PER_DAY } from '../engine/scoring.ts'

export const PRACTICE_DAY_KEY = 'practice'

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function mixSeed(seed: number): number {
  const normalized = Number.isFinite(seed) ? Math.trunc(seed) : 0
  const low = normalized >>> 0
  const high = Math.floor(normalized / 0x1_0000_0000) >>> 0
  let h = (low ^ 0x9e3779b9) >>> 0
  h = Math.imul(h ^ high, 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

function createPrng(seed: number): () => number {
  let state = mixSeed(seed)
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}

/**
 * Builds a deterministic practice schedule of `count` (default 7) unique clues
 * chosen from the clue bank via a seeded Fisher-Yates shuffle.
 * Practice never touches localStorage or streak state.
 */
export function buildPracticeSchedule(
  seed: number,
  clueBank: readonly Clue[] = CLUES,
  count: number = ROUNDS_PER_DAY,
): DailySchedule {
  if (!Number.isInteger(count) || count <= 0) {
    throw new RangeError(`Practice count must be a positive integer, received ${count}`)
  }

  const byId = new Map<string, Clue>()
  for (const clue of clueBank) {
    if (!byId.has(clue.id)) {
      byId.set(clue.id, clue)
    }
  }

  const pool = [...byId.values()].sort((a, b) => compareStrings(a.id, b.id))
  if (pool.length < count) {
    throw new RangeError(
      `Practice requires at least ${count} unique clues, received ${pool.length}`,
    )
  }

  const nextUint32 = createPrng(seed)
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = nextUint32() % (i + 1)
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }

  return {
    dayKey: PRACTICE_DAY_KEY,
    clues: pool.slice(0, count),
  }
}

export function isPracticeSchedule(schedule: Pick<DailySchedule, 'dayKey'>): boolean {
  return schedule.dayKey === PRACTICE_DAY_KEY
}
