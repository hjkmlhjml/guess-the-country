import { describe, expect, it } from 'vitest'
import type { RoundResult } from '../engine/scoring.ts'
import {
  DEFAULT_STREAK_STATE,
  STREAK_STORAGE_KEY,
  clearStreak,
  computeStreakUpdate,
  effectiveCurrentStreak,
  readStreak,
  recordDailyCompletion,
} from './streak.ts'
import type { StorageLike } from './streak.ts'

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  readonly data: Map<string, string>
} {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? (data.get(key) ?? null) : null
    },
    setItem(key: string, value: string) {
      data.set(key, value)
    },
    removeItem(key: string) {
      data.delete(key)
    },
  }
}

const SAMPLE_ROUND: RoundResult = {
  clueId: 'border-bra',
  outcome: 'correct',
  input: 'France',
  matchedCode: 'FRA',
  tier: 100,
  points: 100,
  timedOut: false,
}

describe('computeStreakUpdate (pure logic)', () => {
  it('starts streak at 1 on the first completed daily game', () => {
    const next = computeStreakUpdate(DEFAULT_STREAK_STATE, '2026-12-29')
    expect(next).toEqual({
      lastCompletedDay: '2026-12-29',
      currentStreak: 1,
      bestStreak: 1,
      lastDailyResult: null,
    })
  })

  it('increments streak on consecutive days including month and year boundaries', () => {
    let state = computeStreakUpdate(DEFAULT_STREAK_STATE, '2026-12-30')
    state = computeStreakUpdate(state, '2026-12-31')
    state = computeStreakUpdate(state, '2027-01-01')

    expect(state.lastCompletedDay).toBe('2027-01-01')
    expect(state.currentStreak).toBe(3)
    expect(state.bestStreak).toBe(3)
  })

  it('resets currentStreak to 1 after a gap while keeping bestStreak max', () => {
    let state = computeStreakUpdate(DEFAULT_STREAK_STATE, '2026-12-25')
    state = computeStreakUpdate(state, '2026-12-26')
    state = computeStreakUpdate(state, '2026-12-27')
    expect(state.currentStreak).toBe(3)
    expect(state.bestStreak).toBe(3)

    // Skip 2026-12-28 and play on 2026-12-29.
    state = computeStreakUpdate(state, '2026-12-29')
    expect(state.lastCompletedDay).toBe('2026-12-29')
    expect(state.currentStreak).toBe(1)
    expect(state.bestStreak).toBe(3)

    // Rebuild streak beyond previous best.
    state = computeStreakUpdate(state, '2026-12-30')
    state = computeStreakUpdate(state, '2026-12-31')
    state = computeStreakUpdate(state, '2027-01-01')
    expect(state.currentStreak).toBe(4)
    expect(state.bestStreak).toBe(4)
  })

  it('does not change or double-count on a same-day replay', () => {
    const first = computeStreakUpdate(DEFAULT_STREAK_STATE, '2026-12-29')
    const second = computeStreakUpdate(first, '2026-12-30')
    const replay = computeStreakUpdate(second, '2026-12-30')

    expect(replay).toEqual(second)
    expect(replay.currentStreak).toBe(2)
    expect(replay.bestStreak).toBe(2)
  })

  it('ignores older day keys (clock skew or backfill) without lowering streak', () => {
    let state = computeStreakUpdate(DEFAULT_STREAK_STATE, '2026-12-28')
    state = computeStreakUpdate(state, '2026-12-29')
    state = computeStreakUpdate(state, '2026-12-30')

    const older = computeStreakUpdate(state, '2026-12-27')
    const yesterday = computeStreakUpdate(state, '2026-12-29')

    expect(older).toEqual(state)
    expect(yesterday).toEqual(state)
  })
})

describe('effectiveCurrentStreak', () => {
  it('keeps streak active on same day or next day and returns 0 after a gap', () => {
    const state = {
      lastCompletedDay: '2026-12-29',
      currentStreak: 4,
      bestStreak: 9,
      lastDailyResult: { dayKey: '2026-12-29', score: 420 },
    }

    expect(effectiveCurrentStreak(state, '2026-12-29')).toBe(4)
    expect(effectiveCurrentStreak(state, '2026-12-30')).toBe(4)
    expect(effectiveCurrentStreak(state, '2026-12-31')).toBe(0)
    expect(effectiveCurrentStreak(DEFAULT_STREAK_STATE, '2026-12-29')).toBe(0)
  })
})

describe('streak storage helpers', () => {
  it('persists and reads back daily completions under the versioned key', () => {
    const storage = createMemoryStorage()

    const day1 = recordDailyCompletion(storage, '2026-12-29', 415, {
      relaxedMode: false,
      rounds: [SAMPLE_ROUND],
    })
    expect(day1.currentStreak).toBe(1)
    expect(day1.bestStreak).toBe(1)
    expect(day1.lastDailyResult).toEqual({
      dayKey: '2026-12-29',
      score: 415,
      relaxedMode: false,
      rounds: [SAMPLE_ROUND],
    })

    // Stored under the single versioned key.
    expect(storage.data.has(STREAK_STORAGE_KEY)).toBe(true)
    expect(readStreak(storage)).toEqual(day1)

    // Same-day replay does not change streak or overwrite today's score.
    const replay = recordDailyCompletion(storage, '2026-12-29', 700)
    expect(replay).toEqual(day1)
    expect(readStreak(storage).lastDailyResult?.score).toBe(415)

    // Next consecutive day increments streak and updates lastDailyResult.
    const day2 = recordDailyCompletion(storage, '2026-12-30', 530)
    expect(day2.currentStreak).toBe(2)
    expect(day2.bestStreak).toBe(2)
    expect(day2.lastDailyResult).toEqual({ dayKey: '2026-12-30', score: 530 })

    // Older day key is ignored.
    const backfill = recordDailyCompletion(storage, '2026-12-28', 600)
    expect(backfill).toEqual(day2)

    // Clear resets stored state.
    clearStreak(storage)
    expect(readStreak(storage)).toEqual(DEFAULT_STREAK_STATE)
  })

  it('falls back to defaults when storage is missing, corrupt, or has an invalid shape', () => {
    expect(readStreak(null)).toEqual(DEFAULT_STREAK_STATE)
    expect(readStreak(undefined)).toEqual(DEFAULT_STREAK_STATE)

    const corruptJson = createMemoryStorage({
      [STREAK_STORAGE_KEY]: '{not valid json',
    })
    expect(readStreak(corruptJson)).toEqual(DEFAULT_STREAK_STATE)

    const wrongShapeCases = [
      '[]',
      '"hello"',
      JSON.stringify({ lastCompletedDay: 'not-a-date', currentStreak: 1, bestStreak: 1 }),
      JSON.stringify({ lastCompletedDay: '2026-02-30', currentStreak: 1, bestStreak: 1 }),
      JSON.stringify({ lastCompletedDay: null, currentStreak: 2, bestStreak: 2 }),
      JSON.stringify({ lastCompletedDay: '2026-12-29', currentStreak: 0, bestStreak: 2 }),
      JSON.stringify({ lastCompletedDay: '2026-12-29', currentStreak: 5, bestStreak: 2 }),
      JSON.stringify({
        lastCompletedDay: '2026-12-29',
        currentStreak: 1,
        bestStreak: 1,
        lastDailyResult: { dayKey: '2026-12-29', score: 999 },
      }),
      JSON.stringify({
        lastCompletedDay: '2026-12-29',
        currentStreak: 1,
        bestStreak: 1,
        lastDailyResult: 'bad',
      }),
    ]

    for (const payload of wrongShapeCases) {
      const storage = createMemoryStorage({ [STREAK_STORAGE_KEY]: payload })
      expect(readStreak(storage)).toEqual(DEFAULT_STREAK_STATE)
    }
  })

  it('does not throw when getItem, setItem, or removeItem throws', () => {
    const throwingStorage: StorageLike = {
      getItem() {
        throw new Error('SecurityError')
      },
      setItem() {
        throw new Error('QuotaExceededError')
      },
      removeItem() {
        throw new Error('SecurityError')
      },
    }

    expect(() => readStreak(throwingStorage)).not.toThrow()
    expect(readStreak(throwingStorage)).toEqual(DEFAULT_STREAK_STATE)

    const result = recordDailyCompletion(throwingStorage, '2026-12-29', 350)
    expect(result.currentStreak).toBe(1)
    expect(result.bestStreak).toBe(1)
    expect(result.lastDailyResult).toEqual({ dayKey: '2026-12-29', score: 350 })

    expect(() => clearStreak(throwingStorage)).not.toThrow()
    expect(recordDailyCompletion(null, '2026-12-29', 200).currentStreak).toBe(1)
  })
})
