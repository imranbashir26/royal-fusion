import { fileURLToPath } from 'node:url'
import { supervise } from './container-supervisor.mjs'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const supervisor = supervise()
process.once('SIGTERM', () => supervisor.stop())
process.once('SIGINT', () => supervisor.stop())
