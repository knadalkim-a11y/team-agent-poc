// Share identifiers and the selected view. Search text, inputs and trial keys stay out of the URL.
const paths = {
  map: '/map',
  guide: '/procedures',
  records: '/records',
  tools: '/tools',
}
export const lessons = ['rooms', 'equipment', 'alarms', 'lots', 'inspection']
const flags = ['reader', 'diagram', 'detail', 'list']
const ids = ['compare', 'sample', 'verdict', 'id', 'tool', 'stage', 'job', 'attempt', 'run']
const valid = /^[A-Za-z0-9_.:-]{1,160}$/
export const home = { space: 'guide' }
export const destination = (space) => (space === 'map' ? { space, view: 'all' } : { space })

export function parseLocation({ pathname, search }) {
  const space = Object.keys(paths).find((key) => paths[key] === pathname)
  const params = new URLSearchParams(search)
  const route = { space }
  const choice = (key, values) => values.find((value) => params.get(key) === value) || values[0]
  if (pathname === '/examples') return { space: 'guide', alias: choice('view', lessons) }
  if (!space) return home
  if (space === 'map') route.view = choice('view', ['all', 'connections', 'apis'])
  if (space === 'tools') route.tab = choice('tab', ['uses', 'info', 'spec', 'impact', 'test'])
  for (const key of ids) {
    const value = params.get(key)
    if (!value || (key === 'run' && space !== 'records')) continue
    // A tools link may identify one pinned API use within a job.
    const parts = space === 'tools' && key === 'job' ? value.split('~') : [value]
    if (parts.length <= 2 && parts.every((part) => valid.test(part))) route[key] = value
  }
  for (const key of flags) if (params.has(key)) route[key] = params.get(key) === '1'
  const version = Number(params.get('v'))
  if (Number.isSafeInteger(version) && version > 0) route.version = version
  return route
}

export function hrefFor(route) {
  if (route.space === 'guide' && lessons.includes(route.alias))
    return '/examples' + (route.alias === 'rooms' ? '' : '?view=' + route.alias)
  const params = new URLSearchParams()
  if (route.view && route.view !== 'all') params.set('view', route.view)
  if (route.tab && route.tab !== 'uses') params.set('tab', route.tab)
  for (const key of ids) if (route[key]) params.set(key, route[key])
  for (const key of flags) if (route[key] != null) params.set(key, route[key] ? '1' : '0')
  if (route.version) params.set('v', String(route.version))
  return (paths[route.space] || paths[home.space]) + (params.size ? '?' + params : '')
}
