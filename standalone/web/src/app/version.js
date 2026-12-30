const commit = /^[0-9a-f]{40}$/

// This read is independent of the session. A restarting server must not sign out the editor.
export function watchVersion(build, notify) {
  let loaded = commit.test(build) ? build : ''
  let pending
  async function check() {
    if (document.hidden) {
      pending?.abort()
      pending = undefined
      return
    }
    if (pending) return
    const controller = new AbortController()
    pending = controller
    const timeout = setTimeout(() => controller.abort(), 5000)
    try {
      const response = await fetch('/api/health', {
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal,
      })
      const current = response.headers.get('x-ees-workflow')
      if (!response.ok || !commit.test(current) || (await response.json()).ok !== true) return
      if (controller.signal.aborted) return
      loaded ||= current
      notify(current === loaded ? '' : current)
    } catch {
      // Retry at the next visible check. Keep the current screen and any existing notice.
    } finally {
      clearTimeout(timeout)
      if (pending === controller) pending = undefined
    }
  }
  check()
  const timer = setInterval(check, 15_000)
  document.addEventListener('visibilitychange', check)
  return () => {
    pending?.abort()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}
