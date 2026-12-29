import { ANSWER_TIERS } from '../src/data/clueTypes.ts'
import type { AnswerTier, Clue, ClueAnswer, ClueKind } from '../src/data/clueTypes.ts'
import { COUNTRIES } from '../src/data/countries.ts'
import type { Country, UnSubregion } from '../src/data/countries.ts'

type Continent = 'Africa' | 'Americas' | 'Asia' | 'Europe' | 'Oceania'

const REGION_TO_CONTINENT: Readonly<Record<UnSubregion, Continent>> = {
  'Northern Africa': 'Africa',
  'Eastern Africa': 'Africa',
  'Middle Africa': 'Africa',
  'Southern Africa': 'Africa',
  'Western Africa': 'Africa',
  Caribbean: 'Americas',
  'Central America': 'Americas',
  'South America': 'Americas',
  'Northern America': 'Americas',
  'Central Asia': 'Asia',
  'Eastern Asia': 'Asia',
  'South-Eastern Asia': 'Asia',
  'Southern Asia': 'Asia',
  'Western Asia': 'Asia',
  'Eastern Europe': 'Europe',
  'Northern Europe': 'Europe',
  'Southern Europe': 'Europe',
  'Western Europe': 'Europe',
  'Australia and New Zealand': 'Oceania',
  Melanesia: 'Oceania',
  Micronesia: 'Oceania',
  Polynesia: 'Oceania',
}

/**
 * Curated override table for geographical and linguistic exceptions that
 * cannot be inferred from single-subregion UN M49 metadata alone.
 */
export const CURATED_OVERRIDES = {
  // Transcontinental sovereign states and the continents they span.
  transcontinental: {
    ARM: ['Asia', 'Europe'],
    AZE: ['Asia', 'Europe'],
    EGY: ['Africa', 'Asia'],
    GEO: ['Asia', 'Europe'],
    KAZ: ['Asia', 'Europe'],
    RUS: ['Europe', 'Asia'],
    TUR: ['Asia', 'Europe'],
  } as Readonly<Record<string, readonly Continent[]>>,

  // Island and coastline edge cases:
  // - Australia has no land borders yet is a continental landmass (island: false).
  // - Greenland (GRL) is an autonomous territory of Denmark, not one of the 195 sovereign states.
  // - Island states with land borders have island: false in countries.ts to keep the island => no borders invariant.
  // - Caspian Sea states are landlocked despite bordering an inland sea.
  islandAndCoast: {
    continentalNoBorders: ['AUS'] as readonly string[],
    excludedNonSovereignTerritories: ['GRL'] as readonly string[],
    islandStatesWithLandBorders: [
      'BRN',
      'DOM',
      'GBR',
      'HTI',
      'IDN',
      'IRL',
      'PNG',
      'TLS',
    ] as readonly string[],
    caspianLandlocked: ['AZE', 'KAZ', 'TKM'] as readonly string[],
  },

  // Language-dependent adjustments for pluricentric varieties and rarity scoring.
  languages: {
    persianVarieties: ['Persian', 'Dari', 'Tajik'] as readonly string[],
    primarySpeakers: {
      Arabic: ['EGY', 'SAU', 'IRQ', 'MAR'],
      Dutch: ['NLD'],
      English: ['USA', 'GBR', 'CAN', 'AUS', 'IND'],
      French: ['FRA', 'CAN', 'BEL', 'CHE'],
      German: ['DEU', 'AUT'],
      Greek: ['GRC'],
      Italian: ['ITA'],
      Malay: ['MYS'],
      Portuguese: ['BRA', 'PRT'],
      Romanian: ['ROU'],
      Russian: ['RUS'],
      Spanish: ['ESP', 'MEX', 'ARG', 'COL'],
      Swahili: ['KEN', 'TZA'],
      Swedish: ['SWE'],
      Turkish: ['TUR'],
    } as Readonly<Record<string, readonly string[]>>,
    unexpectedOfficialBonus: {
      Arabic: ['COM', 'DJI', 'ERI', 'TCD'],
      Dutch: ['SUR'],
      English: ['FJI', 'KIR', 'MHL', 'NRU', 'PLW', 'TUV', 'VUT'],
      French: ['COM', 'GNQ', 'SYC', 'VUT'],
      German: ['BEL', 'LIE', 'LUX'],
      Greek: ['CYP'],
      Italian: ['SMR', 'VAT'],
      Malay: ['BRN'],
      Portuguese: ['GNQ', 'STP', 'TLS'],
      Romanian: ['MDA'],
      Russian: ['KGZ'],
      Spanish: ['GNQ'],
      Swahili: ['RWA', 'UGA'],
      Swedish: ['FIN'],
      Turkish: ['CYP'],
    } as Readonly<Record<string, readonly string[]>>,
  },

  // Surprising or overseas/exclave borders that deserve extra specificity.
  borderSpecificityBonus: {
    AGO: ['COG'],
    AZE: ['TUR'],
    BRA: ['FRA'],
    CHN: ['AFG', 'BTN', 'TJK'],
    COG: ['AGO'],
    ESP: ['AND', 'MAR'],
    FRA: ['BRA', 'MCO', 'SUR'],
    ITA: ['SMR', 'VAT'],
    MAR: ['ESP'],
    RUS: ['NOR', 'PRK'],
    SUR: ['FRA'],
    TUR: ['AZE'],
  } as Readonly<Record<string, readonly string[]>>,
} as const

/**
 * Hand-checked geographic and flag facts that cannot be derived from
 * countries.ts fields alone. Only indisputable sovereign-state facts belong here.
 */
interface CuratedFactSpec {
  readonly id: string
  readonly prompt: string
  readonly codes: readonly string[]
  readonly bonusCodes?: readonly string[]
}

const CURATED_FACTS: readonly CuratedFactSpec[] = [
  {
    id: 'fact-caspian-sea',
    prompt: 'Which country borders the Caspian Sea?',
    codes: ['AZE', 'IRN', 'KAZ', 'RUS', 'TKM'],
    bonusCodes: ['TKM', 'AZE'],
  },
  {
    id: 'fact-black-sea',
    prompt: 'Which country borders the Black Sea?',
    codes: ['BGR', 'GEO', 'ROU', 'RUS', 'TUR', 'UKR'],
    bonusCodes: ['GEO'],
  },
  {
    id: 'fact-baltic-sea',
    prompt: 'Which country borders the Baltic Sea?',
    codes: ['DEU', 'DNK', 'EST', 'FIN', 'LTU', 'LVA', 'POL', 'RUS', 'SWE'],
    bonusCodes: ['EST', 'LVA', 'LTU'],
  },
  {
    id: 'fact-lake-victoria',
    prompt: 'Which country borders Lake Victoria?',
    codes: ['KEN', 'TZA', 'UGA'],
    bonusCodes: ['UGA'],
  },
  {
    id: 'fact-andes',
    prompt: 'Which country contains part of the Andes?',
    codes: ['ARG', 'BOL', 'CHL', 'COL', 'ECU', 'PER', 'VEN'],
    bonusCodes: ['VEN'],
  },
  {
    id: 'fact-himalayas',
    prompt: 'Which country contains part of the Himalayas?',
    codes: ['BTN', 'CHN', 'IND', 'NPL', 'PAK'],
    bonusCodes: ['BTN'],
  },
  {
    id: 'fact-danube',
    prompt: 'Which country does the Danube River flow through or border?',
    codes: ['AUT', 'BGR', 'DEU', 'HRV', 'HUN', 'MDA', 'ROU', 'SRB', 'SVK', 'UKR'],
    bonusCodes: ['MDA'],
  },
  {
    id: 'fact-nordic-cross',
    prompt: 'Which country has a Nordic cross on its national flag?',
    codes: ['DNK', 'FIN', 'ISL', 'NOR', 'SWE'],
    bonusCodes: ['ISL'],
  },
  {
    id: 'fact-square-flag',
    prompt: 'Which country has a square national flag?',
    codes: ['CHE', 'VAT'],
    bonusCodes: ['VAT'],
  },
  {
    id: 'fact-five-sided-flag',
    prompt: 'Which country has a five-sided national flag?',
    codes: ['NPL'],
  },
]

// Base prominence buckets (lower = more immediately recalled in trivia, higher = rarer).
const HIGH_PROMINENCE = new Set([
  'AUS',
  'BRA',
  'CAN',
  'CHN',
  'DEU',
  'EGY',
  'ESP',
  'FRA',
  'GBR',
  'IND',
  'ITA',
  'JPN',
  'MEX',
  'RUS',
  'USA',
])

const MEDIUM_HIGH_PROMINENCE = new Set([
  'ARG',
  'AUT',
  'BEL',
  'CHE',
  'CHL',
  'COL',
  'CUB',
  'DNK',
  'FIN',
  'GRC',
  'IDN',
  'IRL',
  'IRN',
  'IRQ',
  'ISL',
  'ISR',
  'KEN',
  'KOR',
  'MAR',
  'NGA',
  'NLD',
  'NOR',
  'NZL',
  'PAK',
  'PER',
  'PHL',
  'POL',
  'PRT',
  'SAU',
  'SGP',
  'SWE',
  'THA',
  'TUR',
  'UKR',
  'VNM',
  'ZAF',
])

const LOW_PROMINENCE = new Set([
  'AND',
  'ATG',
  'BDI',
  'BEN',
  'BFA',
  'BRN',
  'BTN',
  'CAF',
  'COM',
  'CPV',
  'DJI',
  'DMA',
  'ERI',
  'FSM',
  'GAB',
  'GMB',
  'GNB',
  'GNQ',
  'GRD',
  'GUY',
  'KGZ',
  'KIR',
  'KNA',
  'LCA',
  'LIE',
  'LSO',
  'MDA',
  'MDV',
  'MHL',
  'MKD',
  'MLT',
  'MNE',
  'MRT',
  'MUS',
  'MWI',
  'NER',
  'NRU',
  'PLW',
  'PNG',
  'SLB',
  'SLE',
  'SMR',
  'SSD',
  'STP',
  'SUR',
  'SWZ',
  'SYC',
  'TCD',
  'TGO',
  'TJK',
  'TKM',
  'TLS',
  'TON',
  'TUV',
  'VCT',
  'VUT',
  'WSM',
])

const RAREST_PROMINENCE = new Set([
  'COM',
  'DMA',
  'FSM',
  'GNB',
  'GNQ',
  'KIR',
  'KNA',
  'LIE',
  'MHL',
  'NRU',
  'PLW',
  'SMR',
  'STP',
  'SUR',
  'SWZ',
  'TLS',
  'TUV',
  'VCT',
  'VUT',
])

const COUNTRY_BY_CODE = new Map<string, Country>(COUNTRIES.map((c) => [c.code, c]))

function requireCountry(code: string): Country {
  const country = COUNTRY_BY_CODE.get(code)
  if (!country) {
    throw new Error(`Unknown country code in clue generator: ${code}`)
  }
  return country
}

function baseRarityScore(country: Country): number {
  let score = 50
  if (HIGH_PROMINENCE.has(country.code)) {
    score = 10
  } else if (MEDIUM_HIGH_PROMINENCE.has(country.code)) {
    score = 30
  } else if (RAREST_PROMINENCE.has(country.code)) {
    score = 88
  } else if (LOW_PROMINENCE.has(country.code)) {
    score = 72
  }

  // Deterministic structural specificity signals from countries.ts:
  // Longer names and smaller/more-isolated countries score slightly higher.
  const nameComplexity = Math.min(12, Math.max(0, country.letterCount - 5))
  const isolationBonus = country.island ? 4 : country.borders.length === 1 ? 5 : 0
  return score + nameComplexity + isolationBonus
}

function assignTiers(
  codes: readonly string[],
  scoreFn: (country: Country) => number,
): ClueAnswer[] {
  const uniqueCodes = [...new Set(codes)]
  if (uniqueCodes.length === 0) {
    throw new Error('Cannot build a clue with zero answers')
  }

  const scored = uniqueCodes.map((code) => {
    const country = requireCountry(code)
    return { code, score: scoreFn(country) }
  })

  const uniqueScores = [...new Set(scored.map((entry) => entry.score))].sort((a, b) => a - b)
  const count = uniqueScores.length

  const tierByScore = new Map<number, AnswerTier>()
  for (let i = 0; i < count; i += 1) {
    const score = uniqueScores[i]
    if (count === 1 || i === count - 1) {
      tierByScore.set(score, 100)
    } else {
      const tierIndex = Math.min(4, Math.floor((i / (count - 1)) * 5))
      tierByScore.set(score, ANSWER_TIERS[tierIndex])
    }
  }

  return scored
    .map(({ code, score }) => ({
      code,
      tier: tierByScore.get(score)!,
    }))
    .sort((a, b) => b.tier - a.tier || a.code.localeCompare(b.code))
}

function makeClue(
  id: string,
  prompt: string,
  kind: ClueKind,
  codes: readonly string[],
  scoreFn: (country: Country) => number = baseRarityScore,
): Clue {
  return {
    id,
    prompt,
    kind,
    answers: assignTiers(codes, scoreFn),
  }
}

function continentOf(country: Country): Continent {
  return REGION_TO_CONTINENT[country.region]
}

function continentsOf(country: Country): readonly Continent[] {
  return CURATED_OVERRIDES.transcontinental[country.code] ?? [continentOf(country)]
}

function buildBorderClues(): Clue[] {
  const targetCountries: readonly { code: string; label?: string }[] = [
    { code: 'BRA' },
    { code: 'CHN' },
    { code: 'RUS' },
    { code: 'DEU' },
    { code: 'FRA' },
    { code: 'TUR' },
    { code: 'IND' },
    { code: 'AUT' },
    { code: 'COD', label: 'the Democratic Republic of the Congo' },
    { code: 'TZA' },
    { code: 'ZAF' },
    { code: 'SAU' },
    { code: 'IRN' },
    { code: 'POL' },
    { code: 'UKR' },
    { code: 'ITA' },
    { code: 'ESP' },
    { code: 'EGY' },
    { code: 'ARG' },
    { code: 'MEX' },
  ]

  const clues: Clue[] = targetCountries.map(({ code, label }) => {
    const target = requireCountry(code)
    const display = label ?? target.name
    const bonusSet = new Set(CURATED_OVERRIDES.borderSpecificityBonus[code] ?? [])
    const neighbors = COUNTRIES.filter((c) => c.borders.includes(code)).map((c) => c.code)
    return makeClue(
      `border-${code.toLowerCase()}`,
      `Which country shares a land border with ${display}?`,
      'border',
      neighbors,
      (country) => {
        const bonus = bonusSet.has(country.code) ? 95 : 0
        const fewerBordersBonus = Math.max(0, 8 - country.borders.length)
        return baseRarityScore(country) + bonus + fewerBordersBonus
      },
    )
  })

  clues.push(
    makeClue(
      'border-single-neighbor',
      'Which country shares a land border with exactly one other country?',
      'border',
      COUNTRIES.filter((c) => c.borders.length === 1).map((c) => c.code),
    ),
  )

  clues.push(
    makeClue(
      'border-eight-or-more',
      'Which country shares a land border with at least 8 countries?',
      'border',
      COUNTRIES.filter((c) => c.borders.length >= 8).map((c) => c.code),
      (country) => baseRarityScore(country) + (country.borders.length === 8 ? 10 : 0),
    ),
  )

  return clues
}

function buildLanguageClues(): Clue[] {
  const singleLanguages: readonly { id: string; language: string }[] = [
    { id: 'lang-portuguese', language: 'Portuguese' },
    { id: 'lang-spanish', language: 'Spanish' },
    { id: 'lang-french', language: 'French' },
    { id: 'lang-arabic', language: 'Arabic' },
    { id: 'lang-german', language: 'German' },
    { id: 'lang-dutch', language: 'Dutch' },
    { id: 'lang-italian', language: 'Italian' },
    { id: 'lang-russian', language: 'Russian' },
    { id: 'lang-swahili', language: 'Swahili' },
    { id: 'lang-malay', language: 'Malay' },
    { id: 'lang-greek', language: 'Greek' },
    { id: 'lang-turkish', language: 'Turkish' },
    { id: 'lang-swedish', language: 'Swedish' },
    { id: 'lang-romanian', language: 'Romanian' },
  ]

  const scoreForLanguage = (language: string) => (country: Country): number => {
    const primary = new Set(CURATED_OVERRIDES.languages.primarySpeakers[language] ?? [])
    const unexpected = new Set(CURATED_OVERRIDES.languages.unexpectedOfficialBonus[language] ?? [])
    const primaryPenalty = primary.has(country.code) ? -25 : 0
    const unexpectedBonus = unexpected.has(country.code) ? 35 : 0
    return baseRarityScore(country) + primaryPenalty + unexpectedBonus
  }

  const clues: Clue[] = singleLanguages.map(({ id, language }) =>
    makeClue(
      id,
      `Which country has ${language} as an official language?`,
      'language',
      COUNTRIES.filter((c) => c.languages.includes(language)).map((c) => c.code),
      scoreForLanguage(language),
    ),
  )

  clues.push(
    makeClue(
      'lang-english-africa',
      'Which African country has English as an official language?',
      'language',
      COUNTRIES.filter(
        (c) => continentOf(c) === 'Africa' && c.languages.includes('English'),
      ).map((c) => c.code),
      scoreForLanguage('English'),
    ),
  )

  clues.push(
    makeClue(
      'lang-french-europe',
      'Which European country has French as an official language?',
      'language',
      COUNTRIES.filter(
        (c) => continentOf(c) === 'Europe' && c.languages.includes('French'),
      ).map((c) => c.code),
      scoreForLanguage('French'),
    ),
  )

  const persianVarieties = new Set(CURATED_OVERRIDES.languages.persianVarieties)
  clues.push(
    makeClue(
      'lang-persian-family',
      'Which country has Persian, Dari, or Tajik as an official language?',
      'language',
      COUNTRIES.filter((c) => c.languages.some((lang) => persianVarieties.has(lang))).map(
        (c) => c.code,
      ),
      (country) => baseRarityScore(country) + (country.code === 'IRN' ? -20 : 0),
    ),
  )

  return clues
}

function buildRegionClues(): Clue[] {
  const regionSpecs: readonly { id: string; region: UnSubregion; prompt?: string }[] = [
    { id: 'region-central-asia', region: 'Central Asia' },
    { id: 'region-eastern-asia', region: 'Eastern Asia' },
    { id: 'region-south-eastern-asia', region: 'South-Eastern Asia' },
    { id: 'region-southern-asia', region: 'Southern Asia' },
    { id: 'region-western-asia', region: 'Western Asia' },
    { id: 'region-northern-africa', region: 'Northern Africa' },
    { id: 'region-eastern-africa', region: 'Eastern Africa' },
    { id: 'region-middle-africa', region: 'Middle Africa' },
    { id: 'region-southern-africa', region: 'Southern Africa' },
    { id: 'region-western-africa', region: 'Western Africa' },
    { id: 'region-caribbean', region: 'Caribbean', prompt: 'Which country is in the Caribbean?' },
    { id: 'region-central-america', region: 'Central America' },
    { id: 'region-south-america', region: 'South America' },
    { id: 'region-eastern-europe', region: 'Eastern Europe' },
    { id: 'region-northern-europe', region: 'Northern Europe' },
    { id: 'region-southern-europe', region: 'Southern Europe' },
    { id: 'region-western-europe', region: 'Western Europe' },
    { id: 'region-melanesia', region: 'Melanesia' },
    { id: 'region-micronesia', region: 'Micronesia' },
    { id: 'region-polynesia', region: 'Polynesia' },
  ]

  const clues: Clue[] = regionSpecs.map(({ id, region, prompt }) =>
    makeClue(
      id,
      prompt ?? `Which country is in ${region}?`,
      'region',
      COUNTRIES.filter((c) => c.region === region).map((c) => c.code),
    ),
  )

  clues.push(
    makeClue(
      'region-oceania',
      'Which country is in Oceania?',
      'region',
      COUNTRIES.filter((c) => continentOf(c) === 'Oceania').map((c) => c.code),
    ),
  )

  clues.push(
    makeClue(
      'region-europe-with-transcontinental',
      'Which country lies partly or wholly in Europe?',
      'region',
      COUNTRIES.filter((c) => continentsOf(c).includes('Europe')).map((c) => c.code),
      (country) =>
        baseRarityScore(country) +
        (country.code in CURATED_OVERRIDES.transcontinental ? 20 : 0),
    ),
  )

  return clues
}

function buildGeographyClues(): Clue[] {
  const caspianSet = new Set(CURATED_OVERRIDES.islandAndCoast.caspianLandlocked)
  const islandBorderSet = new Set(CURATED_OVERRIDES.islandAndCoast.islandStatesWithLandBorders)

  return [
    makeClue(
      'geo-landlocked',
      'Which country is landlocked?',
      'geography',
      COUNTRIES.filter((c) => c.landlocked).map((c) => c.code),
      (country) => baseRarityScore(country) + (caspianSet.has(country.code) ? 15 : 0),
    ),
    makeClue(
      'geo-no-coastline',
      'Which country has no coastline?',
      'geography',
      COUNTRIES.filter((c) => !c.coast).map((c) => c.code),
      (country) => baseRarityScore(country) + (caspianSet.has(country.code) ? 15 : 0),
    ),
    makeClue(
      'geo-landlocked-europe',
      'Which European country is landlocked?',
      'geography',
      COUNTRIES.filter((c) => continentOf(c) === 'Europe' && c.landlocked).map((c) => c.code),
    ),
    makeClue(
      'geo-landlocked-africa',
      'Which African country is landlocked?',
      'geography',
      COUNTRIES.filter((c) => continentOf(c) === 'Africa' && c.landlocked).map((c) => c.code),
    ),
    makeClue(
      'geo-landlocked-asia',
      'Which Asian country is landlocked?',
      'geography',
      COUNTRIES.filter((c) => continentOf(c) === 'Asia' && c.landlocked).map((c) => c.code),
      (country) => baseRarityScore(country) + (caspianSet.has(country.code) ? 15 : 0),
    ),
    makeClue(
      'geo-landlocked-south-america',
      'Which South American country is landlocked?',
      'geography',
      COUNTRIES.filter((c) => c.region === 'South America' && c.landlocked).map((c) => c.code),
      (country) => baseRarityScore(country) + (country.code === 'PRY' ? 10 : 0),
    ),
    makeClue(
      'geo-enclave',
      'Which country is completely surrounded by a single other country?',
      'geography',
      COUNTRIES.filter((c) => c.landlocked && c.borders.length === 1).map((c) => c.code),
    ),
    makeClue(
      'geo-doubly-landlocked',
      'Which country is doubly landlocked?',
      'geography',
      COUNTRIES.filter(
        (c) =>
          c.landlocked &&
          c.borders.length > 0 &&
          c.borders.every((neighborCode) => requireCountry(neighborCode).landlocked),
      ).map((c) => c.code),
    ),
    makeClue(
      'geo-island',
      'Which island country has no land borders?',
      'geography',
      COUNTRIES.filter((c) => c.island).map((c) => c.code),
    ),
    makeClue(
      'geo-no-land-borders',
      'Which country has no land borders?',
      'geography',
      COUNTRIES.filter((c) => c.borders.length === 0).map((c) => c.code),
    ),
    makeClue(
      'geo-island-africa',
      'Which African country is an island nation with no land borders?',
      'geography',
      COUNTRIES.filter((c) => continentOf(c) === 'Africa' && c.island).map((c) => c.code),
    ),
    makeClue(
      'geo-island-asia',
      'Which Asian country is an island nation with no land borders?',
      'geography',
      COUNTRIES.filter((c) => continentOf(c) === 'Asia' && c.island).map((c) => c.code),
    ),
    makeClue(
      'geo-island-caribbean',
      'Which Caribbean country has no land borders?',
      'geography',
      COUNTRIES.filter((c) => c.region === 'Caribbean' && c.island).map((c) => c.code),
    ),
    makeClue(
      'geo-island-with-land-border',
      'Which country lies entirely on islands yet shares a land border?',
      'geography',
      COUNTRIES.filter((c) => islandBorderSet.has(c.code) && c.borders.length > 0).map(
        (c) => c.code,
      ),
    ),
    makeClue(
      'geo-transcontinental',
      'Which country spans more than one continent?',
      'geography',
      Object.keys(CURATED_OVERRIDES.transcontinental),
    ),
  ]
}

function buildLetterCountClues(): Clue[] {
  const exactLengths = [4, 5, 6, 7, 8, 9, 10, 11]
  const clues: Clue[] = exactLengths.map((length) =>
    makeClue(
      `letters-exact-${length}`,
      `Which country's name has exactly ${length} letters?`,
      'letter-count',
      COUNTRIES.filter((c) => c.letterCount === length).map((c) => c.code),
    ),
  )

  clues.push(
    makeClue(
      'letters-12-or-more',
      "Which country's name has at least 12 letters?",
      'letter-count',
      COUNTRIES.filter((c) => c.letterCount >= 12).map((c) => c.code),
    ),
  )

  for (const letter of ['J', 'K', 'V', 'Z'] as const) {
    clues.push(
      makeClue(
        `letters-starts-${letter.toLowerCase()}`,
        `Which country's name begins with the letter ${letter}?`,
        'letter-count',
        COUNTRIES.filter((c) => c.name.startsWith(letter)).map((c) => c.code),
      ),
    )
  }

  return clues
}

function buildFactClues(): Clue[] {
  return CURATED_FACTS.map((spec) => {
    const bonusSet = new Set(spec.bonusCodes ?? [])
    return makeClue(spec.id, spec.prompt, 'fact', spec.codes, (country) => {
      return baseRarityScore(country) + (bonusSet.has(country.code) ? 25 : 0)
    })
  })
}

function validateOverrides(): void {
  const {
    continentalNoBorders,
    excludedNonSovereignTerritories,
    islandStatesWithLandBorders,
    caspianLandlocked,
  } = CURATED_OVERRIDES.islandAndCoast

  for (const code of continentalNoBorders) {
    const country = requireCountry(code)
    if (country.island || country.borders.length > 0) {
      throw new Error(`Continental no-border override mismatch for ${code}`)
    }
  }

  for (const code of excludedNonSovereignTerritories) {
    if (COUNTRY_BY_CODE.has(code)) {
      throw new Error(`Excluded non-sovereign territory unexpectedly in COUNTRIES: ${code}`)
    }
  }

  for (const code of islandStatesWithLandBorders) {
    const country = requireCountry(code)
    if (country.island || country.borders.length === 0) {
      throw new Error(`Island-with-border override mismatch for ${code}`)
    }
  }

  for (const code of caspianLandlocked) {
    const country = requireCountry(code)
    if (!country.landlocked || country.coast) {
      throw new Error(`Caspian landlocked override mismatch for ${code}`)
    }
  }

  for (const code of Object.keys(CURATED_OVERRIDES.transcontinental)) {
    requireCountry(code)
  }
}

export function generateClues(): Clue[] {
  validateOverrides()

  const clues: Clue[] = [
    ...buildBorderClues(),
    ...buildLanguageClues(),
    ...buildRegionClues(),
    ...buildGeographyClues(),
    ...buildLetterCountClues(),
    ...buildFactClues(),
  ]

  const seenIds = new Set<string>()
  for (const clue of clues) {
    if (seenIds.has(clue.id)) {
      throw new Error(`Duplicate clue id generated: ${clue.id}`)
    }
    seenIds.add(clue.id)
  }

  return clues
}

export function serializeCluesModule(clues: readonly Clue[]): string {
  const lines: string[] = [
    '// Generated by scripts/generate-clues.ts. Do not edit manually.',
    "import type { Clue } from './clueTypes.ts'",
    '',
    'export const CLUES: readonly Clue[] = [',
  ]

  for (const clue of clues) {
    lines.push('  {')
    lines.push(`    id: ${JSON.stringify(clue.id)},`)
    lines.push(`    prompt: ${JSON.stringify(clue.prompt)},`)
    if (clue.kind !== undefined) {
      lines.push(`    kind: ${JSON.stringify(clue.kind)},`)
    }
    lines.push('    answers: [')
    for (const answer of clue.answers) {
      lines.push(`      { code: ${JSON.stringify(answer.code)}, tier: ${answer.tier} },`)
    }
    lines.push('    ],')
    lines.push('  },')
  }

  lines.push(']')
  lines.push('')
  return lines.join('\n')
}
