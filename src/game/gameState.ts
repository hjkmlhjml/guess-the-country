import type { Clue } from '../data/clueTypes.ts'
import { findCountry } from '../data/countries.ts'
import type { DailySchedule } from '../engine/daily.ts'
import { evaluateRound } from '../engine/scoring.ts'
import type { RoundResult } from '../engine/scoring.ts'

export const PREVIEW_DURATION_MS = 3_000
export const ANSWER_DURATION_MS = 25_000
export const LOW_TIME_THRESHOLD_SECONDS = 5
export const TIMER_ANNOUNCEMENT_SECONDS = [15, 10, 5] as const

export type RoundPhase = 'preview' | 'answering' | 'resolved'

export type FeedbackKind = 'empty' | 'wrong' | 'ambiguous' | 'correct' | 'timeout' | 'skipped'

export interface RoundFeedback {
  readonly id: number
  readonly kind: FeedbackKind
  readonly message: string
  readonly countryName?: string
  readonly points?: number
}

export interface PlayingState {
  readonly schedule: DailySchedule
  readonly relaxedMode: boolean
  readonly clueIndex: number
  readonly phase: RoundPhase
  readonly paused: boolean
  readonly remainingMs: number | null
  readonly input: string
  readonly feedback: RoundFeedback | null
  readonly feedbackCounter: number
  readonly lastResult: RoundResult | null
  readonly rounds: readonly RoundResult[]
  readonly announcement: string
  readonly announcementCounter: number
}

export type GameAction =
  | { readonly type: 'SET_INPUT'; readonly value: string }
  | { readonly type: 'TICK'; readonly deltaMs: number }
  | { readonly type: 'SUBMIT_ANSWER' }
  | { readonly type: 'SKIP_CLUE' }
  | { readonly type: 'PAUSE' }
  | { readonly type: 'RESUME' }
  | { readonly type: 'NEXT_CLUE' }

export function remainingSecondsFromMs(remainingMs: number): number {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    return 0
  }
  return Math.ceil(remainingMs / 1000)
}

export function timerProgressFraction(remainingMs: number, totalMs: number): number {
  if (!Number.isFinite(remainingMs) || !Number.isFinite(totalMs) || totalMs <= 0) {
    return 0
  }
  return Math.min(1, Math.max(0, remainingMs / totalMs))
}

export function formatSecondsUnit(seconds: number): string {
  return seconds === 1 ? '1 second' : `${seconds} seconds`
}

export function getCrossedTimerAnnouncement(
  previousRemainingMs: number,
  nextRemainingMs: number,
): string | null {
  const prevSeconds = remainingSecondsFromMs(previousRemainingMs)
  const nextSeconds = remainingSecondsFromMs(nextRemainingMs)

  if (nextSeconds <= 0 || nextSeconds >= prevSeconds) {
    return null
  }

  let lowestCrossed: number | null = null
  for (const milestone of TIMER_ANNOUNCEMENT_SECONDS) {
    if (prevSeconds > milestone && nextSeconds <= milestone) {
      lowestCrossed = milestone
    }
  }

  if (lowestCrossed === null) {
    return null
  }

  return `${formatSecondsUnit(lowestCrossed)} remaining.`
}

export function currentClueOf(state: PlayingState): Clue {
  return state.schedule.clues[state.clueIndex]
}

export function isFinishedPlaying(state: PlayingState): boolean {
  return (
    state.phase === 'resolved' && state.clueIndex + 1 >= state.schedule.clues.length
  )
}

export function canPause(state: PlayingState): boolean {
  return !state.relaxedMode && (state.phase === 'preview' || state.phase === 'answering')
}

export function createInitialPlayingState(
  schedule: DailySchedule,
  relaxedMode: boolean,
): PlayingState {
  const total = schedule.clues.length
  const announcement = relaxedMode
    ? `Clue 1 of ${total}. Input is ready. No time limit.`
    : `Clue 1 of ${total}. Input unlocks in ${formatSecondsUnit(PREVIEW_DURATION_MS / 1000)}.`

  return {
    schedule,
    relaxedMode,
    clueIndex: 0,
    phase: relaxedMode ? 'answering' : 'preview',
    paused: false,
    remainingMs: relaxedMode ? null : PREVIEW_DURATION_MS,
    input: '',
    feedback: null,
    feedbackCounter: 0,
    lastResult: null,
    rounds: [],
    announcement,
    announcementCounter: 1,
  }
}

function withAnnouncement(state: PlayingState, announcement: string): PlayingState {
  return {
    ...state,
    announcement,
    announcementCounter: state.announcementCounter + 1,
  }
}

export function reducePlayingState(
  state: PlayingState,
  action: GameAction,
): PlayingState {
  switch (action.type) {
    case 'SET_INPUT': {
      if (state.phase !== 'answering' || state.paused) {
        return state
      }
      return {
        ...state,
        input: action.value,
      }
    }

    case 'PAUSE': {
      if (!canPause(state) || state.paused) {
        return state
      }
      return withAnnouncement(
        {
          ...state,
          paused: true,
        },
        'Timer paused. Clue hidden.',
      )
    }

    case 'RESUME': {
      if (!state.paused) {
        return state
      }
      const secs = remainingSecondsFromMs(state.remainingMs ?? 0)
      const message =
        state.phase === 'preview'
          ? `Timer resumed. Input unlocks in ${formatSecondsUnit(secs)}.`
          : `Timer resumed. ${formatSecondsUnit(secs)} remaining.`
      return withAnnouncement(
        {
          ...state,
          paused: false,
        },
        message,
      )
    }

    case 'TICK': {
      if (
        state.relaxedMode ||
        state.paused ||
        state.phase === 'resolved' ||
        state.remainingMs === null ||
        action.deltaMs <= 0
      ) {
        return state
      }

      const prevMs = state.remainingMs
      const nextMs = Math.max(0, prevMs - action.deltaMs)

      if (state.phase === 'preview') {
        if (nextMs === 0) {
          const answerSecs = ANSWER_DURATION_MS / 1000
          return withAnnouncement(
            {
              ...state,
              phase: 'answering',
              remainingMs: ANSWER_DURATION_MS,
            },
            `Input unlocked. ${formatSecondsUnit(answerSecs)} remaining.`,
          )
        }
        return {
          ...state,
          remainingMs: nextMs,
        }
      }

      // Answering phase countdown
      if (nextMs === 0) {
        const clue = currentClueOf(state)
        const result = evaluateRound(clue, state.input, true)
        const message = 'Time is up. 0 points for this clue.'
        const nextCounter = state.feedbackCounter + 1
        return {
          ...state,
          phase: 'resolved',
          remainingMs: 0,
          lastResult: result,
          rounds: [...state.rounds, result],
          feedbackCounter: nextCounter,
          feedback: {
            id: nextCounter,
            kind: 'timeout',
            message,
            points: 0,
          },
        }
      }

      const crossedAnnouncement = getCrossedTimerAnnouncement(prevMs, nextMs)
      const tickedState: PlayingState = {
        ...state,
        remainingMs: nextMs,
      }
      return crossedAnnouncement
        ? withAnnouncement(tickedState, crossedAnnouncement)
        : tickedState
    }

    case 'SUBMIT_ANSWER': {
      if (state.phase !== 'answering' || state.paused) {
        return state
      }

      const trimmed = state.input.trim()
      const nextCounter = state.feedbackCounter + 1

      if (trimmed.length === 0) {
        return {
          ...state,
          feedbackCounter: nextCounter,
          feedback: {
            id: nextCounter,
            kind: 'empty',
            message: 'Enter a country name before submitting.',
          },
        }
      }

      const clue = currentClueOf(state)
      const result = evaluateRound(clue, trimmed, false)

      if (result.outcome === 'correct') {
        const countryName = result.matchedCode
          ? (findCountry(result.matchedCode)?.name ?? trimmed)
          : trimmed
        const message = `Correct: ${countryName}. ${result.points} points.`
        return {
          ...state,
          phase: 'resolved',
          lastResult: result,
          rounds: [...state.rounds, result],
          feedbackCounter: nextCounter,
          feedback: {
            id: nextCounter,
            kind: 'correct',
            message,
            countryName,
            points: result.points,
          },
        }
      }

      if (result.outcome === 'ambiguous') {
        return {
          ...state,
          feedbackCounter: nextCounter,
          feedback: {
            id: nextCounter,
            kind: 'ambiguous',
            message: `"${trimmed}" could refer to more than one country. Enter a more specific country name.`,
          },
        }
      }

      // Wrong answer: does not end the round
      if (result.matchedCode !== null) {
        const countryName = findCountry(result.matchedCode)?.name ?? trimmed
        return {
          ...state,
          feedbackCounter: nextCounter,
          feedback: {
            id: nextCounter,
            kind: 'wrong',
            message: `${countryName} does not match this clue. Try another country.`,
          },
        }
      }

      return {
        ...state,
        feedbackCounter: nextCounter,
        feedback: {
          id: nextCounter,
          kind: 'wrong',
          message: `"${trimmed}" is not a recognized country name. Check the spelling and try again.`,
        },
      }
    }

    case 'SKIP_CLUE': {
      if (!state.relaxedMode || state.phase !== 'answering') {
        return state
      }
      const clue = currentClueOf(state)
      const result = evaluateRound(clue, '', false)
      const nextCounter = state.feedbackCounter + 1
      const message = 'Clue skipped. 0 points for this clue.'
      return {
        ...state,
        phase: 'resolved',
        lastResult: result,
        rounds: [...state.rounds, result],
        feedbackCounter: nextCounter,
        feedback: {
          id: nextCounter,
          kind: 'skipped',
          message,
          points: 0,
        },
      }
    }

    case 'NEXT_CLUE': {
      if (state.phase !== 'resolved') {
        return state
      }
      const nextIndex = state.clueIndex + 1
      if (nextIndex >= state.schedule.clues.length) {
        return state
      }
      const total = state.schedule.clues.length
      const message = state.relaxedMode
        ? `Clue ${nextIndex + 1} of ${total}. Input is ready. No time limit.`
        : `Clue ${nextIndex + 1} of ${total}. Input unlocks in ${formatSecondsUnit(PREVIEW_DURATION_MS / 1000)}.`

      return withAnnouncement(
        {
          ...state,
          clueIndex: nextIndex,
          phase: state.relaxedMode ? 'answering' : 'preview',
          paused: false,
          remainingMs: state.relaxedMode ? null : PREVIEW_DURATION_MS,
          input: '',
          feedback: null,
          lastResult: null,
        },
        message,
      )
    }
  }
}

export function formatRoundOutcomeLabel(round: RoundResult): string {
  if (round.outcome === 'correct') {
    const country = round.matchedCode ? findCountry(round.matchedCode) : undefined
    return country ? country.name : round.input
  }
  if (round.outcome === 'timeout') {
    return 'Timed out'
  }
  return 'Skipped'
}

export function formatAcceptedAnswers(clue: Clue, maxCount: number = 3): string {
  if (clue.answers.length === 0 || maxCount <= 0) {
    return ''
  }

  const sorted = [...clue.answers].sort((a, b) => {
    if (b.tier !== a.tier) {
      return b.tier - a.tier
    }
    const nameA = findCountry(a.code)?.name ?? a.code
    const nameB = findCountry(b.code)?.name ?? b.code
    return nameA < nameB ? -1 : nameA > nameB ? 1 : 0
  })

  const uniqueNames: string[] = []
  const seen = new Set<string>()
  for (const answer of sorted) {
    const name = findCountry(answer.code)?.name ?? answer.code
    if (!seen.has(name)) {
      seen.add(name)
      uniqueNames.push(name)
    }
  }

  if (uniqueNames.length === 0) {
    return ''
  }

  const shown = uniqueNames.slice(0, maxCount)
  if (uniqueNames.length === 1) {
    return `Accepted answer: ${shown[0]}`
  }
  if (uniqueNames.length <= maxCount) {
    return `Accepted answers: ${shown.join(', ')}`
  }
  const remaining = uniqueNames.length - maxCount
  return `Accepted answers: ${shown.join(', ')} (+${remaining} more)`
}
