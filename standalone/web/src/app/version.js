const commit = /^[0-9a-f]{40}$/
const seoul = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function deploymentTime(stamp) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(stamp)) return ''
  const date = new Date(stamp)
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== stamp.replace('Z', '.000Z')) return ''
  return seoul.format(date) + ' KST'
}

export function versionInfo(build, server = '', stamp = '') {
  const loaded = commit.test(build) ? build : ''
  return { loaded, update: server === loaded ? '' : server, deployedAt: deploymentTime(stamp) }
}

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
      notify(versionInfo(loaded, current, response.headers.get('x-ees-deployed-at')))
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
