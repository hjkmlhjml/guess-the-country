import { useEffect, useRef } from 'react'
import type { DailySchedule } from '../engine/daily.ts'
import { summarizeGame } from '../engine/scoring.ts'
import type { RoundResult } from '../engine/scoring.ts'
import { formatRoundOutcomeLabel } from '../game/gameState.ts'

export interface EndScreenProps {
  readonly schedule: DailySchedule
  readonly rounds: readonly RoundResult[]
  readonly relaxedMode: boolean
  readonly onPlayAgain: () => void
}

export default function EndScreen({
  schedule,
  rounds,
  relaxedMode,
  onPlayAgain,
}: EndScreenProps) {
  const playAgainButtonRef = useRef<HTMLButtonElement>(null)
  const summary = summarizeGame(rounds)

  useEffect(() => {
    playAgainButtonRef.current?.focus()
  }, [])

  return (
    <section className="end-screen" aria-labelledby="summary-heading">
      <h1 id="summary-heading" className="title">
        Daily summary
      </h1>

      <div className="score-summary" id="final-score-summary" role="status">
        <p className="score-total">
          {summary.totalPoints} / {summary.maxScore} points
        </p>
        <p className="score-meta">
          {summary.correctCount} of {summary.roundsPerDay} clues answered
          {relaxedMode ? ' in relaxed mode.' : '.'}
        </p>
      </div>

      <ol className="summary-list">
        {summary.rounds.map((round, index) => {
          const clue = schedule.clues[index]
          const outcomeLabel = formatRoundOutcomeLabel(round)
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
              </div>
              <span className="summary-points">
                {round.points} {round.points === 1 ? 'pt' : 'pts'}
              </span>
            </li>
          )
        })}
      </ol>

      <div className="action-group">
        <button
          ref={playAgainButtonRef}
          type="button"
          className="primary-button"
          aria-describedby="final-score-summary"
          onClick={onPlayAgain}
        >
          Play again
        </button>
      </div>
    </section>
  )
}
