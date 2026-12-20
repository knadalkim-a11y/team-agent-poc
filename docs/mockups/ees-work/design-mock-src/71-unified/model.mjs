export function workModel(source, indexGraph, sample, bridge, identity) {
  const descriptions = { EMS: '설비·지그 유지보전', APC: '공정 조건 관리', FDC: '이상 감지·분석' }
  const kind = { setup: '셋업', ops: '운영', incident: '장애대응' }
  const allNames = Object.keys(descriptions)
  const visible = allNames.filter((n) => identity.view.includes(n))
  const norm = (v) =>
    visible.filter((n) => (Array.isArray(v) ? v : String(v || '').split(',')).includes(n))
  const assigned = norm(identity.assigned)
  const canonical = (v) => (norm(v).length ? norm(v) : assigned.length ? assigned : visible.slice(0, 1))
  const same = (a, b) => a.join(',') === b.join(',')
  const act = (v) => canonical(v).filter((n) => identity.manage.includes(n))
  const examples = [
    ['shift', 5, 17],
    ['work005', Infinity, 16],
    ['incident', Infinity, 15],
    ['shift', Infinity, 14],
    ['analysis', 2, 13],
    ['transfer', Infinity, 12],
    ['work098', 2, 11],
    ['anomaly', Infinity, 10],
  ]
  const logs = examples
    .filter(([id]) => source.workflows.some((p) => p.id === id && visible.includes(p.system_id)))
    .map((row) => sample(...row))
  function projection(scope, run = '') {
    const systems = canonical(scope),
      managed = act(systems)
    const contains = (p) => systems.includes(p.system_id)
    const workflows = source.workflows.filter(contains)
    const ids = new Set(
      workflows.flatMap((p) =>
        p.stages.flatMap((s) =>
          s.jobs
            .flatMap((j) => [j.api, ...(j.connections || [])].map((a) => !a?.restricted && a?.id))
            .filter(Boolean),
        ),
      ),
    )
    const apis = source.apis.filter((a) => ids.has(a.id))
    const services = source.services.filter((s) => apis.some((a) => a.service_id === s.id))
    const runs = logs.map((s) => s.run).filter(contains)
    const record = logs.find((s) => s.run.id === run && contains(s.run))?.record || null
    return indexGraph({
      workflows,
      apis,
      services,
      versions: [],
      runs,
      record,
      systems,
      managed_systems: managed,
      actor_id: 'demo',
      name: identity.name,
      is_admin: managed.length > 0,
    })
  }
  const catalog = projection(visible)
  const systems = visible.map((id) => ({
    id,
    title: descriptions[id],
    count: catalog.workflows.filter((p) => p.system_id === id).length,
  }))
  function chosen(data) {
    const { managed_systems: managed, systems, runs, apis, services } = data
    const start = managed[0] || systems[0]
    return {
      ...bridge,
      initial: { system: start },
      async inspect(query, args = {}) {
        if (query === 'catalog')
          return {
            api_catalog: {
              apis: apis.map((a) => ({ ...a, url: 'https://api.example.test' + a.path })),
              services,
              can_manage: managed.length > 0,
            },
          }
        const id = args.system_id || start
        if (query !== 'state' || !systems.includes(id)) throw Error('선택한 시스템에서 열 수 없습니다.')
        const result = await bridge.inspect('state', { ...args, system_id: id })
        const edit = managed.includes(id)
        return {
          ...result,
          runs,
          capabilities: {
            ...result.capabilities,
            managed_systems: managed,
            start_access: { system_id: id, system: edit, factory_ids: [] },
          },
          workflows: result.workflows
            .filter((p) => p.system_id === id)
            .map((p) => ({ ...p, can_manage: edit })),
          workflow:
            result.workflow?.system_id === id ? { ...result.workflow, can_manage: edit } : undefined,
        }
      },
    }
  }
  const unique = (arr) => [...new Set(arr)]
  const toolsOf = (items) => unique(items.flatMap((p) => p.calls.map((j) => j.op.id)))
  function bySystem(items) {
    return visible
      .map((id) => ({ id, items: items.filter((p) => p.system_id === id) }))
      .filter((g) => g.items.length)
  }
  function common(items) {
    const ids = new Set(items.map((p) => p.id))
    return catalog.tools
      .map((a) => {
        const uses = a.uses.filter((u) => ids.has(u.proc.id))
        const systems = unique(uses.map((u) => u.proc.system_id))
        return { ...a, uses, systems, count: unique(uses.map((u) => u.proc.id)).length }
      })
      .filter((a) => a.systems.length > 1)
      .sort(
        (a, b) =>
          b.systems.length - a.systems.length || b.count - a.count || a.name.localeCompare(b.name, 'ko'),
      )
  }
  function related(id, scope) {
    const op = catalog.toolById.get(id)
    const groups = visible
      .map((id) => {
        const uses = (op?.uses || []).filter((u) => u.proc.system_id === id)
        return { id, uses, count: unique(uses.map((u) => u.proc.id)).length, inside: scope.includes(id) }
      })
      .filter((g) => g.uses.length)
    const inside = groups.filter((g) => g.inside),
      outside = groups.filter((g) => !g.inside)
    if (!inside.length) return { inside: [], outside: [], count: 0, extend: canonical(scope) }
    return {
      op,
      inside,
      outside,
      count: inside.reduce((x, g) => x + g.count, 0),
      extend: norm([...scope, ...outside.map((g) => g.id)]),
    }
  }
  function select(items, route) {
    const terms = String(route.q || '')
      .toLowerCase()
      .trim()
      .split(/\s+/)
    return items.filter(
      (p) =>
        (!route.category || route.category === p.category) &&
        terms.every((t) => p.search.toLowerCase().includes(t)) &&
        (!route.api || p.calls.some((j) => j.op.id === route.api)),
    )
  }
  function jobOf(p, id, api) {
    return (
      p?.byId.get(id) || p?.calls.find((j) => j.op.id === (api || 'alarm')) || p?.calls[0] || p?.jobs[0]
    )
  }
  function normalize(route) {
    const scope = canonical(route.scope),
      space = ['map', 'guide', 'tools', 'records'].includes(route.space) ? route.space : 'map'
    let r = { ...route, scope, space }
    const allowed = (p) => p && scope.includes(p.system_id)
    const appTool = (id) => catalog.toolById.get(id)?.uses.some((u) => allowed(u.proc))
    const proc = catalog.byId.get(r.id)
    if (r.id && !allowed(proc))
      for (const k of ['id', 'job', 'stage', 'version', 'detail', 'reader', 'focus']) delete r[k]
    if (r.run && !catalog.runs.some((s) => s.id === r.run && allowed(s)))
      for (const k of ['run', 'attempt', 'job', 'detail']) delete r[k]
    if (r.tool && !appTool(r.tool))
      for (const k of ['tool', 'tab', 'id', 'job', 'version', 'diagram']) delete r[k]
    if (r.api && !appTool(r.api))
      for (const k of ['api', 'prior', 'job', 'id', 'stage', 'version']) delete r[k]
    if (space === 'map' && !r.view) r.view = 'all'
    if (space === 'map' && r.view !== 'all' && !r.id) r.view = 'all'
    if (r.id && r.job && !proc?.byId.has(r.job) && !r.run) delete r.job
    return r
  }
  function changeScope(route, scope) {
    const next = normalize({
      ...route,
      scope,
      prior: undefined,
      q: '',
      list: !!route.list,
      filter: undefined,
    })
    if (
      next.space === 'map' &&
      next.view === 'all' &&
      next.category &&
      !catalog.workflows.some((p) => next.scope.includes(p.system_id) && p.category === next.category)
    )
      delete next.category
    return next
  }
  function expand(route, api, one) {
    const links = related(api, route.scope)
    if (!links.op) return route
    const scope =
      one && links.outside.some((g) => g.id === one) ? norm([...route.scope, one]) : links.extend
    return normalize({
      space: 'map',
      scope,
      api,
      prior: route.prior || route.scope,
      id: route.id,
      job: route.job,
      view: 'all',
    })
  }
  return {
    descriptions,
    kind,
    visible,
    norm,
    assigned,
    canonical,
    same,
    act,
    projection,
    catalog,
    systems,
    chosen,
    unique,
    toolsOf,
    bySystem,
    common,
    related,
    select,
    jobOf,
    normalize,
    changeScope,
    expand,
  }
}
