import { appendRows101 } from '../../domain/graph/sheet101.js'
import './inspector.css'
import { receiving100 } from './receiving100.js'
import { InlineStatus, PublicationVersion } from '../../shared/InlineStatus.jsx'
import { HandoffReview } from '../knowledge/Clarity.jsx'
import { useConfirmation } from '../../shared/Confirmation'
import { DeleteProcedure, DeletionNotice, useProcedureDeletion } from '../procedures/DeleteProcedure.jsx'
import { checkApiChanges } from '../../domain/graph/editConnections.js'
import { init100, blank100, compile100, workSize100 } from '../../domain/graph/free100.js'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import {
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Trash2,
  Save,
  Plus,
  CheckCircle2,
  AlertCircle,
  UserRound,
  Braces,
  SlidersHorizontal,
  Play,
  Undo2,
  Pencil,
  FilePenLine,
  ChevronRight,
  Upload,
} from 'lucide-react'
import { categories } from '../../domain/graph/model.js'
import { useWork, Icon, Empty, SearchBox } from '../../shared/WorkspaceUI.jsx'
import { useAction, useLoad, Wait, Message, Field } from '../../shared/ActionUI.jsx'
import {
  appendNode,
  blank,
  bind,
  outline,
  prepareDefinition,
  checkFlow,
  assertVersion,
  newId,
  sources,
} from '../../domain/graph/actions.js'
import Bindings from './Bindings.jsx'
import '../connections/connections.css'
import './author.css'
import '../connections/forms.css'
import '../connections/live.css'
import { canvasKey } from '../../shared/continuity.js'
import Desk from './Desk.jsx'
import { canRoute, project, validatePolicy } from '../../domain/graph/routing.js'
import { Surface } from '../../shared/Controls.jsx'
import { TaskStart } from './Start.jsx'
import { fromStart } from '../../domain/graph/connectionPlan.js'
import { readMethod, linksOf, external, newLink } from '../../domain/connections/plan.js'
import { FirstEntry, Paper, PasteDialog, ConnectionsView, JobSettings } from './Author.jsx'
import {
  parseWork,
  appendWork,
  attachFirst,
  catalogForEditor,
  issuesFor,
} from '../../domain/graph/editConnections.js'
import { FileText, ChevronLeft, ListTree } from 'lucide-react'

const ToolForm = React.lazy(() => import('../tools/ToolForm.jsx'))

export function Drafts({ bridge, action, replaceAction }) {
  const { Header, data } = useWork()
  const [system, setSystem] = useState(action.systemId)
  const [query, setQuery] = useState('')
  const state = useLoad(
    async (signal) => {
      const response = await bridge.inspect('state', { system_id: system }, signal)
      return response.workflows.filter((w) => w.system_id === system && w.can_manage && w.draft)
    },
    [system],
  )
  const removal = useProcedureDeletion({ reload: state.reload })
  const matches = state.value?.filter((w) =>
    w.draft.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <Header title="저장한 초안">
        <button className="btn primary" onClick={() => replaceAction({ kind: 'new', systemId: system })}>
          <Plus size={16} />
          절차 등록
        </button>
      </Header>
      <DeletionNotice removal={removal} />
      <div className="aDrafts" inert={removal.state.pending}>
        <div className="row">
          <select aria-label="관리 시스템" value={system} onChange={(e) => setSystem(e.target.value)}>
            {data.managed_systems.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <SearchBox value={query} change={setQuery} placeholder="초안 검색" primary />
        </div>
        {!state.value ? (
          <Wait state={state} inline />
        ) : matches.length ? (
          matches.map((w) => (
            <div className="draftEntry" key={w.id}>
              <button
                className="jump"
                onClick={() => replaceAction({ kind: 'edit', workflowId: w.id, systemId: system })}
              >
                <FilePenLine size={19} />
                <span>
                  <strong>{w.draft.name}</strong>
                  <small>
                    {categories[w.draft.category]} ·{' '}
                    {w.published_version
                      ? '게시 ' +
                        w.published_version +
                        '판' +
                        (w.unpublished_changes ? ' · 변경 있음' : '')
                      : '미게시'}{' '}
                    · {new Date(w.updated_at).toLocaleString('ko-KR')}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
              {w.published_version === null && (
                <DeleteProcedure item={w} removal={removal} draft busy={data.ongoing.has(w.id)} />
              )}
            </div>
          ))
        ) : (
          <Empty title={query ? '일치하는 초안이 없습니다' : '이 시스템에는 저장한 초안이 없습니다'} />
        )}
      </div>
    </>
  )
}

function checkTrialTarget(action, procedure, catalog) {
  const op = catalog.apis.find(
    (a) =>
      a.id === action.addApi &&
      a.version === action.apiTrial.version &&
      a.state === 'active' &&
      a.can_use,
  )
  const job = procedure.draft.nodes[action.jobId]
  if (
    !op ||
    job?.type !== 'j' ||
    (!action.reuse && (linksOf(job).length || job.api_binding)) ||
    (action.reuse &&
      !linksOf(job).some(
        (l) => l.id === action.reuse && l.operation_id === op.id && l.version === op.version,
      ))
  )
    throw Error('업무 절차나 API가 변경되었습니다. 연결할 작업을 다시 선택하세요.')
}

function bindInitialApi(draft, action, catalog) {
  const op = catalog.apis.find((op) => op.id === action.addApi && op.can_use && op.state === 'active')
  if (!op || (action.apiTrial && op.version !== action.apiTrial.version))
    throw Error('선택한 도구의 사용 권한과 판을 다시 확인하세요.')
  const first = outline(draft).jobs[0].node
  first.name = op.name
  if (readMethod(op)) {
    attachFirst(first, op, Object.keys(action.apiTrial?.args || {}))
    if (action.confirm104 === false) first.human_confirmation = false
  } else bind(first, op)
}

// Use only the newly authorised workspace and catalog, never the read-only graph.
function executionAccess(ws) {
  return {
    access: ws.capabilities.start_access,
    factories: ws.factories || [],
    people: ws.people || [],
  }
}

export function editorData(action, ws, cat) {
  const { workflowId = '', systemId } = action
  if (!ws.capabilities.managed_systems.includes(systemId)) throw Error('절차 작성 권한이 없습니다.')
  const procedure = workflowId ? ws.workflow : null
  if (workflowId) {
    assertVersion(procedure, action)
    if (!procedure.can_manage || !procedure.draft) throw Error('초안 편집 권한을 확인하세요.')
  }
  if (procedure && action.apiTrial) checkTrialTarget(action, procedure, cat.api_catalog)
  const draft = procedure?.draft || blank(systemId)
  if (!procedure) draft.job_order = 'sequential'
  if (!procedure && action.name101) draft.name = action.name101
  if (!procedure && action.addApi) bindInitialApi(draft, action, cat.api_catalog)
  const initial =
    procedure || action.addApi
      ? canRoute(draft, outline(draft).jobs)
        ? init100(draft, !procedure)
        : draft
      : action.kind === 'new' && action.exercise === 'receiving'
        ? receiving100(blank100(draft))
        : blank100(draft)
  // Pick the presentation when a new procedure is created, including those
  // started on the graph or from a tool. Opening a saved version is read-only
  // with respect to the presentation flag.
  if (!procedure && !action.exercise && initial.canvas100) initial.canvas100.view = 'data'
  return {
    procedure: procedure ? { ...procedure, draft: initial } : null,
    draft: initial,
    catalog: cat.api_catalog,
    execution: executionAccess(ws),
  }
}
export function Editor({
  sandbox = false,
  execution,
  procedure,
  draft,
  catalog,
  action,
  bridge,
  locks,
  finish,
  replaceAction,
  back,
}) {
  const { Header, data } = useWork()
  const request = useAction(locks)
  const [saved, setSaved] = useState(procedure)
  const [def, setDef] = useState(draft)
  const changedSystem = !sandbox && execution?.access?.system_id !== def.system_id
  const refreshed = useLoad(
    async (signal) =>
      changedSystem
        ? executionAccess(await bridge.inspect('state', { system_id: def.system_id }, signal))
        : null,
    [bridge, changedSystem, def.system_id],
  )
  const [current, pick] = useState(() => {
    const { jobs } = outline(draft)
    return (jobs.find((j) => j.node.id === action.jobId) || jobs[0])?.node.id || ''
  })
  const [compose, start] = useState(false)
  const [text, write] = useState('')
  const [panel, show] = useState(null)
  const [mobileDetail, setDetail] = useState(true)
  const [registered, added] = useState([])
  const trialSeed = useRef(action.apiTrial || null)
  const [newApi, setNewApi] = useState(() => {
    if (!procedure || !action.addApi || action.reuse) return null
    const op = catalog?.apis.find((x) => x.id === action.addApi && x.can_use && x.state === 'active')
    return op && readMethod(op) ? newLink(op, newId('link')) : null
  })
  const editorCatalog = useMemo(
    () =>
      registered.length
        ? {
            ...catalog,
            apis: [...registered, ...catalog.apis.filter((a) => !registered.some((n) => a.id === n.id))],
          }
        : catalog,
    [catalog, registered],
  )
  const ops = useMemo(
    () => catalogForEditor(editorCatalog, data.contracts),
    [editorCatalog, data.contracts],
  )
  const toolLocks = useRef({ dirty: false, pending: false })
  useEffect(() => {
    if (panel !== 'api') return
    locks.nested = toolLocks.current
    return () => {
      delete locks.nested
    }
  }, [locks, panel])
  const select = (id) => {
    pick(id)
    setDetail(true)
  }
  const registerApi = catalog?.can_manage
    ? () => {
        toolLocks.current = { dirty: false, pending: false }
        show('api')
      }
    : undefined
  const [past, remember] = useState([])
  const [future, rememberFuture] = useState([])
  // Older non-sequential, binding and change-request drafts keep their original editor.
  const [advanced, setAdvanced] = useState(() => !canRoute(draft, outline(draft).jobs))
  const [startPicker, startWithPicker] = useState(false)
  const [publish, askPublish] = useState(null)
  const paper = useRef(),
    road = useRef()
  const flow = useMemo(() => outline(def), [def])
  const { root, stages, jobs } = flow
  const { errors, wires, deps } = useMemo(() => {
    const flow = checkFlow(def)
    const p = project(outline(def), ops)
    const routeErrors = p.steps
      .map(({ key }) => ({ id: key, message: validatePolicy(p, key) }))
      .filter((x) => x.message)
    return { ...flow, errors: [...flow.errors, ...issuesFor(jobs, ops), ...routeErrors] }
  }, [def, ops, jobs])
  const step = jobs.find((j) => j.node.id === current)
  const stage = step?.stage || stages.find((s) => s.node.id === current)?.node
  const node = def.nodes[current]
  const dirty = def !== (saved?.draft || draft)
  const title = saved ? '절차 편집' : '절차 등록'
  const allowSave = !errors.length && !request.pending
  const linkCount = jobs.reduce((s, j) => s + linksOf(j.node).length + (j.node.api_binding ? 1 : 0), 0)
  function begin() {
    if (!def.name.trim()) {
      request.setError('절차 이름을 입력하세요.')
      return
    }
    const stages = parseWork(text)
    if (text.trim() && !stages.length) {
      request.setError('단계 아래에 작업을 한 줄 이상 적어 주세요.')
      return
    }
    if (stages.reduce((n, s) => n + s.jobs.length + 1, 0) > 249) {
      request.setError('단계와 작업을 합쳐 249개까지 등록할 수 있습니다.')
      return
    }
    if (stages.length) change((d) => appendWork(d, stages, true), true)
    else if (jobs.length) select(jobs[0].node.id)
    else {
      request.setError('작업을 한 줄 이상 적어 주세요.')
      return
    }
    start(false)
    write('')
    remember([])
    request.setError('')
  }
  useEffect(() => {
    paper.current?.scrollTo(0, 0)
    road.current?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest' })
  }, [current])
  const lastGroup = useRef(null)
  function endGroup() {
    lastGroup.current = null
  }
  function change(modify, pick = false, group) {
    if (locks.pending) return
    const next = structuredClone(def)
    let id
    try {
      id = modify(next)
      compile100(next)
      checkApiChanges(def, next)
    } catch (e) {
      request.setError(e.message || '연결을 다시 확인하세요.')
      return false
    }
    if (!group || lastGroup.current !== group) remember((list) => [...list.slice(-29), { def, current }])
    lastGroup.current = group
    rememberFuture([])
    setDef(next)
    locks.dirty = true
    request.setNotice('')
    request.setError('')
    if (pick) select(id)
    return true
  }
  function undo() {
    endGroup()
    const last = past.at(-1)
    if (!last) return
    rememberFuture((rows) => [...rows, { def, current }])
    setDef(last.def)
    select(last.current)
    remember(past.slice(0, -1))
    locks.dirty = last.def !== (saved?.draft || draft)
  }
  function redo() {
    endGroup()
    const last = future.at(-1)
    if (!last) return
    remember((rows) => [...rows, { def, current }])
    setDef(last.def)
    select(last.current)
    rememberFuture(future.slice(0, -1))
    locks.dirty = last.def !== (saved?.draft || draft)
  }
  const patch = (changes) => change((d) => Object.assign(current ? d.nodes[current] : d, changes))
  const addStage = () => change((d) => appendNode(d, root.id), true)
  const addJob = () =>
    change((d) => appendNode(d, stage?.id || stages.at(-1)?.node.id || appendNode(d, root.id)), true)
  function shift(delta) {
    change((d) => {
      const keys = d.nodes[node.parent].children
      const idx = keys.indexOf(current)
      keys.splice(idx, 1)
      keys.splice(idx + delta, 0, current)
    })
  }
  const ask = useConfirmation()
  async function remove() {
    const ids = [current, ...node.children]
    const affected = Object.values(def.nodes).find(
      (n) =>
        !ids.includes(n.id) &&
        (n.deps?.some((d) => ids.includes(d)) ||
          external(n).some((s) => ids.includes(s.job_id)) ||
          sources(n).some((s) => ids.includes(s.job_id)) ||
          (n.route &&
            [
              n.route.next,
              n.route.otherwise,
              n.route.empty,
              n.route.fail,
              ...(n.route.rules || []).map((r) => r.to),
            ].some((id) => ids.includes(id)))),
    )
    if (affected) {
      request.setError(affected.name + '에서 사용하는 연결을 먼저 해제하세요.')
      return
    }
    if (
      !(await ask(
        node.type === 't' ? '단계를 삭제할까요?' : '작업을 삭제할까요?',
        '초안에서 “' +
          node.name +
          '”' +
          (node.type === 't' ? ' 단계와 단계 안의 작업을' : ' 작업을') +
          ' 삭제합니다. 기존 게시본과 실행 기록은 유지됩니다.',
        '초안에서 삭제',
        true,
      ))
    )
      return
    change((d) => {
      const parent = d.nodes[node.parent]
      parent.children = parent.children.filter((k) => k !== node.id)
      for (const key of ids) delete d.nodes[key]
      return node.type === 't' ? '' : node.parent
    }, true)
  }
  async function save() {
    if (saved && !dirty) return saved
    if (errors.length) throw Error(errors[0].message)
    endGroup()
    const definition = prepareDefinition(def)
    const response = await bridge.submit(
      saved
        ? { action: 'save_draft', workflow_id: saved.id, expected_revision: saved.revision, definition }
        : { action: 'create_workflow', system_id: def.system_id, definition, expected_revision: 0 },
    )
    const workflow = response.workflow || {
      ...saved,
      draft: definition,
      revision: response.revision,
      draft_hash: response.draft_hash,
    }
    setSaved(workflow)
    setDef(workflow.draft)
    remember([])
    rememberFuture([])
    locks.dirty = false
    request.setNotice(
      sandbox
        ? '이 창에 연습용 초안을 저장했습니다.'
        : '초안을 저장했습니다. 게시 전까지 이전 게시본이 유지됩니다.',
    )
    return workflow
  }
  async function review() {
    const w = await save()
    if (sandbox) {
      request.setNotice('연습용 초안을 확인했습니다. 실제 게시와 서버 저장은 제품에서 가능합니다.')
      return
    }
    const result = await bridge.submit({
      action: 'validate_workflow',
      workflow_id: w.id,
      expected_revision: w.revision,
    })
    askPublish(result.validation)
  }
  async function post() {
    try {
      const res = await bridge.submit({
        action: 'publish_workflow',
        workflow_id: saved.id,
        expected_revision: saved.revision,
      })
      finish(
        { space: 'guide', id: saved.id, version: res.published_version },
        '게시 ' + res.published_version + '판을 열었습니다.',
      )
    } finally {
      askPublish(null)
    }
  }
  async function trial(scope) {
    const w = await save()
    replaceAction({
      kind: 'trial',
      trialScope: scope,
      systemId: w.system_id,
      workflowId: w.id,
      revision: w.revision,
      draftHash: w.draft_hash,
    })
  }
  if (compose && !advanced)
    return (
      <Surface title="절차 등록" back={back}>
        <TaskStart
          system={def.system_id}
          initial={def}
          systems={data.managed_systems}
          apis={ops.filter((o) => o.selectable)}
          locks={locks}
          back={back}
          advanced={async (system) => {
            if (
              locks.dirty &&
              !(await ask(
                '일괄 작성으로 이동할까요?',
                '작성 중인 단계와 작업을 비우고 전체 목록을 붙여넣습니다.',
                '이동',
              ))
            )
              return
            // The bulk editor starts with its own first stage and task.
            const next = blank(system)
            next.job_order = 'sequential'
            setDef(next)
            pick(outline(next).jobs[0].node.id)
            locks.dirty = false
            setAdvanced(true)
          }}
          onReady={(doc, targetId, currentId) => {
            const { d, target } = fromStart(doc, targetId || currentId)
            d.description = def.description
            d.execution_scope = def.execution_scope
            setDef(init100(d))
            pick(target)
            startWithPicker(!!targetId)
            locks.dirty = true
            start(false)
          }}
        />
      </Surface>
    )
  if (compose)
    return (
      <>
        <Header title="절차 등록" />
        <FirstEntry
          def={def}
          systems={data.managed_systems}
          patch={(values) => change((d) => Object.assign(d, values))}
          text={text}
          setText={(v) => {
            write(v)
            locks.dirty = true
          }}
          begin={begin}
          request={request}
        />
      </>
    )
  const siblings = node ? def.nodes[node.parent].children : []
  const row = (n, label, IconType) => (
    <button
      className={'aLink ' + (n?.type === 't' ? 'major' : '')}
      key={n?.id || 'meta'}
      aria-current={(n?.id || '') === current ? 'step' : undefined}
      onClick={() => {
        select(n?.id || '')
        request.setError('')
      }}
    >
      {IconType && <IconType size={15} />}
      <span>{label}</span>
      {n?.type === 't' && <Pencil size={14} />}
    </button>
  )
  return (
    <>
      {!advanced || publish ? (
        <Desk
          onList100={!saved && !jobs.length ? () => start(true) : null}
          memoryKey={canvasKey(action.workflowId, action.version ?? procedure?.published_version)}
          reviewing={
            publish && (
              <InlineStatus
                title="게시 검토"
                tag={
                  saved?.published_version ? '다음 ' + (saved.published_version + 1) + '판' : '첫 게시'
                }
                close={() => {
                  if (!locks.pending) askPublish(null)
                }}
                footer={
                  <>
                    {' '}
                    <div className="row">
                      <span className="grow" />
                      <button className="btn" onClick={() => askPublish(null)} disabled={request.pending}>
                        돌아가기
                      </button>
                      <button
                        className="btn primary"
                        disabled={request.pending || !!publish.errors.length}
                        onClick={() => request.run(post)}
                      >
                        게시하기
                      </button>
                    </div>
                  </>
                }
              >
                <div className="review83 aStack">
                  {' '}
                  <h3>{def.name}</h3>
                  <p>
                    {def.system_id} · {categories[def.category]} · {workSize100(stages, jobs.length)}
                  </p>
                  {publish.errors.map((e, i) => (
                    <p className="aMessage err" key={i}>
                      {e}
                    </p>
                  ))}
                  {publish.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                  <p>
                    새로 시작하는 업무부터 이 판을 사용합니다. 진행 중인 회차에는 기존 판이 유지됩니다.
                  </p>
                  <PublicationVersion
                    def={def}
                    previous={saved?.published}
                    flow={flow}
                    ops={ops}
                    published={saved?.published_version}
                  />
                  <HandoffReview flow={flow} ops={ops} />
                </div>
              </InlineStatus>
            )
          }
          fromHistory={action.origin83}
          {...{
            def,
            flow,
            ops,
            locks,
            back,
            newApi,
            trialSeed,
            change,
            remove,
            shift,
            save,
            review,
            trial,
            undo,
            redo,
            past,
            future,
            request,
            saved,
            dirty,
            errors,
            bridge,
            startPicker,
          }}
          sandbox={sandbox}
          endGroup={endGroup}
          systems={data.managed_systems}
          initialLink={action.reuse || !!action.addApi}
          initialPane={action.initialPane}
          execution={changedSystem ? refreshed.value : execution}
          selected={current}
          pick={select}
          consume={() => setNewApi(null)}
          register={registerApi}
          advanced={
            sandbox
              ? undefined
              : () => {
                  startWithPicker(false)
                  setAdvanced(true)
                }
          }
          paste={() => show('paste')}
        />
      ) : (
        <>
          <Header surface title={title}>
            <button
              className="btn"
              onClick={() => {
                startWithPicker(false)
                setAdvanced(false)
              }}
            >
              작업 흐름
            </button>
            <Icon
              className="aWide"
              label="실행 취소"
              disabled={!past.length || request.pending}
              onClick={undo}
            >
              <Undo2 size={16} />
            </Icon>
            <button
              className="btn"
              disabled={!allowSave || (!!saved && !dirty)}
              onClick={() => request.run(save)}
            >
              <Save size={15} />
              <span className="aWide">초안 </span>저장
            </button>
            <button
              className="btn"
              disabled={!allowSave}
              onClick={() => request.run(trial)}
              title="초안 실행"
            >
              <Play size={15} />
              초안 실행
            </button>
            <button
              className="btn primary"
              disabled={!allowSave}
              onClick={() => request.run(review)}
              title="초안 저장 후 게시 내용 확인"
            >
              <Upload size={15} />
              게시
            </button>
          </Header>
          <div className="aSurface u71-editor" data-editor71="" data-detail={mobileDetail} ref={road}>
            <div className="u71-tabs">
              <button aria-pressed={!mobileDetail} onClick={() => setDetail(false)}>
                <FileText size={16} />
                절차 작성
              </button>
              <button aria-pressed={mobileDetail} onClick={() => setDetail(true)}>
                <SlidersHorizontal size={16} />{' '}
                {step ? '작업 설정 ' + step.no : node ? '단계 편집' : '기본 정보'}
              </button>
            </div>
            <div className="u71-grid">
              <Paper
                {...{ def, saved, dirty, flow, select, current, ops, change, errors, addStage, addJob }}
                openFlow={() => show('flow')}
                paste={() => show('paste')}
              />
              <aside className="aBody u71-inspector" aria-label="작업 설정">
                <div className="u71-ih">
                  <strong>{step ? '작업 설정' : node ? '단계 편집' : '기본 정보'}</strong>
                  {step && <span className="u71-count">{step.no}</span>}
                  <span className="grow" />
                  {step && (
                    <>
                      <Icon
                        label="이전 작업"
                        disabled={jobs.indexOf(step) === 0}
                        onClick={() => select(jobs[jobs.indexOf(step) - 1].node.id)}
                      >
                        <ChevronLeft size={16} />
                      </Icon>
                      <Icon
                        label="다음 작업"
                        disabled={jobs.at(-1) === step}
                        onClick={() => select(jobs[jobs.indexOf(step) + 1].node.id)}
                      >
                        <ChevronRight size={16} />
                      </Icon>
                    </>
                  )}
                  <Icon label="기본 정보" onClick={() => select('')}>
                    <SlidersHorizontal size={15} />
                  </Icon>
                </div>
                <div className="aScroll" ref={paper}>
                  <fieldset className="aPaper" disabled={request.pending}>
                    {node && (
                      <div className="u71-name">
                        <span
                          className={
                            'u71-glyph ' + (node.api_binding || linksOf(node).length ? 'has-link' : '')
                          }
                        >
                          {!step ? (
                            <ListTree size={18} />
                          ) : node.api_binding || linksOf(node).length ? (
                            <Braces size={18} />
                          ) : (
                            <UserRound size={18} />
                          )}
                        </span>
                        <input
                          aria-label={step ? '작업 이름' : '단계 이름'}
                          className="u71-rename"
                          value={node.name}
                          placeholder="이름 입력"
                          onChange={(e) => patch({ name: e.target.value })}
                        />
                        <Pencil size={14} />
                      </div>
                    )}
                    {!node ? (
                      <>
                        <Field
                          label="절차 이름"
                          value={def.name}
                          change={(name) => patch({ name })}
                          placeholder="예) 교대 전 설비 점검"
                        />
                        <div>
                          <span className="aLabel">업무 목적</span>
                          <div className="aChoices">
                            {Object.entries(categories).map(([id, name]) => (
                              <button
                                key={id}
                                aria-pressed={id === def.category}
                                onClick={() => patch({ category: id })}
                              >
                                {name}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="aPair">
                          <Field
                            label="시스템"
                            options={data.managed_systems}
                            disabled={!!saved}
                            value={def.system_id}
                            change={(system_id) => patch({ system_id })}
                          />
                          <Field
                            label="수행 범위"
                            options={[
                              ...(!def.execution_scope ? [['', '기존 설정 유지']] : []),
                              ['system', '시스템 단위'],
                              ['factory', '공장 단위'],
                            ]}
                            value={def.execution_scope}
                            change={(execution_scope) => patch({ execution_scope })}
                          />
                        </div>
                        <Field
                          label="업무 설명"
                          value={def.description}
                          rows={3}
                          placeholder="이 절차를 언제 시작하고 무엇을 확인하나요?"
                          change={(description) => patch({ description })}
                        />
                        <Field
                          label="작업 진행"
                          value={def.job_order || 'dependencies'}
                          options={[
                            ['sequential', '등록한 순서대로'],
                            ['dependencies', '선행 조건과 담당자 확인에 따라'],
                          ]}
                          change={(job_order) => patch({ job_order })}
                        />
                        {jobs.length > 0 && (
                          <button className="link aNext" onClick={() => select(jobs[0].node.id)}>
                            첫 작업 편집
                            <ArrowRight size={15} />
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        {step ? (
                          <JobSettings
                            node={node}
                            step={step}
                            steps={jobs}
                            ops={ops}
                            patch={patch}
                            change={change}
                            ask={ask}
                            register={registerApi}
                            initial={newApi}
                            onClose={() => setNewApi(null)}
                          >
                            {(!node.mode || node.mode === 'human') && (
                              <Checklist node={node} patch={patch} />
                            )}
                            <Bindings
                              key={node.id}
                              def={def}
                              node={node}
                              catalog={editorCatalog}
                              change={(fn) => change((d) => fn(d.nodes[current]))}
                            />
                          </JobSettings>
                        ) : (
                          <Field
                            label="단계 안내"
                            rows={3}
                            value={node.instructions ?? node.description}
                            change={(instructions) => patch({ instructions })}
                          />
                        )}
                        <div className="u71-utils">
                          {step && (
                            <button className="link" onClick={() => select(stage.id)}>
                              단계 편집
                            </button>
                          )}
                          <span className="grow" />
                          <Icon
                            label="위로 이동"
                            disabled={siblings[0] === current}
                            onClick={() => shift(-1)}
                          >
                            <ArrowUp size={16} />
                          </Icon>
                          <Icon
                            label="아래로 이동"
                            disabled={siblings.at(-1) === current}
                            onClick={() => shift(1)}
                          >
                            <ArrowDown size={16} />
                          </Icon>
                          <Icon label="삭제" onClick={remove}>
                            <Trash2 size={16} />
                          </Icon>
                        </div>
                        {!step && (
                          <div className="aList">
                            <strong>단계 안의 작업</strong>
                            {jobs
                              .filter((j) => j.stage.id === current)
                              .map((j) =>
                                row(
                                  j.node,
                                  j.no + ' ' + j.node.name,
                                  j.node.api_binding ? Braces : UserRound,
                                ),
                              )}
                          </div>
                        )}
                        <details className="aDetails" key={current}>
                          <summary>선행 조건 · {node.deps?.length || 0}</summary>
                          {stages
                            .flatMap((s) =>
                              s.node.id !== node.id
                                ? [
                                    ...(s.node.id !== node.parent ? [s.node] : []),
                                    ...(s.node.id !== node.id ? s.items.map((j) => j.node) : []),
                                  ]
                                : [],
                            )
                            .filter((n) => n.id !== current)
                            .map((n) => (
                              <label className="aTick" key={n.id}>
                                <input
                                  type="checkbox"
                                  checked={node.deps?.includes(n.id) || false}
                                  disabled={[...sources(node), ...external(node)].some(
                                    (ref) => ref.job_id === n.id,
                                  )}
                                  onChange={(e) =>
                                    patch({
                                      deps: e.target.checked
                                        ? [...(node.deps || []), n.id]
                                        : node.deps.filter((id) => id !== n.id),
                                    })
                                  }
                                />
                                {n.type === 't'
                                  ? '단계 전체 · '
                                  : jobs.find((j) => j.node.id === n.id)?.no + ' '}
                                {n.name}
                                {[...sources(node), ...external(node)].some(
                                  (ref) => ref.job_id === n.id,
                                ) && ' · 결과 연결'}
                              </label>
                            ))}
                          <small>
                            선택한 단계나 작업이 끝나야 진행할 수 있습니다. 결과 연결은 API 입력에서
                            변경하세요.
                          </small>
                        </details>
                        <button className="link aNext u71-add" onClick={addJob}>
                          작업 추가
                          <Plus size={15} />
                        </button>
                      </>
                    )}
                  </fieldset>
                </div>
                <div className="u71-ifoot">
                  <button className="link u71-back" onClick={() => setDetail(false)}>
                    <ChevronLeft size={15} />
                    절차
                  </button>
                  {step && step !== jobs.at(-1) ? (
                    <>
                      <small>다음 작업</small>
                      <button
                        className="link"
                        onClick={() => select(jobs[jobs.indexOf(step) + 1].node.id)}
                      >
                        {jobs[jobs.indexOf(step) + 1].no} {jobs[jobs.indexOf(step) + 1].node.name}
                        <ArrowRight size={15} />
                      </button>
                    </>
                  ) : (
                    <button className="link" disabled={!allowSave} onClick={() => request.run(trial)}>
                      초안 실행
                      <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </aside>
            </div>
            <div className="u71-status">
              {request.pending || request.error || request.notice ? (
                <Message state={request} />
              ) : errors.length ? (
                <button className="aMessage err" onClick={() => select(errors[0].id)}>
                  <AlertCircle size={16} />
                  {errors[0].message}
                </button>
              ) : (
                <span>
                  <CheckCircle2 size={15} /> API {linkCount}개 · 결과 연결 {wires}개 · 선행 조건 {deps}개
                </span>
              )}
            </div>
          </div>
        </>
      )}
      {panel === 'flow' && (
        <ConnectionsView steps={jobs} ops={ops} select={select} close={() => show(null)} />
      )}
      {panel === 'paste' && (
        <PasteDialog
          close={() => show(null)}
          remaining={250 - Object.keys(def.nodes).length}
          apply={(stages) => {
            change((d) => appendWork(d, stages), true)
            show(null)
          }}
        />
      )}
      {panel === 'api' && (
        <React.Suspense fallback={<Wait state={{}} inline />}>
          <ToolForm
            bridge={bridge}
            action={{ kind: 'register' }}
            context={step ? step.no + ' ' + node.name : !jobs.length ? '새 절차의 첫 작업' : undefined}
            locks={toolLocks.current}
            back={async () => {
              if (
                !toolLocks.current.pending &&
                (!toolLocks.current.dirty ||
                  (await ask('API 등록을 닫을까요?', '저장하지 않은 명세는 사라집니다.', '닫기')))
              )
                show(null)
            }}
            finish={() => show(null)}
            replaceAction={() => show(null)}
            onRegistered={async (next, onlySave = false, apiTrial) => {
              show(null)
              try {
                const state = await bridge.inspect('catalog', {})
                const item = state.api_catalog.apis.find(
                  (a) => a.id === next.id && a.version === next.version,
                )
                if (!item?.can_use || item.state !== 'active') {
                  request.setNotice('API를 등록했습니다. 연결하려면 사용 권한과 활성 상태를 확인하세요.')
                  return
                }
                const service = state.api_catalog.services.find((s) => s.id === item.service_id)
                added((items) => [
                  { ...item, service: service?.name },
                  ...items.filter((x) => x.id !== item.id),
                ])
                if (onlySave || (!step && jobs.length)) {
                  request.setNotice(next.name + ' 등록 완료 · 작업을 선택해 API를 연결하세요.')
                  return
                }
                if (!readMethod(item)) {
                  request.setNotice(next.name + ' 등록 완료 · 변경 요청은 별도 작업에서 설정하세요.')
                  return
                }
                if (!jobs.length && !change((d) => appendRows101(d, [item.name]), true)) return
                trialSeed.current = apiTrial || null
                setNewApi(newLink(item, newId('link')))
                request.setNotice(next.name + ' 등록 완료 · 이 작업에 연결할 값을 확인하세요.')
              } catch {
                request.setNotice(
                  'API는 저장되었습니다. 목록을 불러오려면 초안을 저장하고 다시 열어 주세요.',
                )
              }
            }}
          />
        </React.Suspense>
      )}
    </>
  )
}
function Checklist({ node, patch }) {
  const items = node.confirmation_items || []
  if (node.result_block && !['human_confirm', 'checklist'].includes(node.result_block)) return null
  function save(values) {
    patch({ confirmation_items: values, result_block: values.length ? 'checklist' : 'human_confirm' })
  }
  return (
    <details className="aDetails">
      <summary>확인 항목 · {items.length}</summary>
      {items.map((item, i) => (
        <div key={item.id} className="row">
          <Field
            label={'항목 ' + (i + 1)}
            value={item.name}
            change={(name) => save(items.map((v) => (v.id === item.id ? { ...v, name } : v)))}
          />
          <Icon label={'항목 ' + (i + 1) + ' 삭제'} onClick={() => save(items.filter((v) => v !== item))}>
            <Trash2 size={16} />
          </Icon>
        </div>
      ))}
      <button className="link" onClick={() => save([...items, { id: newId('c'), name: '' }])}>
        <Plus size={14} />
        확인 항목 추가
      </button>
    </details>
  )
}
