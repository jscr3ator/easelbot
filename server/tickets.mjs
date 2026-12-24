// One-time codes: the launcher asks for one, the browser swaps it for the key. The key itself never appears in a link or a command.
import { randomBytes } from 'node:crypto'
export function makeTickets(life = 60000, now = Date.now) {
  const live = new Map(), sweep = () => { for (const [t, until] of live) if (until <= now()) live.delete(t) }
  return { issue() { sweep(); const t = randomBytes(24).toString('hex'); live.set(t, now() + life); return t }, use(t) { sweep(); return typeof t === 'string' && live.delete(t) } }
}
