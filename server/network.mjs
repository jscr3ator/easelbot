// Lets other devices on your home network open Easelbot. Off until you turn it on, and off again when Easelbot closes.
import { createSocket } from 'node:dgram'
import { randomBytes } from 'node:crypto'
import { makeTickets } from './tickets.mjs'

/** Home and office addresses only. A public address would put the agent on the internet. */
export const isHome = ip => { const [a, b, ...rest] = String(ip).split('.').map(Number); return rest.length === 2 && [a, b, ...rest].every(n => n >= 0 && n < 256) && (a === 10 || (a === 172 && b > 15 && b < 32) || (a === 192 && b === 168)) }
/** This computer's address on the network it uses to get online. Nothing is sent. */
export const homeAddress = () => new Promise((ok, no) => { const s = createSocket('udp4'); s.on('error', e => { s.close(); no(e) }); s.connect(9, '192.0.2.1', () => { const { address } = s.address(); s.close(); ok(address) }) })
/** What one network session needs: its own key, never the permanent one, and codes that last long enough to pick up a phone. */
export const makeSession = host => ({ host, key: randomBytes(24).toString('hex'), tickets: makeTickets(30 * 60000) })
