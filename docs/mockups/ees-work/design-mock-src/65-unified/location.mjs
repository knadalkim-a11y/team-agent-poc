// Hash-only history keeps the standalone HTML usable under file://.
import { hrefFor as href, parseLocation as parse } from '@app/routes.js'
export { home } from '@app/routes.js'
const first = '/procedures?id=shift&v=3&job=alert'
export const hrefFor = (route) => '#' + href(route)
export function parseLocation({ hash }) {
  const route = hash.startsWith('#/') ? hash.slice(1) : first
  const [pathname, search] = route.split('?')
  return parse({ pathname, search })
}
