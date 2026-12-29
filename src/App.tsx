import { useCallback, useEffect, useRef, useState } from 'react'
import EndScreen from './components/EndScreen.tsx'
import HomeScreen from './components/HomeScreen.tsx'
import type { HomeLoadError } from './components/HomeScreen.tsx'
import LoadingSkeleton from './components/LoadingSkeleton.tsx'
import RoundScreen from './components/RoundScreen.tsx'
import { CLUES } from './data/clues.ts'
import type { Clue } from './data/clueTypes.ts'
import { dayKeyFor } from './engine/daily.ts'
import type { DailySchedule } from './engine/daily.ts'
import { summarizeGame } from './engine/scoring.ts'
import type { RoundResult } from './engine/scoring.ts'
import {
  createInitialPlayingState,
  reducePlayingState,
} from './game/gameState.ts'
import type { GameAction, PlayingState } from './game/gameState.ts'
import { loadDailyGame } from './game/loadDailyGame.ts'
import { buildPracticeSchedule } from './game/practice.ts'
import { readStreak, recordDailyCompletion } from './game/streak.ts'
import type { StreakState } from './game/streak.ts'

type GameMode = 'daily' | 'practice'

type ScreenState =
  | { readonly kind: 'home'; readonly loadError: HomeLoadError | null }
  | { readonly kind: 'loading' }
  | {
      readonly kind: 'playing'
      readonly mode: GameMode
      readonly state: PlayingState
    }
  | {
      readonly kind: 'finished'
      readonly mode: GameMode
      readonly dayKey: string
      readonly schedule: DailySchedule | null
      readonly rounds: readonly RoundResult[] | null
      readonly storedScore: number
      readonly relaxedMode: boolean
    }

const TIMER_TICK_MS = 100

const CLUE_BY_ID: ReadonlyMap<string, Clue> = new Map(
  CLUES.map((clue) => [clue.id, clue]),
)

function reconstructScheduleFromRounds(
  dayKey: string,
  rounds: readonly RoundResult[],
): DailySchedule | null {
  if (rounds.length === 0) {
    return null
  }
  const clues: Clue[] = []
  for (const round of rounds) {
    const clue = CLUE_BY_ID.get(round.clueId)
    if (!clue) {
      return null
    }
    clues.push(clue)
  }
  return { dayKey, clues }
}

export default function App() {
  const [relaxedMode, setRelaxedMode] = useState(false)
  const [streak, setStreak] = useState<StreakState>(() => readStreak())
  const [screen, setScreen] = useState<ScreenState>({
    kind: 'home',
    loadError: null,
  })
  const [shouldFocusPlayButton, setShouldFocusPlayButton] = useState(false)
  const requestIdRef = useRef(0)
  const practiceSessionRef = useRef(0)
  const lastDailyScheduleRef = useRef<DailySchedule | null>(null)

  const todayKey = dayKeyFor()
  const todayResult =
    streak.lastDailyResult?.dayKey === todayKey ? streak.lastDailyResult : null

  const dispatchPlaying = useCallback((action: GameAction) => {
    setScreen((prev) => {
      if (prev.kind !== 'playing') {
        return prev
      }
      return {
        kind: 'playing',
        mode: prev.mode,
        state: reducePlayingState(prev.state, action),
      }
    })
  }, [])

  const openStoredDailyResult = useCallback(
    async (dayKey: string, currentStreak: StreakState) => {
      const stored = currentStreak.lastDailyResult
      if (!stored || stored.dayKey !== dayKey) {
        return
      }

      const cachedSchedule =
        lastDailyScheduleRef.current?.dayKey === dayKey
          ? lastDailyScheduleRef.current
          : stored.rounds
            ? reconstructScheduleFromRounds(dayKey, stored.rounds)
            : null

      if (cachedSchedule) {
        setScreen({
          kind: 'finished',
          mode: 'daily',
          dayKey,
          schedule: cachedSchedule,
          rounds: stored.rounds ?? null,
          storedScore: stored.score,
          relaxedMode: stored.relaxedMode ?? false,
        })
        return
      }

      const currentRequestId = requestIdRef.current + 1
      requestIdRef.current = currentRequestId
      setScreen({ kind: 'loading' })

      const outcome = await loadDailyGame(dayKey)
      if (requestIdRef.current !== currentRequestId) {
        return
      }

      const loadedSchedule = outcome.status === 'ready' ? outcome.schedule : null
      if (loadedSchedule) {
        lastDailyScheduleRef.current = loadedSchedule
      }

      setScreen({
        kind: 'finished',
        mode: 'daily',
        dayKey,
        schedule: loadedSchedule,
        rounds: stored.rounds ?? null,
        storedScore: stored.score,
        relaxedMode: stored.relaxedMode ?? false,
      })
    },
    [],
  )

  const startTodayGame = useCallback(async () => {
    const activeTodayKey = dayKeyFor()

    // Daily can only be scored once per day; show the stored result instead of replaying.
    if (streak.lastDailyResult?.dayKey === activeTodayKey) {
      await openStoredDailyResult(activeTodayKey, streak)
      return
    }

    const persistedStreak = readStreak()
    if (persistedStreak.lastDailyResult?.dayKey === activeTodayKey) {
      setStreak(persistedStreak)
      await openStoredDailyResult(activeTodayKey, persistedStreak)
      return
    }

    const currentRequestId = requestIdRef.current + 1
    requestIdRef.current = currentRequestId

    setScreen({ kind: 'loading' })

    const outcome = await loadDailyGame(activeTodayKey)

    if (requestIdRef.current !== currentRequestId) {
      return
    }

    if (outcome.status === 'ready') {
      lastDailyScheduleRef.current = outcome.schedule
      setScreen({
        kind: 'playing',
        mode: 'daily',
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
  }, [openStoredDailyResult, relaxedMode, streak])

  const handleViewTodayResult = useCallback(() => {
    const activeTodayKey = dayKeyFor()
    void openStoredDailyResult(activeTodayKey, streak)
  }, [openStoredDailyResult, streak])

  const startPracticeGame = useCallback(() => {
    requestIdRef.current += 1
    practiceSessionRef.current += 1
    const seed = Date.now() + practiceSessionRef.current
    const schedule = buildPracticeSchedule(seed)
    setScreen({
      kind: 'playing',
      mode: 'practice',
      state: createInitialPlayingState(schedule, relaxedMode),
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

  // Keep page <title> aligned with the active view and mode.
  useEffect(() => {
    if (screen.kind === 'home') {
      document.title = 'Guess the Country'
    } else if (screen.kind === 'loading') {
      document.title = 'Loading - Guess the Country'
    } else if (screen.kind === 'playing') {
      const isPractice = screen.mode === 'practice'
      if (screen.state.paused) {
        document.title = isPractice
          ? 'Paused (Practice) - Guess the Country'
          : 'Paused - Guess the Country'
      } else {
        const prefix = isPractice ? 'Practice - ' : ''
        document.title = `${prefix}Clue ${screen.state.clueIndex + 1} of ${screen.state.schedule.clues.length} - Guess the Country`
      }
    } else {
      document.title =
        screen.mode === 'practice'
          ? 'Practice summary - Guess the Country'
          : 'Daily summary - Guess the Country'
    }
  }, [screen])

  const handleFinishGame = useCallback(() => {
    if (screen.kind !== 'playing') {
      return
    }

    const { mode, state } = screen
    const summary = summarizeGame(state.rounds)

    if (mode === 'daily') {
      lastDailyScheduleRef.current = state.schedule
      const nextStreak = recordDailyCompletion(
        undefined,
        state.schedule.dayKey,
        summary.totalPoints,
        {
          rounds: state.rounds,
          relaxedMode: state.relaxedMode,
        },
      )
      setStreak(nextStreak)
    }

    setScreen({
      kind: 'finished',
      mode,
      dayKey: state.schedule.dayKey,
      schedule: state.schedule,
      rounds: state.rounds,
      storedScore: summary.totalPoints,
      relaxedMode: state.relaxedMode,
    })
  }, [screen])

  const handleBackHome = useCallback(() => {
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
            todayKey={todayKey}
            streak={streak}
            todayResult={todayResult}
            relaxedMode={relaxedMode}
            onToggleRelaxedMode={setRelaxedMode}
            onPlayToday={startTodayGame}
            onViewTodayResult={handleViewTodayResult}
            onStartPractice={startPracticeGame}
            loadError={screen.loadError}
            shouldFocusPlayButton={shouldFocusPlayButton}
            onDidFocusPlayButton={handleDidFocusPlayButton}
          />
        ) : null}

        {screen.kind === 'loading' ? <LoadingSkeleton /> : null}

        {screen.kind === 'playing' ? (
          <RoundScreen
            mode={screen.mode}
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
            mode={screen.mode}
            dayKey={screen.dayKey}
            schedule={screen.schedule}
            rounds={screen.rounds}
            storedScore={screen.storedScore}
            relaxedMode={screen.relaxedMode}
            streak={screen.mode === 'daily' ? streak : null}
            onPlayPractice={startPracticeGame}
            onBackHome={handleBackHome}
          />
        ) : null}
      </div>
    </main>
  )
}
