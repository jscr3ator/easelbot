// The microphone in Talk. It notices when you start and stop speaking, and only that piece goes to the speech program on this computer.
const rate = 16000, block = 512
if (globalThis.registerProcessor) registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(block); this.n = 0 }
  process([[c]]) { if (c) for (const v of c) { this.b[this.n++] = v; if (this.n === block) { this.port.postMessage(this.b.slice()); this.n = 0 } } return true }
})
/** Cuts the sound into sentences: a little before the first word, up to a short silence after the last. */
export function cutter({ start, level, part, end, quiet = 750, most = 25 }) {
  const per = block / rate * 1000; let before = [], now = null, floor = .004, loud = 0, still = 0, voiced = 0, told = 0
  const join = l => { const out = new Int16Array(l.length * block); l.forEach((b, i) => b.forEach((v, j) => { out[i * block + j] = Math.max(-1, Math.min(1, v)) * 32767 })); return out }
  const done = () => { const l = now, enough = voiced * per >= 160; now = null; loud = still = voiced = told = 0; before = []; end(enough ? join(l) : null) }
  return {
    add(b) {
      let s = 0; for (const v of b) s += v * v; const r = Math.sqrt(s / b.length), voice = r > Math.max(.009, floor * 3); if (!voice) floor += (r - floor) * .05; level(Math.min(1, r * 9))
      if (!now) { before.push(b); if (before.length > 12) before.shift(); loud = voice ? loud + 1 : 0; if (loud >= 3) { now = [...before]; voiced = loud; start() } return }
      now.push(b); if (voice) { voiced++; still = 0 } else still++
      if (still * per >= quiet || now.length * per >= most * 1000) return done(); if (now.length - told > 26) { told = now.length; part(join(now)) }
    },
    flush() { if (now) done() },
  }
}
export function makeMic({ hear, on }) {
  let ctx, stream, cut, going = null, turn = 0
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('The microphone only works on the computer Easelbot runs on. Type instead.')
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).catch(e => { throw new Error(e.name === 'NotFoundError' ? 'No microphone was found.' : 'Easelbot may not use the microphone. Allow it, then click again.') })
    ctx = new AudioContext({ sampleRate: rate }); await ctx.audioWorklet.addModule('/mic.js'); if (!stream) return; const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 }); ctx.createMediaStreamSource(stream).connect(tap); let busy = false
    cut = cutter({ start: () => { turn++; on.start() }, level: on.level, async part(pcm) { if (busy) return; busy = true; const t = turn; try { const w = await hear(pcm); if (t === turn && w) on.part(w) } catch {} busy = false },
      async end(pcm) { turn++; if (!pcm) return on.words(''); try { on.words(await hear(pcm)) } catch (e) { on.wrong(e) } } })
    tap.port.onmessage = e => cut?.add(e.data); stream.getTracks()[0].onended = () => { stop(); on.wrong(new Error('The microphone was unplugged.')) }
  }
  function stop() { cut = null; stream?.getTracks().forEach(t => { t.onended = null; t.stop() }); stream = null; ctx?.close().catch(() => {}); ctx = null; going = null; turn++; on.level(0) }
  return { get on() { return !!going }, start: () => going ??= start().catch(e => { stop(); throw e }), stop }
}
