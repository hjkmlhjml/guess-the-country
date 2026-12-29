import { describe, expect, it } from 'vitest'
import { generateClues, serializeCluesModule } from '../../scripts/clue-generator.ts'
import { ANSWER_TIERS } from './clueTypes.ts'
import { CLUES } from './clues.ts'
import cluesFileSource from './clues.ts?raw'
import { findCountry } from './countries.ts'

const EMOJI_PATTERN = /\p{Extended_Pictographic}/u

describe('clues dataset', () => {
  it('contains at least 70 clues covering every clue family', () => {
    expect(CLUES.length).toBeGreaterThanOrEqual(70)

    const kinds = new Set(CLUES.map((clue) => clue.kind))
    expect(kinds).toEqual(
      new Set(['border', 'language', 'region', 'geography', 'letter-count', 'fact']),
    )
  })

  it('has unique non-empty ids and clean sentence-case prompts', () => {
    const ids = new Set<string>()

    for (const clue of CLUES) {
      expect(clue.id.trim().length).toBeGreaterThan(0)
      expect(ids.has(clue.id), `Duplicate clue id: ${clue.id}`).toBe(false)
      ids.add(clue.id)

      expect(clue.prompt.trim()).toBe(clue.prompt)
      expect(clue.prompt.length).toBeGreaterThan(0)
      expect(clue.prompt).toMatch(/^[A-Z]/)
      expect(clue.prompt.endsWith('?')).toBe(true)
      expect(clue.prompt.endsWith('??')).toBe(false)
      expect(clue.prompt.toLowerCase()).not.toContain('guess the country')
      expect(EMOJI_PATTERN.test(clue.prompt)).toBe(false)
    }
  })

  it('has valid non-empty unique answers and tiers with at least one 100-tier answer per clue', () => {
    const allowedTiers = new Set<number>(ANSWER_TIERS)

    for (const clue of CLUES) {
      expect(clue.answers.length, `Clue ${clue.id} must have at least one answer`).toBeGreaterThan(0)

      const seenCodes = new Set<string>()
      let hasTopTier = false

      for (const answer of clue.answers) {
        expect(
          findCountry(answer.code),
          `Unknown country code ${answer.code} in clue ${clue.id}`,
        ).toBeDefined()
        expect(
          seenCodes.has(answer.code),
          `Duplicate answer code ${answer.code} in clue ${clue.id}`,
        ).toBe(false)
        seenCodes.add(answer.code)

        expect(
          allowedTiers.has(answer.tier),
          `Invalid tier ${answer.tier} in clue ${clue.id}`,
        ).toBe(true)

        if (answer.tier === 100) {
          hasTopTier = true
        }
      }

      expect(hasTopTier, `Clue ${clue.id} must include at least one 100-tier answer`).toBe(true)
    }
  })

  it('derives key clues and overrides accurately', () => {
    const byId = new Map(CLUES.map((clue) => [clue.id, clue]))

    const brazilBorders = byId.get('border-bra')
    expect(brazilBorders).toBeDefined()
    const brazilCodes = brazilBorders!.answers.map((a) => a.code)
    expect(brazilCodes).toContain('FRA')
    expect(brazilCodes).not.toContain('CHL')
    expect(brazilCodes).not.toContain('ECU')
    expect(brazilBorders!.answers.find((a) => a.code === 'FRA')?.tier).toBe(100)

    const enclaves = byId.get('geo-enclave')
    expect(enclaves?.answers.map((a) => a.code).sort()).toEqual(['LSO', 'SMR', 'VAT'])

    const doublyLandlocked = byId.get('geo-doubly-landlocked')
    expect(doublyLandlocked?.answers.map((a) => a.code).sort()).toEqual(['LIE', 'UZB'])

    const islands = byId.get('geo-island')
    const noBorders = byId.get('geo-no-land-borders')
    expect(islands?.answers.some((a) => a.code === 'AUS')).toBe(false)
    expect(noBorders?.answers.some((a) => a.code === 'AUS')).toBe(true)

    const transcontinental = byId.get('geo-transcontinental')
    expect(transcontinental?.answers.map((a) => a.code).sort()).toEqual([
      'ARM',
      'AZE',
      'EGY',
      'GEO',
      'KAZ',
      'RUS',
      'TUR',
    ])
  })

  it('reproduces src/data/clues.ts byte-identically from the generator', () => {
    const generated = generateClues()
    expect(generated).toEqual(CLUES)
    expect(serializeCluesModule(generated)).toBe(cluesFileSource)
  })
})
