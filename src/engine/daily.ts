import { ANSWER_TIERS } from '../data/clueTypes.ts'
import type { AnswerTier, Clue, ClueAnswer, ClueKind } from '../data/clueTypes.ts'
import { CLUES } from '../data/clues.ts'
import { ROUNDS_PER_DAY } from './scoring.ts'

export const DAILY_TIME_ZONE = 'America/New_York'
export const DAILY_EPOCH = '2026-12-29'

const MS_PER_DAY = 86_400_000
const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const SEED_VERSION = 'guess-the-country:daily:v1'

const VALID_TIERS = new Set<number>(ANSWER_TIERS)
const VALID_KINDS = new Set<string>([
  'border',
  'language',
  'region',
  'geography',
  'letter-count',
  'fact',
])

const NEW_YORK_DAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: DAILY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export interface DailySchedule {
  readonly dayKey: string
  readonly clues: readonly Clue[]
}

export interface DailyIndex {
  readonly epoch: string
  readonly days: readonly string[]
}

export interface LoadDailyOptions {
  readonly baseUrl?: string
  readonly fetchFn?: typeof fetch
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function parseDayKeyToUtcMs(key: string): number {
  const match = DAY_KEY_PATTERN.exec(key)
  if (!match) {
    throw new RangeError(`Invalid day key format (expected YYYY-MM-DD): ${key}`)
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utcMs = Date.UTC(year, month - 1, day)
  const check = new Date(utcMs)

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid calendar date in day key: ${key}`)
  }

  return utcMs
}

function formatUtcMsToDayKey(utcMs: number): string {
  const date = new Date(utcMs)
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function dayKeyFor(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid Date passed to dayKeyFor')
  }

  const parts = NEW_YORK_DAY_FORMATTER.formatToParts(date)
  let year = ''
  let month = ''
  let day = ''

  for (const part of parts) {
    if (part.type === 'year') year = part.value
    else if (part.type === 'month') month = part.value
    else if (part.type === 'day') day = part.value
  }

  if (!year || !month || !day) {
    throw new Error('Failed to format date parts for America/New_York')
  }

  return `${year}-${month}-${day}`
}

export function addDaysToDayKey(key: string, deltaDays: number): string {
  if (!Number.isInteger(deltaDays)) {
    throw new RangeError(`deltaDays must be an integer, received: ${deltaDays}`)
  }
  const utcMs = parseDayKeyToUtcMs(key)
  return formatUtcMsToDayKey(utcMs + deltaDays * MS_PER_DAY)
}

export function previousDayKey(key: string): string {
  return addDaysToDayKey(key, -1)
}

export function nextDayKey(key: string): string {
  return addDaysToDayKey(key, 1)
}

/**
 * Returns the last `count` day keys ending on `endDayKey`, ordered newest first
 * (e.g. `[endDayKey, previousDayKey(endDayKey), ...]`).
 */
export function recentDayKeys(
  count: number,
  endDayKey: string = dayKeyFor(new Date()),
): string[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`count must be a non-negative integer, received: ${count}`)
  }

  const keys: string[] = []
  let current = endDayKey
  // Validate endDayKey even when count is 0.
  parseDayKeyToUtcMs(current)

  for (let i = 0; i < count; i += 1) {
    keys.push(current)
    current = previousDayKey(current)
  }

  return keys
}

export function dayIndexFor(key: string, epoch: string = DAILY_EPOCH): number {
  const dayMs = parseDayKeyToUtcMs(key)
  const epochMs = parseDayKeyToUtcMs(epoch)
  return Math.round((dayMs - epochMs) / MS_PER_DAY)
}

function hashSeed(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}

function seededPermutation(sortedIds: readonly string[], seedInput: string): string[] {
  const items = [...sortedIds]
  const nextUint32 = createPrng(hashSeed(seedInput))

  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = nextUint32() % (i + 1)
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }

  return items
}

/**
 * Resolves any overlap between the boundary window of an adjacent cycle and the
 * leading or trailing window of `permutation` via deterministic swaps. Because
 * `guard <= Math.floor(N / 2)`, a non-forbidden swap target is always guaranteed.
 */
function enforceBoundarySeparation(
  permutation: string[],
  forbidden: ReadonlySet<string>,
  side: 'start' | 'end',
  guard: number,
): void {
  if (guard <= 0 || forbidden.size === 0) {
    return
  }

  const n = permutation.length
  if (side === 'start') {
    let swapCursor = guard
    for (let i = 0; i < guard; i += 1) {
      if (forbidden.has(permutation[i])) {
        while (swapCursor < n && forbidden.has(permutation[swapCursor])) {
          swapCursor += 1
        }
        if (swapCursor >= n) {
          throw new Error('Unable to enforce boundary separation at cycle start')
        }
        const tmp = permutation[i]
        permutation[i] = permutation[swapCursor]
        permutation[swapCursor] = tmp
        swapCursor += 1
      }
    }
  } else {
    let swapCursor = n - guard - 1
    for (let i = n - guard; i < n; i += 1) {
      if (forbidden.has(permutation[i])) {
        while (swapCursor >= 0 && forbidden.has(permutation[swapCursor])) {
          swapCursor -= 1
        }
        if (swapCursor < 0) {
          throw new Error('Unable to enforce boundary separation at cycle end')
        }
        const tmp = permutation[i]
        permutation[i] = permutation[swapCursor]
        permutation[swapCursor] = tmp
        swapCursor -= 1
      }
    }
  }
}

function cyclePermutation(
  sortedIds: readonly string[],
  cycle: number,
  epoch: string,
  roundsPerDay: number,
): string[] {
  const n = sortedIds.length
  const guard = Math.min(2 * roundsPerDay - 1, Math.floor(n / 2))

  const rawFor = (c: number): string[] =>
    seededPermutation(sortedIds, `${SEED_VERSION}:epoch:${epoch}:cycle:${c}`)

  let current = rawFor(0)
  if (cycle === 0) {
    return current
  }

  if (cycle > 0) {
    for (let c = 1; c <= cycle; c += 1) {
      const forbidden = new Set(current.slice(n - guard))
      const next = rawFor(c)
      enforceBoundarySeparation(next, forbidden, 'start', guard)
      current = next
    }
    return current
  }

  for (let c = -1; c >= cycle; c -= 1) {
    const forbidden = new Set(current.slice(0, guard))
    const prev = rawFor(c)
    enforceBoundarySeparation(prev, forbidden, 'end', guard)
    current = prev
  }
  return current
}

/**
 * Selects `ROUNDS_PER_DAY` (7) deterministic clue IDs for the given day key.
 *
 * Scheme:
 * - Clue IDs are sorted lexicographically by UTF-16 code units before shuffling,
 *   making selection independent of input array order and host locale.
 * - Each cycle of length `bankLength` (99 clues) is a seeded Fisher-Yates
 *   permutation (FNV-1a 32-bit seed + Mulberry32 PRNG) anchored at `DAILY_EPOCH`
 *   (`2026-12-29` = day index 0).
 * - Across adjacent cycle boundaries, the first `W = min(2*K - 1, floor(N / 2))`
 *   slots of cycle `c` are kept disjoint from the last `W` slots of cycle `c - 1`,
 *   guaranteeing:
 *   1. No clue repeats within any full cycle (`floor(N / 7) = 14` consecutive days).
 *   2. Every day (including cycle-straddling days) has 7 strictly unique clues.
 *   3. No two consecutive days share a clue, even across cycle boundaries.
 */
export function dailyClueIdsFor(
  dayKey: string,
  clueIds?: readonly string[],
  epoch: string = DAILY_EPOCH,
): string[] {
  const sourceIds = clueIds ?? CLUES.map((clue) => clue.id)
  const uniqueIds = [...new Set(sourceIds)].sort(compareStrings)

  if (uniqueIds.length < ROUNDS_PER_DAY) {
    throw new RangeError(
      `Clue bank requires at least ${ROUNDS_PER_DAY} unique clues, received ${uniqueIds.length}`,
    )
  }

  const bankLength = uniqueIds.length
  const dayIndex = dayIndexFor(dayKey, epoch)
  const startSlot = dayIndex * ROUNDS_PER_DAY
  const startCycle = Math.floor(startSlot / bankLength)
  const startOffset = startSlot - startCycle * bankLength

  const firstCyclePerm = cyclePermutation(uniqueIds, startCycle, epoch, ROUNDS_PER_DAY)
  const remainingInCycle = bankLength - startOffset

  if (remainingInCycle >= ROUNDS_PER_DAY) {
    return firstCyclePerm.slice(startOffset, startOffset + ROUNDS_PER_DAY)
  }

  const nextCyclePerm = cyclePermutation(uniqueIds, startCycle + 1, epoch, ROUNDS_PER_DAY)
  const fromFirst = firstCyclePerm.slice(startOffset)
  const fromNext = nextCyclePerm.slice(0, ROUNDS_PER_DAY - fromFirst.length)
  return [...fromFirst, ...fromNext]
}

function defaultBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } }
  return meta.env?.BASE_URL ?? '/'
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
}

export function dailyFileUrl(dayKey: string, baseUrl: string = defaultBaseUrl()): string {
  parseDayKeyToUtcMs(dayKey)
  return `${normalizeBaseUrl(baseUrl)}dailies/${dayKey}.json`
}

export function dailyIndexUrl(baseUrl: string = defaultBaseUrl()): string {
  return `${normalizeBaseUrl(baseUrl)}dailies/index.json`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseClueAnswer(raw: unknown, clueId: string): ClueAnswer {
  if (!isRecord(raw)) {
    throw new Error(`Invalid answer entry in clue ${clueId}`)
  }
  if (typeof raw.code !== 'string' || !/^[A-Z]{3}$/.test(raw.code)) {
    throw new Error(`Invalid country code in clue ${clueId}`)
  }
  if (typeof raw.tier !== 'number' || !VALID_TIERS.has(raw.tier)) {
    throw new Error(`Invalid tier in clue ${clueId} for ${raw.code}`)
  }
  return {
    code: raw.code,
    tier: raw.tier as AnswerTier,
  }
}

function parseClue(raw: unknown): Clue {
  if (!isRecord(raw)) {
    throw new Error('Invalid clue entry in daily schedule')
  }
  if (typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    throw new Error('Daily clue is missing a valid id')
  }
  if (typeof raw.prompt !== 'string' || raw.prompt.trim().length === 0) {
    throw new Error(`Daily clue ${raw.id} is missing a valid prompt`)
  }

  let kind: ClueKind | undefined
  if (raw.kind !== undefined) {
    if (typeof raw.kind !== 'string' || !VALID_KINDS.has(raw.kind)) {
      throw new Error(`Daily clue ${raw.id} has invalid kind: ${String(raw.kind)}`)
    }
    kind = raw.kind as ClueKind
  }

  if (!Array.isArray(raw.answers) || raw.answers.length === 0) {
    throw new Error(`Daily clue ${raw.id} is missing answers`)
  }

  const answers = raw.answers.map((entry) => parseClueAnswer(entry, raw.id as string))
  return kind === undefined
    ? { id: raw.id, prompt: raw.prompt, answers }
    : { id: raw.id, prompt: raw.prompt, kind, answers }
}

export function parseDailySchedule(raw: unknown): DailySchedule {
  if (!isRecord(raw)) {
    throw new Error('Daily schedule payload must be a JSON object')
  }
  if (typeof raw.dayKey !== 'string') {
    throw new Error('Daily schedule payload is missing dayKey')
  }
  parseDayKeyToUtcMs(raw.dayKey)

  if (!Array.isArray(raw.clues) || raw.clues.length !== ROUNDS_PER_DAY) {
    throw new Error(
      `Daily schedule for ${raw.dayKey} must contain exactly ${ROUNDS_PER_DAY} clues`,
    )
  }

  const clues = raw.clues.map(parseClue)
  return { dayKey: raw.dayKey, clues }
}

export function parseDailyIndex(raw: unknown): DailyIndex {
  if (!isRecord(raw)) {
    throw new Error('Daily index payload must be a JSON object')
  }
  if (typeof raw.epoch !== 'string') {
    throw new Error('Daily index payload is missing epoch')
  }
  parseDayKeyToUtcMs(raw.epoch)

  if (!Array.isArray(raw.days) || raw.days.some((item) => typeof item !== 'string')) {
    throw new Error('Daily index payload is missing a valid days array')
  }

  const days = raw.days as string[]
  for (const day of days) {
    parseDayKeyToUtcMs(day)
  }

  return { epoch: raw.epoch, days }
}

export async function loadDaily(
  dayKey: string,
  options: LoadDailyOptions = {},
): Promise<DailySchedule> {
  const url = dailyFileUrl(dayKey, options.baseUrl)
  const fetchFn = options.fetchFn ?? fetch
  const response = await fetchFn(url)

  if (!response.ok) {
    throw new Error(`Failed to load daily schedule for ${dayKey} (HTTP ${response.status})`)
  }

  const json: unknown = await response.json()
  const schedule = parseDailySchedule(json)
  if (schedule.dayKey !== dayKey) {
    throw new Error(
      `Daily schedule dayKey mismatch: requested ${dayKey}, received ${schedule.dayKey}`,
    )
  }

  return schedule
}

export async function loadDailyIndex(
  options: LoadDailyOptions = {},
): Promise<DailyIndex> {
  const url = dailyIndexUrl(options.baseUrl)
  const fetchFn = options.fetchFn ?? fetch
  const response = await fetchFn(url)

  if (!response.ok) {
    throw new Error(`Failed to load daily index (HTTP ${response.status})`)
  }

  const json: unknown = await response.json()
  return parseDailyIndex(json)
}
