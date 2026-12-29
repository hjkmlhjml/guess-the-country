import { describe, expect, it } from 'vitest'
import { CLUES } from '../data/clues.ts'
import { ROUNDS_PER_DAY } from '../engine/scoring.ts'
import { createInitialPlayingState, reducePlayingState } from './gameState.ts'
import {
  PRACTICE_DAY_KEY,
  buildPracticeSchedule,
  isPracticeSchedule,
} from './practice.ts'
import { DEFAULT_STREAK_STATE, STREAK_STORAGE_KEY, readStreak } from './streak.ts'

describe('practice mode schedule builder', () => {
  it('selects 7 unique clues from the clue bank with dayKey "practice"', () => {
    const schedule = buildPracticeSchedule(12345)

    expect(schedule.dayKey).toBe(PRACTICE_DAY_KEY)
    expect(isPracticeSchedule(schedule)).toBe(true)
    expect(schedule.clues).toHaveLength(ROUNDS_PER_DAY)

    const ids = schedule.clues.map((clue) => clue.id)
    expect(new Set(ids).size).toBe(ROUNDS_PER_DAY)

    const bankIds = new Set(CLUES.map((clue) => clue.id))
    for (const id of ids) {
      expect(bankIds.has(id)).toBe(true)
    }
  })

  it('is deterministic for a given numeric seed', () => {
    const first = buildPracticeSchedule(42)
    const second = buildPracticeSchedule(42)
    expect(first.clues.map((c) => c.id)).toEqual(second.clues.map((c) => c.id))

    const timestampSeed = 1_798_515_600_123
    const tsFirst = buildPracticeSchedule(timestampSeed)
    const tsSecond = buildPracticeSchedule(timestampSeed)
    expect(tsFirst.clues.map((c) => c.id)).toEqual(tsSecond.clues.map((c) => c.id))
  })

  it('produces different clue selections for different seeds', () => {
    const seedA = buildPracticeSchedule(1).clues.map((c) => c.id)
    const seedB = buildPracticeSchedule(2).clues.map((c) => c.id)
    const seedC = buildPracticeSchedule(1_798_515_600_123).clues.map((c) => c.id)
    const seedD = buildPracticeSchedule(1_798_515_600_124).clues.map((c) => c.id)

    expect(seedA).not.toEqual(seedB)
    expect(seedC).not.toEqual(seedD)
  })

  it('plays through PlayingState and never touches localStorage or streak storage', () => {
    const store = new Map<string, string>()
    let writeCount = 0

    const spyStorage = {
      getItem(key: string) {
        return store.get(key) ?? null
      },
      setItem(key: string, value: string) {
        writeCount += 1
        store.set(key, value)
      },
      removeItem(key: string) {
        store.delete(key)
      },
    }

    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'localStorage',
    )
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: spyStorage,
    })

    try {
      const schedule = buildPracticeSchedule(99)
      let state = createInitialPlayingState(schedule, true)

      for (let i = 0; i < schedule.clues.length; i += 1) {
        state = reducePlayingState(state, { type: 'SKIP_CLUE' })
        if (i + 1 < schedule.clues.length) {
          state = reducePlayingState(state, { type: 'NEXT_CLUE' })
        }
      }

      expect(state.rounds).toHaveLength(ROUNDS_PER_DAY)
      expect(writeCount).toBe(0)
      expect(store.has(STREAK_STORAGE_KEY)).toBe(false)
      expect(readStreak(spyStorage)).toEqual(DEFAULT_STREAK_STATE)
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', originalDescriptor)
      } else {
        delete (globalThis as Record<string, unknown>).localStorage
      }
    }
  })
})
