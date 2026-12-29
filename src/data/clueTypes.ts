export const ANSWER_TIERS = [10, 15, 30, 60, 85, 100] as const

export type AnswerTier = (typeof ANSWER_TIERS)[number]

export type ClueKind =
  | 'border'
  | 'language'
  | 'region'
  | 'geography'
  | 'letter-count'
  | 'fact'

export interface ClueAnswer {
  readonly code: string
  readonly tier: AnswerTier
}

export interface Clue {
  readonly id: string
  readonly prompt: string
  readonly kind?: ClueKind
  readonly answers: readonly ClueAnswer[]
}
