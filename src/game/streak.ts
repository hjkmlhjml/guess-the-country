import { ANSWER_TIERS } from '../data/clueTypes.ts'
import type { AnswerTier } from '../data/clueTypes.ts'
import { previousDayKey } from '../engine/daily.ts'
import { MAX_SCORE, ROUNDS_PER_DAY } from '../engine/scoring.ts'
import type { RoundOutcome, RoundResult } from '../engine/scoring.ts'

export const STREAK_STORAGE_KEY = 'guess-the-country:streak:v1'

const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const VALID_TIERS = new Set<number>(ANSWER_TIERS)
const VALID_OUTCOMES = new Set<string>(['correct', 'wrong', 'ambiguous', 'timeout'])

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

export interface DailyResultSummary {
  readonly dayKey: string
  readonly score: number
  readonly relaxedMode?: boolean
  readonly rounds?: readonly RoundResult[]
}

export interface StreakState {
  readonly lastCompletedDay: string | null
  readonly currentStreak: number
  readonly bestStreak: number
  readonly lastDailyResult: DailyResultSummary | null
}

export interface DailyCompletionDetails {
  readonly relaxedMode?: boolean
  readonly rounds?: readonly RoundResult[]
}

export const DEFAULT_STREAK_STATE: StreakState = {
  lastCompletedDay: null,
  currentStreak: 0,
  bestStreak: 0,
  lastDailyResult: null,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isValidDayKey(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false
  }
  const match = DAY_KEY_PATTERN.exec(value)
  if (!match) {
    return false
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) {
    return 0
  }
  return Math.min(MAX_SCORE, Math.max(0, Math.round(score)))
}

function parseStoredRound(raw: unknown): RoundResult | null {
  if (!isRecord(raw)) {
    return null
  }
  if (typeof raw.clueId !== 'string' || raw.clueId.length === 0) {
    return null
  }
  if (typeof raw.outcome !== 'string' || !VALID_OUTCOMES.has(raw.outcome)) {
    return null
  }
  if (typeof raw.input !== 'string') {
    return null
  }
  if (raw.matchedCode !== null && typeof raw.matchedCode !== 'string') {
    return null
  }
  if (
    raw.tier !== null &&
    (typeof raw.tier !== 'number' || !VALID_TIERS.has(raw.tier))
  ) {
    return null
  }
  if (
    typeof raw.points !== 'number' ||
    !Number.isInteger(raw.points) ||
    raw.points < 0 ||
    raw.points > 100
  ) {
    return null
  }
  if (typeof raw.timedOut !== 'boolean') {
    return null
  }

  return {
    clueId: raw.clueId,
    outcome: raw.outcome as RoundOutcome,
    input: raw.input,
    matchedCode: raw.matchedCode,
    tier: raw.tier as AnswerTier | null,
    points: raw.points,
    timedOut: raw.timedOut,
  }
}

function parseStoredDailyResult(raw: unknown): DailyResultSummary | null | 'invalid' {
  if (raw === null || raw === undefined) {
    return null
  }
  if (!isRecord(raw)) {
    return 'invalid'
  }
  if (!isValidDayKey(raw.dayKey)) {
    return 'invalid'
  }
  if (
    typeof raw.score !== 'number' ||
    !Number.isInteger(raw.score) ||
    raw.score < 0 ||
    raw.score > MAX_SCORE
  ) {
    return 'invalid'
  }

  let relaxedMode: boolean | undefined
  if (raw.relaxedMode !== undefined) {
    if (typeof raw.relaxedMode !== 'boolean') {
      return 'invalid'
    }
    relaxedMode = raw.relaxedMode
  }

  let rounds: RoundResult[] | undefined
  if (raw.rounds !== undefined) {
    if (!Array.isArray(raw.rounds) || raw.rounds.length > ROUNDS_PER_DAY) {
      return 'invalid'
    }
    const parsedRounds: RoundResult[] = []
    for (const entry of raw.rounds) {
      const parsed = parseStoredRound(entry)
      if (!parsed) {
        return 'invalid'
      }
      parsedRounds.push(parsed)
    }
    rounds = parsedRounds
  }

  return {
    dayKey: raw.dayKey,
    score: raw.score,
    ...(relaxedMode !== undefined ? { relaxedMode } : {}),
    ...(rounds !== undefined ? { rounds } : {}),
  }
}

export function parseStreakState(raw: unknown): StreakState | null {
  if (!isRecord(raw)) {
    return null
  }

  const lastCompletedDay = raw.lastCompletedDay
  if (lastCompletedDay !== null && !isValidDayKey(lastCompletedDay)) {
    return null
  }

  if (!isNonNegativeInt(raw.currentStreak) || !isNonNegativeInt(raw.bestStreak)) {
    return null
  }

  if (lastCompletedDay === null && raw.currentStreak !== 0) {
    return null
  }
  if (lastCompletedDay !== null && raw.currentStreak < 1) {
    return null
  }
  if (raw.bestStreak < raw.currentStreak) {
    return null
  }

  const lastDailyResult = parseStoredDailyResult(raw.lastDailyResult)
  if (lastDailyResult === 'invalid') {
    return null
  }

  return {
    lastCompletedDay,
    currentStreak: raw.currentStreak,
    bestStreak: raw.bestStreak,
    lastDailyResult,
  }
}

/**
 * Pure streak transition for completing the daily puzzle on `dayKey`.
 *
 * - First game or after a gap: starts streak at 1.
 * - Consecutive day (`previous.lastCompletedDay === previousDayKey(dayKey)`): increments streak by 1.
 * - Same day replay or older day key than `lastCompletedDay`: returns `previous` unchanged.
 * - `bestStreak` always keeps the maximum observed streak.
 */
export function computeStreakUpdate(
  previous: StreakState,
  dayKey: string,
): StreakState {
  // Validates dayKey format and calendar date via daily.ts.
  const yesterday = previousDayKey(dayKey)

  if (previous.lastCompletedDay === null) {
    const nextCurrent = 1
    return {
      ...previous,
      lastCompletedDay: dayKey,
      currentStreak: nextCurrent,
      bestStreak: Math.max(previous.bestStreak, nextCurrent),
    }
  }

  // Same-day replay or backfill/clock-skew older day: never change or lower streak.
  if (dayKey <= previous.lastCompletedDay) {
    return previous
  }

  const nextCurrent =
    previous.lastCompletedDay === yesterday ? previous.currentStreak + 1 : 1

  return {
    ...previous,
    lastCompletedDay: dayKey,
    currentStreak: nextCurrent,
    bestStreak: Math.max(previous.bestStreak, nextCurrent),
  }
}

/**
 * Returns the active streak count relative to `todayKey`.
 * If the player missed at least one full day before `todayKey`, the active streak is 0.
 */
export function effectiveCurrentStreak(
  state: StreakState,
  todayKey: string,
): number {
  if (state.lastCompletedDay === null || state.currentStreak === 0) {
    return 0
  }
  const yesterday = previousDayKey(todayKey)
  if (state.lastCompletedDay >= yesterday) {
    return state.currentStreak
  }
  return 0
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null
    }
    const storage = globalThis.localStorage
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      return null
    }
    return storage
  } catch {
    return null
  }
}

function resolveStorage(storage: StorageLike | null | undefined): StorageLike | null {
  if (storage === undefined) {
    return getDefaultStorage()
  }
  return storage
}

export function readStreak(storage?: StorageLike | null): StreakState {
  const target = resolveStorage(storage)
  if (!target) {
    return DEFAULT_STREAK_STATE
  }

  try {
    const raw = target.getItem(STREAK_STORAGE_KEY)
    if (raw === null) {
      return DEFAULT_STREAK_STATE
    }
    const parsed: unknown = JSON.parse(raw)
    return parseStreakState(parsed) ?? DEFAULT_STREAK_STATE
  } catch {
    return DEFAULT_STREAK_STATE
  }
}

export function recordDailyCompletion(
  storage: StorageLike | null | undefined,
  dayKey: string,
  score: number,
  details?: DailyCompletionDetails,
): StreakState {
  const target = resolveStorage(storage)
  const previous = readStreak(target)

  if (!isValidDayKey(dayKey)) {
    return previous
  }

  // Daily can only be scored once per day; older days do not overwrite state.
  if (previous.lastCompletedDay !== null && dayKey <= previous.lastCompletedDay) {
    return previous
  }

  const nextStreak = computeStreakUpdate(previous, dayKey)
  const normalizedScore = clampScore(score)
  const lastDailyResult: DailyResultSummary = {
    dayKey,
    score: normalizedScore,
    ...(details?.relaxedMode !== undefined ? { relaxedMode: details.relaxedMode } : {}),
    ...(details?.rounds ? { rounds: [...details.rounds] } : {}),
  }

  const nextState: StreakState = {
    ...nextStreak,
    lastDailyResult,
  }

  if (target) {
    try {
      target.setItem(STREAK_STORAGE_KEY, JSON.stringify(nextState))
    } catch {
      // Private mode or storage quota exceeded: keep working with in-memory state.
    }
  }

  return nextState
}

export function clearStreak(storage?: StorageLike | null): void {
  const target = resolveStorage(storage)
  if (!target || typeof target.removeItem !== 'function') {
    return
  }

  try {
    target.removeItem(STREAK_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}
