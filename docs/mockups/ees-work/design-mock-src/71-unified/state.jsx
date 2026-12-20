import { newLink, readMethod, withLinks } from '@app/connections/plan.js'
import { operations } from './linked.mjs'
import { registerLocal, validDocument } from './registry.mjs'
import { connected as guided, startDoc } from './gsop.mjs'
import { useState, useMemo, useRef } from 'react'
import { useConfirmation } from '@app/Confirmation'
import { useMedia } from '@app/shared.jsx'
import {
  blank,
  compute,
  allJobs,
  makeId,
  createJob,
  defaults,
  sources,
  ref,
  configure,
} from './engine.mjs'
import { cases, starterApis, latest } from './examples.mjs'
import { checkApi } from './schema.mjs'

const key = 'ees.workflow.71.drafts.v1',
  apiKey = 'ees.workflow.71.apis.v1'
const copy = (x) => JSON.parse(JSON.stringify(x))
export function entry() {
  const name = (location.pathname.split('/').filter(Boolean).at(-1) || '').replace(/\.html$/, '')
  if (/^(map|all)$/.test(name) || /[?&](?:api|scope)=/.test(location.search)) return 'map'
  return [
    'jig',
    'alarm',
    'lot',
    'blank',
    'api',
    'register',
    'run',
    'result',
    'functions',
    'practice',
    'guide',
  ].includes(name)
    ? name
    : 'jig'
}
export function readApis() {
  let saved = []
  try {
    saved = JSON.parse(localStorage.getItem(apiKey) || '[]').filter((a) => {
      try {
        checkApi(a)
        return true
      } catch {
        return false
      }
    })
  } catch {}
  return [...starterApis(), ...saved]
}
function makeState(doc, selected) {
  const steps = allJobs(doc)
  return {
    past: [],
    future: [],
    doc,
    selected: selected || (steps.find((s) => s.job.kind === 'filter') || steps[0])?.job.id,
  }
}
function initial() {
  const which = entry(),
    doc = ['jig', 'lot', 'alarm', 'run', 'result'].includes(which)
      ? guided(cases[which] ? which : 'jig')
      : startDoc('EMS', which === 'practice' ? 'jig' : undefined)
  return makeState(doc, which === 'result' ? allJobs(doc)[0].job.id : null)
}
const registryKey = 'ees.workflow.71.registered.v1'
function readRegistered() {
  try {
    const saved = JSON.parse(localStorage.getItem(registryKey) || '[]')
    return Array.isArray(saved)
      ? saved.filter(
          (v) =>
            v.id &&
            Number.isInteger(v.version) &&
            Number.isFinite(v.at) &&
            validDocument(v.doc) &&
            !v.doc.entryForm,
        )
      : []
  } catch {
    return []
  }
}
function readDrafts() {
  try {
    const items = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(items)
      ? items.filter((item) => {
          try {
            return validDocument(item?.doc)
          } catch {
            return false
          }
        })
      : []
  } catch {
    return []
  }
}
export function useGsop() {
  const ask = useConfirmation()
  const [incoming, setIncoming] = useState(null)
  const [state, set] = useState(initial),
    [modal, open] = useState(() =>
      entry() === 'run'
        ? { kind: 'trial' }
        : entry() === 'result'
          ? { kind: 'table', id: state.selected }
          : null,
    ),
    [library, shelf] = useState(readDrafts)
  const [registry, setRegistry] = useState(readRegistered)
  const [runs, log] = useState([]),
    [detail, detailSet] = useState(['jig', 'lot', 'alarm', 'result'].includes(entry())),
    [fold, collapse] = useState([])
  const [fly, setFly] = useState(null)
  const [sessionOnly, temporary] = useState(false)
  const lastChange = useRef(null)
  const { doc, selected, past, future } = state
  const [catalog, changeCatalog] = useState(readApis),
    [catalogId, selectApi] = useState(entry() === 'register' ? 'new' : 'jigs')
  const [temporaryApi, apiSession] = useState(false)
  const memory = useRef(new Map())
  const [definitions, setDefinitions] = useState(() => {
    try {
      const d = JSON.parse(localStorage.getItem('ees.71.functions') || '[]')
      return Array.isArray(d) ? d : []
    } catch {
      return []
    }
  })
  const [toolTab, setToolTab] = useState(entry() === 'functions' ? 'work' : 'api')
  function saveDefinition(def) {
    const list = [...definitions.filter((x) => x.id !== def.id), def]
    setDefinitions(list)
    try {
      localStorage.setItem('ees.71.functions', JSON.stringify(list))
      return true
    } catch {
      return false
    }
  }
  const plan = useMemo(() => compute(doc, catalog), [doc, catalog])
  const apis = latest(catalog).filter((a) => a.system === doc.system)
  const useApi = (job, api, input) => {
    const old = catalog.find((x) => ref(x) === job.api)
    const name = [defaults.api, defaults.manual, old?.name].includes(job.name) ? api.name : job.name
    if (old?.id === api.id)
      return {
        ...job,
        name,
        api: ref(api),
        args: Object.fromEntries(
          api.inputs.map((p) => [
            p.key,
            job.args?.[p.key] || { from: p.required ? 'fixed' : 'omit', value: p.value },
          ]),
        ),
      }
    return configure(
      {
        ...createJob('api', '', name),
        id: job.id,
        gate: job.gate,
        when: job.when,
        instructions: job.instructions,
        criteria: job.criteria,
      },
      input,
      api,
    )
  }
  function saveApi(api) {
    const version = Math.max(0, ...catalog.filter((x) => x.id === api.id).map((x) => x.version)) + 1
    const saved = { ...copy(api), version, custom: true }
    checkApi(saved)
    const list = [...catalog, saved]
    changeCatalog(list)
    selectApi(api.id)
    try {
      localStorage.setItem(apiKey, JSON.stringify(list.filter((a) => a.custom)))
      apiSession(false)
    } catch {
      apiSession(true)
    }
    return saved
  }
  function jobWithApi(api, input, system) {
    if (!readMethod(api)) return configure(createJob('api', '', api.name), input, api)
    const job = createJob('manual', '', api.name)
    const op = operations([api], system)[0]
    if (!op) throw Error('이 절차와 같은 시스템의 API를 선택하세요.')
    return { ...job, kind: 'linked', ...withLinks(job, [newLink(op, makeId())]) }
  }
  function bindApi(jobId, api) {
    const s = plan.steps.find((s) => s.job.id === jobId)
    if (!s) return
    if (s.job.kind === 'linked' && !readMethod(api))
      throw Error('조회 API를 연결한 작업은 유지됩니다. 변경 요청은 별도 작업으로 추가하세요.')
    if ((s.job.api_connections?.length || 0) >= 16)
      throw Error('조회 API는 한 작업에 16개까지 연결할 수 있습니다.')
    if (['manual', 'linked'].includes(s.job.kind) && readMethod(api)) {
      pick(jobId)
      close()
      const op = operations([api], doc.system)[0]
      if (op) setIncoming({ id: jobId, link: newLink(op, makeId()) })
      return
    }
    const input =
      s.job.kind === 'api' && s.job.api
        ? s.job.mode === 'once'
          ? null
          : s.input
        : sources(plan.steps.slice(0, plan.steps.indexOf(s)), 'api').at(-1)
    const mapped = useApi(s.job, api, input)
    update((d) => {
      d.stages[s.si].jobs[s.ji] = mapped
    }, jobId)
    close()
  }
  function addApi(api, stage) {
    const input = sources(
      plan.steps.filter((s) => s.si <= doc.stages.indexOf(stage)),
      'api',
    ).at(-1)
    const job = jobWithApi(api, input && api.inputs.length ? input : null, doc.system)
    update((d) => d.stages.find((s) => s.id === stage.id).jobs.push(job), job.id)
    close()
  }
  const found = plan.steps.find((x) => x.job.id === selected)
  const current = found || plan.steps[0]
  const registered = registry.find((v) => v.doc.id === doc.id)
  const currentEdition = registered && JSON.stringify(registered.doc) === JSON.stringify(doc)
  function publish() {
    const list = registerLocal(doc, registry, plan)
    if (list === registry) {
      show('published', { edition: registered })
      return
    }
    setRegistry(list)
    let session = false
    try {
      localStorage.setItem(registryKey, JSON.stringify(list))
    } catch {
      session = true
    }
    show('published', { edition: list[0], session, just: true })
  }
  const saved = library.find((d) => d.doc.id === doc.id)
  const clean = saved && JSON.stringify(saved.doc) === JSON.stringify(doc)
  const mobile = useMedia('(max-width: 865px)')
  function show(kind, args = {}) {
    open(kind ? { kind, ...args } : null)
  }
  const close = () => open(null)
  function pick(id, inspect = true, scroll = true) {
    set((old) => ({ ...old, selected: id }))
    detailSet(inspect)
    const stage = plan.steps.find((s) => s.job.id === id)?.stage
    if (stage) collapse((a) => a.filter((k) => k !== stage.id))
    if (scroll) setFly({ id })
  }
  function update(change, next, merge = '') {
    const now = Date.now()
    const same = merge && lastChange.current?.key === merge && now - lastChange.current?.when < 700
    lastChange.current = { key: merge, when: now }
    set((old) => {
      const modified = copy(old.doc)
      change(modified)
      return {
        past: same ? old.past : [...old.past.slice(-59), { doc: old.doc, selected: old.selected }],
        doc: modified,
        selected: next || old.selected,
        future: [],
      }
    })
    if (next) {
      detailSet(true)
      setFly({ id: next })
      collapse([])
    }
  }
  function timeTravel(forward) {
    const from = forward ? future : past,
      target = from.at(-1)
    if (!target) return
    lastChange.current = null
    const into = { doc, selected }
    set({
      ...target,
      past: forward ? [...past, into] : past.slice(0, -1),
      future: forward ? future.slice(0, -1) : [...future, into],
    })
    collapse([])
    setFly({ id: target.selected })
  }
  function patch(id, values, merge = '') {
    update(
      (d) => {
        const target = allJobs(d).find((s) => s.job.id === id)?.job
        if (target) Object.assign(target, values)
      },
      null,
      merge && id + '-' + merge,
    )
  }
  function changeKind(item, kind) {
    const index = plan.steps.indexOf(item),
      old = item.job
    const source = sources(plan.steps.slice(0, index), kind).at(-1)
    const job = configure(createJob(kind, '', old.name === defaults[old.kind] ? '' : old.name), source)
    job.gate = old.gate
    job.when = old.when
    job.id = old.id
    // Keep human instructions when connecting an API to a pasted GSOP.
    job.instructions = old.instructions || ''
    job.criteria = old.criteria || ''
    update((d) => {
      d.stages[item.si].jobs[item.ji] = job
    })
  }
  function append(stage, kind, name) {
    const source = sources(
      plan.steps.filter((s) => s.si <= doc.stages.indexOf(stage)),
      kind,
    ).at(-1)
    const job = configure(createJob(kind, '', name?.trim()), source)
    update((d) => d.stages.find((s) => s.id === stage.id).jobs.push(job), job.id)
    close()
  }
  function addStage(name) {
    const id = makeId()
    update((d) => d.stages.push({ id, name: name.trim(), jobs: [] }))
    detailSet(false)
    setFly({ id })
    show('add', { stage: id })
  }
  function duplicate(item) {
    const job = copy(item.job)
    job.id = makeId()
    job.name += ' 사본'
    update((d) => d.stages[item.si].jobs.splice(item.ji + 1, 0, job), job.id)
    close()
  }
  function remove(stage, item) {
    const list = item ? [item.job] : stage.jobs,
      rest = plan.steps.filter((s) => !list.includes(s.job))
    const next = rest[Math.max(0, plan.steps.indexOf(current) - 1)] || rest.at(-1)
    update(
      (d) => {
        if (item) d.stages[item.si].jobs.splice(item.ji, 1)
        else d.stages.splice(doc.stages.indexOf(stage), 1)
      },
      list.includes(current?.job) ? next?.job.id : undefined,
    )
    detailSet(false)
    close()
  }
  function move(item, delta) {
    const other = plan.steps[plan.steps.indexOf(item) + delta]
    if (!other) return
    update((d) => {
      const [moved] = d.stages[item.si].jobs.splice(item.ji, 1)
      d.stages[other.si].jobs.splice(other.ji + (delta > 0 && item.si !== other.si ? 1 : 0), 0, moved)
    }, item.job.id)
    close()
  }
  function moveStage(stage, delta) {
    const index = doc.stages.indexOf(stage)
    update((d) => {
      const [s] = d.stages.splice(index, 1)
      d.stages.splice(index + delta, 0, s)
    })
    detailSet(false)
    setFly({ id: stage.id })
    close()
  }
  function store(items) {
    shelf(items)
    try {
      localStorage.setItem(key, JSON.stringify(items))
      temporary(false)
      return true
    } catch {
      temporary(true)
      return false
    }
  }
  function save(app) {
    if (doc.entryForm) {
      saveDoc(app, doc)
      return
    }
    if (!doc.name.trim()) {
      show('basic', { save: true })
      return
    }
    saveDoc(app, doc)
  }
  function saveDoc(app, version) {
    const persisted = store([
      { doc: version, at: Date.now() },
      ...library.filter((x) => x.doc.id !== version.id),
    ])
    lastChange.current = null
    app.notify(
      persisted
        ? '이 브라우저에 초안을 저장했습니다.'
        : '브라우저 저장이 차단되어 이 탭에서만 유지됩니다.',
    )
  }
  function activate(next) {
    memory.current.set(doc.example || doc.id, state)
    memory.current.set('active:' + doc.system, state)
    set(next)
    lastChange.current = null
    detailSet(false)
    collapse([])
    setFly({ id: next.selected })
    close()
  }
  function selectSystem(system) {
    if (doc.system !== system) {
      activate(memory.current.get('active:' + system) || makeState(startDoc(system)))
    }
  }
  function load(app, version, which = 'jig', system, api) {
    const sys =
      system ||
      app.route.scope.find((id) => id === doc.system) ||
      app.route.scope.find((id) => id !== 'FDC') ||
      doc.system
    const fresh = which === 'blank'
    let next
    if (version) next = makeState(copy(version))
    else if (fresh) {
      const d = api ? blank(sys) : startDoc(sys)
      if (api) {
        d.stages[0].jobs[0] = jobWithApi(api, null, sys)
        d.name = api.name + ' 절차'
      }
      next = makeState(d)
    } else next = doc.example === which ? state : memory.current.get(which) || makeState(guided(which))
    activate(next)
    app.openEditor(next.doc.system)
  }
  async function leaveDraft(app) {
    if (
      currentEdition ||
      clean ||
      (!doc.entryForm && !past.length && doc.example) ||
      (doc.entryForm &&
        ((!doc.name.trim() && !doc.text.trim() && !doc.desc.trim()) || (!past.length && doc.seed)))
    )
      return true
    const approved = await ask(
      '작성 중인 내용을 저장하고 이동할까요?',
      '이 브라우저의 저장한 초안에서 다시 열 수 있습니다.',
      '저장 후 이동',
    )
    if (!approved) return false
    saveDoc(app, doc)
    return true
  }
  async function switchDoc(app, version, which, sys, api) {
    if ((which !== doc.example || version || !which) && !(await leaveDraft(app))) return
    load(app, version, which, sys, api)
  }
  async function restore(app, version, trial = false) {
    if (JSON.stringify(version) === JSON.stringify(doc)) {
      app.openEditor(doc.system)
      close()
    } else {
      if (!(await leaveDraft(app))) return
      load(app, version)
    }
    if (trial) show('trial')
  }
  async function resetExample() {
    if (!doc.example) return
    if (
      !clean &&
      past.length &&
      !(await ask(
        '예시를 초기화할까요?',
        '이 예시의 저장하지 않은 변경 사항을 지웁니다.',
        '초기화',
        true,
      ))
    )
      return
    activate(makeState(guided(doc.example)))
  }
  async function erase(item) {
    if (
      await ask(
        '초안을 삭제할까요?',
        item.doc.name + '의 저장본을 이 브라우저에서 삭제합니다.',
        '삭제',
        true,
      )
    )
      store(library.filter((x) => x.doc.id !== item.doc.id))
  }
  function addRun(report) {
    if (currentEdition) report = { ...report, version: registered.version }
    log((old) => [report, ...old.filter((r) => r.id !== report.id)].slice(0, 25))
  }
  function fix() {
    close()
    if (!doc.name.trim()) show('basic')
    else if (plan.invalidStage)
      show(plan.invalidStage.jobs.length ? 'stage' : 'add', { stage: plan.invalidStage.id })
    else if (plan.issue) pick(plan.issue.job.id)
  }
  return {
    doc,
    current,
    catalog,
    apis,
    saveApi,
    incoming,
    setIncoming,
    bindApi,
    addApi,
    selectSystem,
    useApi,
    catalogId,
    definitions,
    saveDefinition,
    registry,
    registered,
    currentEdition,
    publish,
    toolTab,
    setToolTab,
    selectApi,
    temporaryApi,
    switchDoc,
    restore,
    resetExample,
    leaveDraft,
    plan,
    modal,
    show,
    close,
    pick,
    patch,
    update,
    changeKind,
    append,
    addStage,
    duplicate,
    move,
    moveStage,
    remove,
    ask,
    fix,
    library,
    runs,
    addRun,
    saved,
    clean,
    sessionOnly,
    save,
    saveDoc,
    load,
    erase,
    detail,
    detailSet,
    fold,
    collapse,
    mobile,
    fly,
    setFly,
    undo: () => timeTravel(false),
    redo: () => timeTravel(true),
    canUndo: !!past.length,
    canRedo: !!future.length,
  }
}
