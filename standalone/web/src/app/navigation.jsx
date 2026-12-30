import { useConfirmation } from '../shared/Confirmation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { home, hrefFor, parseLocation } from './routes.js'

// Only the in-memory editor owns its inputs. Reload and forward never replay a mutation.
export function useNavigation(locks, resetChrome) {
  const [route, setRoute] = useState(() => parseLocation(window.location))
  const [action, setAction] = useState(null)
  const [depth, setDepth] = useState(0)
  const serial = useRef(0)
  const pos = useRef(0)
  const current = useRef(route)
  const ignore = useRef(false)
  const instance = useRef(crypto.getRandomValues(new Uint32Array(2)).join('-'))

  // A registration opened inside a procedure has its own edits and requests.
  const busy = () => locks.current.pending || locks.current.nested?.pending
  const unsaved = () => locks.current.dirty || locks.current.nested?.dirty
  function clearDirty() {
    locks.current.dirty = false
    if (locks.current.nested) locks.current.nested.dirty = false
  }
  const ask = useConfirmation()
  async function leaveEditor() {
    if (busy()) return false
    const tools = !action && route.space === 'tools'
    if (
      unsaved() &&
      !(await ask(
        '저장하지 않고 이동할까요?',
        tools
          ? '작성 중인 요청과 시험 결과가 사라집니다. 저장한 도구와 등록한 인증 정보는 유지됩니다.'
          : '작성 중인 입력이 사라집니다. 저장한 초안과 기존 실행 기록은 유지됩니다.',
        tools ? '이동' : '입력 버리고 이동',
        true,
      ))
    )
      return false
    if (busy()) return false
    clearDirty()
    return true
  }
  // Browser history traversals must be accepted or undone in the popstate event.
  function allowHistory() {
    const open = document.querySelector('dialog.confirmation[open]')
    if (open) {
      open.dispatchEvent(new Event('cancel', { cancelable: true }))
      return false
    }
    if (busy()) return false
    if (unsaved() && !window.confirm('저장하지 않은 입력을 버리고 이동할까요?')) return false
    clearDirty()
    return true
  }
  function write(next, replace, editing = false, level = depth) {
    if (!replace) pos.current += 1
    const state = { ees: instance.current, position: pos.current, level, editing }
    window.history[replace ? 'replaceState' : 'pushState'](state, '', hrefFor(next))
    current.current = next
    setRoute(next)
    setDepth(level)
  }
  useLayoutEffect(() => {
    write(current.current, true)
  }, [])
  useEffect(() => {
    function onPop(e) {
      if (ignore.current) {
        ignore.current = false
        return
      }
      const local = e.state?.ees === instance.current
      const next = local ? e.state.position : 0
      if (!allowHistory()) {
        const delta = pos.current - next
        if (local && delta) {
          ignore.current = true
          window.history.go(delta)
        } else write(current.current, false, !!action)
        return
      }
      pos.current = next
      setAction(null)
      resetChrome()
      write(parseLocation(window.location), true, false, local ? e.state.level : 0)
    }
    function warn(e) {
      if (unsaved() || busy()) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('beforeunload', warn)
    }
  })
  async function go(next, root = false) {
    if (!action && next.space === 'tools' && hrefFor(current.current) === hrefFor(next) && unsaved())
      return resetChrome()
    if (busy() || (unsaved() && !(await leaveEditor()))) return
    setAction(null)
    resetChrome()
    const same = hrefFor(current.current) === hrefFor(next)
    write(next, same || !!action, false, root ? 0 : depth + Number(!same))
  }
  function patch(values) {
    write({ ...current.current, ...values }, true)
  }
  async function back() {
    if (busy() || (unsaved() && !(await leaveEditor()))) return
    if (action || (depth > 0 && pos.current > 0)) {
      window.history.back()
    } else go(home, true)
  }
  async function open(next) {
    if (busy() || (unsaved() && !(await leaveEditor()))) return
    resetChrome()
    if (!action) write(current.current, false, true)
    setAction({ ...next, key: ++serial.current })
  }
  function replaceAction(next) {
    locks.current.dirty = false
    setAction({ ...next, key: ++serial.current })
  }
  function finish(next) {
    locks.current.dirty = false
    setAction(null)
    if (next) write(next, true, false, depth + 1)
    else if (pos.current) window.history.back()
  }
  return {
    action,
    route,
    depth,
    back,
    go,
    patch,
    finish,
    open,
    replaceAction,
    busy,
    unsaved,
    leaveEditor,
  }
}
