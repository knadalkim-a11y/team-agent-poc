import { reviewSources, keysOf, addReviewValue } from '../../domain/reviewRefs.js'
import { useCriteria } from '../simulation/useCriteria.js'
import { useEffect, useMemo, useState, useRef } from 'react'
import { AlertCircle, X } from 'lucide-react'
import Board from '../graph/Board.jsx'
import { Panel } from './TaskPanel.jsx'
import { insertRecipient } from '../../domain/graph/free100.js'
import { pathIssues, insertAfter } from '../../domain/graph/editor.js'
import { useConfirmation } from '../../shared/Confirmation'
import { Message } from '../../shared/ActionUI.jsx'
import { appendNode, outline, checkFlow, newId } from '../../domain/graph/actions.js'
import { issuesFor, updateConnections } from '../../domain/graph/editConnections.js'
import { linksOf, makeKey, pin, sourcesFor, withLinks } from '../../domain/connections/plan.js'
import { Surface, Btn, IconBtn } from '../../shared/Controls.jsx'
import { Rules } from './Rules.jsx'
import Simulation from '../simulation/Simulation.jsx'
import { seedTrial } from '../../domain/simulation/criteria.js'
import { Trial, TrialHistory } from '../simulation/Trial.jsx'
import { canRoute, project, validatePolicy } from '../../domain/graph/routing.js'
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
  savedCheck96,
  trialPick96,
  systems,
  sandbox = false,
  endGroup,
}) {
  const [signal, bump] = useState(0)
  const [viewNode, inspect] = useState(null)
  const [trace, setTrace] = useState(null)
  const [view, switchTo] = useState(startPicker ? 'picker' : 'task')
  const [forward, setForward] = useState(null)
  const [draft, edit] = useState(null)
  const [cid, focus] = useState(typeof initialLink === 'string' ? initialLink : '')
  const [records, remember] = useState(new Map())
  const model = useMemo(() => plan(flow.jobs, ops, records), [flow, ops, records])
  const p = useMemo(() => project(flow, ops), [flow, ops])
  const supported = !!p.steps.length && canRoute(def, flow.jobs)
  const [ruleFocus, focusRule] = useState({ seq: 0 })
  const inputTrial105 = useRef(new Map())
  const [pane, choosePane] = useState(
    initialLink ? 'api' : ['trial83', 'sim95'].includes(initialPane) ? 'main' : initialPane || 'main',
  )
  const [simulation, simulate] = useState(
    initialPane === 'sim95' && supported
      ? {
          kind: 'check95',
          key: p.steps[0].key,
          id: savedCheck96,
          notice: savedCheck96 ? '검증 기준을 저장했습니다.' : '',
        }
      : initialPane === 'trial83'
        ? trialPick96 &&
          p.byId.has(trialPick96.key) &&
          (trialPick96.kind !== 'api' ||
            p.byId.get(trialPick96.key).calls.some((c) => c.l.id === trialPick96.connectionId))
          ? { kind: trialPick96.kind, key: trialPick96.key, connectionId: trialPick96.connectionId }
          : { kind: 'all', key: p.steps[0]?.key }
        : null,
  )
  const [history, showHistory] = useState(false)
  useEffect(() => {
    if (reviewing || history) expose()
  }, [!!reviewing, history])
  const [localId] = useState(() => newId('trial'))
  const recordKey = saved?.id || localId
  const checks = useCriteria(bridge, saved, ops, supported && !sandbox)
  const criterionCount = checks.cases.length
  function openCriteria(notice = '', id = '') {
    inspect(null)
    setTrace(null)
    simulate({ kind: 'check95', key: p.steps[0]?.key, notice, id })
    expose()
  }
  function trialFromCriterion(spec, assumed) {
    const seed = spec && seedTrial(p, spec, assumed)
    inspect(null)
    setTrace(null)
    simulate({
      ...seed?.pick,
      kind: seed?.pick.kind || 'all',
      key: seed?.pick.key || p.steps[0]?.key,
      add96: !seed,
      seed96: seed,
      return96: true,
    })
    expose()
  }
  async function saveCriterion(spec) {
    const w = await save()
    if (!w?.id) throw Error('초안을 저장할 수 없습니다.')
    request.setNotice('')
    try {
      await checks.persist(spec, { workflow: w })
    } catch (e) {
      throw Error('초안은 저장됐습니다. 기준은 저장하지 못했습니다. ' + e.message)
    }
    openCriteria('검증 기준을 저장했습니다.', spec.id)
  }
  function retain(item) {
    bridge.memory.trials = [{ ...item, key: recordKey }, ...(bridge.memory.trials || [])].slice(0, 20)
  }
  function startScope(kind, key, scenario = '', connectionId, preview105) {
    if (kind === 'all' && diagnostics.length) {
      request.setError('전체 시험 전에 확인해 주세요. ' + diagnostics[0].message)
      return
    }
    if (!supported) {
      if (!sandbox) request.run(() => trial())
      return
    }
    guard(() => {
      inspect(null)
      setTrace(null)
      simulate({ kind, key, scenario, connectionId, preview105 })
      expose()
    })
  }
  function closeTrial() {
    simulate(null)
    setTrace(null)
    inspect(null)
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
  const locked = new Set(
    [...model.calls.values()].flatMap((c) =>
      Object.values(c.l.inputs)
        .filter((v) => v.result && v.result.job_id === node?.id && v.result.connection_id === link?.id)
        .map((v) => v.result.field),
    ),
  )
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
  function select(id, linkId = '', page = 'main', ruleIndex) {
    if (simulation) {
      inspect({ key: id, linkId })
      return
    }
    focusRule((old) => ({ seq: old.seq + 1, index: ruleIndex }))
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
    if (target && op && links.length < 16) choose(op)
    else request.setNotice('API를 등록했습니다. 알맞은 작업에서 API 추가를 눌러 연결하세요.')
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
  function apply(result, confirmAtJob, trial105) {
    const next = links.some((l) => l.id === link.id)
      ? links.map((l) => (l.id === link.id ? link : l))
      : [...links, link]
    updateList(next, confirmAtJob)
    const key = makeKey(node.id, link.id)
    if (trial105 && op.http101) {
      const trial = Object.fromEntries(
        op.inputs
          .filter(
            (f) =>
              f.in !== 'file' &&
              !f.sensitive &&
              !f.secret &&
              link.inputs[f.name]?.input &&
              trial105[f.name] !== undefined &&
              trial105[f.name] !== '' &&
              typeof trial105[f.name] !== 'object',
          )
          .map((f) => [f.name, trial105[f.name]]),
      )
      inputTrial105.current.set(key, { trial, id: op.id, version: op.version })
    }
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
  const feedback = (request.error ||
    pending ||
    request.notice ||
    (errors.length > 0 && p.steps.length > 0 && simulation?.kind !== 'check95')) && (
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
  const trialView =
    simulation && (trace || { status: 'ready', jobs: {}, answers: {}, summary: '시험 준비' })
  const trialJob = trialView?.active
  const trialApi = trace?.onlyApi
    ? JSON.parse(trace.onlyApi)[1]
    : viewNode && viewNode.key === trialJob
      ? viewNode.linkId
      : ''
  const cancelOrBack = () => {
    if (simulation) {
      closeTrial()
      return true
    }
    if (page !== 'main') {
      cancel()
      return true
    }
    return false
  }
  return (
    <Surface
      title="업무 절차"
      back={back}
      register={simulation ? null : openRegistration}
      history={supported && !simulation ? () => guard(() => showHistory(true)) : null}
    >
      <Board
        onList100={onList100}
        memoryKey={memoryKey}
        criterionCount={criterionCount}
        checkingCriterion={simulation?.kind === 'check95'}
        openRegistrationPanel={simulation ? null : openRegistration}
        openTrialHistory={supported && !simulation ? () => guard(() => showHistory(true)) : null}
        readingView={!!(reviewing || history)}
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
          saved,
          dirty,
          sandbox,
          blocked,
          request,
          startScope,
          closeTrial,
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
        trial={trialView}
        selected={trialJob || selected}
        linkId={trialView ? trialApi : draft ? '' : link?.id}
        choose={select}
        advanced={advancedMode}
        addJob={addTask}
        paste={paste ? () => guard(paste) : undefined}
        save={() => commit(save)}
        review={() => commit(review)}
        escape={cancelOrBack}
      >
        {reviewing ||
          (history ? (
            <TrialHistory
              items={(bridge.memory.trials || []).filter((row) => row.key === recordKey)}
              close={() => showHistory(false)}
              start={() => {
                showHistory(false)
                startScope('all', step?.node.id || p.steps[0].key)
              }}
            />
          ) : simulation?.kind === 'check95' ? (
            <Simulation
              {...{ p, saved, checks, change, inspect, undo, past, dirty }}
              initial={simulation}
              selected={viewNode}
              onTrace={setTrace}
              close={closeTrial}
              advanced={trialFromCriterion}
              edit={(key, linkId) => {
                closeTrial()
                pick(key)
                focus(linkId || '')
                choosePane(
                  linkId ? 'api' : p.byId.get(key)?.node.route?.mode === 'branch' ? 'route' : 'main',
                )
                switchTo('task')
                expose()
              }}
            />
          ) : simulation ? (
            <Trial
              p={p}
              remember={retain}
              prior={model.results}
              inputTrial105={inputTrial105.current}
              reviewTrial={() => {
                closeTrial()
                commit(review)
              }}
              initial={simulation}
              backToCriteria={() => openCriteria()}
              criteriaDirty={dirty || !saved}
              criterionSource={
                saved?.published_version && !dirty && !saved?.unpublished_changes
                  ? '게시 ' + saved.published_version + '판'
                  : '초안'
              }
              saveCriterion={!sandbox ? saveCriterion : null}
              close={closeTrial}
              real={(scope) => {
                closeTrial()
                commit(() => trial(scope))
              }}
              errors={errors}
              sandbox={sandbox}
              selected={viewNode}
              onTrace={setTrace}
            />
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
                    key={ruleFocus.seq}
                    initialIndex={ruleFocus.index}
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
                    key={link.id}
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
                    rehearse={
                      supported && !draft ? () => startScope('api', node.id, '', link.id) : undefined
                    }
                    trialSeed={trialSeed}
                    patch={patch}
                    choose={select}
                    remove={disconnect}
                    deliver={showResult}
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
