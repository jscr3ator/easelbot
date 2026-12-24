// Exercise the real invitation routes on a second loopback address, even without a LAN.
import { registerHooks } from 'node:module'
registerHooks({ resolve(name, context, next) {
  if (name !== './network.mjs' || !context.parentURL.endsWith('/server/index.mjs')) return next(name, context)
  return { shortCircuit: true, url: import.meta.url }
} })
export { makeSession } from '../server/network.mjs'
export const homeAddress = async () => '127.0.0.2', isHome = ip => ip === '127.0.0.2'
