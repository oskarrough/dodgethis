import { collectSubjects } from './subjects.js'

export { groups } from './subjects.js'
export const subjects = collectSubjects(import.meta.glob('./subjects/*.js', { eager: true }))
