import { useEffect, useRef } from 'react'
import type { FormEvent } from 'react'
import { COUNTRIES } from '../data/countries.ts'
import {
  ANSWER_DURATION_MS,
  LOW_TIME_THRESHOLD_SECONDS,
  PREVIEW_DURATION_MS,
  canPause,
  currentClueOf,
  formatSecondsUnit,
  isFinishedPlaying,
  remainingSecondsFromMs,
  timerProgressFraction,
} from '../game/gameState.ts'
import type { PlayingState } from '../game/gameState.ts'

const COUNTRY_DATALIST_ID = 'country-name-options'

export interface RoundScreenProps {
  readonly mode?: 'daily' | 'practice'
  readonly state: PlayingState
  readonly onInputChange: (value: string) => void
  readonly onSubmitAnswer: () => void
  readonly onSkipClue: () => void
  readonly onPause: () => void
  readonly onResume: () => void
  readonly onNextClue: () => void
  readonly onFinishGame: () => void
}

export default function RoundScreen({
  mode = 'daily',
  state,
  onInputChange,
  onSubmitAnswer,
  onSkipClue,
  onPause,
  onResume,
  onNextClue,
  onFinishGame,
}: RoundScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const nextButtonRef = useRef<HTMLButtonElement>(null)
  const resumeButtonRef = useRef<HTMLButtonElement>(null)
  const pauseButtonRef = useRef<HTMLButtonElement>(null)
  const wasPausedRef = useRef(false)

  const clue = currentClueOf(state)
  const clueNumber = state.clueIndex + 1
  const totalClues = state.schedule.clues.length
  const isLastClue = isFinishedPlaying(state)
  const isAnswering = state.phase === 'answering'
  const isPreview = state.phase === 'preview'
  const isResolved = state.phase === 'resolved'

  // Move focus to the input when a clue unlocks or resumes into answering.
  useEffect(() => {
    if (isAnswering && !state.paused) {
      inputRef.current?.focus()
    }
  }, [isAnswering, state.paused, state.clueIndex])

  // Move focus to Resume when paused, and back to Pause if resuming into preview.
  useEffect(() => {
    if (state.paused) {
      resumeButtonRef.current?.focus()
    } else if (wasPausedRef.current && isPreview) {
      pauseButtonRef.current?.focus()
    }
    wasPausedRef.current = state.paused
  }, [state.paused, isPreview])

  // Move focus to Next clue / See results once a round is resolved.
  useEffect(() => {
    if (isResolved) {
      nextButtonRef.current?.focus()
    }
  }, [isResolved, state.clueIndex])

  // Keep focus on the input after a non-ending invalid/ambiguous attempt.
  const feedbackId = state.feedback?.id ?? 0
  useEffect(() => {
    if (feedbackId > 0 && isAnswering && !state.paused) {
      inputRef.current?.focus()
    }
  }, [feedbackId, isAnswering, state.paused])

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    onSubmitAnswer()
  }

  const remainingMs = state.remainingMs ?? 0
  const remainingSec = remainingSecondsFromMs(remainingMs)
  const previewFraction = timerProgressFraction(remainingMs, PREVIEW_DURATION_MS)
  const answerFraction = timerProgressFraction(remainingMs, ANSWER_DURATION_MS)
  const isLowTime =
    !state.relaxedMode &&
    isAnswering &&
    !state.paused &&
    remainingSec <= LOW_TIME_THRESHOLD_SECONDS &&
    remainingSec > 0

  const isErrorFeedback =
    state.feedback !== null &&
    (state.feedback.kind === 'empty' ||
      state.feedback.kind === 'wrong' ||
      state.feedback.kind === 'ambiguous')

  const describedByIds = [
    isPreview ? 'answer-preview-hint' : null,
    state.feedback ? 'answer-feedback' : null,
  ]
    .filter((id): id is string => id !== null)
    .join(' ')

  const timerLabel = state.paused
    ? 'Timer paused'
    : isPreview
      ? 'Preview countdown'
      : isResolved
        ? state.lastResult?.timedOut
          ? 'Time expired'
          : 'Timer stopped'
        : isLowTime
          ? 'Low time remaining'
          : 'Time remaining'

  const timerValueText = isPreview
    ? `${formatSecondsUnit(remainingSec)} until input unlocks`
    : `${formatSecondsUnit(remainingSec)} remaining`

  const timerMaxSeconds = isPreview
    ? PREVIEW_DURATION_MS / 1000
    : ANSWER_DURATION_MS / 1000

  const barFraction = isPreview ? previewFraction : answerFraction

  return (
    <section className="round-screen" aria-labelledby="round-heading">
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {state.announcement}
      </div>

      <header className="round-header">
        <h1 id="round-heading" className="round-heading">
          {mode === 'practice'
            ? `Practice - Clue ${clueNumber} of ${totalClues}`
            : `Clue ${clueNumber} of ${totalClues}`}
        </h1>
        {canPause(state) && !state.paused ? (
          <button
            ref={pauseButtonRef}
            type="button"
            className="secondary-button"
            onClick={onPause}
          >
            Pause
          </button>
        ) : state.relaxedMode ? (
          <span className="mode-indicator">Relaxed mode</span>
        ) : null}
      </header>

      {!state.relaxedMode ? (
        <div className="timer-block">
          <div className="timer-meta">
            <span
              className={
                isLowTime ? 'timer-label timer-label--low' : 'timer-label'
              }
            >
              {timerLabel}
            </span>
            <span
              className={
                isLowTime ? 'timer-seconds timer-seconds--low' : 'timer-seconds'
              }
            >
              {remainingSec}s
            </span>
          </div>
          <div
            className="timer-track"
            role="progressbar"
            aria-label={isPreview ? 'Preview countdown' : 'Answer countdown'}
            aria-valuemin={0}
            aria-valuemax={timerMaxSeconds}
            aria-valuenow={remainingSec}
            aria-valuetext={timerValueText}
          >
            <div
              className={
                isPreview
                  ? 'timer-fill timer-fill--preview'
                  : isLowTime
                    ? 'timer-fill timer-fill--low'
                    : 'timer-fill'
              }
              style={{ transform: `scaleX(${barFraction})` }}
            />
          </div>
        </div>
      ) : null}

      {state.paused ? (
        <div className="paused-panel">
          <h2 className="paused-heading">Game paused</h2>
          <p className="paused-copy">
            The timer is frozen and the clue is hidden until you resume.
          </p>
          <button
            ref={resumeButtonRef}
            type="button"
            className="primary-button"
            onClick={onResume}
          >
            Resume
          </button>
        </div>
      ) : (
        <>
          <p className="clue-prompt">{clue.prompt}</p>

          <form className="answer-form" onSubmit={handleSubmit} noValidate>
            <label htmlFor="country-answer-input" className="field-label">
              Country name
            </label>

            {isPreview ? (
              <p id="answer-preview-hint" className="field-hint">
                Read the clue. Input unlocks in {formatSecondsUnit(remainingSec)}.
              </p>
            ) : null}

            <div className="answer-row">
              <input
                ref={inputRef}
                id="country-answer-input"
                type="text"
                className="text-input"
                list={COUNTRY_DATALIST_ID}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={state.input}
                onChange={(event) => onInputChange(event.target.value)}
                disabled={!isAnswering}
                aria-describedby={describedByIds || undefined}
                aria-invalid={isErrorFeedback ? true : undefined}
              />
              <button
                type="submit"
                className="primary-button"
                disabled={!isAnswering}
              >
                Submit
              </button>
            </div>

            <datalist id={COUNTRY_DATALIST_ID}>
              {COUNTRIES.map((country) => (
                <option key={country.code} value={country.name} />
              ))}
            </datalist>

            <div
              id="answer-feedback"
              aria-live={isErrorFeedback ? 'assertive' : 'polite'}
              aria-atomic="true"
            >
              {state.feedback ? (
                <p
                  key={state.feedback.id}
                  className={`feedback-message feedback-message--${state.feedback.kind}`}
                >
                  {state.feedback.message}
                </p>
              ) : null}
            </div>
          </form>

          {state.relaxedMode && isAnswering ? (
            <div className="round-secondary-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={onSkipClue}
              >
                Skip clue
              </button>
            </div>
          ) : null}

          {isResolved ? (
            <div className="round-next-action">
              <button
                ref={nextButtonRef}
                type="button"
                className="primary-button"
                onClick={isLastClue ? onFinishGame : onNextClue}
              >
                {isLastClue ? 'See results' : 'Next clue'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
