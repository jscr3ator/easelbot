// Runs a private OpenCode server and talks to it. Nothing else can reach it: random port, random password.
import { execFileSync } from 'node:child_process'
import { launch, stopTree } from './start.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'

const freePort = () => new Promise((ok, no) => {
  const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) })
})
const wait = ms => new Promise(r => setTimeout(r, ms))

/** Easelbot without OpenCode: only the other AI programs on this computer do the work. */
export function withoutOpenCode(failed = false) {
  const none = { '/api/model': { data: [] }, '/api/model/default': { data: null }, '/api/session/active': { data: {} } }
  return { missing: true, port: 0, auth: '', listen() {}, stop() {}, async call(m, path) {
    if (m === 'GET') return none[path] || { data: [] }; if (m === 'DELETE' || m === 'PUT') return null
    throw Object.assign(new Error(failed ? 'OpenCode could not start. Pick another AI, or restart Easelbot to try again.' : 'That needs OpenCode, which is not on this computer. Pick another AI, or get it from opencode.ai and open Easelbot again.'), { status: 409 })
  } }
}
const itsOurs = (line, port) => /\bserve\b/.test(line) && line.trim().split(/\s+/).includes(String(port))
/** Who listens on a port of this computer, from what netstat prints. Its words are translated, so only the numbers count. */
export const listener = (text, port) => { for (const l of text.split(/\r?\n/)) { const m = l.match(/^\s*TCP\s+127\.0\.0\.1:(\d+)\s+0\.0\.0\.0:0\s+.*?(\d+)\s*$/); if (m && Number(m[1]) === port) return Number(m[2]) } return 0 }
/** The port tells it quickly. Only when a helper of that program holds the port, its whole command is read, which is slow there. */
function clearOnWindows({ pid, port }) {
  const look = (bin, args, timeout) => { try { return execFileSync(bin, args, { encoding: 'utf8', timeout, windowsHide: true }) } catch { return '' } }
  const by = listener(look('netstat', ['-ano', '-p', 'TCP'], 5000), port); if (!by) return false
  if (by !== pid && !itsOurs(look('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], 20000), port)) return false
  stopTree({ pid }); return true
}
/** If the last Easelbot was killed, its OpenCode is still running. Ends it only when it is surely that one: the note names it, that Easelbot is gone, and it runs on the port we gave it. */
export function clearLeftover(note) {
  let n; try { n = JSON.parse(readFileSync(note, 'utf8')) } catch { return false }
  const lives = pid => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
  if (!Number.isInteger(n?.pid) || n.pid <= 1 || !Number.isInteger(n.by) || n.by <= 0 || !(n.port > 0) || lives(n.by) || !lives(n.pid)) return false
  if (process.platform === 'win32') return clearOnWindows(n)
  let line = ''; try { line = execFileSync('ps', ['-o', 'args=', '-p', String(n.pid)], { encoding: 'utf8', timeout: 3000 }) } catch {}
  if (!itsOurs(line, n.port)) return false
  try { process.kill(n.pid, 'SIGTERM'); return true } catch { return false }
}
export async function startOpenCode({ cwd, bin = 'opencode', note }) {
  if (note) clearLeftover(note)
  const port = await freePort(), password = randomBytes(24).toString('hex')
  const base = `http://127.0.0.1:${port}`
  const auth = 'Basic ' + Buffer.from('opencode:' + password).toString('base64')
  let stopped = false, tail = '', dead = null, missing = false
  let child, up = false, falls = []
  const start = () => { child = launch(bin, ['serve', '--hostname', '127.0.0.1', '--port', String(port)], {
    cwd, env: { ...process.env, OPENCODE_SERVER_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
  }); up = false; if (note && child.pid) try { writeFileSync(note, JSON.stringify({ pid: child.pid, port, by: process.pid })) } catch {}
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { tail = (tail + d).slice(-2000) })
  child.on('error', e => { dead = e.code === 'ENOENT' ? 'OpenCode is not installed. Get it from https://opencode.ai' : e.message; missing = e.code === 'ENOENT' })
  child.on('exit', c => { up = false; dead ??= `OpenCode stopped (code ${c}). ${tail.trim()}`; if (!stopped) console.error(dead); if (stopped || !ran) return; falls = [...falls.filter(t => t > Date.now() - 12e4), Date.now()]; if (falls.length > 5) return; dead = null; ready = back() }) // back on its own feet, but never in an endless loop
  }
  let ran = false, ready, onRestart; process.on('exit', () => { try { child?.kill() } catch {} }); start()

  async function call(method, path, body, timeout = 30000, early) {
    if (!early && !up) await ready; if (dead && !early) throw Object.assign(new Error('OpenCode keeps closing. Restart Easelbot to try again.'), { status: 503 })
    const r = await fetch(base + path, {
      method, signal: AbortSignal.timeout(timeout),
      headers: { authorization: auth, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    }).catch(e => { throw e.name === 'TimeoutError' ? Object.assign(new Error('OpenCode took too long to answer.'), { status: 504 }) : early ? e : Object.assign(new Error('OpenCode is starting again. Try once more in a moment.'), { status: 503 }) })
    const text = await r.text()
    if (!r.ok) {
      let m = text; try { const j = JSON.parse(text); m = j.message || j.error?.message || j.data?.message || text } catch {}
      throw Object.assign(new Error(String(m).slice(0, 400) || `OpenCode replied ${r.status}`), { status: r.status })
    }
    return text ? JSON.parse(text) : null
  }

  const wake = async () => { const until = Date.now() + 20000
  for (;;) {
    if (dead) throw Object.assign(new Error(dead), { missing })
    try { await call('GET', '/api/info', undefined, 2000, true); up = true; break } catch (e) {
      if (Date.now() > until) { child.kill(); throw new Error('OpenCode did not start in time. ' + tail.trim()) }
      await wait(120)
    }
  } }
  const back = async () => { await wait(400); if (stopped) return; start(); try { await wake(); onRestart?.() } catch (e) { dead ??= e.message; console.error(e.message) } }
  await wake(); ran = true

  // Reconnects by itself; `onEvent` gets every event, `onReconnect` lets the caller re-check what it missed.
  function listen(onEvent, onReconnect, onBack) { onRestart = onBack;
    (async () => {
      for (let first = true; !stopped; first = false) {
        try {
          const r = await fetch(base + '/api/event', { headers: { authorization: auth } })
          if (!first) onReconnect?.()
          let buf = ''; const dec = new TextDecoder()
          for await (const c of r.body) {
            buf += dec.decode(c, { stream: true })
            for (let i; (i = buf.indexOf('\n\n')) >= 0;) {
              const line = buf.slice(0, i); buf = buf.slice(i + 2)
              if (!line.startsWith('data:')) continue
              try { onEvent(JSON.parse(line.slice(5))) } catch (e) { console.error('event', e) }
            }
          }
        } catch {}
        if (!stopped) await wait(500)
      }
    })()
  }
  return { auth, call, listen, port, stop() { stopped = true; child.kill() } }
}
