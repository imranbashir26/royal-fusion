import author from './author.ts'
import blogCategory from './blogCategory.ts'
import blogPost from './blogPost.ts'
import policyPage from './policyPage.ts'
import { policyRelease } from '../../shared/policyPages.js'

export const schemaTypes = [
  author,
  blogCategory,
  blogPost,
  ...(policyRelease.studioEditingEnabled ? [policyPage] : []),
]

export const preparedPolicySchema = policyPage
