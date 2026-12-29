import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '../data/countries.ts'
import type { Country } from '../data/countries.ts'
import {
  DEFAULT_ANSWER_INDEX,
  buildAnswerIndex,
  matchAnswer,
  normalizeAnswer,
} from './answer.ts'

describe('normalizeAnswer', () => {
  it('normalizes case, whitespace, diacritics, punctuation, dashes, and leading the', () => {
    expect(normalizeAnswer("  Côte d'Ivoire  ")).toBe('cote divoire')
    expect(normalizeAnswer('Côte d’Ivoire')).toBe('cote divoire')
    expect(normalizeAnswer('cote   divoire')).toBe('cote divoire')
    expect(normalizeAnswer('U.S.A.')).toBe('usa')
    expect(normalizeAnswer('Timor—Leste')).toBe('timor leste')
    expect(normalizeAnswer('Guinea-Bissau')).toBe('guinea bissau')
    expect(normalizeAnswer('  The   Bahamas ')).toBe('bahamas')
    expect(normalizeAnswer('the')).toBe('the')
    expect(normalizeAnswer('   ...   ')).toBe('')
  })
})

describe('matchAnswer', () => {
  it('matches exact canonical names and is case-insensitive', () => {
    expect(matchAnswer('Brazil')).toEqual({ status: 'match', code: 'BRA' })
    expect(matchAnswer('brazil')).toEqual({ status: 'match', code: 'BRA' })
    expect(matchAnswer('  FRANCE  ')).toEqual({ status: 'match', code: 'FRA' })
    expect(matchAnswer('jApAn')).toEqual({ status: 'match', code: 'JPN' })
  })

  it('strips diacritics and apostrophes', () => {
    expect(matchAnswer("Côte d'Ivoire")).toEqual({ status: 'match', code: 'CIV' })
    expect(matchAnswer("Cote d'Ivoire")).toEqual({ status: 'match', code: 'CIV' })
    expect(matchAnswer('Côte d’Ivoire')).toEqual({ status: 'match', code: 'CIV' })
    expect(matchAnswer('cote divoire')).toEqual({ status: 'match', code: 'CIV' })
    expect(matchAnswer('Türkiye')).toEqual({ status: 'match', code: 'TUR' })
    expect(matchAnswer('São Tomé and Príncipe')).toEqual({ status: 'match', code: 'STP' })
    expect(matchAnswer('República Dominicana')).toEqual({ status: 'match', code: 'DOM' })
  })

  it('matches country aliases including abbreviations and historical names', () => {
    expect(matchAnswer('USA')).toEqual({ status: 'match', code: 'USA' })
    expect(matchAnswer('U.S.A.')).toEqual({ status: 'match', code: 'USA' })
    expect(matchAnswer('UK')).toEqual({ status: 'match', code: 'GBR' })
    expect(matchAnswer('U.K.')).toEqual({ status: 'match', code: 'GBR' })
    expect(matchAnswer('Holland')).toEqual({ status: 'match', code: 'NLD' })
    expect(matchAnswer('Swaziland')).toEqual({ status: 'match', code: 'SWZ' })
    expect(matchAnswer('Burma')).toEqual({ status: 'match', code: 'MMR' })
    expect(matchAnswer('Turkiye')).toEqual({ status: 'match', code: 'TUR' })
    expect(matchAnswer('Ivory Coast')).toEqual({ status: 'match', code: 'CIV' })
    expect(matchAnswer('Zaire')).toEqual({ status: 'match', code: 'COD' })
  })

  it('ignores a leading "the "', () => {
    expect(matchAnswer('the Gambia')).toEqual({ status: 'match', code: 'GMB' })
    expect(matchAnswer('the Bahamas')).toEqual({ status: 'match', code: 'BHS' })
    expect(matchAnswer('The Netherlands')).toEqual({ status: 'match', code: 'NLD' })
    expect(matchAnswer('the United States')).toEqual({ status: 'match', code: 'USA' })
    expect(matchAnswer('the Democratic Republic of the Congo')).toEqual({
      status: 'match',
      code: 'COD',
    })
    expect(matchAnswer('the')).toEqual({ status: 'none' })
  })

  it('normalizes punctuation, hyphens, and em dashes', () => {
    expect(matchAnswer('Timor-Leste')).toEqual({ status: 'match', code: 'TLS' })
    expect(matchAnswer('Timor—Leste')).toEqual({ status: 'match', code: 'TLS' })
    expect(matchAnswer('Timor Leste')).toEqual({ status: 'match', code: 'TLS' })
    expect(matchAnswer('Guinea-Bissau')).toEqual({ status: 'match', code: 'GNB' })
    expect(matchAnswer('Guinea Bissau')).toEqual({ status: 'match', code: 'GNB' })
    expect(matchAnswer('Democratic Republic of the Congo')).toEqual({
      status: 'match',
      code: 'COD',
    })
    expect(matchAnswer('St. Lucia')).toEqual({ status: 'match', code: 'LCA' })
    expect(matchAnswer('St Lucia')).toEqual({ status: 'match', code: 'LCA' })
  })

  it('rejects genuinely ambiguous inputs while preserving unique names', () => {
    expect(matchAnswer('Congo')).toEqual({
      status: 'ambiguous',
      candidates: ['COD', 'COG'],
    })
    expect(matchAnswer('the Congo')).toEqual({
      status: 'ambiguous',
      candidates: ['COD', 'COG'],
    })
    expect(matchAnswer('Korea')).toEqual({
      status: 'ambiguous',
      candidates: ['KOR', 'PRK'],
    })

    // Unique names and aliases of those same countries still resolve.
    expect(matchAnswer('Democratic Republic of the Congo')).toEqual({
      status: 'match',
      code: 'COD',
    })
    expect(matchAnswer('Republic of the Congo')).toEqual({
      status: 'match',
      code: 'COG',
    })
    expect(matchAnswer('Congo-Kinshasa')).toEqual({ status: 'match', code: 'COD' })
    expect(matchAnswer('Congo-Brazzaville')).toEqual({ status: 'match', code: 'COG' })
    expect(matchAnswer('South Korea')).toEqual({ status: 'match', code: 'KOR' })
    expect(matchAnswer('North Korea')).toEqual({ status: 'match', code: 'PRK' })

    // Unambiguous sovereign country names resolve cleanly when they do not collide.
    expect(matchAnswer('Guinea')).toEqual({ status: 'match', code: 'GIN' })
    expect(matchAnswer('Samoa')).toEqual({ status: 'match', code: 'WSM' })
  })

  it('returns none for unknown, empty, or whitespace-only inputs', () => {
    expect(matchAnswer('Atlantis')).toEqual({ status: 'none' })
    expect(matchAnswer('Narnia')).toEqual({ status: 'none' })
    expect(matchAnswer('')).toEqual({ status: 'none' })
    expect(matchAnswer('    \t\n  ')).toEqual({ status: 'none' })
    expect(matchAnswer('---...')).toEqual({ status: 'none' })
  })

  it('resolves every canonical country name in the 195-country dataset', () => {
    for (const country of COUNTRIES) {
      expect(matchAnswer(country.name)).toEqual({ status: 'match', code: country.code })
    }
  })
})

describe('buildAnswerIndex collisions', () => {
  it('exposes the expected ambiguous aliases in the default collision list', () => {
    expect(DEFAULT_ANSWER_INDEX.collisions).toEqual([
      { normalized: 'congo', codes: ['COD', 'COG'] },
      { normalized: 'korea', codes: ['KOR', 'PRK'] },
    ])
  })

  it('detects and rejects any alias shared by multiple countries without breaking unique names', () => {
    const customCountries: readonly Country[] = [
      {
        code: 'GIN',
        name: 'Guinea',
        aliases: ['Guinea-Conakry', 'Shared Guinea'],
        region: 'Western Africa',
        borders: [],
        languages: ['French'],
        landlocked: false,
        island: false,
        coast: true,
        letterCount: 6,
      },
      {
        code: 'GNQ',
        name: 'Equatorial Guinea',
        aliases: ['Guinea', 'Shared Guinea'],
        region: 'Middle Africa',
        borders: [],
        languages: ['Spanish'],
        landlocked: false,
        island: false,
        coast: true,
        letterCount: 16,
      },
      {
        code: 'WSM',
        name: 'Samoa',
        aliases: ['Western Samoa'],
        region: 'Polynesia',
        borders: [],
        languages: ['Samoan'],
        landlocked: false,
        island: true,
        coast: true,
        letterCount: 5,
      },
      {
        code: 'ASM',
        name: 'American Samoa',
        aliases: ['Samoa'],
        region: 'Polynesia',
        borders: [],
        languages: ['English'],
        landlocked: false,
        island: true,
        coast: true,
        letterCount: 13,
      },
    ]

    const index = buildAnswerIndex(customCountries, {})

    expect(index.collisions).toEqual([
      { normalized: 'guinea', codes: ['GIN', 'GNQ'] },
      { normalized: 'samoa', codes: ['ASM', 'WSM'] },
      { normalized: 'shared guinea', codes: ['GIN', 'GNQ'] },
    ])

    expect(matchAnswer('Guinea', index)).toEqual({
      status: 'ambiguous',
      candidates: ['GIN', 'GNQ'],
    })
    expect(matchAnswer('Samoa', index)).toEqual({
      status: 'ambiguous',
      candidates: ['ASM', 'WSM'],
    })
    expect(matchAnswer('Guinea-Conakry', index)).toEqual({ status: 'match', code: 'GIN' })
    expect(matchAnswer('Equatorial Guinea', index)).toEqual({ status: 'match', code: 'GNQ' })
    expect(matchAnswer('Western Samoa', index)).toEqual({ status: 'match', code: 'WSM' })
    expect(matchAnswer('American Samoa', index)).toEqual({ status: 'match', code: 'ASM' })
  })
})
