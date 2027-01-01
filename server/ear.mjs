// Turns speech into text, in a program of its own, on this computer only. Sound comes in, words go out, nothing is kept.
import { createRequire } from 'node:module'
import { join } from 'node:path'
const [program, model] = process.argv.slice(2), { OfflineRecognizer } = createRequire(join(program, 'x.js'))('sherpa-onnx-node'), f = n => join(model, n)
const ear = new OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder.int8.onnx'), decoder: f('decoder.int8.onnx'), joiner: f('joiner.int8.onnx') }, tokens: f('tokens.txt'), numThreads: 4, provider: 'cpu', modelType: 'nemo_transducer' } })
process.on('message', ({ id, sound }) => {
  try {
    const pcm = new Int16Array(sound.buffer.slice(sound.byteOffset, sound.byteOffset + (sound.byteLength & ~1))), samples = Float32Array.from(pcm, v => v / 32768), s = ear.createStream()
    s.acceptWaveform({ sampleRate: 16000, samples }); ear.decode(s); process.send({ id, text: String(ear.getResult(s).text || '').trim() })
  } catch (e) { process.send({ id, wrong: e.message }) }
})
process.on('disconnect', () => process.exit()); process.send({ ready: true })
