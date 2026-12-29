import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateClues, serializeCluesModule } from './clue-generator.ts'

const currentDir = dirname(fileURLToPath(import.meta.url))
const outputPath = resolve(currentDir, '../src/data/clues.ts')

const clues = generateClues()
const source = serializeCluesModule(clues)

writeFileSync(outputPath, source, 'utf8')
console.log(`Generated ${clues.length} clues to src/data/clues.ts`)
