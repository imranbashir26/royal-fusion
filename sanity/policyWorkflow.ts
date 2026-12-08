import type { DocumentActionComponent, DocumentActionsContext, NewDocumentOptionsContext } from 'sanity'
import type { StructureResolver } from 'sanity/structure'
import { policyPages, policyRelease } from '../shared/policyPages.js'

/** UI safeguards only; Sanity dataset permissions remain the security boundary. */
export function policyActions(actions: DocumentActionComponent[], context: DocumentActionsContext) {
  if (context.schemaType !== 'policyPage') return actions
  if (!policyRelease.studioEditingEnabled || !policyPages.some(page => page.id === context.documentId?.replace(/^drafts\./, ''))) return []
  return actions.filter(action => ['publish', 'discardChanges', 'restore'].includes(action.action || ''))
}
export function policyNewDocumentOptions<T extends { templateId: string }>(options: T[], _context?: NewDocumentOptionsContext) {
  return options.filter(option => option.templateId !== 'policyPage' && !option.templateId.startsWith('policy-'))
}
export const policyStructure: StructureResolver = S => S.list().title('Royal Fusion Content').items([
  ...S.documentTypeListItems().filter(item => item.getId() !== 'policyPage'),
  ...(policyRelease.studioEditingEnabled ? [S.listItem().title('Policy Pages').child(S.list().title('Established Policies').items(policyPages.map(page =>
    S.listItem().title(page.title).child(S.document().schemaType('policyPage').documentId(page.id).initialValueTemplate(`policy-${page.key}`)),
  )))] : []),
])
