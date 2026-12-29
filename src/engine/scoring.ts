import { ANSWER_TIERS } from '../data/clueTypes.ts'
import type { AnswerTier, Clue } from '../data/clueTypes.ts'
import { DEFAULT_ANSWER_INDEX, matchAnswer } from './answer.ts'
import type { AnswerIndex } from './answer.ts'

export const ROUNDS_PER_DAY = 7
export const MAX_POINTS_PER_ROUND = 100
export const MAX_SCORE = ROUNDS_PER_DAY * MAX_POINTS_PER_ROUND

export type RoundOutcome = 'correct' | 'wrong' | 'ambiguous' | 'timeout'

export interface RoundResult {
  readonly clueId: string
  readonly outcome: RoundOutcome
  readonly input: string
  readonly matchedCode: string | null
  readonly tier: AnswerTier | null
  readonly points: number
  readonly timedOut: boolean
}

export interface GameScoreSummary {
  readonly totalPoints: number
  readonly maxScore: number
  readonly roundsPlayed: number
  readonly roundsPerDay: number
  readonly correctCount: number
  readonly wrongCount: number
  readonly ambiguousCount: number
  readonly timeoutCount: number
  readonly tierCounts: Readonly<Record<AnswerTier, number>>
  readonly rounds: readonly RoundResult[]
}

const VALID_TIERS = new Set<number>(ANSWER_TIERS)

export function scoreRound(tier: AnswerTier | null, outcome: RoundOutcome): number {
  if (outcome !== 'correct') {
    return 0
  }

  if (tier === null || !VALID_TIERS.has(tier)) {
    throw new RangeError(`Correct round requires a valid answer tier, received: ${String(tier)}`)
  }

  return tier
}

export function evaluateRound(
  clue: Clue,
  input: string,
  timedOut: boolean,
  index: AnswerIndex = DEFAULT_ANSWER_INDEX,
): RoundResult {
  if (timedOut) {
    return {
      clueId: clue.id,
      outcome: 'timeout',
      input,
      matchedCode: null,
      tier: null,
      points: scoreRound(null, 'timeout'),
      timedOut: true,
    }
  }

  const match = matchAnswer(input, index)

  if (match.status === 'ambiguous') {
    return {
      clueId: clue.id,
      outcome: 'ambiguous',
      input,
      matchedCode: null,
      tier: null,
      points: scoreRound(null, 'ambiguous'),
      timedOut: false,
    }
  }

  if (match.status === 'none') {
    return {
      clueId: clue.id,
      outcome: 'wrong',
      input,
      matchedCode: null,
      tier: null,
      points: scoreRound(null, 'wrong'),
      timedOut: false,
    }
  }

  const matchedAnswer = clue.answers.find((answer) => answer.code === match.code)
  if (!matchedAnswer) {
    return {
      clueId: clue.id,
      outcome: 'wrong',
      input,
      matchedCode: match.code,
      tier: null,
      points: scoreRound(null, 'wrong'),
      timedOut: false,
    }
  }

  return {
    clueId: clue.id,
    outcome: 'correct',
    input,
    matchedCode: match.code,
    tier: matchedAnswer.tier,
    points: scoreRound(matchedAnswer.tier, 'correct'),
    timedOut: false,
  }
}

export function totalScore(
  rounds: readonly Pick<RoundResult, 'tier' | 'outcome'>[],
): number {
  if (rounds.length > ROUNDS_PER_DAY) {
    throw new RangeError(
      `Expected at most ${ROUNDS_PER_DAY} rounds per daily game, received ${rounds.length}`,
    )
  }

  let total = 0
  for (const round of rounds) {
    total += scoreRound(round.tier, round.outcome)
  }
  return total
}

export function summarizeGame(rounds: readonly RoundResult[]): GameScoreSummary {
  if (rounds.length > ROUNDS_PER_DAY) {
    throw new RangeError(
      `Expected at most ${ROUNDS_PER_DAY} rounds per daily game, received ${rounds.length}`,
    )
  }

  const tierCounts: Record<AnswerTier, number> = {
    10: 0,
    15: 0,
    30: 0,
    60: 0,
    85: 0,
    100: 0,
  }

  let totalPoints = 0
  let correctCount = 0
  let wrongCount = 0
  let ambiguousCount = 0
  let timeoutCount = 0

  for (const round of rounds) {
    const points = scoreRound(round.tier, round.outcome)
    totalPoints += points

    switch (round.outcome) {
      case 'correct':
        correctCount += 1
        if (round.tier !== null) {
          tierCounts[round.tier] += 1
        }
        break
      case 'wrong':
        wrongCount += 1
        break
      case 'ambiguous':
        ambiguousCount += 1
        break
      case 'timeout':
        timeoutCount += 1
        break
    }
  }

  return {
    totalPoints,
    maxScore: MAX_SCORE,
    roundsPlayed: rounds.length,
    roundsPerDay: ROUNDS_PER_DAY,
    correctCount,
    wrongCount,
    ambiguousCount,
    timeoutCount,
    tierCounts,
    rounds,
  }
}
