import { imageResult } from './results.mjs'
// The tools OpenCode gets for the visible browser and for Easelbot itself (a small MCP server: JSON-RPC over HTTP).
import { mateTools, tools as own } from './hands.mjs'
/** Claude and Codex both call our tools mcp__canvas__…; told the plain name, they look for it and find nothing. */
export const toolNames = t => String(t || '').replace(/\bcanvas_(?=(browser|easelbot|app|extension|terminal)_)/g, 'mcp__canvas__')
const s = (d, more) => ({ type: 'string', description: d, ...more }), ref = s('Latest ref e.g. e12'), full = { type: 'boolean' }, enter = { type: 'boolean' }
const tool = (name, description, properties = {}, required = []) => ({ name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } })
export const tools = [
  tool('browser_open', 'Visible browser. Saves picture, returns refs.', { url: s('URL or preview'), phone: { type: 'boolean' } }, ['url']),
  tool('browser_read', 'Fresh refs. Optional line filter, character offset or full text.', { find: s(), offset: { type: 'integer', minimum: 0 }, full }),
  tool('browser_click', 'Click.', { ref }, ['ref']),
  tool('browser_type', 'Replace field, optionally press Enter. Never passwords or payment details.', { ref, text: s(), enter }, ['ref', 'text']),
  tool('browser_scroll', 'Scroll.', { direction: s(undefined, { enum: ['down', 'up'] }) }, ['direction']),
  tool('browser_back', 'Previous page.'),
  tool('browser_look', 'Viewport overview. full=true for detail.', { full }),
  tool('browser_pin', 'Pin reference or element to canvas.', { why: s('What to borrow'), ref }, ['why']),
]
export const appTools = [
  tool('app_open', 'Launch/reload GTK app offscreen on canvas instead of shell.', { command: s('No shell features') }, ['command']),
  tool('app_click', 'Pixels from window top left.', { x: { type: 'number' }, y: { type: 'number' } }, ['x', 'y']),
  tool('app_type', 'Type at cursor or send key.', { text: s(), enter, key: s('e.g. Tab, Control+s') }),
  tool('terminal_read', 'Last terminal screen this turn, without rerunning.'),
  tool('terminal_try', 'Test interactive program instead of shell. Shows/returns screen then stops.', { command: s(), keys: { type: 'array', items: { type: 'string' }, description: 'Ordered e.g. ArrowUp, Space, text, Enter. End on useful screen before quitting.' } }, ['command']),
  tool('extension_open', 'Load/reload extension in separate live Chromium, press icon, read popup/page/errors.', { pages: { type: 'array', items: { type: 'string' }, description: 'Tabs, last active. Default sample article (sample). Real URL only for target site. Leave robot checks untouched and switch sites.' } }),
  tool('extension_click', 'Press popup p2, page e12 or toolbar icon (toggle).', { ref: s() }, ['ref']),
  tool('extension_type', 'Fill popup/page field.', { ref: s(), text: s(), enter }, ['ref', 'text']),
  tool('extension_read', 'Full popup, controls, page and errors.'),
  tool('extension_look', 'Page and popup image.', { full }),
  tool('app_look', 'Window image.', { full }),
]
const actions = {
  browser_open: (b, a) => b.open(String(a.url || ''), a.phone === true), browser_read: (b, a) => b.read('', a.find, a), browser_click: (b, a) => b.click(a.ref), browser_type: (b, a) => b.type(a.ref, a.text, a.enter === true),
  browser_scroll: (b, a) => b.scroll(a.direction), browser_back: b => b.back(), browser_pin: (b, a) => b.pin(String(a.why || ''), a.ref), browser_look: async (b, a) => imageResult(b.turn?.(), 'browser_look', await b.look(a.full === true), a.full),
}
/** Answers one JSON-RPC message, or returns null when no answer is due. */
export async function answer(m, browser, easelbot, app, beside) {
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return { jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: 'Invalid request' } }
  if (m.id === undefined) return null
  const ok = result => ({ jsonrpc: '2.0', id: m.id, result })
  if (m.method === 'initialize') return ok({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'canvas', version: '0.2.0' } })
  if (m.method === 'ping') return ok({})
  if (m.method === 'tools/list') return ok({ tools: [...tools, ...appTools, ...own, ...(beside?.() ? mateTools : [])] })
  if (m.method !== 'tools/call') return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Unknown method' } }
  const { name, arguments: a = {} } = m.params || {}, text = r => ok({ content: [{ type: 'text', text: String(r) }] }), wrong = e => ok({ isError: true, content: [{ type: 'text', text: String(e.message).split('\n')[0].slice(0, 300) }] })
  if (easelbot && [...own, ...mateTools].some(t => t.name === name)) try { return text(await easelbot(name, a)) } catch (e) { return wrong(e) }
  if (app && appTools.some(t => t.name === name)) try { const r = await app(name, a); return r.image ? ok({ content: [{ type: 'image', data: r.image, mimeType: 'image/png' }] }) : text(r) } catch (e) { return wrong(e) }
  if (!Object.hasOwn(actions, name)) return { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Unknown tool' } }
  try { const b = browser(name, a), r = await b.run(() => actions[name](b, a)); return ok({ content: [r.image ? { type: 'image', data: r.image, mimeType: 'image/jpeg' } : { type: 'text', text: r }] }) }
  catch (e) { return wrong(e) }
}
