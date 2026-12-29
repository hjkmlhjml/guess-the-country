import { describe, expect, it } from 'vitest'
import type { RoundResult } from '../engine/scoring.ts'
import {
  DEFAULT_SHARE_URL,
  GLYPH_CORRECT,
  GLYPH_MISSED,
  buildShareText,
  copyText,
  formatResultGlyphs,
} from './share.ts'
import type { ClipboardLike, CopyDocumentLike } from './share.ts'

const EMOJI_PATTERN = /\p{Extended_Pictographic}|\p{Emoji_Presentation}/u

const SAMPLE_ROUNDS: readonly RoundResult[] = [
  {
    clueId: 'c1',
    outcome: 'correct',
    input: 'France',
    matchedCode: 'FRA',
    tier: 100,
    points: 100,
    timedOut: false,
  },
  {
    clueId: 'c2',
    outcome: 'timeout',
    input: '',
    matchedCode: null,
    tier: null,
    points: 0,
    timedOut: true,
  },
  {
    clueId: 'c3',
    outcome: 'correct',
    input: 'Suriname',
    matchedCode: 'SUR',
    tier: 85,
    points: 85,
    timedOut: false,
  },
  {
    clueId: 'c4',
    outcome: 'correct',
    input: 'Guyana',
    matchedCode: 'GUY',
    tier: 60,
    points: 60,
    timedOut: false,
  },
  {
    clueId: 'c5',
    outcome: 'wrong',
    input: '',
    matchedCode: null,
    tier: null,
    points: 0,
    timedOut: false,
  },
  {
    clueId: 'c6',
    outcome: 'correct',
    input: 'Brazil',
    matchedCode: 'BRA',
    tier: 10,
    points: 10,
    timedOut: false,
  },
  {
    clueId: 'c7',
    outcome: 'correct',
    input: 'Cyprus',
    matchedCode: 'CYP',
    tier: 100,
    points: 100,
    timedOut: false,
  },
]

describe('buildShareText', () => {
  it('formats daily results with header, score, 7 glyphs, legend, streak, URL, and no emojis or em dashes', () => {
    const text = buildShareText({
      dayKey: '2026-12-29',
      rounds: SAMPLE_ROUNDS,
      streak: { currentStreak: 4, bestStreak: 9 },
      url: DEFAULT_SHARE_URL,
    })

    const lines = text.split('\n')
    expect(lines).toEqual([
      'Guess the Country - 2026-12-29',
      'Score: 355/700',
      `${GLYPH_CORRECT}${GLYPH_MISSED}${GLYPH_CORRECT}${GLYPH_CORRECT}${GLYPH_MISSED}${GLYPH_CORRECT}${GLYPH_CORRECT}`,
      `Legend: ${GLYPH_CORRECT} correct, ${GLYPH_MISSED} missed`,
      'Streak: 4 days (best 9)',
      DEFAULT_SHARE_URL,
    ])

    expect(lines[2]).toHaveLength(7)
    expect(formatResultGlyphs(SAMPLE_ROUNDS)).toHaveLength(7)
    expect(text).not.toMatch(EMOJI_PATTERN)
    expect(text).not.toContain('\u2014')
  })

  it('uses singular day wording and omits best when not provided', () => {
    const text = buildShareText({
      dayKey: '2026-12-29',
      rounds: SAMPLE_ROUNDS,
      streak: { currentStreak: 1 },
    })

    expect(text).toContain('Streak: 1 day\n')
    expect(text).not.toContain('(best')
  })

  it('labels practice sessions as practice and omits the streak line', () => {
    const text = buildShareText({
      dayKey: 'practice',
      rounds: SAMPLE_ROUNDS,
      streak: { currentStreak: 5, bestStreak: 12 },
    })

    const lines = text.split('\n')
    expect(lines[0]).toBe('Guess the Country - Practice')
    expect(lines[1]).toBe('Score: 355/700')
    expect(lines[2]).toHaveLength(7)
    expect(text).not.toContain('Streak:')
    expect(text).not.toMatch(EMOJI_PATTERN)
    expect(text).not.toContain('\u2014')
  })
})

describe('copyText', () => {
  it('uses clipboard.writeText when available and succeeds', async () => {
    let copiedValue = ''
    const clipboard: ClipboardLike = {
      async writeText(text: string) {
        copiedValue = text
      },
    }

    const result = await copyText('sample share text', clipboard, null)
    expect(result).toEqual({ status: 'copied', method: 'clipboard' })
    expect(copiedValue).toBe('sample share text')
  })

  it('falls back to hidden textarea + execCommand when clipboard.writeText rejects', async () => {
    const failingClipboard: ClipboardLike = {
      async writeText() {
        throw new Error('Clipboard blocked')
      },
    }

    let appendedNode: unknown = null
    let removedNode: unknown = null
    let selected = false
    let restoredFocus = false
    let commandRun = ''

    const fakeDoc: CopyDocumentLike = {
      body: {
        appendChild(node: unknown) {
          appendedNode = node
          return node
        },
        removeChild(node: unknown) {
          removedNode = node
          return node
        },
      },
      activeElement: {
        focus() {
          restoredFocus = true
        },
      },
      createElement() {
        return {
          value: '',
          style: {},
          setAttribute() {},
          focus() {},
          select() {
            selected = true
          },
          setSelectionRange() {},
        }
      },
      execCommand(commandId: string) {
        commandRun = commandId
        return true
      },
    }

    const result = await copyText('fallback text', failingClipboard, fakeDoc)
    expect(result).toEqual({ status: 'copied', method: 'execCommand' })
    expect(commandRun).toBe('copy')
    expect(selected).toBe(true)
    expect(appendedNode).not.toBeNull()
    expect(removedNode).toBe(appendedNode)
    expect(restoredFocus).toBe(true)
  })

  it('returns failed and never throws when both clipboard and fallback fail', async () => {
    const failingClipboard: ClipboardLike = {
      async writeText() {
        throw new Error('NotAllowedError')
      },
    }

    const failingDoc: CopyDocumentLike = {
      body: {
        appendChild(node: unknown) {
          return node
        },
        removeChild(node: unknown) {
          return node
        },
      },
      createElement() {
        return {
          value: '',
          style: {},
          setAttribute() {},
          focus() {},
          select() {},
        }
      },
      execCommand() {
        return false
      },
    }

    expect(await copyText('text', failingClipboard, failingDoc)).toEqual({
      status: 'failed',
    })
    expect(await copyText('text', null, null)).toEqual({
      status: 'failed',
    })
  })
})
