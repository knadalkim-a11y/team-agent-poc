import { collect, PROCEDURES, ALL_PROCEDURES, AREAS, SYSTEMS, boundEdges, kinds } from './model.js'
export const featured = collect(PROCEDURES)
export const directory = collect(ALL_PROCEDURES)
export const groups = Object.values(AREAS).map((area) => ({
  ...area,
  items: directory.nodes.filter((n) => n.kind === 'proc' && n.area === area.id),
}))
export const regions = Object.values(SYSTEMS).map((s) => ({
  ...s,
  id: s.name,
  kind: 'system',
  areas: groups.filter((a) => a.system === s.name),
  items: directory.neighbors[s.name],
}))
export const regionBy = (id) => regions.find((r) => r.id === id)
export const groupBy = (id) => groups.find((a) => a.id === id)
export const areaOf = (n) => n?.area || groupBy(directory.index[n?.api]?.area)?.id || ''
export const largeId = (id) => Object.hasOwn(directory.index, id) && !Object.hasOwn(featured.index, id)
export const goesWide = (r) => largeId(r[1]) || (r[0] === 'path' && largeId(r[2]))
export const lookupScope = (n) => groupBy(areaOf(n)) || regionBy(n?.id)
const termCache = new WeakMap()
export function terms(node) {
  if (!termCache.has(node)) {
    const area = lookupScope(node)
    const list = [
      node.id,
      node.name,
      node.grouped ? '업무 영역' : kinds[node.kind],
      node.system,
      node.path,
      node.service,
      node.key,
      node.full,
      area?.name,
      area && 'system' in area ? area.system : '',
      node.api && directory.index[node.api]?.name,
    ]
    termCache.set(node, list.filter(Boolean).join(' ').toLowerCase())
  }
  return termCache.get(node)
}
// For high-degree tools, expose bounded pages in the diagram and the complete
// searchable list in the inspector. Keep relation endpoints, never fake an edge.
export function pageView(g, selected, path, offset = 0, pageSize = 12) {
  const set = new Set([selected, ...(path || [])].filter(Boolean))
  const direct = boundEdges(g, selected)
  const neighbors = g.neighbors[selected] || []
  const ids = [...new Set([...neighbors.map((n) => n.id), ...direct.map((e) => e.target)])]
  let total = ids.length
  if (path?.length > 1) {
    const commons = neighbors.filter((n) => n.kind === 'api' && g.neighbors[path.at(-1)]?.includes(n))
    for (const n of commons) set.add(n.id)
    total = 0
  } else {
    const parent = g.index[selected]?.api
    if (parent) set.add(parent)
    for (const id of ids.slice(offset, offset + pageSize)) set.add(id)
  }
  const nodes = [...set].map((id) => g.index[id]).filter(Boolean)
  const edges = [...g.edges, ...direct].filter((e) => set.has(e.source) && set.has(e.target))
  return {
    nodes,
    edges,
    included: set,
    bindings: edges.filter((e) => e.kind === 'binding'),
    pageSize,
    total,
  }
}

// Every edge groups published calls by (business area, tool). It is neither
// an execution edge nor a claim about fields moving between procedures.
export function commonTools(g, areas) {
  const tools = [],
    edges = []
  for (const api of g.nodes.filter((n) => n.kind === 'api')) {
    const sources = new Map()
    for (const use of api.uses) {
      const id = g.index[use.source].area
      if (!sources.has(id)) sources.set(id, [])
      sources.get(id).push(use)
    }
    if (sources.size < 2) continue
    tools.push({ ...api, areaCount: sources.size })
    for (const [source, uses] of sources) {
      edges.push({ id: source + '~' + api.id, source, target: api.id, uses, kind: 'api' })
    }
  }
  const included = new Set(edges.flatMap((e) => [e.source, e.target]))
  const nodes = [
    ...areas.filter((a) => included.has(a.id)).map((a) => ({ ...a, kind: 'proc', grouped: true })),
    ...tools,
  ]
  const index = Object.fromEntries(nodes.map((n) => [n.id, n]))
  const neighbors = Object.fromEntries(nodes.map((n) => [n.id, []]))
  for (const { source, target } of edges) {
    neighbors[source].push(index[target])
    neighbors[target].push(index[source])
  }
  return { nodes, edges, index, neighbors, included, bindings: [] }
}
export const shared = commonTools(directory, groups)
