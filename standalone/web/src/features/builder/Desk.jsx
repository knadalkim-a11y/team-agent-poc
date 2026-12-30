import { reviewSources, keysOf, addReviewValue } from '../../domain/reviewRefs.js'
import { useGraphRun, RunPanel } from '../execution/RunControls.jsx'
import { ProcedureRunPanel } from '../execution/WholePanel.jsx'
import { traceRun } from '../execution/RunMap.jsx'
import { DataInspector } from '../../shared/dataflow/Inspector.jsx'
import { withEntrances } from '../../domain/execution/scope.js'
import { canStartAt } from '../../domain/graph/actions.js'
import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, X } from 'lucide-react'
import Board from '../graph/Board.jsx'
import { Panel } from './TaskPanel.jsx'
import { insertRecipient } from '../../domain/graph/free100.js'
import { pathIssues, insertAfter } from '../../domain/graph/editor.js'
import { useConfirmation } from '../../shared/Confirmation'
import { Message } from '../../shared/ActionUI.jsx'
import { appendNode, outline, checkFlow, newId } from '../../domain/graph/actions.js'
import { issuesFor, updateConnections } from '../../domain/graph/editConnections.js'
import { inputRefs, linksOf, makeKey, pin, sourcesFor, withLinks } from '../../domain/connections/plan.js'
import { Surface, Btn, IconBtn } from '../../shared/Controls.jsx'
import { Rules } from './Rules.jsx'
import { canRoute, canExecuteInline, project, validatePolicy } from '../../domain/graph/routing.js'
import './paths.css'
import { Lookup, ApiPicker } from './Lookup.jsx'
import { EditWanted } from './Start.jsx'
import { coverage, plan, freshLink } from '../../domain/graph/connectionPlan.js'

function Wanted({ node, ops, patch, report }) {
  const [goals, set] = useState(false)
  const requested = node.requested_outputs || []
  return (
    <section className="wanted-pad">
      <div className="wanted-head">
        <h3>필요한 결과</h3>
        <span className="fill" />
        <Btn className="flat tinted" small onClick={() => set(!goals)}>
          {goals ? '닫기' : requested.length ? '수정' : '추가'}
        </Btn>
      </div>
      {goals ? (
        <EditWanted
          labels={requested}
          setLabels={(requested_outputs) =>
            patch({
              requested_outputs,
              manual_outputs: report.manual.filter((v) => requested_outputs.includes(v)),
            })
          }
          hints={ops.filter((a) => a.selectable).flatMap((a) => a.fields.map((f) => f.label))}
          close={() => set(false)}
        />
      ) : (
        requested.length > 0 && (
          <div className="wanted-marks">
            {requested.map((n) => {
              const manual = report.manual.includes(n)
              const used = !manual && !report.gaps.includes(n)
              return manual ? (
                <button
                  key={n}
                  className="byhand"
                  title="직접 확인 해제"
                  onClick={() => patch({ manual_outputs: report.manual.filter((v) => v !== n) })}
                >
                  {n} · 직접 확인 <X size={13} />
                </button>
              ) : (
                <span key={n} className={used ? '' : 'missing'}>
                  {n} · {used ? '연결' : '미연결'}
                </span>
              )
            })}
          </div>
        )
      )}
    </section>
  )
}

export default function Desk({
  onList100,
  memoryKey,
  reviewing,
  fromHistory,
  def,
  flow,
  ops,
  selected,
  pick,
  locks,
  back,
  register,
  advanced,
  newApi,
  trialSeed,
  consume,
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
  paste,
  bridge,
  startPicker,
  initialLink,
  initialPane,
  execution,
  systems,
  sandbox = false,
  endGroup,
}) {
  const [signal, bump] = useState(0)
  const [view, switchTo] = useState(startPicker ? 'picker' : 'task')
  const [forward, setForward] = useState(null)
  const [draft, edit] = useState(null)
  const [cid, focus] = useState(typeof initialLink === 'string' ? initialLink : '')
  const [lastExecution, retain] = useState(null)
  const [cards, setCards] = useState(
    () =>
      !sandbox &&
      !initialLink &&
      !initialPane &&
      !startPicker &&
      !newApi &&
      (!flow.jobs.length || def.canvas100?.view === 'data'),
  )
  const [records, remember] = useState(new Map())
  const model = useMemo(() => plan(flow.jobs, ops, records), [flow, ops, records])
  // Actual editor responses are display-only here. Never pass a run's file
  // reference or a manually substituted scoped result to another API.
  const recent = lastExecution?.definition === def ? lastExecution.responses : model.results
  const p = useMemo(() => withEntrances(project(flow, ops)), [flow, ops])
  const supported = !!p.steps.length && canRoute(def, flow.jobs)
  const inlineRun = supported && canExecuteInline(def, flow.jobs)
  const [panelFocus, focusPanel] = useState({ seq: 0 })
  const [pane, choosePane] = useState(
    initialLink ? 'api' : ['trial83', 'sim95'].includes(initialPane) ? 'main' : initialPane || 'main',
  )
  const [editorId] = useState(() => newId('editor'))
  const proc = useMemo(
    () => ({
      id: editorId,
      version: 0,
      system_id: def.system_id,
      name: def.name,
      graph_execution: inlineRun,
      byId: new Map(p.steps.map((s) => [s.key, s.node])),
    }),
    [editorId, def, p, inlineRun],
  )
  const unit = useGraphRun({
    proc,
    base: {
      proc,
      p,
      ops,
      definition: def,
      supported,
      canStart: !sandbox && canStartAt(execution?.access, def.system_id),
      factories: (execution?.factories || []).filter((x) =>
        canStartAt(execution.access, def.system_id, x.id),
      ),
      people: execution?.people || [],
      saveDraft: async () => {
        retain(null)
        remember(new Map())
        return save()
      },
    },
    pick: (n) => n && pick(n.id),
    resetFocus: expose,
  })
  useEffect(() => {
    if (reviewing) expose()
  }, [!!reviewing])
  useEffect(() => {
    if (unit.issue) request.setError(unit.issue)
  }, [unit.issue])
  const running = !!unit.target
  const run = unit.display?.run
  const trace = useMemo(
    () =>
      !running
        ? null
        : run
          ? traceRun(run, flow, p)
          : { status: 'ready', jobs: {}, answers: {}, summary: '입력 확인' },
    [running, run, flow, p],
  )
  function startScope(kind, key, connectionId) {
    if (unit.busy || sandbox) return
    if (!inlineRun) {
      if (kind === 'all') guard(() => request.run(() => trial()))
      return
    }
    if (errors.length || (kind === 'all' && diagnostics.length)) {
      request.setError('실행 전에 확인해 주세요. ' + (errors[0] || diagnostics[0]).message)
      expose()
      return
    }
    guard(() => {
      request.setError('')
      request.setNotice('')
      unit.open(kind === 'all' ? { kind, key: p.steps[0].key } : { kind, key, connectionId })
    })
  }
  function closeRun() {
    if (unit.busy) return
    if (unit.calls.length) {
      const responses = new Map()
      for (const call of unit.calls) {
        if (call.status === 'succeeded') responses.set(makeKey(call.key, call.id), call)
      }
      retain({ definition: def, responses })
    }
    unit.close()
    focus('')
    choosePane('main')
    switchTo('task')
    expose()
  }
  const ask = useConfirmation()
  const stage = flow.stages.find((x) => x.node.id === selected)
  const step = flow.jobs.find((x) => x.node.id === selected)
  const node = step?.node || stage?.node
  const idx = flow.jobs.indexOf(step)
  const links = linksOf(node)
  const link = draft || links.find((l) => l.id === cid) || (pane === 'api' ? links[0] : undefined)
  const op = link && pin(ops, link)
  const prior = step
    ? sourcesFor(
        flow.jobs.slice(0, idx),
        node,
        Math.min(...[links.findIndex((l) => l.id === link?.id)].filter((i) => i >= 0), links.length),
        ops,
      )
    : []
  const locked = new Set()
  if (link && node) {
    // A staged output is still referenced even before the receiving API is chosen.
    for (const { node: consumer } of flow.jobs) {
      const refs = linksOf(consumer).flatMap((c) => Object.values(c.inputs).flatMap(inputRefs))
      for (const ref of [...refs, ...(consumer.flow_inputs || [])]) {
        if (ref.job_id === node.id && ref.connection_id === link.id) locked.add(ref.field)
      }
    }
  }
  if (link && node?.route?.connection_id === link.id && !node.route.judge) {
    for (const r of node.route.rules || []) if (r.field) locked.add(r.field)
  }
  const target =
    !!step &&
    !node.api_binding &&
    (!node.mode || ['human', 'tool'].includes(node.mode)) &&
    (!node.result_block || ['human_confirm', 'checklist'].includes(node.result_block))
  const existing = [...model.calls.values()].find((c) => c.op)
  const allowed = ops.filter((o) => !existing || !!existing.op.local === !!o.local)
  // Field references for the recipient stay valid when columns are edited.
  if (link && node)
    for (const s of p.steps) {
      for (const a of reviewSources(s.node))
        if (a.job_id === node.id && a.connection_id === link.id) {
          for (const k of keysOf(a).length ? keysOf(a) : link.outputs || []) locked.add(k)
        }
    }
  function record(key, data) {
    retain(null)
    remember((prev) => {
      const next = new Map(prev)
      if (data) next.set(key, data)
      else next.delete(key)
      return next
    })
  }
  function expose() {
    bump((n) => n + 1)
  }
  function cancel() {
    edit(null)
    focus('')
    choosePane('main')
    setForward(null)
    switchTo('task')
    locks.dirty = dirty
    request.setError('')
  }
  function guard(fn) {
    if (locks.pending) return
    if (draft) {
      request.setError('오른쪽의 API 설정을 적용하거나 취소한 뒤 이동하세요.')
      expose()
      return
    }
    request.setError('')
    fn()
  }
  function select(id, linkId = '', page = 'main', ruleIndex, exchange) {
    if (running) {
      if (linkId || p.byId.get(id)?.calls.length) {
        unit.inspectData(null, { job: id, ...(linkId ? { id: makeKey(id, linkId) } : {}) })
      } else unit.returnToRun()
      return
    }
    focusPanel((old) => ({
      seq: old.seq + 1,
      index: ruleIndex,
      exchange: exchange && { ...exchange, key: makeKey(id, linkId) },
    }))
    pick(id)
    choosePane(linkId ? 'api' : page)
    focus(linkId)
    switchTo('task')
    setForward(null)
  }
  function openPicker(id, src = null) {
    guard(() => {
      choosePane('api')
      const n = def.nodes[id]
      if (
        !n ||
        n.api_binding ||
        n.mode === 'ai' ||
        (n.result_block && !['human_confirm', 'checklist'].includes(n.result_block))
      ) {
        request.setError('이 작업은 도구와 판정 설정에서 확인하세요.')
        return
      }
      // A forwarded result edits the recipient's existing request, never a second call.
      const existing = linksOf(n)[0]
      if (existing) {
        select(id, existing.id)
        setForward(src)
        expose()
        return
      }
      pick(id)
      setForward(src)
      switchTo('picker')
      expose()
    })
  }
  function patch(link) {
    locks.dirty = true
    request.setError('')
    request.setNotice('')
    edit(link)
  }
  function choose(operation) {
    if (!target) return
    if (links.length) {
      request.setError('이미 연결된 API가 있습니다. 다른 API는 새 작업에 연결하세요.')
      return
    }
    const options = sourcesFor(flow.jobs.slice(0, idx), node, links.length, ops)
    if (node.inputs?.some((f) => f.purpose === 'evidence')) {
      request.setError(
        '이 작업은 확인용 파일을 받습니다. 파일 첨부를 해제하거나 별도 조회 작업을 사용하세요.',
      )
      return
    }
    choosePane('api')
    const next = freshLink(operation, options, forward)
    if (newApi) {
      const seed = trialSeed?.current
      const used =
        seed?.id === operation.id && seed?.version === operation.version ? Object.keys(seed.args) : []
      for (const param of operation.inputs) {
        if (!param.prior && !next.inputs[param.name] && used.includes(param.name))
          next.inputs[param.name] = { input: newId('v') }
      }
    }
    patch(next)
    switchTo('task')
    expose()
  }
  useEffect(() => {
    if (!newApi) return
    const op = allowed.find((o) => o.id === newApi.operation_id && o.version === newApi.version)
    if (target && op && !links.length) choose(op)
    else request.setNotice('API를 등록했습니다. 비어 있는 작업에서 API 연결을 눌러 선택하세요.')
    consume()
  }, [newApi])
  function linkReview(target, source) {
    const call = p.byId.get(source.job_id)?.calls?.find((c) => c.l.id === source.connection_id)
    target.review_source = addReviewValue(target, source, call)
    delete target.review_hidden
    target.human_confirmation = true
  }
  function showResult(to, source) {
    guard(() => {
      const n = def.nodes[to]
      if (!n || !source || !p.byId.has(source.job_id)) return
      if (!change((next) => linkReview(next.nodes[to], source))) return
      select(to)
      expose()
    })
  }
  function setReviewFields(to, source) {
    guard(() => {
      if (!def.nodes[to]) return
      change((next) => {
        const target = next.nodes[to]
        if (source) {
          target.review_source = source
          delete target.review_hidden
        } else {
          delete target.review_source
          target.review_hidden = true
        }
      })
    })
  }
  function updateList(list, confirmAtJob) {
    change((d) => {
      const n = d.nodes[node.id]
      const connectionChange = withLinks(n, list)
      if (
        typeof confirmAtJob === 'boolean' &&
        !linksOf(n).length &&
        list.length === 1 &&
        !n.review_source &&
        !n.confirmation_notes &&
        !n.manual_outputs?.length
      )
        connectionChange.human_confirmation = confirmAtJob
      updateConnections(n, connectionChange, ops)
      if (n.route?.connection_id && !n.route.judge && !list.some((l) => l.id === n.route.connection_id))
        delete n.route
      if (!list.length) delete n.local_result
    })
  }
  function apply(result, confirmAtJob) {
    if (links.length && !links.some((l) => l.id === link.id)) {
      request.setError('이미 연결된 API가 있습니다. 다른 API는 새 작업에 연결하세요.')
      return
    }
    const next = links.length ? links.map((l) => (l.id === link.id ? link : l)) : [link]
    updateList(next, confirmAtJob)
    const key = makeKey(node.id, link.id)
    record(key, result)
    focus(link.id)
    edit(null)
    setForward(null)
    switchTo('task')
  }
  async function disconnect() {
    if (
      locked.size ||
      !(await ask(
        '작업에서 API를 분리할까요?',
        op.name +
          '의 연결을 초안에서 제거합니다. ' +
          (node.route?.connection_id === link.id
            ? node.route.judge || node.route.mode === 'next'
              ? '담당자 판정과 다음 작업은 유지합니다. '
              : '이 API의 조회 결과를 기준으로 한 실행 조건은 초기화합니다. '
            : '') +
          '등록된 API와 기존 실행 기록은 유지합니다.',
        '분리',
        true,
      ))
    )
      return
    updateList(links.filter((l) => l.id !== link.id))
    record(makeKey(node.id, link.id), null)
    cancel()
  }
  function addTask(stageId, after, source, review) {
    guard(() => {
      if (Object.keys(def.nodes).length >= 250) {
        request.setError('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.')
        return
      }
      const added = change((d) => {
        if (after && (source || review)) {
          const id = insertRecipient(d, p, after)
          if (review) {
            const next = d.nodes[id]
            next.name = (review.label || review.path).slice(0, 76) + ' 확인'
            linkReview(next, {
              job_id: after,
              connection_id: link.id,
              field: review.path,
              label: review.label,
            })
          }
          return id
        }
        if (!stageId) return appendNode(d, flow.root.id)
        const id = appendNode(d, stageId)
        if (after) {
          const siblings = d.nodes[stageId].children
          siblings.pop()
          siblings.splice(siblings.indexOf(after) + 1, 0, id)
          insertAfter(d, p, after, id)
        }
        return id
      }, true)
      if (!added) return
      focus('')
      setForward(source || null)
      choosePane('main')
      switchTo(source ? 'picker' : 'task')
      expose()
    })
  }
  function addStage(after) {
    guard(() => {
      if (Object.keys(def.nodes).length > 248) {
        request.setError('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.')
        return
      }
      change((d) => {
        const key = appendNode(d, flow.root.id)
        if (after) {
          const list = d.nodes[flow.root.id].children
          list.pop()
          list.splice(list.indexOf(after) + 1, 0, key)
        }
        return key
      }, true)
      focus('')
      choosePane('main')
      switchTo('task')
      setForward(null)
      expose()
    })
  }
  function relocate(kind, id, to, parent) {
    guard(() => {
      const n = def.nodes[id]
      if (!n || id === to || n.type !== (kind === 'stage' ? 't' : 'j')) return
      const d = structuredClone(def)
      const owner = d.nodes[kind === 'stage' ? flow.root.id : parent]
      if (!owner) return
      const previous = d.nodes[n.parent]
      previous.children = previous.children.filter((k) => k !== id)
      owner.children.splice(to ? owner.children.indexOf(to) : owner.children.length, 0, id)
      d.nodes[id].parent = owner.id
      const newMap = project(outline(d), ops)
      if (
        newMap.steps.some((j) => validatePolicy(newMap, j.key)) ||
        issuesFor(outline(d).jobs, ops).length ||
        checkFlow(d).errors.some((e) => e.message.includes('순환'))
      ) {
        request.setError('연결된 입력보다 먼저 결과를 얻을 수 있도록 작업을 배치하세요.')
        return
      }
      change((next) => {
        Object.assign(next, d)
        return id
      }, true)
    })
  }

  const report = step ? coverage(node, model) : null
  const patchNode = (values) =>
    change(
      (d) => Object.assign(d.nodes[node.id], values),
      false,
      node.id + '/' + Object.keys(values).join(),
    )
  const advancedMode = advanced ? () => guard(advanced) : undefined
  const openRegistration = register ? () => guard(register) : undefined
  const pending = request.pending
  const blocked = pending || !!draft || !!errors.length
  const feedback = !running &&
    (request.error || pending || request.notice || (errors.length > 0 && p.steps.length > 0)) && (
      <div className="live-feedback">
        {request.error || pending || request.notice ? (
          <Message state={request} />
        ) : (
          <button
            className="amber"
            onClick={() =>
              errors[0].id &&
              guard(() => {
                select(errors[0].id)
                expose()
              })
            }
          >
            <AlertCircle size={15} />
            {errors[0].message}
          </button>
        )}
        {!pending && (request.error || request.notice) && (
          <IconBtn
            small
            icon={X}
            label="안내 닫기"
            onClick={() => {
              request.setError('')
              request.setNotice('')
            }}
          />
        )}
      </div>
    )
  const commit = (fn) => request.run(fn)
  const page = !step
    ? 'main'
    : view === 'picker'
      ? 'picker'
      : draft || link
        ? 'api'
        : pane === 'api'
          ? 'main'
          : pane
  const diagnostics = useMemo(
    () => (!p.steps.length ? [] : [...errors, ...(supported ? pathIssues(p, false, def.judgments) : [])]),
    [errors, supported, p, def.judgments],
  )
  const moveApi = (delta) =>
    guard(() => {
      if (!link) return
      const list = structuredClone(links)
      const at = list.findIndex((l) => l.id === link.id)
      if (at < 0 || at + delta < 0 || at + delta >= list.length) return
      list.splice(at + delta, 0, list.splice(at, 1)[0])
      const test = structuredClone(def)
      const n = test.nodes[node.id]
      updateConnections(n, withLinks(n, list), ops)
      if (issuesFor(outline(test).jobs, ops).length) {
        request.setError('연결한 입력이 앞 API의 결과를 사용하는지 확인하세요.')
        return
      }
      updateList(list)
    })
  const shiftSafe = (delta) => {
    const owner = def.nodes[node.parent]
    const i = owner.children.indexOf(node.id)
    const before = owner.children[delta > 0 ? i + 2 : i - 1] || ''
    relocate(step ? 'job' : 'stage', node.id, before, owner.id)
  }
  const extra = target ? (
    <div className="native81">
      {report?.gaps.length > 0 && (
        <section className="live-gap">
          <b>
            <AlertCircle size={15} />
            {report.missing.length ? '가져오지 못한 항목' : '값이 비어 있는 항목'}
          </b>
          <p>{report.gaps.join(' · ')}</p>
          <div className="horizontal">
            <Btn small onClick={() => openPicker(node.id)}>
              API 찾기
            </Btn>
            <Btn
              small
              className="flat"
              onClick={() =>
                patchNode({
                  manual_outputs: [...report.manual, ...report.gaps],
                  human_confirmation: true,
                  confirmation_note_required: true,
                })
              }
            >
              직접 확인으로 지정
            </Btn>
          </div>
        </section>
      )}
      {node.requested_outputs?.length ? (
        <Wanted {...{ node, ops, report }} patch={patchNode} />
      ) : (
        <details className="wanted85">
          <summary>필요한 결과 지정</summary>
          <Wanted {...{ node, ops, report }} patch={patchNode} />
        </details>
      )}
    </div>
  ) : null
  const cancelOrBack = () => {
    if (running) {
      if (unit.io) unit.hideInspection()
      else closeRun()
      return true
    }
    if (page !== 'main') {
      cancel()
      return true
    }
    return false
  }
  const showCards = cards && !draft && !newApi && view === 'task' && !!def.canvas100
  return (
    <Surface title="업무 절차" back={back} register={running ? null : openRegistration}>
      <Board
        workbench={
          !sandbox && def.canvas100
            ? { active: showCards, toggle: setCards, bridge, record, records, flow }
            : null
        }
        onList100={onList100}
        memoryKey={memoryKey}
        executionUnit={running ? unit : null}
        recent={recent}
        openRegistrationPanel={running ? null : openRegistration}
        readingView={!!reviewing}
        fromHistoryView={fromHistory}
        {...{
          p,
          def,
          guard,
          issues: diagnostics,
          model,
          ops,
          systems,
          supported,
          inlineRun,
          saved,
          dirty,
          sandbox,
          blocked,
          request,
          startScope,
          closeRun,
          signal,
          page,
          change,
          endGroup,
          undo,
          redo,
          past,
          future,
          remove,
          moveApi,
          relocate,
          addStage,
          feedback,
          patchNode,
          node,
          step,
          target,
          cancel,
          back,
          openPicker,
        }}
        shift={shiftSafe}
        canCopy={supported}
        locked={pending || !!draft}
        warnLocked={() => request.setError('API 설정을 먼저 적용하거나 취소하세요.')}
        trial={trace}
        selected={unit.ioJob || unit.activeKey || selected}
        linkId={running ? unit.motion?.call.id : draft ? '' : link?.id}
        choose={select}
        advanced={advancedMode}
        addJob={addTask}
        paste={paste ? () => guard(paste) : undefined}
        save={() => commit(save)}
        review={() => commit(review)}
        escape={cancelOrBack}
      >
        {reviewing ||
          (running ? (
            <div className="editorExecution inspector79" data-inspecting={unit.io ? 'yes' : undefined}>
              {unit.io && <DataInspector unit={unit} proc={proc} />}
              {unit.target.kind === 'all' ? (
                <ProcedureRunPanel key={unit.revision} proc={proc} unit={{ ...unit, close: closeRun }} />
              ) : (
                <RunPanel key={unit.revision} proc={proc} unit={{ ...unit, close: closeRun }} />
              )}
            </div>
          ) : (
            <Panel extra={extra}>
              {view === 'picker' && step ? (
                <ApiPicker
                  node={node}
                  ops={allowed}
                  forward={forward}
                  choose={choose}
                  register={openRegistration}
                  advanced={advancedMode}
                />
              ) : step && ['route', 'data'].includes(page) ? (
                <div className="task-pane rules78">
                  <Rules
                    key={panelFocus.seq}
                    initialIndex={panelFocus.index}
                    p={p}
                    k={node.id}
                    pane={page === 'route' ? 'path' : 'data'}
                    setPane={(k) => choosePane(k === 'path' ? 'route' : k)}
                    change={change}
                    select={select}
                    patch={patchNode}
                    api={(id) => select(node.id, id || links[0]?.id)}
                  />
                </div>
              ) : step && link && op ? (
                <div className="task-pane">
                  <Lookup
                    createBranch={(route) => {
                      patchNode({ route })
                      select(node.id, '', 'route', route.rules.length - 1)
                    }}
                    newHuman={(field) => addTask(node.parent, node.id, null, field)}
                    key={makeKey(node.id, link.id)}
                    initialExchange={panelFocus.exchange}
                    changeApi={
                      draft
                        ? () => {
                            cancel()
                            switchTo('picker')
                          }
                        : null
                    }
                    procedure={p}
                    {...{
                      op,
                      model,
                      prior,
                      link,
                      step,
                      forward,
                      apply,
                      cancel,
                      draft,
                      locked,
                      request,
                      bridge,
                      record,
                      openPicker,
                    }}
                    apiTest={!!register && !sandbox}
                    runApi={
                      inlineRun && !draft && !sandbox && !register
                        ? () => startScope('api', node.id, link.id)
                        : undefined
                    }
                    trialSeed={trialSeed}
                    patch={patch}
                    choose={(id, api, exchange) => select(id, api, 'main', undefined, exchange)}
                    remove={disconnect}
                    deliver={showResult}
                    setReviewFields={supported ? setReviewFields : undefined}
                    navigate={(id, src) =>
                      id === 'new' ? addTask(node.parent, node.id, src) : openPicker(id, src)
                    }
                  />
                </div>
              ) : (
                <p className="pad">연결한 API와 접근 권한을 확인하세요.</p>
              )}
            </Panel>
          ))}
      </Board>
    </Surface>
  )
}
