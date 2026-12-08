// Retirement checks keep the existing test selector intact; no database SQL is run.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import { RESOURCE_PERMISSIONS } from '../config/roles.js'
import { startIsolatedApi } from './support/isolatedApi.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

test('retired newsletter public/Admin endpoints return 404 in the real isolated application', async t => {
  const owner = { id: 'fixture-owner', name: 'Fixture Owner', email: 'owner@example.invalid', role: 'Owner/Admin', status: 'Active' }
  const api = await startIsolatedApi({ users: [owner] }); t.after(() => api.stop())
  const before = await api.readFixtureDb()
  const bearer = jwt.sign({ sub: owner.id }, 'x'.repeat(32))
  for (const prefix of ['/api/v1/public/newsletter', '/api/v1/admin/newsletter', '/api/public/newsletter', '/api/admin/resources/newsletter', '/api/admin/resources/newsletterSubscribers']) {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
      const response = await fetch(`${api.baseUrl}${prefix}`, { method,
        headers: { Authorization: `Bearer ${bearer}`, Origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ email: 'retired-route@example.invalid' }) }),
      })
      assert.equal(response.status, 404, `${method} ${prefix}`)
    }
  }
  for (const prefix of ['/api/v1/admin/newsletter/export', '/api/v1/admin/newsletter/00000000-0000-4000-8000-000000000001', '/api/admin/resources/newsletterSubscribers/export']) {
    assert.equal((await fetch(`${api.baseUrl}${prefix}`, { headers: { Authorization: `Bearer ${bearer}` } })).status, 404)
  }
  const dashboard = await fetch(`${api.baseUrl}/api/admin/dashboard`, { headers: { Authorization: `Bearer ${bearer}` } })
  assert.equal(dashboard.status, 200)
  assert.equal('newsletterSubscribers' in (await dashboard.json()).cards, false)
  assert.equal((await fetch(`${api.baseUrl}/api/v1/admin/contact-messages`)).status, 401)
  assert.equal((await fetch(`${api.baseUrl}/api/v1/admin/products`)).status, 401)
  assert.equal((await fetch(`${api.baseUrl}/api/v1/auth/session`)).status, 200)
  assert.deepEqual(await api.readFixtureDb(), before, 'retired routes never change business records')
})

test('newsletter implementation and resource permissions are absent; shared routes remain registered', () => {
  const source = readFileSync(path.join(root, 'server/index.js'), 'utf8')
  assert.doesNotMatch(source, /newsletter/i)
  for (const route of ['contact-messages', 'products', 'customer', 'auth', 'reviews', 'fragrance-finder']) assert(source.includes(`/api/v1/${['customer', 'auth'].includes(route) ? route : `admin/${route}`}`))
  for (const file of ['routes/newsletterV1.js', 'services/newsletterV1Service.js', 'schemas/newsletterV1.js']) assert.equal(existsSync(path.join(root, 'server', file)), false)
  assert.equal(RESOURCE_PERMISSIONS.newsletterSubscribers, undefined)
})

test('existing newsletter schema is private and has case-insensitive uniqueness', () => {
  const sql = readFileSync(path.join(root, 'supabase/migrations/002_launch_schema_foundation.sql'), 'utf8')
  assert.match(sql, /newsletter_email_lower_uidx[\s\S]*?lower\(email\)/)
  assert.match(sql, /create policy rf_newsletter_admin[\s\S]*?newsletter\.manage/)
  assert.match(sql, /revoke insert, update, delete on[\s\S]*?public\.newsletter_subscribers[\s\S]*?from anon, authenticated/)
  assert.doesNotMatch(sql, /grant select on public\.newsletter_subscribers to anon/)
})
