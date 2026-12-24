// What of the three packages Easelbot uses goes into the app and the download. They bring far more than is used here: every language and theme one by one, fonts nobody sees, and tools for developers.
import { cpSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
const about = /^(package\.json|license.*|notice.*|thirdpartynotices.*)$/i, part = {
  '@highlightjs/cdn-assets': p => p === 'es/highlight.min.js',
  '@fontsource-variable/instrument-sans': p => p === 'files/instrument-sans-latin-wght-normal.woff2',
  'playwright-core': p => !/^lib\/(vite\/(traceViewer|dashboard|htmlReport)|tools\/skills)(\/|$)/.test(p) && !/^types(\/|$)|\.d\.ts$|^README\.md$/.test(p),
}
export function copyPackage(from, to, name) {
  const root = join(from, 'node_modules', name), use = part[name]
  cpSync(root, join(to, 'node_modules', name), { recursive: true, dereference: true, filter: f => { const p = relative(root, f).split(sep).join('/'); return !p || !use || about.test(p) || use(p) || (name !== 'playwright-core' && statSync(f).isDirectory() && /^(es|files)$/.test(p)) } })
}
