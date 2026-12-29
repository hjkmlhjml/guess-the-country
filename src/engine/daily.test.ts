import { describe, expect, it } from 'vitest'
import { ANSWER_TIERS } from '../data/clueTypes.ts'
import { CLUES } from '../data/clues.ts'
import { findCountry } from '../data/countries.ts'
import {
  DAILY_EPOCH,
  addDaysToDayKey,
  dailyClueIdsFor,
  dailyFileUrl,
  dailyIndexUrl,
  dayIndexFor,
  dayKeyFor,
  loadDaily,
  loadDailyIndex,
  nextDayKey,
  parseDailyIndex,
  parseDailySchedule,
  previousDayKey,
  recentDayKeys,
} from './daily.ts'
import { ROUNDS_PER_DAY } from './scoring.ts'

const BAKED_DAILY_FILES = import.meta.glob('../../public/dailies/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

function readBakedJson(filename: string): unknown {
  const key = `../../public/dailies/${filename}`
  const raw = BAKED_DAILY_FILES[key]
  if (raw === undefined) {
    throw new Error(`Missing baked file in public/dailies/: ${filename}`)
  }
  return JSON.parse(raw) as unknown
}

describe('dayKeyFor and calendar helpers', () => {
  it('rolls over at midnight America/New_York time instead of UTC', () => {
    // 2027-01-01T02:00:00Z is 2026-12-31 21:00 EST in New York.
    expect(dayKeyFor(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31')
    expect(dayKeyFor(new Date('2027-01-01T04:59:59Z'))).toBe('2026-12-31')
    expect(dayKeyFor(new Date('2027-01-01T05:00:00Z'))).toBe('2027-01-01')

    // Summer daylight saving time (EDT = UTC-4).
    expect(dayKeyFor(new Date('2027-07-01T03:59:59Z'))).toBe('2027-06-30')
    expect(dayKeyFor(new Date('2027-07-01T04:00:00Z'))).toBe('2027-07-01')

    expect(() => dayKeyFor(new Date('not-a-date'))).toThrow(RangeError)
  })

  it('steps day keys cleanly using UTC calendar math', () => {
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31')
    expect(nextDayKey('2026-12-31')).toBe('2027-01-01')
    expect(previousDayKey('2027-03-01')).toBe('2027-02-28')
    expect(previousDayKey('2028-03-01')).toBe('2028-02-29')
    expect(addDaysToDayKey('2026-12-29', 119)).toBe('2027-04-27')
    expect(dayIndexFor('2026-12-29')).toBe(0)
    expect(dayIndexFor('2027-04-27')).toBe(119)
    expect(dayIndexFor('2026-12-28')).toBe(-1)

    expect(() => previousDayKey('2027-02-29')).toThrow(RangeError)
    expect(() => previousDayKey('2027-13-01')).toThrow(RangeError)
    expect(() => previousDayKey('not-a-key')).toThrow(RangeError)
  })

  it('lists the last N day keys newest first', () => {
    expect(recentDayKeys(4, '2027-01-02')).toEqual([
      '2027-01-02',
      '2027-01-01',
      '2026-12-31',
      '2026-12-30',
    ])
    expect(recentDayKeys(0, '2027-01-02')).toEqual([])
    expect(() => recentDayKeys(-1, '2027-01-02')).toThrow(RangeError)
  })
})

describe('dailyClueIdsFor selection invariants', () => {
  it('returns 7 unique clues per day with no repeats across 14 consecutive days for the 99-clue bank', () => {
    expect(CLUES).toHaveLength(99)

    const seenInCycle = new Set<string>()
    for (let offset = 0; offset < 14; offset += 1) {
      const key = addDaysToDayKey(DAILY_EPOCH, offset)
      const ids = dailyClueIdsFor(key)
      expect(ids).toHaveLength(ROUNDS_PER_DAY)
      expect(new Set(ids).size).toBe(ROUNDS_PER_DAY)

      for (const id of ids) {
        expect(seenInCycle.has(id), `Repeated clue ${id} on ${key}`).toBe(false)
        seenInCycle.add(id)
      }
    }

    // 14 full days consume 98 distinct clues; day 14's first clue completes all 99.
    expect(seenInCycle.size).toBe(98)
    const day14Ids = dailyClueIdsFor(addDaysToDayKey(DAILY_EPOCH, 14))
    expect(day14Ids).toHaveLength(ROUNDS_PER_DAY)
    expect(new Set(day14Ids).size).toBe(ROUNDS_PER_DAY)
    expect(seenInCycle.has(day14Ids[0])).toBe(false)
    seenInCycle.add(day14Ids[0])
    expect(seenInCycle.size).toBe(99)
  })

  it('guarantees 7 unique clues per day and zero consecutive-day repeats across all 120 days and pre-epoch days', () => {
    let previousIds = new Set<string>()

    for (let offset = -10; offset < 120; offset += 1) {
      const key = addDaysToDayKey(DAILY_EPOCH, offset)
      const ids = dailyClueIdsFor(key)
      expect(ids).toHaveLength(ROUNDS_PER_DAY)
      expect(new Set(ids).size).toBe(ROUNDS_PER_DAY)

      for (const id of ids) {
        expect(
          previousIds.has(id),
          `Consecutive day repeat of ${id} on ${key}`,
        ).toBe(false)
      }

      previousIds = new Set(ids)
    }
  })

  it('is deterministic across calls and independent of input clue array order', () => {
    const first = dailyClueIdsFor('2026-12-29')
    const second = dailyClueIdsFor('2026-12-29')
    expect(first).toEqual(second)

    const reversedBankIds = CLUES.map((c) => c.id).reverse()
    expect(dailyClueIdsFor('2026-12-29', reversedBankIds)).toEqual(first)
    expect(dailyClueIdsFor('2027-01-12', reversedBankIds)).toEqual(
      dailyClueIdsFor('2027-01-12'),
    )
  })
})

describe('baked daily schedule files and loader', () => {
  it('ships index.json with 120 day keys in ascending order from 2026-12-29 through 2027-04-27', () => {
    const index = parseDailyIndex(readBakedJson('index.json'))
    expect(index.epoch).toBe('2026-12-29')
    expect(index.days).toHaveLength(120)
    expect(index.days[0]).toBe('2026-12-29')
    expect(index.days[119]).toBe('2027-04-27')

    for (let i = 0; i < index.days.length; i += 1) {
      expect(index.days[i]).toBe(addDaysToDayKey('2026-12-29', i))
      if (i > 0) {
        expect(index.days[i] > index.days[i - 1]).toBe(true)
      }
      expect(
        BAKED_DAILY_FILES[`../../public/dailies/${index.days[i]}.json`],
        `Missing baked file for ${index.days[i]}`,
      ).toBeDefined()
    }
  })

  it('matches dailyClueIdsFor and has valid clue shape in shipped baked files', () => {
    const allowedTiers = new Set<number>(ANSWER_TIERS)
    const sampleDays = ['2026-12-29', '2027-01-12', '2027-04-27']

    for (const dayKey of sampleDays) {
      const schedule = parseDailySchedule(readBakedJson(`${dayKey}.json`))
      expect(schedule.dayKey).toBe(dayKey)
      expect(schedule.clues).toHaveLength(ROUNDS_PER_DAY)
      expect(schedule.clues.map((clue) => clue.id)).toEqual(dailyClueIdsFor(dayKey))

      for (const clue of schedule.clues) {
        expect(clue.prompt.length).toBeGreaterThan(0)
        expect(clue.kind).toBeDefined()
        expect(clue.answers.length).toBeGreaterThan(0)
        for (const answer of clue.answers) {
          expect(findCountry(answer.code)).toBeDefined()
          expect(allowedTiers.has(answer.tier)).toBe(true)
        }
      }
    }
  })

  it('builds URLs and loads daily files with validation and loud error handling', async () => {
    expect(dailyFileUrl('2026-12-29', '/guess-the-country/')).toBe(
      '/guess-the-country/dailies/2026-12-29.json',
    )
    expect(dailyFileUrl('2026-12-29', '/guess-the-country')).toBe(
      '/guess-the-country/dailies/2026-12-29.json',
    )
    expect(dailyIndexUrl('/guess-the-country/')).toBe(
      '/guess-the-country/dailies/index.json',
    )

    const bakedDay = readBakedJson('2026-12-29.json')
    const bakedIndex = readBakedJson('index.json')

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/dailies/2026-12-29.json')) {
        return new Response(JSON.stringify(bakedDay), { status: 200 })
      }
      if (url.endsWith('/dailies/index.json')) {
        return new Response(JSON.stringify(bakedIndex), { status: 200 })
      }
      if (url.endsWith('/dailies/2026-12-30.json')) {
        // Mismatched dayKey payload.
        return new Response(JSON.stringify(bakedDay), { status: 200 })
      }
      return new Response('Not Found', { status: 404 })
    }

    const loaded = await loadDaily('2026-12-29', {
      baseUrl: '/guess-the-country/',
      fetchFn: mockFetch,
    })
    expect(loaded.dayKey).toBe('2026-12-29')
    expect(loaded.clues.map((c) => c.id)).toEqual(dailyClueIdsFor('2026-12-29'))

    const loadedIndex = await loadDailyIndex({
      baseUrl: '/guess-the-country/',
      fetchFn: mockFetch,
    })
    expect(loadedIndex.days).toHaveLength(120)

    await expect(
      loadDaily('2026-12-30', { baseUrl: '/guess-the-country/', fetchFn: mockFetch }),
    ).rejects.toThrow(/dayKey mismatch/)

    await expect(
      loadDaily('2099-01-01', { baseUrl: '/guess-the-country/', fetchFn: mockFetch }),
    ).rejects.toThrow(/HTTP 404/)
  })
})
