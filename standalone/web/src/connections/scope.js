// This is a view of the server's permission-checked graph. Service ownership is
// never guessed from a name. Unused APIs remain discoverable for a first GSOP.
export function selectedSystems(graph, saved, route) {
  if (!graph) return []
  const chosen = graph.systems.filter((s) => saved?.includes(s))
  if (!chosen.length) return graph.systems
  const destination = route.run
    ? graph.record?.system_id
    : route.id
      ? graph.byId.get(route.id)?.system_id ||
        graph.runs.find((run) => run.workflow_id === route.id)?.system_id
      : null
  if (destination && graph.systems.includes(destination) && !chosen.includes(destination))
    return [destination]
  const tool = route.tool && graph.toolById.get(route.tool)
  if (tool?.uses?.length && !tool.uses.some((use) => chosen.includes(use.proc.system_id))) {
    const scopes = graph.systems.filter((s) => tool.uses.some((u) => u.proc.system_id === s))
    if (scopes.length) return scopes
  }
  return chosen
}
export function scopedGraph(graph, systems) {
  if (!graph || !systems.length || systems.length === graph.systems.length) return graph
  const inside = (s) => systems.includes(s)
  const workflows = graph.workflows.filter((p) => inside(p.system_id))
  const tools = graph.tools.flatMap((tool) => {
    const uses = tool.uses.filter((u) => inside(u.proc.system_id))
    if (!uses.length && tool.uses.length) return []
    return [{ ...tool, uses }]
  })
  return {
    ...graph,
    systems,
    managed_systems: graph.managed_systems.filter(inside),
    workflows,
    byId: new Map(workflows.map((p) => [p.id, p])),
    tools,
    toolById: new Map(tools.map((t) => [t.id, t])),
    services: graph.services.filter((service) => tools.some((t) => t.service_id === service.id)),
    runs: graph.runs.filter((r) => inside(r.system_id)),
  }
}
