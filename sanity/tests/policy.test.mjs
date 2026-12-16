import test from 'node:test'
import assert from 'node:assert/strict'
import config from '../sanity.config.ts'
import policy from '../schemas/policyPage.ts'
import { policyActions, policyNewDocumentOptions } from '../policyWorkflow.ts'
import { schemaTypes } from '../schemas/index.ts'
import { policyPages, policyRelease } from '../../shared/policyPages.js'

test('authorized fixed policy editing is registered in the isolated CMS delivery release and generic/destructive actions stay unavailable', () => {
  assert.equal(policyRelease.studioEditingEnabled, true)
  assert.equal(policyRelease.publicDeliveryEnabled, true)
  assert.deepEqual(schemaTypes.map(type => type.name), ['author', 'blogCategory', 'blogPost', 'policyPage'])
  const actions = ['publish','unpublish','delete','duplicate'].map(action => Object.assign(() => null, { action }))
  assert.deepEqual(policyActions(actions, { schemaType: 'policyPage', documentId: policyPages[0].id }), [actions[0]])
  assert.deepEqual(policyActions(actions, { schemaType: 'policyPage', documentId: 'unexpected-policy' }), [])
  assert.deepEqual(policyActions(actions, { schemaType: 'blogPost' }), actions)
  assert.deepEqual(policyNewDocumentOptions([{ templateId: 'blogPost' }, { templateId: 'policyPage' }, { templateId: 'policy-privacy-policy' }]), [{ templateId: 'blogPost' }])
  assert.equal(policy.fields.find(field => field.name === 'route').readOnly, true)
  assert.equal(policy.fields.find(field => field.name === 'effectiveDate').initialValue, undefined)
  assert.equal(policy.fields.some(field => ['slug','status','seoTitle'].includes(field.name)), false)
  assert.equal(config.projectId, '6n1y88j4'); assert.equal(config.dataset, 'production')
})
