import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createPromotionRefreshController, karachiInput, storedInstant, visiblePromotions, scheduleBoundary } from '../src/services/promotionSchedule.ts'

const at = '2026-12-01T10:00:00.000Z'
const banner = extra => ({ id: 'fixture', title: 'Fixture hero', subtitle: '', image: '', ctaText: '', ctaLink: '', enabled: true, position: 'Homepage hero', startDate: '', endDate: '', ...extra })
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
function clock() {
  let value = 0
  const tasks = new Map()
  let id = 0
  return { now: () => value, set: next => { value = next }, tasks,
    timer: (action, delay) => { const token = ++id; tasks.set(token, { action, delay }); return token },
    cancel: token => tasks.delete(token) }
}

test('Karachi date/time entry maps to correct instants and retains untouched timestamp precision', () => {
  for (const value of ['2026-11-01T00:00:00.000Z', '2027-01-31T23:59:59.123456+05:00']) assert.equal(storedInstant(karachiInput(value), value), value)
  assert.equal(storedInstant('2026-11-01T00:00', null), '2026-10-31T19:00:00.000Z')
  assert.equal(storedInstant('2027-01-31T23:59:59.123', null), '2027-01-31T18:59:59.123Z')
  assert.equal(storedInstant('', '2026-11-01T00:00:00Z'), null)
  assert.equal(karachiInput(null), '')
})

test('public visibility preserves inclusive instants and sub-millisecond start/end boundaries', () => {
  const now = Date.parse(at)
  assert.equal(visiblePromotions([banner({ startDate: at, endDate: at })], now).length, 1)
  assert.equal(visiblePromotions([banner({ endDate: at })], now + 1).length, 0)
  assert.equal(visiblePromotions([banner({ startDate: '2026-12-01T10:00:00.000001Z' })], now).length, 0)
  assert.equal(scheduleBoundary('2026-12-01T10:00:00.000001Z'), now + 1)
  assert.equal(visiblePromotions([banner({ enabled: false })], now).length, 0)
})

test('expired campaigns disappear before a delayed refresh completes, including wake from suspension', async () => {
  const c = clock(), seen = [], pending = deferred()
  let calls = 0
  const controller = createPromotionRefreshController({ ...c, accept: rows => seen.push(rows), load: () => ++calls === 1 ? Promise.resolve({ items: [banner({ endDate: '2026-12-01T10:00:00.100Z' })], asOf: at, refreshAt: '2026-12-01T10:00:00.101Z' }) : pending.promise })
  await controller.refresh(); assert.equal(seen.at(-1).length, 1)
  c.set(5000)
  const refreshing = controller.refresh()
  assert.deepEqual(seen.at(-1), [], 'expired content removed synchronously before network resolution')
  pending.reject(new Error('fixture unavailable')); await refreshing
  assert.deepEqual(seen.at(-1), [])
  controller.dispose(); assert.equal(c.tasks.size, 0)
})

test('empty and unavailable public reads keep fallback content and schedule bounded refreshes', async () => {
  const c = clock(), seen = []
  let unavailable = false
  const controller = createPromotionRefreshController({ ...c, accept: rows => seen.push(rows), load: async () => {
    if (unavailable) throw new Error('fixture offline')
    return { items: [], asOf: at, refreshAt: '2026-12-01T10:00:05.000Z' }
  } })
  await controller.refresh(); assert.deepEqual(seen.at(-1), []); assert.equal([...c.tasks.values()][0].delay, 5000)
  unavailable = true; await controller.refresh(); assert.deepEqual(seen.at(-1), []); assert.equal(c.tasks.size, 1)
  controller.dispose()
})

test('scheduled campaign transitions refresh at the server deadline without caching future content', async () => {
  const c = clock(), seen = []
  let calls = 0
  const controller = createPromotionRefreshController({ ...c, accept: rows => seen.push(rows), load: async () => ++calls === 1
    ? { items: [], asOf: at, refreshAt: '2026-12-01T10:00:01.000Z' }
    : { items: [banner({ startDate: '2026-12-01T10:00:01.000Z' })], asOf: '2026-12-01T10:00:01.000Z', refreshAt: '2026-12-01T10:00:31.000Z' } })
  await controller.refresh(); assert.deepEqual(seen.at(-1), [])
  assert.equal([...c.tasks.values()][0].delay, 1000)
  c.set(1000); await controller.refresh(); assert.equal(seen.at(-1)[0].id, 'fixture')
  controller.dispose()
})

test('actual storefront retains bundled hero artwork without substituting a shipping announcement', async t => {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, envDir: false, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
  t.after(() => server.close())
  const { StorefrontProvider } = await server.ssrLoadModule('/src/storefront/StorefrontProvider.tsx')
  const { HeroSection } = await server.ssrLoadModule('/src/components/home/HeroSection.tsx'), { AnnouncementBar } = await server.ssrLoadModule('/src/components/layout/AnnouncementBar.tsx')
  const markup = renderToString(React.createElement(MemoryRouter, null, React.createElement(StorefrontProvider, null, React.createElement(HeroSection), React.createElement(AnnouncementBar))))
  assert.match(markup, /royal-fusion-hero-poster\.webp/)
  assert.match(markup, /crimson-crystal-transparent\.webp/)
  assert.match(markup, /Lasting/); assert.match(markup, /Shop Collection/)
  assert.doesNotMatch(markup, /Free nationwide shipping|aria-label="Announcement"|7,000/)
  assert.doesNotMatch(markup, /Fixture hero/)
})
