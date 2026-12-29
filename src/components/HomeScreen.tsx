import { useEffect, useRef } from 'react'

export interface HomeLoadError {
  readonly kind: 'unavailable' | 'error'
  readonly dayKey: string
}

export interface HomeScreenProps {
  readonly relaxedMode: boolean
  readonly onToggleRelaxedMode: (checked: boolean) => void
  readonly onPlayToday: () => void
  readonly loadError: HomeLoadError | null
  readonly shouldFocusPlayButton: boolean
  readonly onDidFocusPlayButton: () => void
}

export default function HomeScreen({
  relaxedMode,
  onToggleRelaxedMode,
  onPlayToday,
  loadError,
  shouldFocusPlayButton,
  onDidFocusPlayButton,
}: HomeScreenProps) {
  const playButtonRef = useRef<HTMLButtonElement>(null)
  const retryButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (loadError) {
      retryButtonRef.current?.focus()
    }
  }, [loadError])

  useEffect(() => {
    if (shouldFocusPlayButton && !loadError) {
      playButtonRef.current?.focus()
      onDidFocusPlayButton()
    }
  }, [shouldFocusPlayButton, loadError, onDidFocusPlayButton])

  return (
    <section className="home-screen" aria-labelledby="home-title">
      <h1 id="home-title" className="title">
        Guess the Country
      </h1>
      <p className="lead">
        Name a country that fits each clue. Rarer answers earn more points across
        seven daily clues.
      </p>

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

        <div className="action-group">
          <button
            ref={playButtonRef}
            type="button"
            className="primary-button"
            onClick={onPlayToday}
          >
            Play today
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
              ? `There is no puzzle file available for ${loadError.dayKey} yet. Check back tomorrow, or retry if today\u2019s schedule was just published.`
              : 'Check your connection and try again.'}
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
