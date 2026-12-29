import { summarizeGame } from '../engine/scoring.ts'
import type { RoundResult } from '../engine/scoring.ts'
import { PRACTICE_DAY_KEY } from './practice.ts'

export const DEFAULT_SHARE_URL = 'https://hjkmlhjml.github.io/guess-the-country/'
export const GLYPH_CORRECT = '\u25A0'
export const GLYPH_MISSED = '\u25A1'

export interface ShareStreakInfo {
  readonly currentStreak: number
  readonly bestStreak?: number
}

export interface BuildShareTextInput {
  readonly dayKey: string
  readonly rounds: readonly RoundResult[]
  readonly streak?: ShareStreakInfo | null
  readonly url?: string
  readonly isPractice?: boolean
}

export interface ClipboardLike {
  writeText(text: string): Promise<void>
}

export interface CopyDocumentLike {
  readonly body: {
    appendChild(node: unknown): unknown
    removeChild(node: unknown): unknown
  } | null
  readonly activeElement?: unknown
  createElement(tagName: string): {
    value: string
    style: Record<string, string>
    setAttribute(name: string, value: string): void
    focus(options?: { preventScroll?: boolean }): void
    select(): void
    setSelectionRange?(start: number, end: number): void
  }
  execCommand(commandId: string): boolean
}

export type CopyTextResult =
  | { readonly status: 'copied'; readonly method: 'clipboard' | 'execCommand' }
  | { readonly status: 'failed' }

export function formatDayCount(days: number): string {
  return days === 1 ? '1 day' : `${days} days`
}

export function formatResultGlyphs(rounds: readonly RoundResult[]): string {
  return rounds
    .map((round) => (round.outcome === 'correct' ? GLYPH_CORRECT : GLYPH_MISSED))
    .join('')
}

/**
 * Formats a compact, emoji-free plain-text summary suitable for sharing.
 * Practice sessions are labeled as practice and never include a streak line.
 */
export function buildShareText(input: BuildShareTextInput): string {
  const isPractice = input.isPractice ?? input.dayKey === PRACTICE_DAY_KEY
  const summary = summarizeGame(input.rounds)
  const glyphs = formatResultGlyphs(input.rounds)
  const url = input.url ?? DEFAULT_SHARE_URL

  const header = isPractice
    ? 'Guess the Country - Practice'
    : `Guess the Country - ${input.dayKey}`

  const lines: string[] = [
    header,
    `Score: ${summary.totalPoints}/${summary.maxScore}`,
    glyphs,
    `Legend: ${GLYPH_CORRECT} correct, ${GLYPH_MISSED} missed`,
  ]

  if (!isPractice && input.streak && input.streak.currentStreak > 0) {
    const currentLabel = formatDayCount(input.streak.currentStreak)
    const hasBest =
      typeof input.streak.bestStreak === 'number' &&
      Number.isInteger(input.streak.bestStreak) &&
      input.streak.bestStreak > 0
    lines.push(
      hasBest
        ? `Streak: ${currentLabel} (best ${input.streak.bestStreak})`
        : `Streak: ${currentLabel}`,
    )
  }

  if (url.trim().length > 0) {
    lines.push(url.trim())
  }

  return lines.join('\n')
}

function getDefaultClipboard(): ClipboardLike | null {
  try {
    const nav = globalThis.navigator
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      return nav.clipboard
    }
    return null
  } catch {
    return null
  }
}

function getDefaultDocument(): CopyDocumentLike | null {
  try {
    if (typeof globalThis.document === 'undefined') {
      return null
    }
    return globalThis.document as unknown as CopyDocumentLike
  } catch {
    return null
  }
}

/**
 * Copies `text` to the clipboard using the async Clipboard API when available,
 * falling back to a hidden off-screen textarea and `document.execCommand('copy')`.
 * Never throws.
 */
export async function copyText(
  text: string,
  clipboard?: ClipboardLike | null,
  doc?: CopyDocumentLike | null,
): Promise<CopyTextResult> {
  const targetClipboard = clipboard === undefined ? getDefaultClipboard() : clipboard

  if (targetClipboard && typeof targetClipboard.writeText === 'function') {
    try {
      await targetClipboard.writeText(text)
      return { status: 'copied', method: 'clipboard' }
    } catch {
      // Fall through to execCommand fallback.
    }
  }

  const targetDocument = doc === undefined ? getDefaultDocument() : doc
  if (
    !targetDocument ||
    !targetDocument.body ||
    typeof targetDocument.createElement !== 'function' ||
    typeof targetDocument.execCommand !== 'function'
  ) {
    return { status: 'failed' }
  }

  try {
    const previousActive = targetDocument.activeElement as
      | { focus?: () => void }
      | null
      | undefined
    const textarea = targetDocument.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.setAttribute('aria-hidden', 'true')
    textarea.setAttribute('tabindex', '-1')
    textarea.style.position = 'fixed'
    textarea.style.top = '0'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'

    targetDocument.body.appendChild(textarea)
    try {
      textarea.focus({ preventScroll: true })
      textarea.select()
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(0, text.length)
      }
      const copied = targetDocument.execCommand('copy')
      return copied
        ? { status: 'copied', method: 'execCommand' }
        : { status: 'failed' }
    } finally {
      try {
        targetDocument.body.removeChild(textarea)
      } catch {
        // Ignore cleanup failure.
      }
      if (previousActive && typeof previousActive.focus === 'function') {
        try {
          previousActive.focus()
        } catch {
          // Ignore focus restore failure.
        }
      }
    }
  } catch {
    return { status: 'failed' }
  }
}
