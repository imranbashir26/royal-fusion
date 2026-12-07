import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'
import { createAdminBlogsV1Router } from '../routes/adminBlogsV1.js'
import { SanityEditorialReadError } from '../services/sanityEditorialSource.js'

test('editorial endpoint preserves Admin authentication, permission checks, no-store and sanitized errors; no writes exist', async t => {
  const config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', AUTH_CSRF_SECRET: 'blog-fixture-secret-at-least-32-characters' })
  const names = getAuthCookieNames(config), calls = [], events = []
  let failure
  const runtime = { config,
    adminAuthorization: { async resolve(id) { return { userId: id, permissions: id === 'owner' ? ['*'] : id === 'editor' ? ['blogs.manage'] : ['dashboard.read'] } } },
    sessionService: { async restore(cookies) { return { identity: { id: cookies.sessionHandle }, record: { sessionClass: cookies.sessionHandle === 'customer' ? 'customer' : 'administrator' } } } },
  }
  const app = express()
  app.use(requestContext, cookieParser())
  app.use('/blogs', createAdminBlogsV1Router(runtime, { environment: {}, logger: { warn: event => events.push(event) }, sourceFactory: () => ({
    async list(filters) { calls.push(filters); if (failure) throw failure; return { items: [], summary: { total: 0, published: 0, drafts: 0, unpublishedChanges: 0 } } },
  }) }))
  app.use(authErrorHandler(config))
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  async function request(actor, query = '', method = 'GET') {
    const headers = {}
    if (actor) {
      const jwt = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`
      headers.Cookie = `${names.access}=${jwt}; ${names.refresh}=fixture; ${names.session}=${actor}; ${names.csrf}=${getSessionCsrfToken(actor, config)}`
    }
    const response = await fetch(`http://127.0.0.1:${server.address().port}/blogs${query}`, { headers, method })
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }
  }
  assert.notEqual((await request(null)).status, 200)
  assert.equal((await request('customer')).status, 403)
  assert.equal((await request('dashboard')).status, 403)
  assert.equal(calls.length, 0)
  assert.equal((await request('owner')).status, 200)
  const editorial = await request('editor', '?status=changes&search=perfume&sort=title_asc&pageSize=10')
  assert.equal(editorial.status, 200)
  assert.equal(editorial.cache, 'private, no-store')
  assert.equal(calls.at(-1).status, 'changes')
  const count = calls.length
  for (const query of ['?perspective=raw', '?token=PRIVATE_FIXTURE_TOKEN', '?pageSize=1000', '?status=published&status=draft']) {
    assert.equal((await request('owner', query)).status, 400)
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await request('owner', '', method)).status, 405)
  assert.equal(calls.length, count)
  for (const error of [new Error('PRIVATE_FIXTURE_TOKEN request headers'), new SanityEditorialReadError('SANITY_TOKEN_MISSING'), new SanityEditorialReadError('SANITY_READ_FORBIDDEN')]) {
    failure = error
    const result = await request('owner')
    assert.equal(result.status, 503)
    assert.equal(JSON.stringify(result).includes('PRIVATE_FIXTURE_TOKEN'), false)
    assert.equal(JSON.stringify(events).includes('PRIVATE_FIXTURE_TOKEN'), false)
  }
})
