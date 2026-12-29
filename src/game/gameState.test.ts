import { describe, expect, it } from 'vitest'
import type { Clue } from '../data/clueTypes.ts'
import type { DailySchedule } from '../engine/daily.ts'
import { ROUNDS_PER_DAY, summarizeGame } from '../engine/scoring.ts'
import {
  ANSWER_DURATION_MS,
  PREVIEW_DURATION_MS,
  canPause,
  createInitialPlayingState,
  currentClueOf,
  formatAcceptedAnswers,
  formatRoundOutcomeLabel,
  getCrossedTimerAnnouncement,
  isFinishedPlaying,
  reducePlayingState,
  remainingSecondsFromMs,
  timerProgressFraction,
} from './gameState.ts'

const SAMPLE_CLUES: readonly Clue[] = Array.from(
  { length: ROUNDS_PER_DAY },
  (_, index) => ({
    id: `clue-${index + 1}`,
    prompt: `Sample clue ${index + 1}?`,
    kind: 'fact' as const,
    answers: [
      { code: 'CYP', tier: 100 as const },
      { code: 'GRC', tier: 10 as const },
      { code: 'COD', tier: 60 as const },
    ],
  }),
)

const SAMPLE_SCHEDULE: DailySchedule = {
  dayKey: '2026-12-29',
  clues: SAMPLE_CLUES,
}

describe('timer math and announcement helpers', () => {
  it('computes ceiling remaining seconds and clamps non-positive/invalid values to 0', () => {
    expect(remainingSecondsFromMs(25_000)).toBe(25)
    expect(remainingSecondsFromMs(24_001)).toBe(25)
    expect(remainingSecondsFromMs(24_000)).toBe(24)
    expect(remainingSecondsFromMs(1)).toBe(1)
    expect(remainingSecondsFromMs(0)).toBe(0)
    expect(remainingSecondsFromMs(-500)).toBe(0)
    expect(remainingSecondsFromMs(Number.NaN)).toBe(0)
  })

  it('computes bounded progress fractions', () => {
    expect(timerProgressFraction(25_000, 25_000)).toBe(1)
    expect(timerProgressFraction(12_500, 25_000)).toBe(0.5)
    expect(timerProgressFraction(0, 25_000)).toBe(0)
    expect(timerProgressFraction(-100, 25_000)).toBe(0)
    expect(timerProgressFraction(30_000, 25_000)).toBe(1)
    expect(timerProgressFraction(1000, 0)).toBe(0)
  })

  it('announces only at 15s, 10s, and 5s milestones without spamming every second', () => {
    // Crossing 16 -> 15 announces 15 seconds.
    expect(getCrossedTimerAnnouncement(15_100, 15_000)).toBe(
      '15 seconds remaining.',
    )
    // Staying within 15s or dropping 15 -> 14 does not re-announce.
    expect(getCrossedTimerAnnouncement(15_000, 14_500)).toBeNull()
    expect(getCrossedTimerAnnouncement(14_100, 13_900)).toBeNull()

    // Crossing 11 -> 10 announces 10 seconds.
    expect(getCrossedTimerAnnouncement(10_050, 9_950)).toBe(
      '10 seconds remaining.',
    )

    // Crossing 6 -> 5 announces 5 seconds.
    expect(getCrossedTimerAnnouncement(5_200, 4_900)).toBe(
      '5 seconds remaining.',
    )

    // Dropping below 5s does not spam 4, 3, 2, 1.
    expect(getCrossedTimerAnnouncement(4_100, 3_900)).toBeNull()
    expect(getCrossedTimerAnnouncement(2_100, 1_900)).toBeNull()
    expect(getCrossedTimerAnnouncement(500, 0)).toBeNull()

    // A throttled tick jumping over two milestones reports the lowest crossed milestone.
    expect(getCrossedTimerAnnouncement(16_000, 9_500)).toBe(
      '10 seconds remaining.',
    )
  })
})

describe('timed mode round flow', () => {
  it('starts in 3-second preview, unlocks input for 25 seconds, and freezes while paused', () => {
    let state = createInitialPlayingState(SAMPLE_SCHEDULE, false)
    expect(state.phase).toBe('preview')
    expect(state.remainingMs).toBe(PREVIEW_DURATION_MS)
    expect(canPause(state)).toBe(true)

    // Input and submit are ignored during preview.
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Cyprus' })
    expect(state.input).toBe('')
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('preview')

    // Tick 1 second of preview.
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 1000 })
    expect(state.phase).toBe('preview')
    expect(state.remainingMs).toBe(2000)

    // Pause freezes preview timer.
    state = reducePlayingState(state, { type: 'PAUSE' })
    expect(state.paused).toBe(true)
    expect(state.announcement).toBe('Timer paused. Clue hidden.')
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 5000 })
    expect(state.remainingMs).toBe(2000)
    expect(state.phase).toBe('preview')

    // Resume continues preview and unlocks into 25-second answering phase.
    state = reducePlayingState(state, { type: 'RESUME' })
    expect(state.paused).toBe(false)
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 2000 })
    expect(state.phase).toBe('answering')
    expect(state.remainingMs).toBe(ANSWER_DURATION_MS)
    expect(state.announcement).toBe('Input unlocked. 25 seconds remaining.')

    // Pause during answering freezes timer and blocks submission.
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 4000 })
    expect(state.remainingMs).toBe(21_000)
    state = reducePlayingState(state, { type: 'PAUSE' })
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 10_000 })
    expect(state.remainingMs).toBe(21_000)
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Cyprus' })
    expect(state.input).toBe('')

    // Resume and continue countdown cleanly.
    state = reducePlayingState(state, { type: 'RESUME' })
    expect(state.announcement).toBe('Timer resumed. 21 seconds remaining.')
  })

  it('keeps the round open on empty, wrong, and ambiguous guesses, and ends on correct answer', () => {
    let state = createInitialPlayingState(SAMPLE_SCHEDULE, false)
    state = reducePlayingState(state, {
      type: 'TICK',
      deltaMs: PREVIEW_DURATION_MS,
    })

    // Empty submit shows inline guidance and keeps answering.
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('answering')
    expect(state.feedback?.kind).toBe('empty')
    expect(state.rounds).toHaveLength(0)

    // Wrong valid country keeps answering and preserves input.
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Brazil' })
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('answering')
    expect(state.feedback?.kind).toBe('wrong')
    expect(state.feedback?.message).toContain('Brazil')
    expect(state.input).toBe('Brazil')
    expect(state.rounds).toHaveLength(0)

    // Unrecognized text keeps answering.
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Atlantis' })
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('answering')
    expect(state.feedback?.kind).toBe('wrong')
    expect(state.feedback?.message).toContain('not a recognized country')

    // Ambiguous country asks player to be more specific without ending round.
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Congo' })
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('answering')
    expect(state.feedback?.kind).toBe('ambiguous')
    expect(state.feedback?.message).toMatch(/more specific/i)
    expect(state.rounds).toHaveLength(0)

    // Correct answer resolves the round with canonical country name and points.
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'DR Congo' })
    state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
    expect(state.phase).toBe('resolved')
    expect(canPause(state)).toBe(false)
    expect(state.lastResult?.outcome).toBe('correct')
    expect(state.lastResult?.points).toBe(60)
    expect(state.feedback?.kind).toBe('correct')
    expect(state.feedback?.countryName).toBe('Democratic Republic of the Congo')
    expect(state.feedback?.points).toBe(60)
    expect(state.rounds).toHaveLength(1)
  })

  it('ends the round with 0 points on timeout', () => {
    let state = createInitialPlayingState(SAMPLE_SCHEDULE, false)
    state = reducePlayingState(state, {
      type: 'TICK',
      deltaMs: PREVIEW_DURATION_MS,
    })
    state = reducePlayingState(state, { type: 'SET_INPUT', value: 'Cyprus' })

    // Tick past 15s milestone and then to 0.
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 10_000 })
    expect(state.announcement).toBe('15 seconds remaining.')
    state = reducePlayingState(state, { type: 'TICK', deltaMs: 15_000 })

    expect(state.phase).toBe('resolved')
    expect(state.remainingMs).toBe(0)
    expect(state.lastResult?.outcome).toBe('timeout')
    expect(state.lastResult?.timedOut).toBe(true)
    expect(state.lastResult?.points).toBe(0)
    expect(state.feedback?.kind).toBe('timeout')
    expect(state.rounds).toHaveLength(1)
  })
})

describe('relaxed mode and full 7-round progression', () => {
  it('starts immediately in answering phase with no timer and supports skipping', () => {
    let state = createInitialPlayingState(SAMPLE_SCHEDULE, true)
    expect(state.phase).toBe('answering')
    expect(state.remainingMs).toBeNull()
    expect(canPause(state)).toBe(false)

    // Ticks and pause actions are no-ops in relaxed mode.
    const afterTick = reducePlayingState(state, { type: 'TICK', deltaMs: 60_000 })
    expect(afterTick).toBe(state)
    const afterPause = reducePlayingState(state, { type: 'PAUSE' })
    expect(afterPause).toBe(state)

    // Play through all 7 rounds: 5 correct, 2 skipped.
    for (let i = 0; i < ROUNDS_PER_DAY; i += 1) {
      expect(currentClueOf(state).id).toBe(`clue-${i + 1}`)
      if (i < 5) {
        state = reducePlayingState(state, {
          type: 'SET_INPUT',
          value: i % 2 === 0 ? 'Cyprus' : 'Greece',
        })
        state = reducePlayingState(state, { type: 'SUBMIT_ANSWER' })
        expect(state.phase).toBe('resolved')
      } else {
        state = reducePlayingState(state, { type: 'SKIP_CLUE' })
        expect(state.phase).toBe('resolved')
        expect(state.feedback?.kind).toBe('skipped')
      }

      if (i < ROUNDS_PER_DAY - 1) {
        expect(isFinishedPlaying(state)).toBe(false)
        state = reducePlayingState(state, { type: 'NEXT_CLUE' })
        expect(state.phase).toBe('answering')
        expect(state.input).toBe('')
        expect(state.feedback).toBeNull()
      } else {
        expect(isFinishedPlaying(state)).toBe(true)
      }
    }

    const summary = summarizeGame(state.rounds)
    expect(summary.roundsPlayed).toBe(7)
    expect(summary.correctCount).toBe(5)
    // Indices 0, 2, 4 -> Cyprus (100 each = 300); 1, 3 -> Greece (10 each = 20)
    expect(summary.totalPoints).toBe(320)
    expect(formatRoundOutcomeLabel(summary.rounds[0])).toBe('Cyprus')
    expect(formatRoundOutcomeLabel(summary.rounds[5])).toBe('Skipped')
  })
})

describe('formatAcceptedAnswers', () => {
  it('lists highest-tier answers first and caps display at 3 names', () => {
    const singleClue: Clue = {
      id: 'single',
      prompt: 'Single?',
      answers: [{ code: 'CYP', tier: 100 }],
    }
    expect(formatAcceptedAnswers(singleClue)).toBe('Accepted answer: Cyprus')

    const threeClue: Clue = {
      id: 'three',
      prompt: 'Three?',
      answers: [
        { code: 'GRC', tier: 10 },
        { code: 'CYP', tier: 100 },
        { code: 'FRA', tier: 60 },
      ],
    }
    expect(formatAcceptedAnswers(threeClue)).toBe(
      'Accepted answers: Cyprus, France, Greece',
    )

    const manyClue: Clue = {
      id: 'many',
      prompt: 'Many?',
      answers: [
        { code: 'PER', tier: 10 },
        { code: 'FRA', tier: 100 },
        { code: 'VEN', tier: 60 },
        { code: 'SUR', tier: 85 },
        { code: 'GUY', tier: 60 },
      ],
    }
    expect(formatAcceptedAnswers(manyClue)).toBe(
      'Accepted answers: France, Suriname, Guyana (+2 more)',
    )
  })
})
