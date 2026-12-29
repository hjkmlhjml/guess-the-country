import { useEffect, useRef, useState } from 'react'
import type { DailySchedule } from '../engine/daily.ts'
import { MAX_SCORE, summarizeGame } from '../engine/scoring.ts'
import type { RoundResult } from '../engine/scoring.ts'
import {
  formatAcceptedAnswers,
  formatRoundOutcomeLabel,
} from '../game/gameState.ts'
import {
  buildShareText,
  copyText,
  formatDayCount,
} from '../game/share.ts'
import type { StreakState } from '../game/streak.ts'

export interface EndScreenProps {
  readonly mode: 'daily' | 'practice'
  readonly dayKey: string
  readonly schedule: DailySchedule | null
  readonly rounds: readonly RoundResult[] | null
  readonly storedScore: number
  readonly relaxedMode: boolean
  readonly streak: StreakState | null
  readonly onPlayPractice: () => void
  readonly onBackHome: () => void
}

type CopyStatus = 'idle' | 'copied' | 'failed'

interface CopyFeedbackState {
  readonly forText: string
  readonly status: 'copied' | 'failed'
}

export default function EndScreen({
  mode,
  dayKey,
  schedule,
  rounds,
  storedScore,
  relaxedMode,
  streak,
  onPlayPractice,
  onBackHome,
}: EndScreenProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedbackState | null>(null)

  const isPractice = mode === 'practice'
  const summary = rounds ? summarizeGame(rounds) : null
  const displayPoints = summary ? summary.totalPoints : storedScore
  const displayMaxScore = summary ? summary.maxScore : MAX_SCORE

  const shareText = rounds
    ? buildShareText({
        dayKey,
        rounds,
        streak:
          !isPractice && streak
            ? {
                currentStreak: streak.currentStreak,
                bestStreak: streak.bestStreak,
              }
            : null,
        isPractice,
      })
    : null

  const copyStatus: CopyStatus =
    shareText !== null && copyFeedback?.forText === shareText
      ? copyFeedback.status
      : 'idle'

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const handleCopyResult = async () => {
    if (!shareText) {
      return
    }
    const result = await copyText(shareText)
    setCopyFeedback({ forText: shareText, status: result.status })
  }

  const showDailyStreak =
    !isPractice &&
    streak !== null &&
    (streak.currentStreak > 0 || streak.bestStreak > 0)

  const copyStatusMessage =
    copyStatus === 'copied'
      ? 'Result copied to clipboard.'
      : copyStatus === 'failed'
        ? 'Could not copy automatically. Select the text above to copy it.'
        : ''

  return (
    <section className="end-screen" aria-labelledby="summary-heading">
      <h1
        id="summary-heading"
        ref={headingRef}
        tabIndex={-1}
        className="title"
      >
        {isPractice ? 'Practice summary' : 'Daily summary'}
      </h1>

      <div className="score-summary" id="final-score-summary" role="status">
        <p className="score-total">
          {displayPoints} / {displayMaxScore} points
        </p>
        {summary ? (
          <p className="score-meta">
            {isPractice
              ? `${summary.correctCount} of ${summary.roundsPerDay} clues answered in practice${relaxedMode ? ' (relaxed mode)' : ''}. Practice does not affect your daily streak.`
              : `${summary.correctCount} of ${summary.roundsPerDay} clues answered on ${dayKey}${relaxedMode ? ' in relaxed mode.' : '.'}`}
          </p>
        ) : (
          <p className="score-meta">
            Daily puzzle completed on {dayKey}
            {relaxedMode ? ' in relaxed mode.' : '.'}
          </p>
        )}
        {showDailyStreak ? (
          <p className="score-streak">
            Streak: {formatDayCount(streak.currentStreak)}, best{' '}
            {streak.bestStreak}
          </p>
        ) : null}
      </div>

      {summary ? (
        <ol className="summary-list">
          {summary.rounds.map((round, index) => {
            const clue = schedule?.clues[index]
            const outcomeLabel = formatRoundOutcomeLabel(round)
            const acceptedLabel = clue ? formatAcceptedAnswers(clue, 3) : ''
            const outcomeModifier =
              round.outcome === 'correct'
                ? 'summary-outcome--correct'
                : 'summary-outcome--missed'

            return (
              <li key={`${round.clueId}-${index}`} className="summary-item">
                <div className="summary-item-main">
                  <p className="summary-prompt">
                    Clue {index + 1}: {clue ? clue.prompt : 'Unknown clue'}
                  </p>
                  <p className={`summary-outcome ${outcomeModifier}`}>
                    {outcomeLabel}
                  </p>
                  {acceptedLabel ? (
                    <p className="summary-answers">{acceptedLabel}</p>
                  ) : null}
                </div>
                <span className="summary-points">
                  {round.points} {round.points === 1 ? 'pt' : 'pts'}
                </span>
              </li>
            )
          })}
        </ol>
      ) : null}

      {shareText ? (
        <section className="share-section" aria-labelledby="share-heading">
          <h2 id="share-heading" className="section-heading">
            Share result
          </h2>
          <pre className="share-preview" aria-label="Shareable result text">
            {shareText}
          </pre>
          <div className="share-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleCopyResult}
            >
              Copy result
            </button>
            <p
              className={
                copyStatus === 'failed'
                  ? 'copy-status copy-status--error'
                  : 'copy-status'
              }
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {copyStatusMessage}
            </p>
          </div>
        </section>
      ) : null}

      <div className="action-group action-group--row">
        <button
          type="button"
          className="primary-button"
          aria-describedby="final-score-summary"
          onClick={onPlayPractice}
        >
          {isPractice ? 'Play again' : 'Play practice'}
        </button>
        <button
          type="button"
          className="secondary-button"
          onClick={onBackHome}
        >
          Back to home
        </button>
      </div>
    </section>
  )
}
