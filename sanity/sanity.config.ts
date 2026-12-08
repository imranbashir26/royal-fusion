import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { schemaTypes } from './schemas/index.ts'
import { studioConfiguration } from './studioConfiguration.ts'
import { policyActions, policyNewDocumentOptions, policyStructure } from './policyWorkflow.ts'
import { policyPages, policyRelease } from '../shared/policyPages.js'

export default defineConfig({
  name: 'royal-fusion-blogs',
  title: 'Royal Fusion Blogs — production',
  projectId: studioConfiguration.projectId,
  dataset: studioConfiguration.dataset,
  plugins: [structureTool(policyRelease.studioEditingEnabled ? { structure: policyStructure } : undefined)],
  schema: { types: schemaTypes, ...(policyRelease.studioEditingEnabled ? { templates: (templates: import('sanity').Template[]) => [
    ...templates.filter(template => template.schemaType !== 'policyPage'),
    ...(policyRelease.studioEditingEnabled ? policyPages.map(page => ({ id: `policy-${page.key}`, title: page.title, schemaType: 'policyPage', value: { route: page.path, title: page.title } })) : []),
  ] } : {}) },
  ...(policyRelease.studioEditingEnabled ? { document: { actions: policyActions, newDocumentOptions: policyNewDocumentOptions } } : {}),
  // Existing blog publication/authentication remains native. Policy editing is held.
})
