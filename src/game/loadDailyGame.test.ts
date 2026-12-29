import { describe, expect, it } from 'vitest'
import { loadDailyGame } from './loadDailyGame.ts'

const VALID_SCHEDULE_PAYLOAD = {
  dayKey: '2026-12-29',
  clues: Array.from({ length: 7 }, (_, i) => ({
    id: `clue-${i + 1}`,
    prompt: `Clue ${i + 1}?`,
    kind: 'fact',
    answers: [{ code: 'FRA', tier: 100 }],
  })),
}

const VALID_INDEX_PAYLOAD = {
  epoch: '2026-12-29',
  days: ['2026-12-29', '2026-12-30'],
}

describe('loadDailyGame', () => {
  it('returns ready with the parsed schedule on HTTP 200', async () => {
    const fetchFn: typeof fetch = async () =>
      new Response(JSON.stringify(VALID_SCHEDULE_PAYLOAD), { status: 200 })

    const outcome = await loadDailyGame('2026-12-29', {
      baseUrl: '/guess-the-country/',
      fetchFn,
    })

    expect(outcome.status).toBe('ready')
    if (outcome.status === 'ready') {
      expect(outcome.schedule.dayKey).toBe('2026-12-29')
      expect(outcome.schedule.clues).toHaveLength(7)
    }
  })

  it('returns unavailable when the schedule file returns HTTP 404', async () => {
    const fetchFn: typeof fetch = async () =>
      new Response('Not Found', { status: 404 })

    const outcome = await loadDailyGame('2099-01-01', {
      baseUrl: '/guess-the-country/',
      fetchFn,
    })

    expect(outcome).toEqual({
      status: 'unavailable',
      dayKey: '2099-01-01',
    })
  })

  it('returns unavailable when an SPA fallback serves HTML for an unscheduled date', async () => {
    const fetchFn: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/dailies/index.json')) {
        return new Response(JSON.stringify(VALID_INDEX_PAYLOAD), { status: 200 })
      }
      return new Response('<!doctype html><html></html>', { status: 200 })
    }

    const outcome = await loadDailyGame('2099-01-01', {
      baseUrl: '/guess-the-country/',
      fetchFn,
    })

    expect(outcome).toEqual({
      status: 'unavailable',
      dayKey: '2099-01-01',
    })
  })

  it('returns error on network failure or server error for a scheduled date', async () => {
    const networkFetch: typeof fetch = async () => {
      throw new TypeError('Failed to fetch')
    }

    const networkOutcome = await loadDailyGame('2026-12-29', {
      baseUrl: '/guess-the-country/',
      fetchFn: networkFetch,
    })

    expect(networkOutcome).toEqual({
      status: 'error',
      dayKey: '2026-12-29',
    })

    const serverErrorFetch: typeof fetch = async (input) => {
      const url = String(input)
      if (url.endsWith('/dailies/index.json')) {
        return new Response(JSON.stringify(VALID_INDEX_PAYLOAD), { status: 200 })
      }
      return new Response('Internal Server Error', { status: 500 })
    }

    const serverOutcome = await loadDailyGame('2026-12-29', {
      baseUrl: '/guess-the-country/',
      fetchFn: serverErrorFetch,
    })

    expect(serverOutcome).toEqual({
      status: 'error',
      dayKey: '2026-12-29',
    })
  })
})
