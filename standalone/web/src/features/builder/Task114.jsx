import { useRef, useState } from 'react'
import {
  ArrowRight,
  Wrench,
  FileInput,
  FileOutput,
  CalendarDays,
  Paperclip,
  FileSpreadsheet,
  CircleAlert,
  ChevronRight,
  Pencil,
  CheckCircle2,
  ChevronDown,
  CornerDownRight,
  Eye,
  GripVertical,
  Play,
  Plus,
  RotateCw,
  UserRound,
} from 'lucide-react'
import { Editable } from '../../shared/Controls.jsx'
import { labelOf, valueText, makeKey } from '../../domain/connections/plan.js'
import { fileFormats, httpFileInputs } from '../../domain/connections/fileInputs.js'
import {
  displayRef,
  canEditCard,
  fieldFor,
  ports,
  portRef,
  inputText,
  isFile,
  selectedFile114,
  reusedInput,
  setMapping,
} from '../../domain/graph/cards114.js'
import { TypeIcon, inputName } from './CardDialogs114.jsx'
import './taskVisual114.css'
import './taskCard116.css'
import './needed116.css'

export function outputValues(answer, f) {
  return answer?.items?.map((it) => it.row[f.key]).filter((v) => v !== undefined) || []
}
function Product114({ api, step, call, field: f, answer }) {
  const { readOnly, beginDrag, inspect, add } = api
  const ref = portRef(step, call, f)
  const files = answer?.files?.[f.key] || []
  const values = outputValues(answer, f)
  const example = files.length
    ? files.length === 1 && !f.array
      ? files[0].name
      : files.length + '개'
    : values.length > 1
      ? values.length + '건'
      : valueText(values[0])
  const single = files.length === 1 && !f.array
  const label = f.label || f.key
  const group = f.array && !!files.length
  const title = label + (group ? ' ' + files.length + '개' : f.array ? ' 전체' : '')
  const format = isFile(f)
    ? fileFormats[f.media_type] || '파일'
    : {
        string: '텍스트',
        date: '날짜',
        integer: '숫자',
        number: '숫자',
        boolean: '예 / 아니요',
        object: '객체',
        array: '목록',
      }[f.type] || f.type
  const sample = group || (single && example === label) ? '' : answer ? example : format
  const detail = [title, sample, f.base64 && files.length ? 'Base64 복원' : '']
    .filter(Boolean)
    .join(' · ')
  const disabled = readOnly || step.node.local_result
  const attrs = (r) =>
    disabled
      ? {}
      : {
          draggable: true,
          onDragStart: (e) => {
            e.stopPropagation()
            beginDrag(e, r)
          },
        }
  const all = api.receivers(step, call, f)
  function row(file, index) {
    const member = index !== undefined
    const source = member ? { ...ref, selection: { by: 'position', index } } : ref
    const receivers = member ? api.receivers(step, call, f, index) : all
    const used = receivers.length > 0
    const destination = receivers.map((s) => s.no + ' ' + s.title).join(', ') + '에서 사용 중'
    const name = member ? file.name : label
    const preview = () => inspect(step, call, f, file)
    const next = name + ' 다음 작업'
    return (
      <div
        key={index}
        className={member ? 'line114 part114' : 'line114'}
        data-member={index}
        data-used={used}
        data-lit={api.lit(step, f, index)}
        {...(member && attrs(source))}
      >
        {!disabled && <GripVertical className="grip114" />}
        <button
          className="item114"
          disabled={!answer && readOnly}
          title={member ? file.name : detail}
          onClick={preview}
        >
          {!member && <TypeIcon field={f} />}
          <b>{member ? name : title}</b>
          {!member && sample && <small>{sample}</small>}
        </button>
        {answer && isFile(f) && (
          <button
            className="preview114"
            aria-label={name + ' 미리보기'}
            title={name + ' 미리보기'}
            onClick={preview}
          >
            <Eye />
          </button>
        )}
        {used && (
          <button
            className="used114"
            disabled={readOnly}
            title={name + ' · ' + destination}
            onClick={() =>
              receivers.length > 1 ? preview() : api.mapReceiver(receivers[0], step, call, f, index)
            }
          >
            <ArrowRight />
            {receivers[0].no}
            {receivers.length > 1 && ' +' + (receivers.length - 1)}
          </button>
        )}
        {!used && !disabled && (
          <button
            className="next114"
            aria-label={next}
            title={next}
            onClick={(e) => {
              e.stopPropagation()
              add({ ref: source })
            }}
          >
            <CornerDownRight />
          </button>
        )}
      </div>
    )
  }
  return (
    <div
      className="output114"
      data-output={f.key}
      data-used={all.length > 0}
      data-group={group}
      data-file={!!isFile(f)}
      {...attrs(ref)}
    >
      {row(group && !readOnly ? undefined : files[0])}
      {f.array && files.map(row)}
    </div>
  )
}
export function source116(step, { p, resultFor }, t, trial) {
  const { op, l } = step.calls[0]
  const src = l.inputs[t.name]
  const parts = t.in === 'file' ? httpFileInputs(op) : []
  const ref = src?.files?.length === 1 ? src.files[0] : src?.result
  const origin = ref && p.byId.get(ref.job_id)
  const field = origin && fieldFor(p, ref)
  const sourceCall = field && origin?.calls[0]?.l.id === ref?.connection_id ? origin?.calls[0] : null
  const source = sourceCall ? resultFor(origin) : null
  const files = source?.files?.[ref?.field]
  const selected = ref?.selection
  const name = inputName(op, t)
  const mapping = inputText(p, src, trial)
  const empty = (!src || (!!src.input && !src.shared)) && !trial?.length
  const value = src?.result && source?.items?.length === 1 ? source.items[0].row?.[ref.field] : undefined
  const filename = selected
    ? selected.by === 'name'
      ? selected.name
      : files?.[selected.index]?.name || selected.index + 1 + '번째 파일'
    : files?.length === 1
      ? files[0].name
      : null
  const array = t.in === 'file' ? parts.some((f) => f.array) : t.type === 'array'
  const base64 = t.base64 || parts.some((f) => f.base64)
  const unresolved = selected && source && !selectedFile114(files, selected)
  const actual = origin
    ? filename || (value !== undefined ? valueText(value) : labelOf(field) || ref.field)
    : empty
      ? !t.required && !src?.input
        ? '선택 안 함'
        : t.in === 'file'
          ? '파일 선택'
          : src?.input
            ? '값 입력'
            : '직접 입력'
      : src && Object.hasOwn(src, 'constant')
        ? valueText(src.constant)
        : mapping
  const tip = [name, mapping, mapping?.includes(actual) ? '' : actual, base64 ? 'Base64' : '']
    .filter(Boolean)
    .join(' · ')
  return {
    origin,
    sourceCall,
    field,
    files,
    display: actual,
    empty,
    selected,
    array,
    unresolved,
    name,
    tip,
    icon: parts[0] || t,
  }
}
// Only scalar text and dates with no intermediate invalid states are edited
// in place. Constrained, combined and typed values keep the validated form.
function Direct116({ step, api, param, name, value, graph }) {
  const group = useRef(null)
  const [focus, setFocus] = useState(false)
  const date = param.format === 'date'
  const Icon = date || /^\d{4}-\d{2}-\d{2}$/.test(value) ? CalendarDays : Pencil
  const write = (e) => {
    const text = e.target.value
    const source = text ? { constant: text } : null
    api.change((draft) => setMapping(draft, api.p, step.key, param, source), false, group.current)
  }
  return (
    <>
      <Icon className="directIcon116" />
      <input
        type={date && focus ? 'date' : 'text'}
        aria-label={step.no + ' ' + name}
        aria-required={!!param.required}
        aria-invalid={!!param.required && !value}
        autoComplete="off"
        placeholder={name + ' 입력'}
        value={value}
        onChange={write}
        onFocus={() => {
          group.current = {}
          setFocus(true)
          api.inline(step, param)
        }}
        onBlur={() => setFocus(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
        }}
      />
      {value && !graph && <span className="directTag116">직접 입력</span>}
    </>
  )
}

export function NeededRow116({ step, api, param: t, trial, graph = false }) {
  const { map, readOnly } = api
  const { origin, sourceCall, display, empty, selected, unresolved, name, tip, field, files } = source116(
    step,
    api,
    t,
    trial,
  )
  const src = step.calls[0].l.inputs[t.name]
  const file = t.in === 'file'
  const direct =
    !readOnly &&
    !file &&
    !t.prior &&
    !src?.shared &&
    !reusedInput(api.p, src) &&
    t.type === 'string' &&
    (!t.format || t.format === 'date') &&
    !t.enum?.length &&
    !t.options?.length &&
    !t.constraints?.minLength &&
    !t.constraints?.maxLength &&
    !t.constraints?.pattern &&
    (!src || !!src.input || (typeof src.constant === 'string' && !/[\r\n]/.test(src.constant)))
  const label = step.no + ' ' + name
  const text = empty ? (file ? '파일 선택' : name + ' 입력') : display
  const open = () => map(step, t)
  const issue = (empty && t.required) || unresolved
  const current = api.linked(step, t)
  const sourceName = origin && origin.no + ' ' + origin.title + ' → ' + (labelOf(field) || display)
  const preview = () => {
    if (!field || !sourceCall) return open()
    const asset = selected ? selectedFile114(files, selected) : !field.array && files?.[0]
    api.inspect(origin, sourceCall, field, asset || undefined)
  }
  return (
    <div
      className={'neededRow116 ' + (graph ? 'rowGC114' : 'twins114')}
      data-empty={empty || undefined}
      data-missing={issue || undefined}
      data-lit={current || undefined}
      {...api.dropProps(step, t)}
    >
      <button
        className={'neededLabel116 ' + (graph ? 'paramGC114' : 'target114')}
        title={name}
        disabled={readOnly}
        onClick={open}
      >
        <span>{name}</span>
        {t.required ? <em aria-label="필수">*</em> : <small>선택</small>}
      </button>
      <div
        className={'filledValue116 ' + (graph ? 'sourceGC114' : 'input114')}
        data-input={t.name}
        data-source={empty ? '' : display}
        title={tip}
      >
        {origin && (
          <button
            className="originBadge116"
            disabled={readOnly}
            aria-label={sourceName + ' 출처 보기'}
            title={sourceName}
            onClick={preview}
          >
            {origin.no}
          </button>
        )}{' '}
        {direct ? (
          <Direct116
            step={step}
            api={api}
            param={t}
            name={name}
            graph={graph}
            value={src?.constant ?? ''}
          />
        ) : (
          <button
            className="chooseValue116"
            aria-label={label + ' · ' + text}
            disabled={readOnly}
            onClick={open}
          >
            {file &&
              (empty ? (
                <Paperclip className="directIcon116" />
              ) : (
                <FileSpreadsheet className="sheetIcon116" />
              ))}
            <span>{text}</span>
            {selected && !graph && (
              <span className="criterion116">
                {selected.by === 'name' ? '파일명 일치' : selected.index + 1 + '번째'}
              </span>
            )}
          </button>
        )}
        <button
          className="chooseArrow116"
          aria-label={label + ' 자료 선택'}
          title={unresolved ? '선택 확인' : '자료 선택'}
          disabled={readOnly}
          onClick={() => map(step, t, undefined, true)}
        >
          {issue ? <CircleAlert /> : <ChevronDown />}
        </button>
      </div>
    </div>
  )
}

function TaskName116({ step, api }) {
  const [editing, edit] = useState(false)
  const start = () => {
    if (!api.readOnly) edit(true)
  }
  if (editing && !api.readOnly)
    return (
      <div className="titleGroup116">
        <span className="num114">{step.no}</span>
        <Editable
          auto
          className="title114"
          value={step.title}
          label="작업 이름"
          maxLength={80}
          onDone={() => edit(false)}
          onChange={(v) => api.rename(step.key, v)}
        />
      </div>
    )
  return (
    <div className="titleGroup116">
      <button
        className="title114"
        title={step.no + ' ' + step.title}
        onClick={() => api.details(step)}
        onDoubleClick={start}
      >
        <span className="num114">{step.no}</span>
        <b>{step.title}</b>
      </button>
      {!api.readOnly && (
        <button
          className="edit116"
          aria-label={step.no + ' 작업 이름 수정'}
          title="작업 이름"
          onClick={start}
        >
          <Pencil />
        </button>
      )}
    </div>
  )
}
export function Task114({ step, api }) {
  const {
    p,
    selected,
    details,
    map,
    dropProps,
    run,
    readOnly,
    trialFor,
    resultFor,
    connect,
    manual,
    exchange,
    records,
    advanced,
  } = api
  const call = step.calls[0],
    op = call?.op,
    link = call?.l
  const answer = resultFor(step)
  const stale = link && !answer && records.has(makeKey(step.key, link.id))
  const trial = trialFor(step)
  const params = op?.inputs.filter((t) => api.isShown(t.in === 'file' ? { type: 'file' } : t)) || []
  const outputs = op
    ? ports(call)
        .filter(api.isShown)
        .sort((a, b) => Number(!!isFile(b)) - Number(!!isFile(a)))
    : []
  const failed = api.activeError(step)
  const activeInfo = api.detail?.key === step.key ? api.detail : null
  const held = step.node.flow_inputs || []
  const active = selected === step.key
  const legacy = !canEditCard(step.node) || (call && !op)
  return (
    <article
      data-key={step.key}
      className={'task114 taskCard116' + (active ? ' picked114' : '')}
      onClick={(e) => {
        if (!e.currentTarget.contains(e.target)) return
        if (readOnly) api.choose(step.key)
        else if (!e.target.closest('button,input,textarea')) details(step)
      }}
    >
      <header className="line114">
        <TaskName116 step={step} api={api} />
        {op && (
          <button
            className="op114"
            title={call.title}
            aria-pressed={activeInfo?.kind === 'api'}
            onClick={() => api.apiInfo(step)}
          >
            <Wrench className="toolIcon116" />
            <span>{call.title}</span>
            <ChevronRight />
          </button>
        )}
        <span className="space114" />
        {answer && (
          <span className="status114" title={answer.status === 'skipped' ? '건너뜀' : '실행 성공'}>
            <CheckCircle2 /> <span>{answer.status === 'skipped' ? '건너뜀' : '실행 성공'}</span>
          </span>
        )}
        {failed ? (
          <button className="failed116" title="실행 오류" onClick={() => api.showError(step)}>
            <CircleAlert />
            <span>실행 오류</span>
          </button>
        ) : (
          stale && <span className="stale116">재실행 필요</span>
        )}
        {!readOnly &&
          !legacy &&
          (op ? (
            <button
              className={'run116 ' + (answer ? 'outline114' : 'blue114')}
              aria-label={answer ? '다시 실행' : '실행'}
              onClick={() => run(step)}
            >
              {answer ? <RotateCw /> : <Play />}
              <span>{answer ? '다시 실행' : '실행'}</span>
            </button>
          ) : (
            <button onClick={() => manual(step)}>
              <UserRound />
              작업 내용
            </button>
          ))}
        {!readOnly && api.menu(step)}
      </header>
      {legacy ? (
        <button className="choice114" onClick={() => advanced(step)}>
          {step.calls.map((c) => c.title).join(' · ') || '기존 작업'} · 전체 그래프에서 보기
        </button>
      ) : (
        <div className="ports114">
          <div className="request114" {...dropProps(step)}>
            <div className="line114">
              <button
                className="label116"
                disabled={readOnly}
                onClick={() =>
                  params.length ? map(step, params[0]) : op ? api.apiInfo(step) : map(step)
                }
              >
                필요한 자료
              </button>
              {!op && !readOnly && (
                <button aria-label="자료 추가" onClick={() => map(step)}>
                  <Plus />
                </button>
              )}
              {op && (
                <button
                  className="json116"
                  aria-label="전송 데이터 보기"
                  aria-pressed={activeInfo?.kind === 'json' && activeInfo.mode === 'request'}
                  onClick={() => exchange(step, 'request')}
                >
                  <FileInput /> 전송 데이터 보기
                </button>
              )}
            </div>
            {params.map((t) => (
              <NeededRow116 key={t.name} step={step} api={api} param={t} trial={trial[t.name]} />
            ))}
            {op && !params.length && !held.length && <small>해당 입력 없음</small>}
            {(!op || held.length > 0) && (
              <div className="twins114 bare114">
                <div>
                  {held.length
                    ? held.map((r, i) => (
                        <button key={i} disabled={readOnly} onClick={() => map(step, null, r)}>
                          {displayRef(p, r)}
                        </button>
                      ))
                    : '없음'}
                </div>
                <div>
                  {op ? (
                    '연결 대기'
                  ) : (
                    <>
                      {!readOnly && (
                        <button className="outline114 connect116" onClick={() => connect(step)}>
                          <Plus /> 도구 연결
                        </button>
                      )}{' '}
                      {step.node.instructions && <small>{step.node.instructions}</small>}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="result114">
            <div className="line114">
              {op && outputs.length ? (
                <button
                  className="label116"
                  onClick={() => {
                    const f = outputs[0]
                    api.inspect(
                      step,
                      call,
                      f,
                      f.array && !readOnly ? undefined : answer?.files?.[f.key]?.[0],
                    )
                  }}
                >
                  산출물
                </button>
              ) : (
                '산출물'
              )}
              {!op && !readOnly && (
                <button aria-label="산출물 추가" onClick={() => api.output(step)}>
                  <Plus />
                </button>
              )}
              {op && (
                <button
                  className="json116"
                  aria-label="전체 결과 보기"
                  aria-pressed={activeInfo?.kind === 'json' && activeInfo.mode === 'response'}
                  disabled={!answer && !failed}
                  onClick={() => (failed ? api.showError(step) : exchange(step, 'response'))}
                >
                  <FileOutput /> 전체 결과 보기
                </button>
              )}
            </div>
            {!op && step.node.manual_outputs?.length ? (
              step.node.manual_outputs.map((label) => (
                <button
                  className="choice114"
                  key={label}
                  disabled={readOnly}
                  onClick={() => api.output(step, label)}
                >
                  {label} · 직접 확인
                </button>
              ))
            ) : outputs.length ? (
              outputs.map((f) => <Product114 key={f.key} {...{ api, step, call, field: f, answer }} />)
            ) : (
              <small>없음</small>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
