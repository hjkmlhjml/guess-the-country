import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Clue } from '../src/data/clueTypes.ts'
import { CLUES } from '../src/data/clues.ts'
import {
  DAILY_EPOCH,
  addDaysToDayKey,
  dailyClueIdsFor,
} from '../src/engine/daily.ts'
import type { DailyIndex, DailySchedule } from '../src/engine/daily.ts'

export const BAKED_START_DAY_KEY = DAILY_EPOCH
export const BAKED_DAY_COUNT = 120

function serializeClue(clue: Clue): Clue {
  const answers = clue.answers.map(({ code, tier }) => ({ code, tier }))
  return clue.kind === undefined
    ? { id: clue.id, prompt: clue.prompt, answers }
    : { id: clue.id, prompt: clue.prompt, kind: clue.kind, answers }
}

export function buildBakedDailies(
  startDayKey: string = BAKED_START_DAY_KEY,
  dayCount: number = BAKED_DAY_COUNT,
  clues: readonly Clue[] = CLUES,
): { readonly index: DailyIndex; readonly schedules: readonly DailySchedule[] } {
  const clueById = new Map<string, Clue>(clues.map((clue) => [clue.id, clue]))
  const allClueIds = clues.map((clue) => clue.id)
  const days: string[] = []
  const schedules: DailySchedule[] = []

  for (let offset = 0; offset < dayCount; offset += 1) {
    const dayKey = addDaysToDayKey(startDayKey, offset)
    const ids = dailyClueIdsFor(dayKey, allClueIds, DAILY_EPOCH)
    const dailyClues = ids.map((id) => {
      const found = clueById.get(id)
      if (!found) {
        throw new Error(`Missing clue ${id} while generating daily ${dayKey}`)
      }
      return serializeClue(found)
    })

    days.push(dayKey)
    schedules.push({ dayKey, clues: dailyClues })
  }

  return {
    index: { epoch: DAILY_EPOCH, days },
    schedules,
  }
}

export function writeBakedDailies(outputDir: string): {
  readonly dayCount: number
  readonly firstDay: string
  readonly lastDay: string
} {
  const { index, schedules } = buildBakedDailies()

  mkdirSync(outputDir, { recursive: true })

  const expectedFiles = new Set<string>(['index.json'])
  for (const schedule of schedules) {
    const filename = `${schedule.dayKey}.json`
    expectedFiles.add(filename)
    writeFileSync(
      resolve(outputDir, filename),
      `${JSON.stringify(schedule, null, 2)}\n`,
      'utf8',
    )
  }

  writeFileSync(
    resolve(outputDir, 'index.json'),
    `${JSON.stringify(index, null, 2)}\n`,
    'utf8',
  )

  for (const entry of readdirSync(outputDir)) {
    if (entry.endsWith('.json') && !expectedFiles.has(entry)) {
      unlinkSync(resolve(outputDir, entry))
    }
  }

  return {
    dayCount: index.days.length,
    firstDay: index.days[0],
    lastDay: index.days[index.days.length - 1],
  }
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMainModule) {
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const outputDir = resolve(currentDir, '../public/dailies')
  const result = writeBakedDailies(outputDir)
  console.log(
    `Generated ${result.dayCount} daily schedules (${result.firstDay} through ${result.lastDay}) to public/dailies/`,
  )
}
