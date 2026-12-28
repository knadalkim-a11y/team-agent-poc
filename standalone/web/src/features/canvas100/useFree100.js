import { useEffect, useCallback, useMemo, useRef, useState } from 'react'
import {
  add100,
  control100,
  copy100,
  drop100,
  insert100,
  membership100,
  rawJobs,
  reach100,
  renameGroup100,
  stageGroups100,
  successors100,
} from '../../domain/graph/free100.js'
import { availableRepairs, repairPlan } from '../../domain/graph/data98.js'
import { splicePlan101 } from '../../domain/graph/sheet101.js'
import { stepsOut } from '../../domain/graph/routing.js'

export function useFree100(ctx, design, board) {
  const { def, p, f, trial, locked, readingView, request, guard, change, choose, writing, pop } = ctx
  const [selected, setSelected] = useState([])
  const [multi, multiple] = useState(false)
  const [pending, arm] = useState(null)
  const [panel, show] = useState(null)
  const [folded, fold] = useState([])
  const [readTrace, setReadTrace] = useState(null)
  const [note, notify] = useState('')
  const [dragging, setDragging] = useState('')
  const [editing, setEditing] = useState(false)
  const commands = useRef({})
  const editable = !!def?.canvas100 && !trial && !locked && !readingView
  const groups = useMemo(() => stageGroups100(p), [p])
  const selectedKeys = selected.filter((k) => f.byJob[k])
  const next = useMemo(() => successors100(rawJobs(def)), [def])
  const focus = ctx.j?.job.id
  const notice = (msg) => notify({ msg })
  const blocked = () => !editable || design.checkForm()
  function dismiss() {
    show(null)
    arm(null)
    multiple(false)
    setSelected([])
    setEditing(false)
    setDragging('')
    notify('')
  }
  function check() {
    if (editing && panel) {
      notice('오른쪽 설정을 적용하거나 취소해 주세요.')
      ctx.openPanel(true)
      ctx.focusMap(false)
      return true
    }
    return false
  }
  function clear() {
    dismiss()
    design.close()
    pop(null)
    writing(null)
  }
  useEffect(() => {
    if (!editable) {
      dismiss()
      fold([])
    }
  }, [editable])
  useEffect(() => {
    if (design.mode || ctx.popup?.kind) dismiss()
  }, [design.mode, ctx.popup?.kind])
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => notify(''), 4200)
    return () => clearTimeout(id)
  }, [note])
  useEffect(() => {
    if (panel?.from && !f.byJob[panel.from]) dismiss()
    if (pending && !f.byJob[pending.from]) arm(null)
  }, [p])
  function expose() {
    ctx.openPanel(true)
    ctx.focusMap(false)
    pop(null)
  }
  function open(kind, item = {}) {
    if (blocked() || check()) return
    guard(() => {
      clear()
      expose()
      if (item.from) choose(item.from, '', 'main')
      show({ kind, ...item })
    })
  }
  function commit(fn, key = '', text = '', rename = false, stay = false) {
    if (blocked()) return false
    let ok = false
    guard(() => {
      let dest = key
      ok =
        change((d) => {
          const result = fn(d)
          if (typeof result === 'string') dest = result
        }) === true
      if (!ok) return
      clear()
      if (!stay) choose(dest, '', 'main')
      if (rename && dest) {
        writing({ key: dest, before: '작업 ' + (f.jobs.length + 1) })
        requestAnimationFrame(() => commands.current.locate?.(dest, true))
      }
      if (text) notice(text)
    })
    return ok
  }
  const repairs = useMemo(
    () => (ctx.issues.length && editable ? availableRepairs(def, p.ops) : []),
    [def, p.ops, ctx.issues.length, editable],
  )
  function repair(item) {
    const plan = repairPlan({ draft: def }, p.ops, [item])
    commit(
      (d) => {
        Object.assign(d, plan.draft)
      },
      item.k,
      '조회 결과가 없는 경로에서는 처음 입력한 ' + item.match.label + ' 값을 사용합니다.',
    )
  }
  const findGroup = (id) => groups.find((g) => g.keys.includes(id))
  const place = (at, except) => commands.current.place?.(at, except) || at
  function snapshot(d) {
    Object.assign(d.canvas100.xy, commands.current.positions?.() || {})
  }
  function add(at = null, from = '', g = '') {
    if (blocked() || check()) return
    const pos = place(at || commands.current.next?.(from || focus))
    if (g) fold((l) => l.filter((k) => k !== g))
    commit(
      (d) => {
        snapshot(d)
        return add100(d, '', pos, g)
      },
      '',
      f.jobs.length
        ? '새 작업을 놓았어요. 아래 연결점에서 다음 작업으로 이으세요.'
        : '첫 작업이 시작점입니다. 이름을 입력해 주세요.',
      true,
    )
  }
  function more(from, edge, at) {
    if (!from || !f.byJob[from]) return add()
    const exits = f.byJob[from].job.exits.filter((a) => a.to)
    if (!edge && new Set(exits.map((a) => a.to)).size > 1) {
      open('line', { from, ids: [], to: '', adding: true })
      return
    }
    const ids = edge?.ids || exits.map((e) => e.id)
    const to = edge?.to || exits[0]?.to || ''
    if (!edge && f.byJob[from].job.route.mode === 'branch') {
      open('line', { from, ids: [], to: '', adding: true })
      return
    }
    const pt = at || commands.current.between?.(from, to)
    commit(
      (d) => {
        const manual = at || Object.keys(d.canvas100.xy).length
        if (manual) snapshot(d)
        const key = insert100(
          d,
          from,
          ids.length ? ids : ['ok'],
          to,
          '',
          manual ? place(pt || commands.current.next?.(from)) : null,
        )
        return key
      },
      '',
      to ? '두 작업 사이에 추가했어요.' : '연결된 다음 작업을 추가했어요.',
      true,
    )
  }
  function errorFor(from, to) {
    if (!to) return ''
    if (from === to) return '같은 작업에는 연결할 수 없어요.'
    if (reach100(next, to).has(from))
      return '이미 이 작업으로 이어지는 경로예요. 순환하는 선은 만들 수 없어요.'
    return ''
  }
  function begin(from, ids = [], to = '') {
    if (blocked() || check()) return
    if (pending?.from === from) {
      arm(null)
      return
    }
    guard(() => {
      clear()
      choose(from, '', 'main')
      if (ctx.phone) ctx.openPanel(false)
      arm({ from, ids, to })
      if (ctx.narrow && ctx.popup?.kind === 'tree') pop(null)
    })
  }
  function connect(spec, to) {
    if (!spec || blocked() || !to) return
    const { from } = spec
    const problem = errorFor(from, to)
    if (problem) {
      arm(null)
      notice(problem)
      return
    }
    const n = f.byJob[from].job
    const exits = n.exits
    const ids = spec.ids || []
    if (spec.to === to || (!ids.length && exits.some((a) => a.to === to))) {
      notice('이미 연결된 경로입니다. 선을 눌러 조건을 바꿀 수 있어요.')
      arm(null)
      return
    }
    if (!ids.length && n.route.mode === 'branch') {
      open('line', { from, to: '', proposed: to, ids: [] })
      return
    }
    if (!ids.length && n.route.mode === 'next' && n.route.next) {
      open('fork', { from, to, original: n.route.next })
      return
    }
    const joining = f.byJob[to]?.job.incoming.some((a) => a.from !== from)
    commit(
      (d) => control100(d, from, to, ids.length ? ids : ['ok']),
      from,
      joining
        ? '합류를 연결했어요. 선택한 경로에서 한 번만 실행합니다.'
        : f.byJob[from].job.title + ' → ' + f.byJob[to].no + ' ' + f.byJob[to].job.title,
    )
  }
  function detach(spec) {
    const { from, ids } = spec
    commit((d) => control100(d, from, '', ids), from, '선을 끊었어요. 작업은 그대로 남습니다.')
  }
  function toggle(id) {
    if (blocked() || check()) return
    if (!multi) {
      clear()
      multiple(true)
      setSelected([...new Set([focus, id].filter(Boolean))])
      return
    }
    setSelected((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]))
  }
  function startMulti() {
    if (blocked() || check()) return
    if (multi) {
      dismiss()
      return
    }
    clear()
    multiple(true)
    if (focus) setSelected([focus])
    if (ctx.phone) ctx.openPanel(false)
  }
  function group(keys = selectedKeys) {
    if (!keys.length) {
      startMulti()
      return
    }
    open('group', { keys })
  }
  function saveGroup(keys, name, id) {
    if (!name.trim()) return
    commit(
      (d) => {
        if (id) renameGroup100(d, id, name)
        else membership100(d, keys, name)
      },
      keys[0],
      name.trim() + ' · ' + keys.length + '개 작업을 묶었어요.',
    )
  }
  function ungroup(g) {
    commit(
      (d) => {
        membership100(d, g.keys, '')
      },
      g.keys[0],
      '단계만 풀었어요. 연결과 작업은 유지됩니다.',
    )
  }
  const flip = useCallback((id) => {
    fold((list) => (list.includes(id) ? list.filter((g) => g !== id) : [...list, id]))
  }, [])
  function unfold(key) {
    const id = findGroup(key)?.id
    if (id) fold((list) => list.filter((g) => g !== id))
  }
  function move(delta, keys) {
    if (!editable || check() || design.checkForm()) return
    const positions = commands.current.positions?.() || {}
    const changed = keys.filter((k) => positions[k])
    if (!changed.length || (!delta.x && !delta.y)) return
    const ok = change((d) => {
      Object.assign(d.canvas100.xy, positions)
      for (const k of changed) {
        const base = positions[k]
        d.canvas100.xy[k] = {
          w: base.w,
          x: Math.round(base.x + delta.x),
          y: Math.round(base.y + delta.y),
        }
      }
    })
    if (ok && !multi && keys.length === 1 && focus !== keys[0]) choose(keys[0], '', 'main')
    if (ok && panel && !editing) show(null)
  }
  function reset() {
    if (check() || blocked()) return
    commit(
      (d) => {
        d.canvas100.xy = {}
        d.canvas100.bends = {}
      },
      focus,
      '연결을 따라 정렬했어요. 실행 순서는 그대로입니다.',
      false,
      true,
    )
    fold([])
    requestAnimationFrame(() => commands.current.home?.())
  }
  function duplicate(key = focus) {
    if (!key) return
    const pt = place(commands.current.next?.(key))
    commit(
      (d) => {
        snapshot(d)
        return copy100(d, key, pt)
      },
      '',
      '설정만 복사했어요. 필요한 경로에 연결하세요.',
      true,
    )
  }
  function remove(keys = multi ? selectedKeys : [focus]) {
    if (!keys.length || !keys[0]) return
    open('remove', { keys })
  }
  function erase(keys, join = null) {
    commit(
      (d) => {
        if (!join) return drop100(d, keys)
        const plan = splicePlan101(d, keys)
        if (!plan || plan.from !== join.from || plan.to !== join.to)
          throw Error('앞뒤 작업이 바뀌었어요. 연결을 다시 확인해 주세요.')
        drop100(d, keys)
        control100(d, plan.from, plan.to)
        return plan.to
      },
      '',
      join
        ? '앞뒤 작업을 연결했어요. 실행 취소로 되돌릴 수 있습니다.'
        : '작업을 삭제했어요. 실행 취소로 되돌릴 수 있습니다.',
    )
  }
  function key(e) {
    if (e.target.closest('input,select,textarea,[contenteditable=true]')) return false
    if (e.key === 'Escape' && (pending || multi || panel)) {
      clear()
      return true
    }
    if (!editable || design.mode || ctx.popup) return false
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (panel?.kind === 'line' && panel.ids.length) detach(panel)
      else if (focus || multi) remove()
      else return false
      return true
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
      group(multi ? selectedKeys : focus ? [focus] : [])
      return true
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && focus) {
      duplicate()
      return true
    }
    if ((e.metaKey || e.ctrlKey) && ['y', 'z'].includes(e.key.toLowerCase())) {
      if (check()) return true
      dismiss()
    }
    return false
  }
  return {
    repairs,
    repair,
    readTrace,
    setReadTrace,
    editable,
    commands,
    selected: selectedKeys,
    multi,
    multiple,
    setSelected,
    pending,
    panel,
    folded,
    note: note?.msg,
    notice,
    editing,
    setEditing,
    dragging,
    setDragging,
    dismiss,
    check,
    open,
    clear,
    commit,
    add,
    more,
    errorFor,
    begin,
    connect,
    detach,
    group,
    saveGroup,
    ungroup,
    groups,
    findGroup,
    flip,
    unfold,
    reset,
    toggle,
    startMulti,
    move,
    remove,
    erase,
    duplicate,
    key,
  }
}
