import { useEffect, useRef } from 'react'
import { MAX_SCORE } from '../engine/scoring.ts'
import { formatDayCount } from '../game/share.ts'
import { effectiveCurrentStreak } from '../game/streak.ts'
import type { DailyResultSummary, StreakState } from '../game/streak.ts'

export interface HomeLoadError {
  readonly kind: 'unavailable' | 'error'
  readonly dayKey: string
}

export interface HomeScreenProps {
  readonly todayKey: string
  readonly streak: StreakState
  readonly todayResult: DailyResultSummary | null
  readonly relaxedMode: boolean
  readonly onToggleRelaxedMode: (checked: boolean) => void
  readonly onPlayToday: () => void
  readonly onViewTodayResult: () => void
  readonly onStartPractice: () => void
  readonly loadError: HomeLoadError | null
  readonly shouldFocusPlayButton: boolean
  readonly onDidFocusPlayButton: () => void
}

export default function HomeScreen({
  todayKey,
  streak,
  todayResult,
  relaxedMode,
  onToggleRelaxedMode,
  onPlayToday,
  onViewTodayResult,
  onStartPractice,
  loadError,
  shouldFocusPlayButton,
  onDidFocusPlayButton,
}: HomeScreenProps) {
  const primaryButtonRef = useRef<HTMLButtonElement>(null)
  const retryButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (loadError) {
      retryButtonRef.current?.focus()
    }
  }, [loadError])

  useEffect(() => {
    if (shouldFocusPlayButton && !loadError) {
      primaryButtonRef.current?.focus()
      onDidFocusPlayButton()
    }
  }, [shouldFocusPlayButton, loadError, onDidFocusPlayButton])

  const hasStreakHistory = streak.bestStreak > 0
  const currentStreak = effectiveCurrentStreak(streak, todayKey)

  return (
    <section className="home-screen" aria-labelledby="home-title">
      <h1 id="home-title" className="title">
        Guess the Country
      </h1>
      <p className="lead">
        Name a country that fits each clue. Rarer answers earn more points across
        seven daily clues.
      </p>

      {hasStreakHistory ? (
        <p className="streak-summary">
          Streak: {formatDayCount(currentStreak)}, best {streak.bestStreak}
        </p>
      ) : null}

      {todayResult ? (
        <div
          className="status-panel status-panel--muted home-daily-complete"
          role="region"
          aria-labelledby="today-complete-heading"
        >
          <h2 id="today-complete-heading" className="status-panel-heading">
            Today&apos;s daily is complete
          </h2>
          <p className="status-panel-body">
            You scored {todayResult.score} / {MAX_SCORE} points on{' '}
            {todayResult.dayKey}. Daily puzzles can be scored once per day.
          </p>
        </div>
      ) : null}

      <div className="home-controls">
        <label htmlFor="relaxed-mode-toggle" className="checkbox-field">
          <input
            id="relaxed-mode-toggle"
            type="checkbox"
            className="checkbox-input"
            checked={relaxedMode}
            onChange={(event) => onToggleRelaxedMode(event.target.checked)}
            aria-describedby="relaxed-mode-hint"
          />
          <span className="checkbox-text">
            <span className="checkbox-label">Relaxed mode</span>
            <span id="relaxed-mode-hint" className="checkbox-hint">
              Turn off the 3-second preview delay and 25-second answer timer.
            </span>
          </span>
        </label>

        <div className="action-group action-group--row">
          {todayResult ? (
            <button
              ref={primaryButtonRef}
              type="button"
              className="primary-button"
              onClick={onViewTodayResult}
            >
              View today&apos;s result
            </button>
          ) : (
            <button
              ref={primaryButtonRef}
              type="button"
              className="primary-button"
              onClick={onPlayToday}
            >
              Play today
            </button>
          )}
          <button
            type="button"
            className="secondary-button"
            onClick={onStartPractice}
          >
            Practice
          </button>
        </div>
      </div>

      {loadError ? (
        <div
          className={
            loadError.kind === 'unavailable'
              ? 'status-panel status-panel--muted'
              : 'status-panel status-panel--error'
          }
          role="alert"
        >
          <h2 className="status-panel-heading">
            {loadError.kind === 'unavailable'
              ? 'No daily puzzle scheduled for today'
              : 'Could not load today\u2019s puzzle'}
          </h2>
          <p className="status-panel-body">
            {loadError.kind === 'unavailable'
              ? `There is no puzzle file available for ${loadError.dayKey} yet. Check back tomorrow, try practice mode, or retry if today\u2019s schedule was just published.`
              : 'Check your connection and try again, or play practice mode.'}
          </p>
          <button
            ref={retryButtonRef}
            type="button"
            className="secondary-button"
            onClick={onPlayToday}
          >
            Retry
          </button>
        </div>
      ) : null}
    </section>
  )
}
