import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Braces,
  CheckCircle2,
  ClipboardCheck,
  Eye,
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
  Settings2,
  Table2,
  Trash2,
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
  accepts,
  bindRefs,
  inputText,
  connectCard,
  displayRef,
  fieldFor,
  isFile,
  outputReceivers114,
  portRef,
  ports,
  sameRef,
  setMapping,
} from '../../domain/graph/cards114.js'
import { inputRefs, makeKey, labelOf, valueText } from '../../domain/connections/plan.js'
import { size99 } from '../../shared/fileExchange99.js'
import { newId } from '../../domain/graph/actions.js'
import { drop100 } from '../../domain/graph/free100.js'
import { trialPlan } from '../../domain/graph/connectionPlan.js'
import { testRead, exchangeFor } from './testRead.js'
import { requestView } from './exchange110.js'
import { Task114, outputValues } from './Task114.jsx'
import {
  Catalog114,
  Mapping114,
  FilePreview,
  JSON114,
  Dialog114,
  TypeIcon,
  inputName,
} from './CardDialogs114.jsx'
import './workspace114.css'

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
            게시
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
function Overview({ p, api, step, remove, disconnect, change }) {
  const c = step.calls[0],
    op = c?.op
  const { map, connect, manual, inspect, trialFor, advanced, choose } = api
  const next = p.byId.get(step.node.route ? step.node.route.next : p.steps[step.index + 1]?.key)
  const result = api.resultFor(step)
  const stale = c && !result && api.records.has(makeKey(step.key, c.l.id))
  const trial = trialFor(step)
  return (
    <>
      <div className="identity114">
        <Braces />
        <span>
          {step.no} · {p.stages[step.stage - 1]?.name}
        </span>
        <Editable value={step.title} label="작업 이름" onChange={(v) => api.rename(step.key, v)} />
      </div>
      <section>
        <h3>
          연결 API <small>{step.calls.length} / 1</small>
        </h3>
        {step.calls.length > 1 || step.node.api_binding ? (
          <button onClick={() => advanced(step)}>기존 연결 설정</button>
        ) : !op ? (
          <button className="outline114" onClick={() => connect(step)}>
            <Plus /> API 연결
          </button>
        ) : (
          <>
            <div className="service114">
              <div>
                <b>{c.title}</b>
                <small>
                  <span className="method114" data-method={op.method}>
                    {op.method}
                  </span>{' '}
                  {op.service?.replace(' · ' + op.method + ' ', ' ')} · v{op.version}
                </small>
              </div>
              <button onClick={() => connect(step)}>API 변경</button>
            </div>
            <div className="line114 runState114">
              {result ? (
                <span>
                  <CheckCircle2 />
                  {result.status === 'skipped' ? '건너뜀' : '실행 성공'}
                </span>
              ) : (
                <small>{stale ? '재실행 필요' : '실행 전'}</small>
              )}
              <button
                className="blue114"
                aria-label={result ? '선택한 작업 다시 실행' : '선택한 작업 API 실행'}
                onClick={() => api.run(step)}
              >
                <Play />
                {result ? '다시 실행' : 'API 실행'}
              </button>
            </div>
            <div className="line114 confirmLine114">
              <label>
                <input
                  type="checkbox"
                  checked={step.node.human_confirmation !== false}
                  disabled={
                    !!(
                      step.node.review_source ||
                      step.node.manual_outputs?.length ||
                      step.node.confirmation_items?.length ||
                      step.node.route?.judge ||
                      step.node.confirmation_note_required
                    )
                  }
                  onChange={(e) =>
                    change((d) => {
                      d.nodes[step.key].human_confirmation = e.target.checked
                    })
                  }
                />{' '}
                실행 후 담당자 확인
              </label>
              <button onClick={disconnect}>연결 해제</button>
            </div>
          </>
        )}
        <button onClick={() => manual(step)}>{step.node.instructions || '작업 내용'}</button>
      </section>
      <section>
        <h3>
          <Link2 />
          {op ? '요청 항목' : '작업 INPUT'}{' '}
          <small>{(op?.inputs.length || 0) + (step.node.flow_inputs?.length || 0)}</small>
          {op && step.calls.length === 1 && (
            <button aria-label="선택한 작업 요청 JSON" onClick={() => api.exchange(step, 'request')}>
              <Braces /> 요청 JSON
            </button>
          )}
        </h3>
        {op?.inputs.map((t) => (
          <button key={t.name} className="detailItem114" onClick={() => map(step, t)}>
            <TypeIcon field={t.in === 'file' ? { type: 'file' } : t} />
            <span>
              <b>
                {inputName(op, t)}
                {t.required && <sup aria-label="필수"> *</sup>}
              </b>
              <small>{inputText(p, c.l.inputs[t.name], trial[t.name])}</small>
            </span>
            <span>
              {c.l.inputs[t.name] && (!c.l.inputs[t.name].input || trial[t.name]) ? '변경' : '연결'}
            </span>
          </button>
        ))}
        {step.node.flow_inputs?.map((r, i) => (
          <button className="choice114" key={i} onClick={() => map(step, null, r)}>
            <TypeIcon field={fieldFor(p, r)} />
            {displayRef(p, r)}
          </button>
        ))}
        {!op && (
          <button onClick={() => map(step)}>
            <Plus /> 작업 INPUT 추가
          </button>
        )}
      </section>
      <section>
        <h3>
          <Upload />
          산출물 <small>{(c ? ports(c).length : 0) + (step.node.manual_outputs?.length || 0)}</small>
          {result && step.calls.length === 1 && (
            <button aria-label="선택한 작업 응답 JSON" onClick={() => api.exchange(step, 'response')}>
              <Braces /> 응답 JSON
            </button>
          )}
        </h3>
        {op?.file_outputs?.length > 0 && step.calls.length === 1 && (
          <details>
            <summary>받을 파일 선택</summary>
            <small>
              선택한 파일은 매 실행에서 모두 필요합니다. 다른 작업에 연결한 파일은 연결을 해제한 뒤
              변경하세요.
            </small>
            {op.file_outputs.map((f) => {
              const selected = c.l.file_outputs || []
              const used = api.p.steps.some((s) =>
                [...(s.node.flow_inputs || []), ...s.inputs.flatMap((a) => inputRefs(a.src))].some(
                  (r) => r.job_id === step.key && r.connection_id === c.l.id && r.field === f.path,
                ),
              )
              return (
                <label key={f.path}>
                  <input
                    type="checkbox"
                    checked={selected.includes(f.path)}
                    disabled={used}
                    onChange={(e) =>
                      change((d) => {
                        const target = d.nodes[step.key].api_connections[0]
                        target.file_outputs = e.target.checked
                          ? [...selected, f.path]
                          : selected.filter((path) => path !== f.path)
                      })
                    }
                  />
                  {f.label}
                </label>
              )
            })}
          </details>
        )}
        {step.node.manual_outputs?.map((label) => (
          <button key={label} onClick={() => api.output(step, label)}>
            {label} · 직접 확인
          </button>
        ))}
        {c && ports(c).length
          ? ports(c)
              .sort((a, b) => Number(!!isFile(b)) - Number(!!isFile(a)))
              .map((f) => {
                const files = result?.files?.[f.key] || []
                const values = outputValues(result, f)
                const detail =
                  files.length > 1
                    ? files.length + '개'
                    : files.length
                      ? [files[0].name !== f.label && files[0].name, size99(files[0].size)]
                          .filter(Boolean)
                          .join(' · ')
                      : values.length > 1
                        ? values.length + '건'
                        : valueText(values[0])
                return (
                  <div className="line114 detailOutput114" key={f.key}>
                    <button
                      className="detailItem114"
                      disabled={!result}
                      onClick={() => inspect(step, c, f, files[0])}
                    >
                      <TypeIcon field={f} />
                      <span>
                        <b>{f.label}</b>
                        {detail && <small>{detail}</small>}
                      </span>
                      {result && <Eye />}
                    </button>
                    {!step.node.local_result &&
                      step.node.route?.mode !== 'end' &&
                      step.calls.length === 1 && (
                        <button
                          aria-label={f.label + ' 산출물로 다음 작업 추가'}
                          onClick={() => api.add({ ref: portRef(step, c, f) })}
                        >
                          <Plus />
                          다음 작업
                        </button>
                      )}
                  </div>
                )
              })
          : !step.node.manual_outputs?.length && <small>지정한 산출물이 없습니다.</small>}
        {!op && (
          <button onClick={() => api.output(step)}>
            <Plus /> 산출물 추가
          </button>
        )}
      </section>
      <section>
        <h3>
          <ArrowRight />
          다음 작업
        </h3>
        {step.node.route?.mode === 'branch' ? (
          <button onClick={() => advanced(step)}>분기 보기</button>
        ) : next ? (
          <button onClick={() => choose(next.key)}>
            {next.no} {next.title}
          </button>
        ) : (
          <>
            <small>이 작업이 마지막 작업입니다.</small>
            {!step.node.route?.judge && (
              <button className="outline114" aria-label="절차 끝에 작업 추가" onClick={() => api.add()}>
                <Plus />
                작업 추가
              </button>
            )}
          </>
        )}
        <button onClick={() => advanced(step)}>
          <GitBranch /> 분기 및 상세 설정
        </button>
        <button onClick={remove}>
          <Trash2 />
          작업 삭제
        </button>
      </section>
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
              : ['작업 INPUT', '받는 작업', 'API 요청 항목']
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
  const [left, showLeft] = useState(() => window.innerWidth > 970)
  const [right, showRight] = useState(() => window.innerWidth > 1180)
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
  const selectedStep = p.byId.get(selected) || p.steps[0]
  const readOnly = !!executionUnit || readingView
  const close = () => open(null)
  const graphMode = !workbench.active && !!props.drawGraph
  const graph = () => props.guard(() => workbench.toggle(false))
  function advanced(step) {
    choose(step.key)
    graph()
  }
  useEffect(() => {
    const card = [...(canvas.current?.querySelectorAll('.task114') || [])].find(
      (el) => el.dataset.key === selected,
    )
    card?.scrollIntoView({ block: 'nearest' })
  }, [selected, p.steps.length, graphMode])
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
    choose(step.key)
    open({ title: step.calls.length ? 'API 변경' : 'API 연결', kind: 'catalog', step })
  }
  function manual(step) {
    choose(step.key)
    open({ title: '작업 내용', kind: 'task', step })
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
  function map(step, param, initial) {
    choose(step.key)
    open({ title: param ? '작업 INPUT 연결' : '작업 INPUT', kind: 'input', step, param, initial })
  }
  function update(fn) {
    if (change(fn)) close()
  }
  function bind(step, param, { value, refs, join, separator }, previous) {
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
      choose(step.key)
      close()
    }
  }
  function beginDrag(e, ref) {
    drag.current = ref
    const root = e.currentTarget.closest('.desk79, .canvas114')
    e.currentTarget.addEventListener(
      'dragend',
      () => {
        drag.current = null
        root?.querySelectorAll('.drop114').forEach((el) => el.classList.remove('drop114'))
      },
      { once: true },
    )
    e.dataTransfer.setData('application/x-ees-port', 'output')
    e.dataTransfer.effectAllowed = 'copy'
  }
  function dropProps(step, param) {
    if (readOnly) return {}
    return {
      onDragOver: (e) => {
        if (!drag.current) return
        e.preventDefault()
        e.stopPropagation()
        e.currentTarget.classList.add('drop114')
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
        const r = drag.current
        drag.current = null
        if (!r) return
        if (!(p.byId.get(r.job_id)?.index < step.index))
          return request.setError('앞 작업의 산출물만 연결할 수 있습니다.')
        if (param && !accepts(p, step.calls[0].op, param, r))
          return request.setError('입력 형식이 맞지 않습니다. 다른 요청 항목을 선택하세요.')
        if (fieldFor(p, r)?.array) return map(step, param, r)
        bind(step, param, { refs: [r] })
      },
    }
  }
  const requestsFor = (step) => {
    const { op, l } = step.calls[0]
    return trialPlan(op, l, trialFor(step), lookupFor(step), 100, true)
  }
  function run(step) {
    choose(step.key)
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
            (file ? calls[0].values[file.name].map((f) => f.name).join(', ') : ''),
          file ? '전송' : '실행',
        ))
      )
        return
      const key = makeKey(step.key, l.id)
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
        if (e.data110 && active.current) open({ title: 'API 실행 오류', kind: 'json', value: e.data110 })
        throw e
      } finally {
        if (active.current) setCurrent('')
      }
    })
  }
  function exchange(step, kind) {
    const result = resultFor(step)
    const data = exchangeFor(result)
    try {
      const list = data?.map((t) => t[kind])
      const value =
        list?.length && list.every((v) => v !== undefined)
          ? list
          : kind === 'request'
            ? requestsFor(step).map((req) => requestView(step.calls[0].op, req.values))
            : result?.items?.map((it) => it.row)
      if (!value?.length) throw Error('표시할 결과가 없습니다.')
      open({
        title: kind === 'request' ? '요청 JSON' : '응답 JSON',
        kind: 'json',
        value: value.length === 1 ? value[0] : value,
      })
    } catch (e) {
      request.setError(e.message || '요청 값을 확인하세요.')
    }
  }
  function inspect(step, call, f, asset) {
    const values = outputValues(resultFor(step), f)
    open({
      title: (asset && !f.array ? asset.name : labelOf(f)) + ' 미리보기',
      step,
      call,
      field: f,
      kind: asset ? 'file' : 'json',
      value: asset || (values.length === 1 ? values[0] : values),
    })
  }
  async function remove() {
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
    selected: selectedStep?.key,
    p,
    choose,
    rename,
    details: (step) => {
      choose(step.key)
      showRight(true)
    },
    map,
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
      {dialog.kind === 'catalog' && (
        <Catalog114
          p={p}
          step={dialog.step}
          register={
            openRegistrationPanel &&
            (() => {
              close()
              openRegistrationPanel()
            })
          }
          onConnect={(op, mapping) => update((d) => connectCard(d, p, dialog.step, op, mapping))}
        />
      )}
      {dialog.kind === 'input' && (
        <Mapping114
          {...dialog}
          p={p}
          op={dialog.step.calls[0]?.op}
          src={dialog.step.calls[0]?.l.inputs[dialog.param?.name]}
          trial={trialFor(dialog.step)[dialog.param?.name]}
          lookup={lookupFor(dialog.step)}
          apply={(data) => bind(dialog.step, dialog.param, data, dialog.initial)}
          clear={
            dialog.param || dialog.initial
              ? () => bind(dialog.step, dialog.param, {}, dialog.initial)
              : null
          }
        />
      )}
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
      {dialog.kind === 'task' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const input = new FormData(e.currentTarget)
            update((d) => {
              const t = d.nodes[dialog.step.key]
              t.instructions = input.get('instructions').trim()
              t.rule = input.get('rule').trim()
            })
          }}
        >
          <label>
            수행 내용
            <textarea
              name="instructions"
              className="field-input"
              rows={4}
              defaultValue={dialog.step.node.instructions}
            />
          </label>
          <label>
            판단 기준
            <textarea name="rule" className="field-input" rows={3} defaultValue={dialog.step.node.rule} />
          </label>
          <footer>
            <button className="blue114" type="submit">
              적용
            </button>
          </footer>
        </form>
      )}
      {dialog.kind === 'check' && (
        <>
          {!issues.length && <b>연결 오류가 없습니다.</b>}
          {issues.map((issue, i) => (
            <button
              key={i}
              onClick={() => {
                choose(issue.id)
                close()
              }}
            >
              {issue.message}
            </button>
          ))}
          {p.steps.flatMap((s) =>
            s.calls.flatMap(
              (c) =>
                c.op?.inputs
                  .filter((t) => t.required && c.l.inputs[t.name]?.input)
                  .map((t) => (
                    <button key={s.key + c.l.id + t.name} onClick={() => map(s, t)}>
                      {s.no} {labelOf(t)} · 실행 전 값 필요
                    </button>
                  )) || [],
            ),
          )}
        </>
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
  const side = readOnly || right
  return (
    <>
      <div className="bar114">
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
          'flowDesk114' +
          (left ? ' left114' : '') +
          (side ? ' right114' : '') +
          (readOnly ? ' read114' : '')
        }
      >
        {left && (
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
                        choose(t.key)
                        if (window.innerWidth < 971) showLeft(false)
                      }}
                    >
                      <span>{t.no}</span>
                      {t.title}
                      {t.calls.length > 0 && <Braces />}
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
                산출물을 다음 작업의 INPUT으로 끌어 놓으세요. API 실행은 연결한 서비스에 실제로
                요청합니다.
              </small>
            </footer>
          </aside>
        )}
        <div className="middle114">
          <div className="tools114">
            <button aria-label="절차 구성 열기" onClick={() => showLeft(!left)}>
              <PanelLeft />
            </button>
            <span className="tab114">
              <GitBranch />
              데이터 흐름
            </span>
            {!readOnly && (
              <>
                <button onClick={graph}>
                  <Workflow />
                  전체 그래프
                </button>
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
                <button onClick={() => open({ kind: 'check', title: '연결 점검' })}>
                  <ClipboardCheck />
                  연결 점검
                </button>
                <button className="outline114" disabled={blocked} onClick={() => props.startScope('all')}>
                  <Play />
                  전체 실행
                </button>
                <button className="blue114" disabled={props.locked} onClick={() => add()}>
                  <Plus />
                  작업 추가
                </button>
                <button aria-label="작업 설정 열기" onClick={() => showRight(!right)}>
                  <PanelRight />
                </button>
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
          <div
            className="canvas114 dots114"
            ref={canvas}
            inert={request.pending}
            onDragEnd={() => {
              drag.current = null
              canvas.current.querySelectorAll('.drop114').forEach((el) => el.classList.remove('drop114'))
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
        </div>
        {readOnly ? (
          <div className="desk79 edit80 flow81 side114">
            <div className="sideSlot81">
              <div className="kept92">{children}</div>
            </div>
          </div>
        ) : (
          right && (
            <aside className="details114">
              <header>
                <Settings2 />
                작업 설정
                <button aria-label="작업 설정 닫기" onClick={() => showRight(false)}>
                  <PanelRight />
                </button>
              </header>
              <div>
                <Overview {...{ p, api, step: selectedStep, remove, disconnect, change }} />
              </div>
            </aside>
          )
        )}
        {modal}
      </div>
    </>
  )
}
