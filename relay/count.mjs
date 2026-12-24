// How many people use Easelbot, without knowing who. The app says once a day that it was used, and whether that was the first time this week, this month or ever.
// It sends no name, no number of its own and nothing about the work, so two days can never be tied to the same person.
const day = t => new Date(t).toISOString().slice(0, 10), week = t => day(t - (new Date(t).getUTCDay() + 6) % 7 * 864e5)
export const systems = ['windows', 'mac', 'linux', 'android']
/** What the app has to say now, or null if it already did today. `last` is the day it last did. */
export function news(last, now = Date.now()) {
  const today = day(now), was = /^\d{4}-\d\d-\d\d$/.test(last || '') ? Date.parse(last) : 0; if (last === today) return null
  return { today, first: !was, week: !was || week(was) !== week(now), month: !was || last.slice(0, 7) !== today.slice(0, 7) }
}
/** The numbers that go up by one. Anything that does not look right is left out. */
export function ups(v, now = Date.now()) {
  if (!v || !systems.includes(v.on)) return null; const d = day(now), l = [[d, 'used'], [d, 'used on ' + v.on]]
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v.version || '')) l.push([d, `version ${v.on === 'android' ? 'android ' : ''}${v.version}`])
  if (v.first === true) l.push([d, 'new'], ['ever', 'new'], ['ever', 'new on ' + v.on]); if (v.week === true) l.push(['week ' + week(now), 'used']); if (v.month === true) l.push([d.slice(0, 7), 'used']); return l
}
