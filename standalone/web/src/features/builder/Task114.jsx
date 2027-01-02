import { useState } from 'react'
import {
  ArrowRight,
  Braces,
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
import { httpFileInputs } from '../../domain/connections/fileInputs.js'
import {
  displayRef,
  canEditCard,
  fieldFor,
  ports,
  portRef,
  inputText,
  isFile,
  selectedFile114,
} from '../../domain/graph/cards114.js'
import { TypeIcon, inputName } from './CardDialogs114.jsx'
import './taskVisual114.css'
import './taskCard116.css'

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
  const sample =
    group || (single && example === label)
      ? ''
      : answer
        ? example
        : [f.type === 'file' ? '파일' : f.type, f.base64 ? 'Base64' : ''].filter(Boolean).join(' · ')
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
  const source = field && origin.calls[0]?.l.id === ref.connection_id ? resultFor(origin) : null
  const files = source?.files?.[ref?.field]
  const selected = ref?.selection
  const name = inputName(op, t)
  const mapping = inputText(p, src, trial)
  const empty = (!src || !!src.input) && !trial?.length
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
  return { origin, display: actual, empty, selected, array, unresolved, name, tip, icon: parts[0] || t }
}
function Input114({ step, api, param: t, trial, hidden }) {
  const { dropProps, map, readOnly } = api
  const { origin, display, empty, selected, array, unresolved, name, tip, icon } = source116(
    step,
    api,
    t,
    trial,
  )
  const current = api.linked(step, t)
  const edit = () => map(step, t)
  return (
    <div
      className="twins114"
      hidden={hidden}
      data-empty={!!empty}
      data-lit={current}
      {...dropProps(step, t)}
    >
      <button className="input114" data-input={t.name} title={tip} disabled={readOnly} onClick={edit}>
        <TypeIcon field={icon} />
        {origin && <span className="tag114">{origin.no}</span>} <span className="item114">{display}</span>
        {selected && (
          <span className="criterion116">
            {selected.by === 'name' ? '파일명' : selected.index + 1 + '번째'}
          </span>
        )}
        <ChevronDown />
      </button>
      <span className="arrow114" aria-hidden="true">
        <ArrowRight />
      </span>
      <button className="target114" title={name} disabled={readOnly} onClick={edit}>
        <b>{name}</b>
        {t.required && <span className="required114">*</span>}
        {unresolved ? (
          <span className="required114">선택 확인</span>
        ) : (
          array && <span className="array114">배열</span>
        )}
      </button>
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
  const [expanded, expand] = useState(false)
  const params = op?.inputs.filter((t) => api.isShown(t.in === 'file' ? { type: 'file' } : t)) || []
  const optional = params.filter((t) => !t.required)
  const hideOptional =
    optional.length > 0 && !optional.some((t) => link.inputs[t.name] || trial[t.name]?.length)
  const inspectingOptional =
    api.detail?.kind === 'input' &&
    api.detail.key === step.key &&
    optional.some((t) => t.name === api.detail.param)
  const reveal = expanded || !hideOptional || !!api.dragging || inspectingOptional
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
            <span className="method114" data-method={op.method}>
              {op.method}
            </span>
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
              aria-label={answer ? '다시 실행' : 'API 실행'}
              onClick={() => run(step)}
            >
              {answer ? <RotateCw /> : <Play />}
              <span>{answer ? '다시 실행' : 'API 실행'}</span>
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
            <div className="twins114">
              <div className="line114">
                <button
                  className="label116"
                  disabled={readOnly}
                  onClick={() =>
                    params.length ? map(step, params[0]) : op ? api.apiInfo(step) : map(step)
                  }
                >
                  작업 INPUT
                </button>
                {!op && !readOnly && (
                  <button aria-label="작업 INPUT 추가" onClick={() => map(step)}>
                    <Plus />
                  </button>
                )}
              </div>
              <div className="line114">
                {op ? (
                  <button className="label116" onClick={() => api.apiInfo(step)}>
                    API 요청 항목
                  </button>
                ) : (
                  '수행'
                )}
                {op && (
                  <button
                    className="json116"
                    aria-label="요청 JSON"
                    aria-pressed={activeInfo?.kind === 'json' && activeInfo.mode === 'request'}
                    onClick={() => exchange(step, 'request')}
                  >
                    <Braces /> 요청 JSON
                  </button>
                )}
              </div>
            </div>
            {params.map((t) => (
              <Input114
                hidden={!t.required && !reveal}
                key={t.name}
                step={step}
                api={api}
                param={t}
                trial={trial[t.name]}
              />
            ))}
            {hideOptional && (
              <button
                className="optional116"
                aria-expanded={reveal}
                onClick={() => {
                  if (inspectingOptional) details(step)
                  expand(!reveal)
                }}
              >
                <ChevronDown />
                선택 항목 {optional.length}개 {reveal ? '접기' : '보기'}
              </button>
            )}
            {(!op || !params.length || held.length > 0) && (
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
                    held.length ? (
                      '연결 대기'
                    ) : (
                      '없음'
                    )
                  ) : (
                    <>
                      {!readOnly && (
                        <button className="outline114" onClick={() => connect(step)}>
                          <Plus /> API 연결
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
                  aria-label="응답 JSON"
                  aria-pressed={activeInfo?.kind === 'json' && activeInfo.mode === 'response'}
                  disabled={!answer && !failed}
                  onClick={() => (failed ? api.showError(step) : exchange(step, 'response'))}
                >
                  <Braces /> 응답 JSON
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
