// Navigation within a signed-in workspace only. No query, raw result or
// service address goes into the URL, browser history or persistent storage.
export const benchKey = (op) =>
  JSON.stringify([op.service_id, op.id, op.version, op.revision, op.state, op.can_use])
export const benchState = (bridge, op) => bridge.memory.bench?.get(benchKey(op))
export function rememberBench(bridge, op, change) {
  const cache = (bridge.memory.bench ??= new Map())
  const key = benchKey(op)
  const prior = cache.get(key)
  cache.delete(key)
  cache.set(key, { ...prior, ...change })
  if (cache.size > 6) cache.delete(cache.keys().next().value)
}
export function forgetBench(bridge, op) {
  bridge.memory.bench?.delete(benchKey(op))
}
