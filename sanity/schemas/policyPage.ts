import { defineArrayMember, defineField, defineType } from 'sanity'
import { policyPages } from '../../shared/policyPages.js'
import { notBlank, safeLink } from './validation.ts'

/** Prepared only; registration is held by policyRelease.studioEditingEnabled. */
export default defineType({
  name: 'policyPage', title: 'Policy Page', type: 'document',
  validation: rule => rule.custom(value => {
    const document = value as { _id?: string; route?: string } | undefined
    const page = policyPages.find(page => page.id === document?._id?.replace(/^drafts\./, ''))
    return page && page.path === document?.route ? true : 'Use the established policy singleton and its protected route.'
  }),
  fields: [
    defineField({ name: 'route', title: 'Public route', type: 'string', readOnly: true, validation: rule => rule.required() }),
    defineField({ name: 'title', title: 'Page title', type: 'string', validation: rule => rule.required().min(3).max(120).custom(notBlank).custom(value => !value || !/[<>\u0000-\u001f]/.test(value) || 'Use a plain-text policy title.') }),
    defineField({ name: 'effectiveDate', title: 'Effective date', type: 'date', description: 'Enter only an owner-approved effective date. No automatic date is assigned.', validation: rule => rule.required() }),
    defineField({ name: 'body', title: 'Policy content', type: 'array', validation: rule => rule.required().min(1).max(200).custom(value => !value || JSON.stringify(value).length <= 200000 || 'Policy content exceeds the bounded delivery limit.'), of: [defineArrayMember({
      type: 'block', styles: [{ title: 'Paragraph', value: 'normal' }, { title: 'Heading', value: 'h2' }, { title: 'Subheading', value: 'h3' }, { title: 'Quote', value: 'blockquote' }],
      lists: [{ title: 'Bullet', value: 'bullet' }, { title: 'Numbered', value: 'number' }],
      marks: { decorators: [{ title: 'Strong', value: 'strong' }, { title: 'Emphasis', value: 'em' }, { title: 'Underline', value: 'underline' }], annotations: [defineArrayMember({
        name: 'link', type: 'object', fields: [defineField({ name: 'href', title: 'Destination', type: 'url', validation: rule => rule.required().uri({ scheme: ['https'], allowRelative: true }).custom(safeLink) })],
      })] },
    })] }),
  ],
  preview: { select: { title: 'title', subtitle: 'route' } },
})
