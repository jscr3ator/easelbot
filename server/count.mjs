// Tells easelbot.com once a day that this app was used, so we know how many people there are. relay/count.mjs says what is sent. It can be switched off under Preferences.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { news } from '../relay/count.mjs'
const on = { win32: 'windows', darwin: 'mac' }[process.platform] || 'linux'
/** Only the downloaded app counts. Tests, copies run from the source and people with a website of their own never do. */
export const counts = (env = process.env) => env.EASELBOT_DESKTOP === '1' && !env.EASELBOT_TEST && !env.CI && env.EASELBOT_RELAY === undefined && !(env.DO_NOT_TRACK && env.DO_NOT_TRACK !== '0')
export class Count {
  constructor({ home, site, version, allowed, send = fetch }) { Object.assign(this, { file: join(home, 'count.json'), site, version, allowed, send }) }
  get last() { try { return existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')).last : '' } catch { return '' } }
  async say(now = Date.now()) {
    if (!this.allowed() || !this.site) return false; const n = news(this.last, now); if (!n) return false; const { today, ...rest } = n
    try { const r = await this.send(this.site + '/count', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on, version: this.version, ...rest }), signal: AbortSignal.timeout(10000) }); if (!r.ok) return false; writeFileSync(this.file, JSON.stringify({ last: today })); return true } catch { return false }
  }
  /** A minute after the start, then every hour, for people who never close it. */
  start() { setTimeout(() => this.say(), 60000).unref(); setInterval(() => this.say(), 36e5).unref() }
}
