import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { parse, evaluate } from 'groq-js'
import { policyPages, policyRelease } from '../../../shared/policyPages.js'
import { metadataCanonicalOrigin } from '../../../shared/metadataPolicy.js'
import { createPolicyPublicService, createPolicyEditorialService } from '../../../backend/server/services/policySource.js'

// Synthetic dates and publication live only in this isolated test dataset.
export const acceptanceDate = '2030-01-15'
const environment = { SANITY_API_TOKEN: 'fixture-policy-viewer-only', CLIENT_ORIGIN: metadataCanonicalOrigin, SANITY_STUDIO_URL: 'http://127.0.0.1:3333' }
export async function policyAcceptanceFixture() {
  const root = new URL('../../../', import.meta.url)
  const proposal = JSON.parse(await readFile(new URL('docs/policy-content-review/revised/sanity-content.proposed.json', root), 'utf8'))
  const corrections = JSON.parse(await readFile(new URL('docs/policy-content-review/revised/coordinated-content-corrections.proposed.json', root), 'utf8'))
  const published = proposal.proposedDocuments.map((d, i) => ({ ...structuredClone(d), _id: d._id.slice(7), _rev: `fixture-published-${i}`,
    _updatedAt: '2030-01-15T05:00:00Z', effectiveDate: acceptanceDate }))
  const drafts = published.map((d, i) => ({ ...structuredClone(d), _id: 'drafts.' + d._id, _rev: `fixture-draft-${i}`,
    body: [...d.body, { _type: 'block', _key: 'private-fixture', style: 'normal', markDefs: [], children: [
      { _type: 'span', _key: 'text', marks: [], text: `PRIVATE DATED PREVIEW: ${policyPages[i].key}` },
    ] }] }))
  const records = [...published, ...drafts]
  const publicSource = createPolicyPublicService({ environment, clientFactory: config => {
    assert.equal(config.token, environment.SANITY_API_TOKEN); assert.equal(config.perspective, 'published'); assert.equal(config.useCdn, false)
    return { fetch: async (query, params) => (await evaluate(parse(query, { params }), { dataset: records, params })).get() }
  } })
  const editorial = createPolicyEditorialService({ environment, release: { studioEditingEnabled: true, publicDeliveryEnabled: true },
    readerFactory: () => ({ policySnapshot: async () => ({ total: records.length, documents: structuredClone(records) }) }) })
  return { published, drafts, publicSource, editorial, corrections }
}

/** Change only intercepted loopback module responses, never workspace files or
 * effective environment/release controls. The existing harness blocks all egress. */
export async function installPolicyCutover(page, origin, fixture) {
  const transformed = new Set()
  if (policyRelease.publicDeliveryEnabled) {
    const root = new URL('../../../', import.meta.url)
    for (const correction of fixture.corrections.corrections) {
      const source = await readFile(new URL(correction.source, root), 'utf8')
      assert.equal(source.split(correction.proposedText).length, 2, correction.source)
      assert(!source.includes(correction.expectedCurrentText), correction.source)
      transformed.add(correction.source)
    }
    const mapper = await readFile(new URL('frontend/src/services/publicSettingsMapper.ts', root), 'utf8')
    assert(mapper.includes("returnPolicyText: ''")); transformed.add('frontend/src/services/publicSettingsMapper.ts')
    transformed.add('fixture-policy-delivery')
  } else {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url()), path = decodeURIComponent(url.pathname)
    if (url.origin !== origin) return route.fallback()
    const policyControl = path.endsWith('/shared/policyPages.js')
    const source = path.endsWith('/shared/metadataPolicy.js') ? 'shared/metadataPolicy.js'
      : ['frontend/src/data/faqs.ts', 'frontend/src/pages/ProductDetailsPage.tsx', 'frontend/src/services/publicSettingsMapper.ts']
        .find(file => path.endsWith('/' + file.slice('frontend/'.length)))
    if (!policyControl && !source) return route.fallback()
    const response = await route.fetch({ headers: { ...route.request().headers(), 'if-none-match': '' } })
    assert.equal(response.status(), 200)
    let code = await response.text()
    if (policyControl) {
      assert.equal((code.match(/publicDeliveryEnabled:\s*false/g) || []).length, 1)
      code = code.replace(/publicDeliveryEnabled:\s*false/, 'publicDeliveryEnabled: true')
      transformed.add('fixture-policy-delivery')
    } else {
      for (const correction of fixture.corrections.corrections.filter(item => item.source === source)) {
        assert.equal(code.split(correction.expectedCurrentText).length, 2, source)
        code = code.replace(correction.expectedCurrentText, correction.proposedText)
      }
      if (source.endsWith('publicSettingsMapper.ts')) {
        const original = 'returnPolicyText: publicText(shipping.returnPolicyText)'
        assert.equal(code.split(original).length, 2)
        code = code.replace(original, "returnPolicyText: ''")
      }
      transformed.add(source)
    }
    return route.fulfill({ response, body: code })
  })
  }
  await page.route('**/api/v1/public/policies/*', async route => {
    assert.equal(route.request().method(), 'GET')
    assert.equal(route.request().headers().authorization, undefined)
    const key = new URL(route.request().url()).pathname.split('/').at(-1)
    return route.fulfill({ json: { data: await fixture.publicSource.get(key) } })
  })
  return transformed
}
