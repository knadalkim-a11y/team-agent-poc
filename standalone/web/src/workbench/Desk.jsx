import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import {
  ArrowDown,
  ArrowUp,
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Play,
  Plus,
  Redo2,
  Save,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UserRoundCheck,
  X,
} from 'lucide-react'
import { useMedia } from '../shared.jsx'
import { useConfirmation } from '../Confirmation'
import { Message } from '../ActionUI.jsx'
import { appendNode, outline, checkFlow, newId } from '../actions.js'
import { categories } from '../model.js'
import { issuesFor, updateConnections } from '../connections/author.js'
import { linksOf, makeKey, pin, sourcesFor, withLinks, outputFields } from '../connections/plan.js'
import { Surface, Btn, IconBtn, Select, Toggle, Editable, Flag, cls } from './Controls.jsx'
import { Outline, Canvas } from './Canvas.jsx'
import { Rules, RuleTabs } from './Rules.jsx'
import { RouteCanvas } from './Routes.jsx'
import { Trial, TrialHistory } from './Trial.jsx'
import { canRoute, project, validatePolicy } from './paths.js'
import './paths.css'
import { Lookup, ApiPicker } from './Lookup.jsx'
import { EditWanted } from './Start.jsx'
import { coverage, plan, freshLink, keyOf } from './live.js'

function Details({ node, step, patch, advanced, remove, shift, siblings, addTask, ops, report }) {
  const [goals, set] = useState(false)
  const requested = node.requested_outputs || []
  const at = siblings.indexOf(node.id)
  const label = step ? '작업' : '단계'
  const linked = !!linksOf(node).length
  const confirm = node.human_confirmation ?? linked
  return (
    <>
      {step && (
        <section className="hand-check">
          <div className="horizontal">
            <UserRoundCheck size={17} />
            <h3>담당자 확인</h3>
            <span className="fill" />
            <Toggle
              value={confirm}
              label="담당자 확인"
              onChange={(value) =>
                patch({
                  human_confirmation: value,
                  ...(!value ? { confirmation_note_required: false, manual_outputs: [] } : {}),
                })
              }
            />
          </div>
          {confirm && (
            <div className="criteria">
              <span>완료 기준</span>
              <Editable
                label="완료 기준 편집"
                placeholder="담당자가 확인할 내용 입력"
                maxLength={250}
                value={node.completion?.rule || ''}
                onChange={(rule) => patch({ completion: { ...node.completion, rule } })}
              />
              {linked && (
                <label className="live-tick">
                  <input
                    type="checkbox"
                    checked={node.confirmation_note_required || false}
                    onChange={(e) => patch({ confirmation_note_required: e.target.checked })}
                  />
                  확인 메모 필수
                </label>
              )}
            </div>
          )}
          {!linked && <small>직접 수행하는 작업은 담당자가 완료 처리합니다.</small>}
        </section>
      )}
      {step && (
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
      )}
      <details className="live-access" open={step ? undefined : true}>
        <summary>{label} 세부 설정</summary>
        <label>
          수행 내용
          <textarea
            rows={2}
            className="field-input"
            value={node.instructions || ''}
            onChange={(e) => patch({ instructions: e.target.value })}
          />
        </label>
        <div className="horizontal live-actions">
          <Btn small icon={ArrowUp} disabled={at <= 0} onClick={() => shift(-1)}>
            위로
          </Btn>
          <Btn small icon={ArrowDown} disabled={at === siblings.length - 1} onClick={() => shift(1)}>
            아래로
          </Btn>
          <Btn
            small
            icon={Plus}
            onClick={() => addTask(step ? node.parent : node.id, step ? node.id : undefined)}
          >
            작업 추가
          </Btn>
        </div>
        <div className="horizontal live-actions">
          <Btn small className="flat danger" icon={Trash2} onClick={remove}>
            {label} 삭제
          </Btn>
          <span className="fill" />
          <Btn small className="flat" onClick={advanced}>
            상세 편집
          </Btn>
        </div>
      </details>
    </>
  )
}

function Connections({ model, select }) {
  return (
    <div className="pad edge-index">
      <p className="soft">앞 결과가 연결된 입력을 선택하면 해당 API 설정으로 이동합니다.</p>
      {!model.uses && <p>아직 전달한 결과가 없습니다.</p>}
      {[...model.calls.values()].flatMap((c) =>
        Object.entries(c.l.inputs).flatMap(([name, v]) => {
          const r = v.result
          if (!r) return []
          const src = model.calls.get(keyOf(r))
          const label = src && outputFields(src.l, src.op).find((f) => f.path === r.field)?.label
          return [
            <button
              className="edge-item"
              key={makeKey(c.step.node.id, c.l.id) + name}
              onClick={() => select(c.step.node.id, c.l.id)}
            >
              <span className="edge-port">
                <small>
                  {src?.step.no} {src?.op?.name}
                </small>
                <b>{label || r.field}</b>
              </span>
              <span className="edge-delivery">
                <ArrowDown size={15} />
                {r.mode === 'each'
                  ? c.l.per === 'unique'
                    ? '같은 입력은 한 번'
                    : '행마다'
                  : r.mode === 'batch'
                    ? '목록으로'
                    : '한 건'}
              </span>
              <span className="edge-port">
                <small>
                  {c.step.no} {c.op?.name}
                </small>
                <b>{c.op?.inputs.find((p) => p.name === name)?.label || name}</b>
              </span>
            </button>,
          ]
        }),
      )}
    </div>
  )
}

export default function Desk({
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
  systems,
}) {
  const small = useMedia('(max-width:1119px)'),
    phone = useMedia('(max-width:789px)'),
    stacked = useMedia('(max-width:620px)')
  const [left, setLeft] = useState(true),
    [right, setRight] = useState(true),
    [wide, enlarge] = useState(false)
  const [drawer, slide] = useState(startPicker || initialLink ? 'right' : '')
  const [view, switchTo] = useState(startPicker ? 'picker' : 'task')
  const [forward, setForward] = useState(null)
  const [draft, edit] = useState(null)
  const [cid, focus] = useState('')
  const [records, remember] = useState(new Map())
  const model = useMemo(() => plan(flow.jobs, ops, records), [flow, ops, records])
  const p = useMemo(() => project(flow, ops), [flow, ops])
  const supported = !!p.steps.length && canRoute(def, flow.jobs)
  // Open a published procedure in the same path view used to test it.
  // A new outline still needs the insertion and reorder controls.
  const openPath =
    supported && !initialLink && (!!saved?.published_version || p.steps.some((j) => j.node.route))
  const [map, showMap] = useState(openPath)
  const [pane, choosePane] = useState(openPath ? 'path' : 'api')
  const [compact, simplify] = useState(false)
  const [drawData, dataLines] = useState(true)
  const [simulation, simulate] = useState(null)
  const [history, showHistory] = useState(false)
  const [localId] = useState(() => newId('trial'))
  const recordKey = saved?.id || localId
  function retain(item) {
    bridge.memory.trials = [{ ...item, key: recordKey }, ...(bridge.memory.trials || [])].slice(0, 20)
  }
  function startScope(kind, key, scenario = '') {
    guard(() => simulate({ kind, key, scenario }))
  }
  const testOne = supported ? (key) => startScope('job', key) : null
  const testStage = supported ? (key) => startScope('stage', key) : null
  function setPane(which) {
    choosePane(which)
    if (which === 'path') showMap(true)
    panel.current?.scrollTo(0, 0)
  }
  const ask = useConfirmation()
  const panel = useRef()
  const stage = flow.stages.find((x) => x.node.id === selected)
  const step = flow.jobs.find((x) => x.node.id === selected)
  const node = step?.node || stage?.node
  const idx = flow.jobs.indexOf(step)
  const links = linksOf(node)
  const link = draft || links.find((l) => l.id === cid) || links[0]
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
  if (link && node?.route?.connection_id === link.id) {
    for (const r of node.route.rules || []) if (r.field) locked.add(r.field)
  }
  const target =
    !!step &&
    !node.api_binding &&
    (!node.mode || ['human', 'tool'].includes(node.mode)) &&
    (!node.result_block || node.result_block === 'human_confirm')
  const existing = [...model.calls.values()].find((c) => c.op)
  const allowed = ops.filter((o) => !existing || !!existing.op.local === !!o.local)
  const context =
    view === 'edges'
      ? '결과 전달'
      : view === 'picker'
        ? 'API 찾기'
        : draft
          ? 'API 설정'
          : stage
            ? '단계 설정'
            : '작업 설정'
  const active = (small && drawer === 'left') || (phone && drawer === 'right')
  const hasLeft = small ? drawer === 'left' : left
  const hasRight = phone ? drawer === 'right' : right
  function record(key, data) {
    remember((prev) => {
      const next = new Map(prev)
      if (data) next.set(key, data)
      else next.delete(key)
      return next
    })
  }
  function expose() {
    slide(phone ? 'right' : '')
    setRight(true)
  }
  function cancel() {
    edit(null)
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
  function select(id, linkId = '') {
    guard(() => {
      pick(id)
      if (linkId || !map) choosePane('api')
      focus(linkId)
      switchTo('task')
      setForward(null)
      expose()
    })
  }
  function openPicker(id, src = null) {
    guard(() => {
      choosePane('api')
      const n = def.nodes[id]
      if (
        !n ||
        n.api_binding ||
        n.mode === 'ai' ||
        (n.result_block && n.result_block !== 'human_confirm')
      ) {
        request.setError('이 작업은 상세 편집에서 설정하세요.')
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
    patch(freshLink(operation, options, forward))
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
  useLayoutEffect(() => {
    panel.current?.scrollTo(0, 0)
  }, [selected, view, cid])
  function updateList(list) {
    change((d) => {
      const n = d.nodes[node.id]
      updateConnections(n, withLinks(n, list), ops)
      if (n.route?.connection_id && !list.some((l) => l.id === n.route.connection_id)) delete n.route
      if (!list.length) delete n.local_result
    })
  }
  function apply(result) {
    const next = links.some((l) => l.id === link.id)
      ? links.map((l) => (l.id === link.id ? link : l))
      : [...links, link]
    updateList(next)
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
            ? '이 API를 기준으로 한 실행 조건도 초기화합니다. '
            : '') +
          '등록된 API와 기존 실행 기록은 유지합니다.',
        '분리',
        true,
      ))
    )
      return
    updateList(links.filter((l) => l.id !== link.id))
    record(makeKey(node.id, link.id), null)
    focus('')
  }
  function addTask(stageId, after, source) {
    guard(() => {
      if (Object.keys(def.nodes).length >= 250) {
        request.setError('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.')
        return
      }
      change((d) => {
        if (!stageId) return appendNode(d, flow.root.id)
        const id = appendNode(d, stageId)
        if (after) {
          const siblings = d.nodes[stageId].children
          siblings.pop()
          siblings.splice(siblings.indexOf(after) + 1, 0, id)
        }
        return id
      }, true)
      focus('')
      setForward(source || null)
      choosePane('api')
      switchTo(source ? 'picker' : 'task')
      expose()
    })
  }
  function addStage() {
    guard(() => {
      if (Object.keys(def.nodes).length > 248) {
        request.setError('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.')
        return
      }
      change((d) => appendNode(d, flow.root.id), true)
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
      change((next) => Object.assign(next, d))
    })
  }
  const common = {
    flow,
    model,
    selected,
    select,
    openPicker,
    relocate,
    addTask,
    addStage,
    testOne,
    testStage,
    pathView: supported
      ? () =>
          guard(() => {
            showMap(true)
            choosePane('path')
          })
      : null,
  }
  const current = step?.node.id || stage?.items[0]?.node.id || p.steps[0]?.key
  const showRules = supported && step && !draft && view === 'task'
  const toggleLeft = () => guard(() => (small ? slide('left') : setLeft(!left)))
  const maximize = () =>
    guard(() => {
      setLeft(!left && !right)
      setRight(!left && !right)
    })
  const report = step ? coverage(node, model) : null
  const patchNode = (values) => change((d) => Object.assign(d.nodes[node.id], values))
  const changeDoc = (values) => change((d) => Object.assign(d, values))
  const advancedMode = () => guard(advanced)
  const openRegistration = register ? () => guard(register) : undefined
  const closePanel = () =>
    guard(() => {
      if (phone) slide('')
      else setRight(false)
    })
  const pending = request.pending
  const controlsDisabled = pending || !!draft || !!errors.length
  const scope = (
    <div className="scope">
      <Select
        label="시스템"
        disabled={!!saved || !!draft}
        options={systems}
        value={def.system_id}
        onChange={(system_id) => changeDoc({ system_id })}
      />
      <Select
        label="업무 분류"
        disabled={!!draft}
        options={Object.entries(categories)}
        value={def.category}
        onChange={(category) => changeDoc({ category })}
      />
    </div>
  )
  const commit = (fn) => request.run(fn)
  return (
    <Surface
      title="업무 절차"
      headerScope={stacked && scope}
      back={back}
      register={openRegistration}
      history={supported ? () => guard(() => showHistory(true)) : null}
      status={
        <>
          <small className="hide-narrow">
            {dirty || draft ? '저장 전' : saved ? '저장한 초안' : '새 절차'}
          </small>
          <Btn small icon={SlidersHorizontal} onClick={advancedMode}>
            상세 편집
          </Btn>
        </>
      }
    >
      <div
        className="screen76 work"
        onKeyDown={(e) => {
          if (e.key !== 'Escape' || e.defaultPrevented) return
          if (draft || view !== 'task' || active) {
            e.preventDefault()
            e.stopPropagation()
            if (draft || view !== 'task') cancel()
            else slide('')
          }
        }}
      >
        <div className="workbar">
          <Btn className="flat back" icon={ChevronLeft} onClick={back}>
            절차 목록
          </Btn>
          <span className="vline" />
          {!stacked && scope}
          <h1>
            <Editable
              value={def.name}
              label="절차 이름 변경"
              onChange={(name) => guard(() => changeDoc({ name }))}
            />
          </h1>
          <div className="fill" />
          <div className="work-tools">
            <div className="history">
              <IconBtn
                icon={Undo2}
                disabled={!past.length || pending || !!draft}
                label="실행 취소"
                onClick={undo}
              />
              <IconBtn
                icon={Redo2}
                disabled={!future.length || pending || !!draft}
                label="다시 실행"
                onClick={redo}
              />
            </div>
            <Btn
              className="new-doc"
              aria-label="초안 저장"
              icon={Save}
              disabled={controlsDisabled || (!!saved && !dirty)}
              onClick={() => commit(save)}
            >
              <span>초안 </span>저장
            </Btn>
            <Btn
              className="run"
              icon={Play}
              disabled={controlsDisabled}
              onClick={() => (supported ? startScope('all', current) : commit(trial))}
            >
              시험 실행
            </Btn>
            <Btn
              primary
              className="review-btn"
              icon={Check}
              disabled={controlsDisabled}
              onClick={() => commit(review)}
            >
              게시 검토
            </Btn>
          </div>
        </div>
        {(request.error || request.pending || request.notice || errors.length > 0) && (
          <div className="live-feedback">
            {request.error || request.pending || request.notice ? (
              <Message state={request} />
            ) : (
              <button className="amber" onClick={() => errors[0].id && select(errors[0].id)}>
                <AlertCircle size={15} />
                {errors[0].message}
              </button>
            )}
            {!pending && (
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
        )}
        <div
          className={cls('desk', wide && 'wide-panel', hasLeft && 'has-left', hasRight && 'has-right')}
        >
          {active && (
            <button className="scrim" aria-label="패널 닫기" onClick={() => guard(() => slide(''))} />
          )}
          {hasLeft && <Outline {...common} drawer={small} paste={() => guard(paste)} />}
          {supported && map ? (
            <RouteCanvas
              {...{
                p,
                flow: p,
                current,
                startScope,
                testOne,
                testStage,
                left: hasLeft,
                right: hasRight,
                focus: !phone && !hasLeft && !hasRight,
                toggleLeft,
                toggleRight: expose,
                toggleFocus: maximize,
                collapsed: compact,
                compact: simplify,
                links: drawData,
                showLinks: dataLines,
                select: (id, next) =>
                  guard(() => {
                    select(id)
                    choosePane(next || 'path')
                  }),
                edit: () =>
                  guard(() => {
                    showMap(false)
                    choosePane('api')
                  }),
              }}
            />
          ) : (
            <Canvas
              {...common}
              left={hasLeft}
              right={hasRight}
              phone={phone}
              toggleLeft={() => guard(() => (small ? slide('left') : setLeft(!left)))}
              toggleRight={expose}
              maximize={() =>
                guard(() => {
                  setLeft(!left && !right)
                  setRight(!left && !right)
                })
              }
              edges={() =>
                guard(() => {
                  switchTo('edges')
                  expose()
                })
              }
            />
          )}
          {hasRight && (
            <aside
              className={cls('inspector', phone && 'open-sheet', showRules && 'rules78')}
              aria-label={context}
            >
              <div className="strip">
                {(view !== 'task' || draft) && (
                  <IconBtn icon={ChevronLeft} label="작업 설정으로" onClick={cancel} />
                )}
                <h2>{context}</h2>
                {step && view !== 'edges' && <Flag>{step.no}</Flag>}
                <span className="fill" />
                {step && !draft && view === 'task' && (
                  <div className="stepper">
                    <IconBtn
                      icon={ChevronUp}
                      label="이전 작업"
                      disabled={idx <= 0}
                      onClick={() => select(flow.jobs[idx - 1].node.id)}
                    />
                    <IconBtn
                      icon={ChevronDown}
                      label="다음 작업"
                      disabled={idx + 1 >= flow.jobs.length}
                      onClick={() => select(flow.jobs[idx + 1].node.id)}
                    />
                  </div>
                )}
                {!phone && (
                  <IconBtn
                    icon={wide ? Minimize2 : Maximize2}
                    label={wide ? '작업 설정 축소' : '작업 설정 확장'}
                    onClick={() => enlarge(!wide)}
                  />
                )}
                <IconBtn icon={phone ? X : PanelRightClose} label="작업 설정 닫기" onClick={closePanel} />
              </div>
              <div className="inspector-content scroll" ref={panel} key={selected}>
                {view === 'edges' ? (
                  <Connections model={model} select={select} />
                ) : !node ? (
                  <div className="pad">단계나 작업을 선택하세요.</div>
                ) : view === 'picker' && step ? (
                  <ApiPicker
                    node={node}
                    ops={allowed}
                    forward={forward}
                    choose={choose}
                    register={openRegistration}
                    advanced={advancedMode}
                  />
                ) : (
                  <div className="task-pane">
                    <section className={cls('task-name', draft && 'concise')}>
                      {draft ? (
                        <>
                          <h3>{node.name}</h3>
                          <span className="fill" />
                          <button
                            disabled={pending}
                            onClick={() => {
                              cancel()
                              switchTo('picker')
                            }}
                          >
                            API 변경
                          </button>
                        </>
                      ) : (
                        <>
                          <Editable
                            value={node.name}
                            label={step ? '작업 이름 변경' : '단계 이름 변경'}
                            className="sub-heading"
                            onChange={(name) => patchNode({ name })}
                          />
                          {!links.length && (
                            <Editable
                              className="edit-description"
                              maxLength={1024}
                              label="수행 내용 편집"
                              value={node.instructions || ''}
                              placeholder="수행 내용 추가"
                              onChange={(instructions) => patchNode({ instructions })}
                            />
                          )}
                        </>
                      )}
                    </section>
                    {showRules && <RuleTabs pane={pane} setPane={setPane} api={!!links.length} />}
                    {showRules && pane !== 'api' ? (
                      <Rules
                        {...{
                          p,
                          k: node.id,
                          pane,
                          setPane,
                          change,
                          select,
                          patch: patchNode,
                          api: (id) => {
                            if (id) focus(id)
                            setPane('api')
                          },
                        }}
                      />
                    ) : (
                      <>
                        {!draft && target && report?.gaps.length > 0 && (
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
                        {target && op ? (
                          <Lookup
                            key={link.id}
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
                            apiTest={!!register}
                            patch={patch}
                            choose={select}
                            remove={disconnect}
                            navigate={(id, src) =>
                              id === 'new' ? addTask(node.parent, node.id, src) : openPicker(id, src)
                            }
                          />
                        ) : (
                          step &&
                          !(target && report?.gaps.length) && (
                            <div className="unwired">
                              <h3>{target ? 'API로 조회하기' : '상세 작업 설정'}</h3>
                              <p>
                                {target
                                  ? node.requested_outputs?.length
                                    ? '필요한 결과 · ' + node.requested_outputs.join(' · ')
                                    : '조회할 정보가 있으면 등록된 API에서 찾을 수 있습니다.'
                                  : '기존 연결과 실행 조건을 유지합니다. 상세 편집에서 확인하세요.'}
                              </p>
                              {target ? (
                                <Btn primary icon={Plus} onClick={() => openPicker(node.id)}>
                                  API 추가
                                </Btn>
                              ) : (
                                <Btn onClick={advancedMode}>상세 편집 열기</Btn>
                              )}
                            </div>
                          )
                        )}
                        {!draft && (target || stage) ? (
                          <Details
                            {...{ node, step, ops, remove, shift, addTask, report }}
                            patch={patchNode}
                            advanced={advancedMode}
                            siblings={def.nodes[node.parent].children}
                          />
                        ) : null}
                      </>
                    )}
                  </div>
                )}
              </div>
              {showRules && pane !== 'api' && (
                <div className="pathFoot">
                  <Btn className="flat" onClick={closePanel}>
                    닫기
                  </Btn>
                  <div className="fill" />
                  <Btn primary icon={Play} onClick={() => testOne(node.id)}>
                    이 작업만 시험
                  </Btn>
                </div>
              )}
            </aside>
          )}
        </div>
        {history && (
          <TrialHistory
            items={(bridge.memory.trials || []).filter((row) => row.key === recordKey)}
            close={() => showHistory(false)}
            start={() => {
              showHistory(false)
              startScope('all', current)
            }}
          />
        )}
        {simulation && (
          <Trial
            p={p}
            remember={retain}
            initial={simulation}
            close={() => simulate(null)}
            real={(scope) => {
              simulate(null)
              commit(() => trial(scope))
            }}
            errors={errors}
          />
        )}
      </div>
    </Surface>
  )
}
