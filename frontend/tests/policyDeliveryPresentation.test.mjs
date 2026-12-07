import test from 'node:test'
import assert from 'node:assert/strict'
import { policyDeliveryPresentation } from '../src/services/policyDeliveryPresentation.ts'

const fixture = enabled => ({
  delivery: { enabled, scope: 'server-configuration' },
  summary: { total: 4, cmsSelected: enabled ? 2 : 0 },
  items: [{ source: enabled ? 'CMS Published' : 'Static Content' }, { source: enabled ? 'CMS Unavailable' : 'Static Content' }],
})
test('matching static and CMS releases report selected sources without treating private drafts as public fallback', () => {
  const held = fixture(false), staticView = policyDeliveryPresentation(held, false)
  assert.equal(staticView.staticCount, 4); assert.equal(staticView.cmsSelected, 0); assert.equal(staticView.source(held.items[0]), 'Static Content')
  const cms = fixture(true), cmsView = policyDeliveryPresentation(cms, true)
  assert.equal(cmsView.staticCount, 0); assert.equal(cmsView.cmsSelected, 2); assert.equal(cmsView.unavailable, 2)
  assert.equal(cmsView.source(cms.items[0]), 'CMS Published'); assert.equal(cmsView.source(cms.items[1]), 'CMS Unavailable')
  assert.equal(cmsView.mismatch, false)
})
test('mixed deployments and an older backend contract cannot falsely claim a successful CMS cutover', () => {
  const staticClient = policyDeliveryPresentation(fixture(true), false)
  assert.equal(staticClient.mismatch, true); assert.equal(staticClient.staticCount, 4); assert.equal(staticClient.cmsSelected, 0)
  const heldServer = policyDeliveryPresentation(fixture(false), true)
  assert.equal(heldServer.mismatch, true); assert.equal(heldServer.staticCount, 0); assert.equal(heldServer.unavailable, 4)
  assert.equal(heldServer.source({ source: 'Static Content' }), 'CMS Unavailable')
  const old = policyDeliveryPresentation({ summary: { total: 4 }, items: [] }, true)
  assert.equal(old.serverKnown, false); assert.equal(old.unavailable, 4)
})
