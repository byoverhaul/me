import PROJECTS from '@/data/projects'
import { createSitePublishing } from '@/lib/site-publishing'

const publishing = createSitePublishing()

/** Shown large, in this order. */
const LARGE = ['Typefn', 'Sportsmans Warehouse', 'Museum Macan']

export type Project = (typeof PROJECTS)[number]

export const largeProjects = LARGE.map((name) => {
  const project = PROJECTS.find((candidate) => candidate.name === name)
  if (!project) throw new Error(`No project named "${name}" in data/projects.ts.`)
  return project
})

export const otherProjects = PROJECTS.filter(({ name }) => !LARGE.includes(name))

/** The WebP copy beside a project's PNG screenshot, at a tenth of the size. */
export function screenshotUrl(previewImage: string) {
  return publishing.publicPath(previewImage.replace(/\.png$/, '.webp'))
}

/** What the window's title bar shows. */
export function hostname({ liveLink, repoUrl }: Project) {
  const url = liveLink || repoUrl
  return new URL(url).hostname.replace(/^www\./, '')
}
