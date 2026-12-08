// Explicit read-only diagnostic. No delivery flags, mutations, SDK errors or tokens are printed.
import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { createSanityEditorialReadService, SanityEditorialReadError } from '../services/sanityEditorialSource.js'

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true })
try {
  const result = await createSanityEditorialReadService().inspect()
  console.log(JSON.stringify({ projectId: '6n1y88j4', dataset: 'production', apiVersion: '2025-01-01', ...result }, null, 2))
} catch (error) {
  const safe = error instanceof SanityEditorialReadError ? error : new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
  console.error(JSON.stringify({ authenticatedReadSucceeded: false, code: safe.code, message: safe.message }))
  process.exitCode = 1
}
