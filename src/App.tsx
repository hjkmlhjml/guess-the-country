import { useCallback, useEffect, useRef, useState } from 'react'
import EndScreen from './components/EndScreen.tsx'
import HomeScreen from './components/HomeScreen.tsx'
import type { HomeLoadError } from './components/HomeScreen.tsx'
import LoadingSkeleton from './components/LoadingSkeleton.tsx'
import RoundScreen from './components/RoundScreen.tsx'
import { dayKeyFor } from './engine/daily.ts'
import type { DailySchedule } from './engine/daily.ts'
import type { RoundResult } from './engine/scoring.ts'
import {
  createInitialPlayingState,
  reducePlayingState,
} from './game/gameState.ts'
import type { GameAction, PlayingState } from './game/gameState.ts'
import { loadDailyGame } from './game/loadDailyGame.ts'

type ScreenState =
  | { readonly kind: 'home'; readonly loadError: HomeLoadError | null }
  | { readonly kind: 'loading' }
  | { readonly kind: 'playing'; readonly state: PlayingState }
  | {
      readonly kind: 'finished'
      readonly schedule: DailySchedule
      readonly rounds: readonly RoundResult[]
      readonly relaxedMode: boolean
    }

const TIMER_TICK_MS = 100

export default function App() {
  const [relaxedMode, setRelaxedMode] = useState(false)
  const [screen, setScreen] = useState<ScreenState>({
    kind: 'home',
    loadError: null,
  })
  const [shouldFocusPlayButton, setShouldFocusPlayButton] = useState(false)
  const requestIdRef = useRef(0)

  const dispatchPlaying = useCallback((action: GameAction) => {
    setScreen((prev) => {
      if (prev.kind !== 'playing') {
        return prev
      }
      return {
        kind: 'playing',
        state: reducePlayingState(prev.state, action),
      }
    })
  }, [])

  const startTodayGame = useCallback(async () => {
    const currentRequestId = requestIdRef.current + 1
    requestIdRef.current = currentRequestId

    setScreen({ kind: 'loading' })

    const todayKey = dayKeyFor()
    const outcome = await loadDailyGame(todayKey)

    if (requestIdRef.current !== currentRequestId) {
      return
    }

    if (outcome.status === 'ready') {
      setScreen({
        kind: 'playing',
        state: createInitialPlayingState(outcome.schedule, relaxedMode),
      })
      return
    }

    setScreen({
      kind: 'home',
      loadError: {
        kind: outcome.status,
        dayKey: outcome.dayKey,
      },
    })
  }, [relaxedMode])

  const isTimerActive =
    screen.kind === 'playing' &&
    !screen.state.relaxedMode &&
    !screen.state.paused &&
    screen.state.phase !== 'resolved'

  useEffect(() => {
    if (!isTimerActive) {
      return
    }

    let lastTimestamp = performance.now()
    const intervalId = window.setInterval(() => {
      const now = performance.now()
      const deltaMs = now - lastTimestamp
      lastTimestamp = now
      dispatchPlaying({ type: 'TICK', deltaMs })
    }, TIMER_TICK_MS)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [isTimerActive, dispatchPlaying])

  // Keep page <title> aligned with the active view.
  useEffect(() => {
    if (screen.kind === 'home') {
      document.title = 'Guess the Country'
    } else if (screen.kind === 'loading') {
      document.title = 'Loading - Guess the Country'
    } else if (screen.kind === 'playing') {
      if (screen.state.paused) {
        document.title = 'Paused - Guess the Country'
      } else {
        document.title = `Clue ${screen.state.clueIndex + 1} of ${screen.state.schedule.clues.length} - Guess the Country`
      }
    } else {
      document.title = 'Daily summary - Guess the Country'
    }
  }, [screen])

  const handleFinishGame = useCallback(() => {
    setScreen((prev) => {
      if (prev.kind !== 'playing') {
        return prev
      }
      return {
        kind: 'finished',
        schedule: prev.state.schedule,
        rounds: prev.state.rounds,
        relaxedMode: prev.state.relaxedMode,
      }
    })
  }, [])

  const handlePlayAgain = useCallback(() => {
    requestIdRef.current += 1
    setShouldFocusPlayButton(true)
    setScreen({ kind: 'home', loadError: null })
  }, [])

  const handleDidFocusPlayButton = useCallback(() => {
    setShouldFocusPlayButton(false)
  }, [])

  return (
    <main className="page">
      <div className="content">
        {screen.kind === 'home' ? (
          <HomeScreen
            relaxedMode={relaxedMode}
            onToggleRelaxedMode={setRelaxedMode}
            onPlayToday={startTodayGame}
            loadError={screen.loadError}
            shouldFocusPlayButton={shouldFocusPlayButton}
            onDidFocusPlayButton={handleDidFocusPlayButton}
          />
        ) : null}

        {screen.kind === 'loading' ? <LoadingSkeleton /> : null}

        {screen.kind === 'playing' ? (
          <RoundScreen
            state={screen.state}
            onInputChange={(value) => dispatchPlaying({ type: 'SET_INPUT', value })}
            onSubmitAnswer={() => dispatchPlaying({ type: 'SUBMIT_ANSWER' })}
            onSkipClue={() => dispatchPlaying({ type: 'SKIP_CLUE' })}
            onPause={() => dispatchPlaying({ type: 'PAUSE' })}
            onResume={() => dispatchPlaying({ type: 'RESUME' })}
            onNextClue={() => dispatchPlaying({ type: 'NEXT_CLUE' })}
            onFinishGame={handleFinishGame}
          />
        ) : null}

        {screen.kind === 'finished' ? (
          <EndScreen
            schedule={screen.schedule}
            rounds={screen.rounds}
            relaxedMode={screen.relaxedMode}
            onPlayAgain={handlePlayAgain}
          />
        ) : null}
      </div>
    </main>
  )
}
