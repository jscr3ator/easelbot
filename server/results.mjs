// Never memoize actions. Compare completed observations, including text outside
// the excerpt. No page data goes into the saved canvas or across turns.
import { createHash } from 'node:crypto'
const seen = new WeakMap(), screens = new WeakMap()
export function repeated(turn, kind, ...parts) {
  if (!turn) return false
  if (!seen.has(turn)) seen.set(turn, new Map())
  const hashes = seen.get(turn), hash = createHash('sha256').update(JSON.stringify(parts)).digest('hex')
  if (hashes.get(kind) === hash) return true
  hashes.set(kind, hash)
  return false
}

export function terminalResult(turn, { end, text }) {
  const status = end === null ? 'Stopped while running.' : end ? `Failed (exit ${end}).` : 'Finished.'
  const result = status + '\n' + (text || '(nothing)')
  if (!turn) return result
  screens.set(turn, result)
  if (repeated(turn, 'terminal', result)) return status + ' Screen same as before. Use terminal_read to repeat.'
  return result.length <= 1100 ? result : result.slice(0, 500) + '\n… terminal_read for full screen …\n' + result.slice(-500)
}
export const terminalRead = turn => screens.get(turn) || 'No terminal screen this turn.'

export function imageResult(turn, name, image, full) {
  if (!full && repeated(turn, name, image)) return 'Image same as before. Repeat with full=true for detail.'
  return { image }
}
