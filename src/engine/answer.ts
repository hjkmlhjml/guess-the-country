import { COUNTRIES } from '../data/countries.ts'
import type { Country } from '../data/countries.ts'

export type AnswerMatchResult =
  | { readonly status: 'match'; readonly code: string }
  | { readonly status: 'ambiguous'; readonly candidates: readonly string[] }
  | { readonly status: 'none' }

export interface AliasCollision {
  readonly normalized: string
  readonly codes: readonly string[]
}

export interface AnswerIndex {
  readonly exact: ReadonlyMap<string, string>
  readonly ambiguous: ReadonlyMap<string, readonly string[]>
  readonly collisions: readonly AliasCollision[]
}

/**
 * Shorthand country terms that refer to multiple sovereign states and must be
 * rejected as ambiguous rather than guessed.
 */
export const SHARED_AMBIGUOUS_ALIASES: Readonly<Record<string, readonly string[]>> = {
  congo: ['COD', 'COG'],
  korea: ['KOR', 'PRK'],
}

export function normalizeAnswer(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['\u2018\u2019\u02BC.]/g, '')
    .replace(/[-\u2010-\u2015]/g, ' ')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^the\s+/, '')
}

export function buildAnswerIndex(
  countries: readonly Country[] = COUNTRIES,
  sharedAmbiguousAliases: Readonly<Record<string, readonly string[]>> = SHARED_AMBIGUOUS_ALIASES,
): AnswerIndex {
  const codesByKey = new Map<string, Set<string>>()
  const presentCodes = new Set<string>()

  const register = (rawLabel: string, code: string): void => {
    const key = normalizeAnswer(rawLabel)
    if (!key) {
      return
    }
    let codes = codesByKey.get(key)
    if (!codes) {
      codes = new Set<string>()
      codesByKey.set(key, codes)
    }
    codes.add(code)
  }

  for (const country of countries) {
    presentCodes.add(country.code)
    register(country.name, country.code)
    for (const alias of country.aliases) {
      register(alias, country.code)
    }
  }

  for (const [label, candidateCodes] of Object.entries(sharedAmbiguousAliases)) {
    const matchingCodes = candidateCodes.filter((code) => presentCodes.has(code))
    if (matchingCodes.length > 1) {
      for (const code of matchingCodes) {
        register(label, code)
      }
    }
  }

  const exact = new Map<string, string>()
  const ambiguous = new Map<string, readonly string[]>()
  const collisions: AliasCollision[] = []

  const sortedKeys = [...codesByKey.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  for (const key of sortedKeys) {
    const entry = codesByKey.get(key)
    if (!entry) {
      continue
    }
    const codes = [...entry].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    if (codes.length === 1) {
      exact.set(key, codes[0])
    } else if (codes.length > 1) {
      ambiguous.set(key, codes)
      collisions.push({ normalized: key, codes })
    }
  }

  return { exact, ambiguous, collisions }
}

export const DEFAULT_ANSWER_INDEX: AnswerIndex = buildAnswerIndex(COUNTRIES)

export function matchAnswer(
  input: string,
  index: AnswerIndex = DEFAULT_ANSWER_INDEX,
): AnswerMatchResult {
  const normalized = normalizeAnswer(input)
  if (!normalized) {
    return { status: 'none' }
  }

  const exactCode = index.exact.get(normalized)
  if (exactCode !== undefined) {
    return { status: 'match', code: exactCode }
  }

  const candidates = index.ambiguous.get(normalized)
  if (candidates !== undefined) {
    return { status: 'ambiguous', candidates }
  }

  return { status: 'none' }
}
