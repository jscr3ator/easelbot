import { rmSync } from 'node:fs'
/** Clears a test's temporary folder. On Windows a program that is just ending can still hold it; then the system clears it later. */
export const sweep = d => { try { rmSync(d, { recursive: true, force: true }) } catch (e) { if (process.platform !== 'win32') throw e } }
