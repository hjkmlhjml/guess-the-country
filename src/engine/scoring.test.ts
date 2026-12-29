import { describe, expect, it } from 'vitest'
import { ANSWER_TIERS } from '../data/clueTypes.ts'
import type { AnswerTier, Clue } from '../data/clueTypes.ts'
import {
  MAX_SCORE,
  ROUNDS_PER_DAY,
  evaluateRound,
  scoreRound,
  summarizeGame,
  totalScore,
} from './scoring.ts'
import type { RoundResult } from './scoring.ts'

const SAMPLE_CLUE: Clue = {
  id: 'border-bra',
  prompt: 'Which country shares a land border with Brazil?',
  kind: 'border',
  answers: [
    { code: 'FRA', tier: 100 },
    { code: 'SUR', tier: 85 },
    { code: 'GUY', tier: 60 },
    { code: 'PRY', tier: 30 },
    { code: 'ARG', tier: 15 },
    { code: 'COL', tier: 10 },
  ],
}

describe('scoring constants and scoreRound', () => {
  it('exports 7 rounds per day and max score 700', () => {
    expect(ROUNDS_PER_DAY).toBe(7)
    expect(MAX_SCORE).toBe(700)
  })

  it('scores every answer tier accurately on a correct round', () => {
    for (const tier of ANSWER_TIERS) {
      expect(scoreRound(tier, 'correct')).toBe(tier)
    }
  })

  it('scores 0 for timeout, wrong, and ambiguous outcomes even when a tier is given', () => {
    expect(scoreRound(null, 'timeout')).toBe(0)
    expect(scoreRound(100, 'timeout')).toBe(0)
    expect(scoreRound(null, 'wrong')).toBe(0)
    expect(scoreRound(85, 'wrong')).toBe(0)
    expect(scoreRound(null, 'ambiguous')).toBe(0)
    expect(scoreRound(60, 'ambiguous')).toBe(0)
  })

  it('fails loudly when a correct round has no valid tier', () => {
    expect(() => scoreRound(null, 'correct')).toThrow(RangeError)
    expect(() => scoreRound(50 as AnswerTier, 'correct')).toThrow(RangeError)
  })
})

describe('evaluateRound', () => {
  it('awards tier points for a valid, in-time answer', () => {
    const result = evaluateRound(SAMPLE_CLUE, 'France', false)
    expect(result).toEqual({
      clueId: 'border-bra',
      outcome: 'correct',
      input: 'France',
      matchedCode: 'FRA',
      tier: 100,
      points: 100,
      timedOut: false,
    })
  })

  it('scores 0 on timeout even if the typed answer would have been correct', () => {
    const result = evaluateRound(SAMPLE_CLUE, 'France', true)
    expect(result).toEqual({
      clueId: 'border-bra',
      outcome: 'timeout',
      input: 'France',
      matchedCode: null,
      tier: null,
      points: 0,
      timedOut: true,
    })
  })

  it('scores 0 for a wrong country, unrecognized text, or ambiguous input', () => {
    expect(evaluateRound(SAMPLE_CLUE, 'Chile', false)).toEqual({
      clueId: 'border-bra',
      outcome: 'wrong',
      input: 'Chile',
      matchedCode: 'CHL',
      tier: null,
      points: 0,
      timedOut: false,
    })

    expect(evaluateRound(SAMPLE_CLUE, 'Atlantis', false)).toEqual({
      clueId: 'border-bra',
      outcome: 'wrong',
      input: 'Atlantis',
      matchedCode: null,
      tier: null,
      points: 0,
      timedOut: false,
    })

    expect(evaluateRound(SAMPLE_CLUE, 'Congo', false)).toEqual({
      clueId: 'border-bra',
      outcome: 'ambiguous',
      input: 'Congo',
      matchedCode: null,
      tier: null,
      points: 0,
      timedOut: false,
    })
  })
})

describe('totalScore and summarizeGame', () => {
  it('reaches MAX_SCORE (700) on seven 100-tier rounds', () => {
    const perfectRounds: RoundResult[] = Array.from({ length: ROUNDS_PER_DAY }, (_, index) => ({
      clueId: `clue-${index + 1}`,
      outcome: 'correct',
      input: 'France',
      matchedCode: 'FRA',
      tier: 100,
      points: 100,
      timedOut: false,
    }))

    expect(totalScore(perfectRounds)).toBe(700)

    const summary = summarizeGame(perfectRounds)
    expect(summary.totalPoints).toBe(MAX_SCORE)
    expect(summary.maxScore).toBe(700)
    expect(summary.roundsPlayed).toBe(7)
    expect(summary.roundsPerDay).toBe(7)
    expect(summary.correctCount).toBe(7)
    expect(summary.wrongCount).toBe(0)
    expect(summary.ambiguousCount).toBe(0)
    expect(summary.timeoutCount).toBe(0)
    expect(summary.tierCounts).toEqual({
      10: 0,
      15: 0,
      30: 0,
      60: 0,
      85: 0,
      100: 7,
    })
  })

  it('produces accurate totals and outcome/tier breakdowns for a mixed game', () => {
    const rounds: RoundResult[] = [
      evaluateRound(SAMPLE_CLUE, 'France', false), // 100
      evaluateRound(SAMPLE_CLUE, 'Suriname', false), // 85
      evaluateRound(SAMPLE_CLUE, 'Paraguay', false), // 30
      evaluateRound(SAMPLE_CLUE, 'Colombia', false), // 10
      evaluateRound(SAMPLE_CLUE, 'Chile', false), // 0 (wrong)
      evaluateRound(SAMPLE_CLUE, 'Korea', false), // 0 (ambiguous)
      evaluateRound(SAMPLE_CLUE, 'France', true), // 0 (timeout)
    ]

    expect(totalScore(rounds)).toBe(225)

    const summary = summarizeGame(rounds)
    expect(summary).toEqual({
      totalPoints: 225,
      maxScore: 700,
      roundsPlayed: 7,
      roundsPerDay: 7,
      correctCount: 4,
      wrongCount: 1,
      ambiguousCount: 1,
      timeoutCount: 1,
      tierCounts: {
        10: 1,
        15: 0,
        30: 1,
        60: 0,
        85: 1,
        100: 1,
      },
      rounds,
    })
  })

  it('rejects more than 7 rounds in a single daily game', () => {
    const tooMany = Array.from({ length: ROUNDS_PER_DAY + 1 }, () => ({
      clueId: 'c',
      outcome: 'wrong' as const,
      input: '',
      matchedCode: null,
      tier: null,
      points: 0,
      timedOut: false,
    }))

    expect(() => totalScore(tooMany)).toThrow(RangeError)
    expect(() => summarizeGame(tooMany)).toThrow(RangeError)
  })
})
