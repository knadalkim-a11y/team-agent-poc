import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Braces,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Link2,
  List,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Redo2,
  Save,
  Table2,
  Undo2,
  Upload,
  Workflow,
  X,
} from 'lucide-react'
import { Editable } from '../../shared/Controls.jsx'
import { useConfirmation } from '../../shared/Confirmation'
import {
  appendCard,
  compatibleService,
  canEditCard,
  accepts,
  bindRefs,
  inputText,
  connectCard,
  fieldFor,
  isFile,
  outputReceivers114,
  selectedFile114,
  portRef,
  ports,
  sameRef,
  setMapping,
} from '../../domain/graph/cards114.js'
import { fixedFileCount, inputRefs, makeKey, labelOf } from '../../domain/connections/plan.js'

import { newId } from '../../domain/graph/actions.js'
import { copy100, drop100 } from '../../domain/graph/free100.js'
import { trialPlan } from '../../domain/graph/connectionPlan.js'
import { testRead, exchangeFor } from './testRead.js'
import { requestView } from './exchange110.js'
import { Task114, outputValues } from './Task114.jsx'
import { FilePreview, JSON114, Dialog114 } from './CardDialogs114.jsx'
import { TaskMenu116 } from './TaskMenu116.jsx'
import { Inspector116 } from './Inspector116.jsx'
import { useInspector116 } from './useInspector116.js'
import './workspace114.css'
import './workspace116.css'

export function CardHeader114({ def, change, saved, dirty, blocked, save, review, readOnly }) {
  return (
    <div className="cardHeader114">
      {readOnly ? (
        <b>{def.name}</b>
      ) : (
        <Editable
          value={def.name}
          placeholder="새 업무 절차"
          label="절차 이름"
          onChange={(name) =>
            change((d) => {
              d.name = name
            })
          }
        />
      )}
      <span>{readOnly ? '검토 중' : dirty ? '초안 편집 중' : saved ? '저장됨' : '새 절차'}</span>
      {!readOnly && (
        <>
          <button className="outline114" disabled={blocked || (!!saved && !dirty)} onClick={save}>
            <Save />
            초안 저장
          </button>
          <button className="blue114" disabled={blocked} onClick={review}>
            <Upload />
            게시 검토
          </button>
        </>
      )}
    </div>
  )
}
function Start114({ name, onName, add, graph, feedback, register }) {
  return (
    <section className="start114 dots114">
      <div>
        <div className="glyph114">
          <FileSpreadsheet />
          <ArrowRight />
          <Braces />
          <ArrowRight />
          <FileText />
        </div>
        <h1>새 업무 절차</h1>
        <p>
          첫 작업을 추가하고 API를 연결하세요.
          <br />
          실행 결과를 다음 작업의 입력으로 사용할 수 있습니다.
        </p>
        <label>
          절차 이름 <small>선택</small>
          <input
            className="field-input"
            aria-label="절차 이름"
            placeholder="예) 설비 점검 보고서"
            value={name}
            onChange={(e) => onName(e.target.value)}
            maxLength={80}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) add()
            }}
          />
        </label>
        <button className="blue114" onClick={() => add()}>
          <Plus /> 첫 작업 추가
        </button>
        {feedback}
      </div>
      <div className="graph114">
        {register && (
          <button onClick={register}>
            <Braces />
            API 등록
          </button>
        )}
        <button onClick={graph}>
          <Workflow />
          전체 그래프
        </button>
      </div>
    </section>
  )
}
function OutputPreview114({ dialog, api, close }) {
  const { value, step, call, field } = dialog
  const files = api.resultFor(step)?.files?.[field.key] || []
  const [asset, select] = useState(value)
  const [metadata, showMetadata] = useState(false)
  const index = files.indexOf(asset)
  const member = field.array ? index : undefined
  const targets = api.receivers(step, call, field, member)
  const ref = portRef(step, call, field)
  if (field.array) ref.selection = { by: 'position', index }
  const canAdd = !api.readOnly && !step.node.local_result && step.node.route?.mode !== 'end' && index >= 0
  return (
    <>
      <div className="previewActions114">
        {field.array && files.length > 1 && (
          <select aria-label="미리 볼 파일" value={index} onChange={(e) => select(files[e.target.value])}>
            {files.map((file, i) => (
              <option key={i} value={i}>
                {i + 1}. {file.name}
              </option>
            ))}
          </select>
        )}
        {canAdd && (
          <button
            className="outline114"
            onClick={() => {
              if (api.add({ ref })) close()
            }}
          >
            <ArrowRight />
            {field.array ? index + 1 + '번째 파일로' : '이 파일로'} 다음 작업 만들기
          </button>
        )}
      </div>
      <div className="line114 previewNav114">
        <div className="switch114">
          <button aria-pressed={!metadata} onClick={() => showMetadata(false)}>
            미리보기
          </button>
          <button aria-pressed={metadata} onClick={() => showMetadata(true)}>
            파일 정보 JSON
          </button>
        </div>
        <button onClick={() => api.exchange(step, 'response')}>
          전체 응답 <ArrowRight />
        </button>
      </div>
      {metadata ? (
        <pre>
          {JSON.stringify(
            {
              name: asset.name,
              size: asset.size,
              media_type: asset.media_type || field.media_type,
              base64: !!field.base64,
            },
            null,
            2,
          )}
        </pre>
      ) : (
        <FilePreview
          key={asset.id}
          asset={asset}
          sourceLabel={step.no + ' ' + step.title}
          base64={!!field.base64}
        />
      )}
      {!!targets.length && (
        <footer className="receivedBy114">
          <small>받는 작업</small>
          {targets.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                close()
                api.choose(t.key)
              }}
            >
              <Link2 /> {t.no} {t.title}
            </button>
          ))}
        </footer>
      )}
    </>
  )
}

function ReviewTable({ p, mode, api }) {
  return (
    <div className="table114">
      <table>
        <thead>
          <tr>
            {(mode === 'GSOP 표'
              ? ['단계', '작업', '수행 내용', 'API', '산출물']
              : ['가져오는 값', '받는 작업', '필요한 자료']
            ).map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {p.steps.map((s) =>
            mode === 'GSOP 표' ? (
              <tr key={s.key}>
                <td>{p.stages[s.stage - 1].name}</td>
                <td>
                  {s.no} {s.title}
                </td>
                <td>{s.node.instructions}</td>
                <td>{s.calls.map((c) => c.title).join(', ')}</td>
                <td>{s.calls.flatMap(ports).map(labelOf).join(', ')}</td>
              </tr>
            ) : (
              s.inputs.map((item, i) => (
                <tr key={s.key + i}>
                  <td>{inputText(p, item.src, api.trialFor(s)[item.name])}</td>
                  <td>
                    {s.no} {s.title}
                  </td>
                  <td>{item.label}</td>
                </tr>
              ))
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}

export function Workspace114(props) {
  const {
    p,
    def,
    choose,
    selected,
    workbench,
    request,
    model,
    change,
    blocked,
    issues,
    executionUnit,
    readingView,
    children,
    feedback,
    openRegistrationPanel,
  } = props
  const { bridge, record, records } = workbench
  const ask = useConfirmation()
  const [tree, showLeft] = useState(null)

  const [filter, show] = useState('전체')
  const [dialog, open] = useState(null)
  const [attachments, attach] = useState({})
  const [current, setCurrent] = useState('')
  const active = useRef(false),
    drag = useRef(),
    canvas = useRef()
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const [classic, setClassic] = useState(false)
  const [dragging, draggingNow] = useState(null)
  const [failure, setFailure] = useState(null)
  const graphMode = !workbench.active && !!props.drawGraph
  const readOnly = !!executionUnit || readingView
  const panel = useInspector116(selected, !readOnly && !!p.steps.length)
  const selectedStep = p.byId.get(selected) || p.steps[0]
  const detail = panel.detail
  const advancedMode = classic && graphMode
  const close = () => open(null)
  function graph() {
    props.guard(() => {
      setClassic(false)
      workbench.toggle(false)
    })
  }
  function data() {
    props.guard(() => {
      setClassic(false)
      workbench.toggle(true)
    })
  }
  function advanced(step = selectedStep) {
    props.guard(() => {
      if (step) choose(step.key)
      setClassic(true)
      workbench.toggle(false)
    })
  }
  function exitAdvanced() {
    props.guard(() => {
      if (props.page !== 'main') props.cancel()
      setClassic(false)
      workbench.toggle(false)
    })
  }
  function select(step, kind = 'task', extra = {}, display = true) {
    if (!step || readOnly) return
    choose(step.key)
    panel.select({ key: step.key, kind, connection: step.calls[0]?.l.id, ...extra }, display)
  }
  const apiInfo = (step) =>
    canEditCard(step.node) ? select(step, step.calls[0]?.op ? 'api' : 'catalog') : advanced(step)
  const details = (step) => select(step)
  const summary = () => {
    if (!readOnly) panel.summary()
  }
  const showError = (step) => select(step, 'error')
  const activeError = (step) =>
    !!failure && failure.def === def && failure.key === step.key && !resultFor(step)
  const transfers = () => open({ kind: 'table', title: '전달 목록' })
  useEffect(() => {
    if (readOnly || graphMode) return
    const card = [...(canvas.current?.querySelectorAll('.task114') || [])].find(
      (el) => el.dataset.key === selected,
    )
    card?.scrollIntoView({ block: 'nearest' })
  }, [selected, p.steps.length, graphMode, readOnly])

  const left = tree ?? panel.vw > 1230
  const side = readOnly || panel.open
  const blocking = panel.open && (panel.full || panel.small)
  const treePopup = left && panel.vw <= 1230 && !blocking

  const add = (options) => change((d) => appendCard(d, options), true)
  const rename = (key, v) =>
    change((d) => {
      if (!v.trim()) throw Error('이름을 입력하세요.')
      d.nodes[key].name = v
    })
  const trialFor = (step) =>
    Object.fromEntries(
      Object.entries(step.calls[0]?.l.inputs || {}).flatMap(([k, v]) =>
        v.input && attachments[v.input] ? [[k, attachments[v.input]]] : [],
      ),
    )
  const resultFor = (step) => step.calls[0] && props.recent.get(makeKey(step.key, step.calls[0].l.id))
  const recipients = outputReceivers114(p)
  const receivers = (step, call, field, member) =>
    recipients(step, call, field, resultFor(step)?.files?.[field.key], member)
  const lookupFor = (step) => (ref) => model.lookup(ref, step.key)
  function connect(step) {
    if (!canEditCard(step.node)) return advanced(step)
    select(step, 'catalog')
  }
  function manual(step) {
    details(step)
  }
  function output(step, label) {
    choose(step.key)
    open({ title: label ? '산출물 수정' : '산출물 추가', kind: 'output', step, label })
  }
  function editOutput(value) {
    const { label, step } = dialog
    update((d) => {
      const n = d.nodes[step.key]
      const replace = (list) => [
        ...new Set([...(list || []).filter((v) => v !== label), ...(value ? [value] : [])]),
      ]
      n.requested_outputs = replace(n.requested_outputs)
      n.manual_outputs = replace(n.manual_outputs)
      if (value) n.human_confirmation = true
    })
  }
  const pickSequence = useRef(0)
  function map(step, param, initial, pick = false) {
    if (!canEditCard(step.node)) return advanced(step)
    select(step, 'input', {
      param: param?.name,
      initial,
      pick: pick ? ++pickSequence.current : undefined,
    })
  }
  function update(fn) {
    if (change(fn)) close()
  }
  function bind(step, param, { value, refs, join, separator }, previous, keep = false) {
    let field
    const changed = change((d) => {
      const n = d.nodes[step.key]
      if (!param) {
        const items = (n.flow_inputs || []).filter((t) => !previous || !sameRef(t, previous))
        for (const r of refs || []) if (!items.some((t) => sameRef(t, r))) items.push(r)
        if (items.length > 50) throw Error('작업 하나에 담을 수 있는 산출물은 50개입니다.')
        if (items.length) n.flow_inputs = items
        else delete n.flow_inputs
        return
      }
      const source = join
        ? { join, separator }
        : refs
          ? bindRefs(p, step, step.calls[0].op, param, refs)
          : value === undefined
            ? null
            : param.in === 'file'
              ? { input: (field = newId('v')) }
              : { constant: value }
      setMapping(d, p, step.key, param, source)
      if (refs?.some((r) => r.label) && n.flow_inputs) {
        n.flow_inputs = n.flow_inputs.filter((r) => !refs.some((t) => sameRef(t, r)))
        if (!n.flow_inputs.length) delete n.flow_inputs
      }
    })
    if (changed) {
      if (field) attach((old) => ({ ...old, [field]: value }))
      if (!keep) {
        if (param) map(step, param)
        else details(step)
      }
      close()
    }
    return changed
  }
  function matches(r, step, call, f, member) {
    if (!r || !call || !f || r.job_id !== step.key || r.connection_id !== call.l.id || r.field !== f.key)
      return false
    if (!r.selection) return true
    const files = resultFor(step)?.files?.[f.key]
    return !!files?.[member] && selectedFile114(files, r.selection) === files[member]
  }
  function matchesInput(to, param, source, call, f, member) {
    return inputRefs(to.calls[0]?.l.inputs[param.name]).some((r) => matches(r, source, call, f, member))
  }
  function linked(to, param) {
    if (!panel.open) return false
    if (detail.kind === 'input') return detail.key === to.key && detail.param === param.name
    if (detail.kind !== 'output' || !selectedStep) return false
    return matchesInput(
      to,
      param,
      selectedStep,
      selectedStep.calls[0],
      { key: detail.field },
      detail.member,
    )
  }
  function lit(step, field, member) {
    if (!panel.open) return false
    if (detail.kind === 'output')
      return detail.key === step.key && detail.field === field.key && detail.member === member
    if (detail.kind !== 'input' || !detail.param || !selectedStep) return false
    return matchesInput(selectedStep, { name: detail.param }, step, step.calls[0], field, member)
  }
  function mapReceiver(to, source, call, f, member) {
    const param = to.calls[0]?.op?.inputs.find((t) => matchesInput(to, t, source, call, f, member))
    if (!canEditCard(to.node)) return advanced(to)
    show('전체')
    map(to, param)
  }
  function deliver(step, param, ref, keep = false) {
    if (readOnly || !ref || !canEditCard(step.node)) return
    if (!(p.byId.get(ref.job_id)?.index < step.index))
      return request.setError('앞 작업의 산출물만 연결할 수 있습니다.')
    if (param && !accepts(p, step.calls[0].op, param, ref))
      return request.setError('입력 형식이 맞지 않습니다. 다른 요청 항목을 선택하세요.')
    const f = fieldFor(p, ref)
    if (f?.array && !ref.selection && param && fixedFileCount(step.calls[0].op) === 1)
      return map(step, param, ref)
    if (f?.array && ref.selection?.by === 'position') {
      const files = resultFor(p.byId.get(ref.job_id))?.files?.[ref.field]
      const item = files?.[ref.selection.index]
      if (item?.named && files.filter((v) => v.name === item.name).length === 1)
        ref = { ...ref, selection: { by: 'name', name: item.name } }
    }
    return bind(step, param, { refs: [ref] }, null, keep)
  }

  function beginDrag(e, ref) {
    drag.current = ref
    draggingNow(ref)

    const root = e.currentTarget.closest('.desk79, .canvas114')
    e.currentTarget.addEventListener(
      'dragend',
      () => {
        drag.current = null
        draggingNow(null)
        root?.querySelectorAll('.drop114').forEach((el) => el.classList.remove('drop114'))
      },
      { once: true },
    )
    e.dataTransfer.setData('application/x-ees-port', 'output')
    e.dataTransfer.effectAllowed = 'copy'
  }
  function dropProps(step, param) {
    if (readOnly) return {}
    const valid =
      dragging &&
      p.byId.get(dragging.job_id)?.index < step.index &&
      (!param || accepts(p, step.calls[0].op, param, dragging))
    const src = param && step.calls[0].l.inputs[param.name]
    const occupied = src && (!src.input || trialFor(step)[param.name])
    return {
      'data-drop': dragging ? (valid ? (occupied ? 'replace' : 'connect') : 'blocked') : undefined,
      onDragOver: (e) => {
        if (!drag.current) return
        e.preventDefault()
        e.stopPropagation()
        if (valid) e.currentTarget.classList.add('drop114')
      },
      onDragLeave: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('drop114')
      },
      onDrop: (e) => {
        e.stopPropagation()
        e.preventDefault()
        ;(canvas.current || e.currentTarget.closest('.desk79'))
          ?.querySelectorAll('.drop114')
          .forEach((el) => el.classList.remove('drop114'))
        const ref = drag.current
        drag.current = null
        draggingNow(null)
        deliver(step, param, ref)
      },
    }
  }
  const requestsFor = (step) => {
    const { op, l } = step.calls[0]
    return trialPlan(op, l, trialFor(step), lookupFor(step), 100, true)
  }
  function run(step) {
    if (!canEditCard(step.node)) return advanced(step)
    apiInfo(step)
    const { op, l } = step.calls[0]
    if (!compatibleService(p, step, op))
      return request.setError('내장 데이터 조회와 외부 API는 다른 절차에 연결해 주세요.')
    if (!openRegistrationPanel) return props.startScope('api', step.key, l.id)
    const missing = op.inputs.find(
      (t) => t.required && (!l.inputs[t.name] || (l.inputs[t.name].input && !trialFor(step)[t.name])),
    )
    if (missing) return map(step, missing)
    request.run(async () => {
      const calls = requestsFor(step)
      if (!calls.length) throw Error('전달할 결과가 없습니다. 앞 작업의 결과를 확인하세요.')
      const file = op.inputs.find((t) => t.in === 'file')
      const target = [op.service, op.name].filter(Boolean).join(' · ')
      if (
        (file || calls.length > 1) &&
        !(await ask(
          file ? '파일을 전송할까요?' : '여러 건을 실행할까요?',
          target +
            '에 ' +
            calls.length +
            '회 요청합니다. ' +
            (file
              ? calls.flatMap(({ values }) => (values[file.name] || []).map((f) => f.name)).join(', ')
              : ''),
          file ? '전송' : '실행',
        ))
      )
        return
      const key = makeKey(step.key, l.id)
      setFailure(null)
      record(key, null)
      try {
        const result = await testRead({
          op,
          link: l,
          bridge,
          trial: trialFor(step),
          lookup: lookupFor(step),
          remaining: 100,
          existing: true,
          alive: () => active.current,
          notify: (i, n) => setCurrent(step.no + ' API 실행 중 · ' + i + ' / ' + n),
        })
        if (active.current) record(key, result)
      } catch (e) {
        if (active.current) {
          setFailure({ def, key: step.key, message: e.message, data: e.data110 })
          showError(step)
        }
        throw e
      } finally {
        if (active.current) setCurrent('')
      }
    })
  }
  function exchange(step, mode) {
    if (!readOnly) return select(step, 'json', { mode })
    const data = exchangeData(step, mode)
    if (data.problem) request.setError(data.problem)
    else open({ title: mode === 'request' ? '요청 JSON' : '응답 JSON', kind: 'json', value: data.value })
  }
  function exchangeData(step, kind) {
    try {
      const result = resultFor(step)
      const list = exchangeFor(result)?.map((t) => t[kind])
      const value =
        list?.length && list.every((v) => v !== undefined)
          ? list
          : kind === 'request'
            ? requestsFor(step).map((req) => requestView(step.calls[0].op, req.values))
            : result?.items?.map((it) => it.row)
      if (!value?.length) throw Error('표시할 결과가 없습니다.')
      return { value: value.length === 1 ? value[0] : value }
    } catch (e) {
      return { problem: e.message || '요청 값을 확인하세요.' }
    }
  }
  function inspect(step, call, f, asset) {
    if (readOnly) {
      const values = outputValues(resultFor(step), f)
      open({
        title: (asset && !f.array ? asset.name : labelOf(f)) + ' 미리보기',
        step,
        call,
        field: f,
        kind: asset ? 'file' : 'json',
        value: asset || (values.length === 1 ? values[0] : values),
      })
      return
    }
    const index = asset && f.array ? resultFor(step)?.files?.[f.key]?.indexOf(asset) : -1
    select(step, 'output', { field: f.key, member: index >= 0 ? index : undefined, fileId: asset?.id })
  }
  function duplicate(step) {
    if (props.locked || readOnly) return
    change((d) => copy100(d, step.key), true)
  }

  async function remove(selectedStep) {
    const key = selectedStep.key
    if (await ask('작업을 삭제할까요?', selectedStep.no + ' ' + selectedStep.title, '삭제', true))
      change((d) => {
        return drop100(d, [key])
      }, true)
  }
  async function disconnect() {
    if (await ask('API 연결을 해제할까요?', '입력 매핑과 조회 결과가 사라집니다.', '연결 해제', true))
      change((d) => connectCard(d, p, selectedStep, null))
  }
  const api = {
    output,
    selected: !readOnly && detail.kind === 'summary' ? undefined : selectedStep?.key,
    p,
    choose,
    rename,
    detail,
    panel,
    change,
    issues,
    def,
    mapReceiver,
    deliver,
    matchesInput,
    lit,
    linked,
    apiInfo,
    details,
    summary,
    activeError,
    failure,
    showError,
    advancedMode,
    exitAdvanced,
    graph,
    data,
    transfers,
    dragging,
    lookupFor,
    bind,
    disconnect,
    register: openRegistrationPanel,
    pending: request.pending,
    connectTo: (step, op, mapping) => {
      if (change((d) => connectCard(d, p, step, op, mapping)))
        select(step, 'api', { connection: undefined })
    },
    menu: (step) =>
      readOnly ? null : (
        <TaskMenu116
          step={step}
          rename={(value) => rename(step.key, value)}
          duplicate={() => duplicate(step)}
          remove={() => remove(step)}
        />
      ),
    renderShell: !readOnly && graphMode ? renderShell : null,
    exchangeData,
    map,
    inline: (step, param) => select(step, 'input', { param: param.name }, !panel.small),
    run,
    trialFor,
    resultFor,
    connect,
    manual,
    readOnly,
    exchange,
    records,
    advanced,
    add,
    dropProps,
    beginDrag,
    inspect,
    receivers,
    isShown: (f) => filter === '전체' || isFile(f) === (filter === '파일'),
  }
  const modal = dialog && (
    <Dialog114 title={dialog.title} close={close}>
      {request.error && <p role="alert">{request.error}</p>}

      {dialog.kind === 'json' && <JSON114 value={dialog.value} />}
      {dialog.kind === 'file' && <OutputPreview114 {...{ dialog, api, close }} />}
      {dialog.kind === 'table' && <ReviewTable mode={dialog.title} api={api} p={p} />}
      {dialog.kind === 'output' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const value = new FormData(e.currentTarget).get('name').trim()
            if (value) editOutput(value)
          }}
        >
          <label>
            산출물 이름
            <input name="name" defaultValue={dialog.label} maxLength={64} required />
          </label>
          <small>담당자가 확인할 결과입니다. 자동 전달할 데이터와 파일은 API 응답에서 선택하세요.</small>
          <footer>
            {dialog.label && (
              <button type="button" onClick={() => editOutput('')}>
                삭제
              </button>
            )}
            <button className="blue114" type="submit">
              적용
            </button>
          </footer>
        </form>
      )}
    </Dialog114>
  )
  if (graphMode)
    return (
      <>
        {props.drawGraph(readOnly ? undefined : api)}
        {modal}
      </>
    )
  if (!p.steps.length)
    return (
      <Start114
        register={openRegistrationPanel}
        {...{ graph, feedback, add }}
        name={def.name}
        onName={(name) =>
          change(
            (d) => {
              d.name = name
            },
            false,
            'procedure-name',
          )
        }
      />
    )
  return renderShell()
  function renderShell(graphCanvas) {
    const shown = !readOnly && panel.open
    return (
      <>
        <div className="bar114 bar116" inert={blocking || treePopup}>
          <button onClick={props.back}>‹ 업무 절차</button>
          {!readOnly && openRegistrationPanel && (
            <button onClick={openRegistrationPanel}>
              <Braces /> API 등록
            </button>
          )}
          <CardHeader114 {...props} readOnly={readOnly} />
        </div>
        <div
          className={
            'flowDesk114 work116' +
            (graphCanvas ? ' graph116' : '') +
            (left ? ' left114' : '') +
            (side ? ' right114' : '') +
            (readOnly ? ' read114' : '')
          }
        >
          {(blocking || treePopup) && (
            <button
              type="button"
              aria-label="패널 닫기"
              className="shield116"
              onClick={() => (blocking ? panel.close() : showLeft(false))}
            />
          )}
          {left && !blocking && (
            <aside className="tree114">
              <header>
                절차 구성
                <button aria-label="절차 구성 닫기" onClick={() => showLeft(false)}>
                  <PanelLeft />
                </button>
              </header>
              <nav aria-label="절차 구성">
                {p.stages.map((s, i) => (
                  <section key={s.key}>
                    <b>
                      <span>{String(i + 1).padStart(2, '0')}</span>
                      {readOnly ? (
                        s.name
                      ) : (
                        <Editable value={s.name} label="단계 이름" onChange={(v) => rename(s.key, v)} />
                      )}
                    </b>
                    {s.steps.map((t) => (
                      <button
                        key={t.key}
                        aria-current={t === selectedStep ? 'step' : undefined}
                        onClick={() => {
                          if (readOnly) choose(t.key)
                          if (!readOnly) select(t, 'task', {}, !panel.small)
                          if (panel.vw <= 1230) showLeft(false)
                        }}
                      >
                        <span>{t.no}</span>
                        {t.title}
                        {resultFor(t) ? (
                          <CheckCircle2 className="done116" />
                        ) : (
                          t.calls.length > 0 && <Braces />
                        )}
                      </button>
                    ))}
                  </section>
                ))}
                {!readOnly && (
                  <button onClick={() => add({ stage: true })}>
                    <Plus />새 단계 추가
                  </button>
                )}
              </nav>
              <footer>
                <small>
                  산출물을 필요한 자료로 끌어 놓으세요. 실행하면 연결한 서비스에 실제로 요청합니다.
                </small>
              </footer>
            </aside>
          )}
          <div className="middle114" inert={blocking || treePopup}>
            <div className="tools114">
              {!left && (
                <button aria-label="절차 구성 열기" onClick={() => showLeft(true)}>
                  <PanelLeft />
                </button>
              )}
              <nav className="tabs116 graphTabs114" aria-label="초안 보기">
                <button aria-pressed={!graphCanvas} disabled={!graphCanvas} onClick={data}>
                  <GitBranch />
                  데이터 흐름
                </button>
                {!readOnly && (
                  <button aria-pressed={!!graphCanvas} disabled={!!graphCanvas} onClick={graph}>
                    <Workflow />
                    전체 그래프
                  </button>
                )}
              </nav>
              {!readOnly && (
                <>
                  <span className="space114" />
                  <button
                    aria-label="실행 취소"
                    disabled={!props.past.length || props.locked}
                    onClick={props.undo}
                  >
                    <Undo2 />
                  </button>
                  <button
                    aria-label="다시 적용"
                    disabled={!props.future.length || props.locked}
                    onClick={props.redo}
                  >
                    <Redo2 />
                  </button>
                  <button aria-label="연결 점검" onClick={summary}>
                    <ClipboardCheck />
                    <span>연결 점검</span>
                  </button>
                  <button
                    aria-label="전체 실행"
                    className="outline114"
                    disabled={blocked}
                    onClick={() => props.startScope('all')}
                  >
                    <Play />
                    <span>전체 실행</span>
                  </button>
                  <button
                    aria-label="작업 추가"
                    className="blue114"
                    disabled={props.locked}
                    onClick={() => add()}
                  >
                    <Plus />
                    <span>작업 추가</span>
                  </button>
                  {!shown && (
                    <button aria-label="상세 패널 열기" onClick={panel.reveal}>
                      <PanelRight />
                    </button>
                  )}
                </>
              )}
              {executionUnit && (
                <button onClick={props.closeRun} disabled={executionUnit.busy}>
                  편집으로 돌아가기
                </button>
              )}
            </div>
            {!readOnly && (request.error || request.notice || request.pending || blocked) && (
              <div className="feedback114" role="status">
                {current || request.error || request.notice || issues[0]?.message || '처리 중'}
                <button
                  aria-label="안내 닫기"
                  onClick={() => {
                    request.setError('')
                    request.setNotice('')
                  }}
                >
                  <X />
                </button>
              </div>
            )}
            {graphCanvas || (
              <>
                <div
                  onClick={(e) => {
                    if (!readOnly && !e.target.closest('.task114,button,input,dialog')) summary()
                  }}
                  className="canvas114 dots114"
                  ref={canvas}
                  inert={request.pending}
                  onDragEnd={() => {
                    drag.current = null
                    draggingNow(null)
                    canvas.current
                      .querySelectorAll('.drop114')
                      .forEach((el) => el.classList.remove('drop114'))
                  }}
                >
                  {p.steps.map((t, i) => {
                    const last = p.steps[i - 1],
                      route = last?.node.route
                    return (
                      <div key={t.key} className="wrap114">
                        {i > 0 &&
                          (route && route.next !== t.key ? (
                            <button className="branch114" onClick={() => !readOnly && advanced(last)}>
                              <GitBranch />
                              {route.mode === 'branch' ? '분기 경로' : '별도 경로'}
                            </button>
                          ) : (
                            <div className="connector114" />
                          ))}
                        <Task114 api={api} step={t} />
                      </div>
                    )
                  })}
                  {!readOnly && (
                    <button className="outline114 add114" onClick={() => add()}>
                      <Plus /> 다음 작업 추가
                    </button>
                  )}
                </div>
                <footer>
                  <button onClick={() => open({ kind: 'table', title: 'GSOP 표' })}>
                    <Table2 />
                    GSOP 표
                  </button>
                  <button onClick={() => open({ kind: 'table', title: '전달 목록' })}>
                    <List />
                    전달 목록
                  </button>
                  <span className="space114" />
                  <div className="switch114">
                    {['전체', '데이터', '파일'].map((t) => (
                      <button key={t} aria-pressed={filter === t} onClick={() => show(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                </footer>
              </>
            )}
          </div>
          {readOnly ? (
            <div className="desk79 edit80 flow81 side114">
              <div className="sideSlot81">
                <div className="kept92">{children}</div>
              </div>
            </div>
          ) : (
            shown && <Inspector116 api={api} step={selectedStep} />
          )}
          {!graphCanvas && modal}
        </div>
      </>
    )
  }
}
