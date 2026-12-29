import { describe, expect, it } from 'vitest'
import {
  COUNTRIES,
  UN_SUBREGIONS,
  allCountryCodes,
  countCountryLetters,
  findCountry,
} from './countries.ts'

function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
}

describe('countries dataset', () => {
  it('contains exactly 195 sovereign states including Holy See and Palestine', () => {
    expect(COUNTRIES).toHaveLength(195)
    expect(findCountry('VAT')?.name).toBe('Vatican City')
    expect(findCountry('PSE')?.name).toBe('Palestine')
  })

  it('has unique uppercase ISO 3166-1 alpha-3 codes and working helpers', () => {
    const codes = allCountryCodes()
    expect(codes).toHaveLength(195)
    expect(new Set(codes).size).toBe(195)

    for (const country of COUNTRIES) {
      expect(country.code).toMatch(/^[A-Z]{3}$/)
      expect(findCountry(country.code)).toBe(country)
      expect(findCountry(country.code.toLowerCase())).toBe(country)
    }
    expect(findCountry('XXX')).toBeUndefined()
  })

  it('is ordered alphabetically by display name', () => {
    const names = COUNTRIES.map((c) => c.name)
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en'))
    expect(names).toEqual(sorted)
  })

  it('uses only valid UN M49 subregion values', () => {
    const validRegions = new Set<string>(UN_SUBREGIONS)
    expect(validRegions.size).toBe(22)
    for (const country of COUNTRIES) {
      expect(validRegions.has(country.region)).toBe(true)
    }
  })

  it('has valid, duplicate-free, non-self, symmetric land borders', () => {
    const byCode = new Map(COUNTRIES.map((c) => [c.code, c]))

    for (const country of COUNTRIES) {
      const uniqueBorders = new Set(country.borders)
      expect(uniqueBorders.size).toBe(country.borders.length)

      for (const neighborCode of country.borders) {
        expect(neighborCode).not.toBe(country.code)
        const neighbor = byCode.get(neighborCode)
        expect(neighbor, `Missing neighbor ${neighborCode} for ${country.code}`).toBeDefined()
        expect(
          neighbor!.borders.includes(country.code),
          `Asymmetric border: ${country.code} lists ${neighborCode}, but not vice versa`,
        ).toBe(true)
      }
    }
  })

  it('satisfies island, landlocked, and coast invariants', () => {
    for (const country of COUNTRIES) {
      if (country.island) {
        expect(
          country.borders,
          `Island country ${country.code} should have no land borders`,
        ).toHaveLength(0)
        expect(country.coast).toBe(true)
        expect(country.landlocked).toBe(false)
      }

      if (country.landlocked) {
        expect(country.coast).toBe(false)
      }
      if (!country.coast) {
        expect(country.landlocked).toBe(true)
      }
    }
  })

  it('computes letterCount accurately from canonical name', () => {
    for (const country of COUNTRIES) {
      expect(country.letterCount).toBe(countCountryLetters(country.name))
      expect(country.letterCount).toBeGreaterThan(0)
    }

    expect(findCountry('CIV')?.letterCount).toBe(11)
    expect(findCountry('TLS')?.letterCount).toBe(10)
    expect(findCountry('COD')?.letterCount).toBe(28)
    expect(findCountry('TCD')?.letterCount).toBe(4)
  })

  it('has non-empty, valid official languages per country', () => {
    for (const country of COUNTRIES) {
      expect(country.languages.length).toBeGreaterThan(0)
      expect(new Set(country.languages).size).toBe(country.languages.length)
      for (const language of country.languages) {
        expect(language.trim().length).toBeGreaterThan(0)
      }
    }
  })

  it('has non-empty aliases that do not collide across countries', () => {
    const ownerByLabel = new Map<string, string>()

    for (const country of COUNTRIES) {
      expect(country.aliases.length, `${country.code} must have at least one alias`).toBeGreaterThan(
        0,
      )

      const seenInCountry = new Set<string>()
      const canonicalNorm = normalizeLabel(country.name)
      seenInCountry.add(canonicalNorm)

      const existingNameOwner = ownerByLabel.get(canonicalNorm)
      expect(
        existingNameOwner,
        `Country name "${country.name}" (${country.code}) collides with ${existingNameOwner}`,
      ).toBeUndefined()
      ownerByLabel.set(canonicalNorm, country.code)

      for (const alias of country.aliases) {
        expect(alias.trim().length).toBeGreaterThan(0)
        const norm = normalizeLabel(alias)
        expect(
          seenInCountry.has(norm),
          `Duplicate alias "${alias}" within ${country.code}`,
        ).toBe(false)
        seenInCountry.add(norm)

        const existingOwner = ownerByLabel.get(norm)
        expect(
          existingOwner,
          `Alias "${alias}" (${country.code}) collides with ${existingOwner}`,
        ).toBeUndefined()
        ownerByLabel.set(norm, country.code)
      }
    }
  })
})
