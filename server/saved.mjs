import { existsSync, readFileSync, renameSync } from 'node:fs'
import { basename } from 'node:path'

/** Keep the original bytes on a bad save. A read or rename error still stops startup. */
export const damaged = []
export function saved(file, fallback, valid = () => true, revive) {
  if (!existsSync(file)) return fallback
  const text = readFileSync(file, 'utf8')
  try {
    const d = JSON.parse(text, revive)
    if (d && typeof d === 'object' && !Array.isArray(d) && valid(d)) return d
  } catch (e) { if (!(e instanceof SyntaxError)) throw e }
  let to = file + '.damaged'
  for (let i = 2; existsSync(to); i++) to = file + '.damaged-' + i
  renameSync(file, to); damaged.push(basename(to))
  console.error('Could not read ' + basename(file) + '. Kept the original in ' + to)
  return fallback
}
