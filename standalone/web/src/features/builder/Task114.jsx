import {
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  CornerDownRight,
  Eye,
  GripVertical,
  Play,
  Plus,
  RotateCw,
  Settings2,
  UserRound,
} from 'lucide-react'
import { Editable } from '../../shared/Controls.jsx'
import { labelOf, valueText, makeKey } from '../../domain/connections/plan.js'
import { httpFileInputs } from '../../domain/connections/fileInputs.js'
import {
  displayRef,
  fieldFor,
  ports,
  portRef,
  inputText,
  selectedFile114,
} from '../../domain/graph/cards114.js'
import { TypeIcon, inputName } from './CardDialogs114.jsx'
import { pathLabel } from '../tools/responseFiles113.js'
import './taskVisual114.css'

export function outputValues(answer, f) {
  return answer?.items?.map((it) => it.row[f.key]).filter((v) => v !== undefined) || []
}
function Product114({ api, step, call, field: f, answer }) {
  const { readOnly, beginDrag, inspect, add, isShown } = api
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
  const extension = files[0]?.name.match(/\.[a-z0-9]{1,8}$/i)?.[0]
  const suffix =
    f.array &&
    extension &&
    !label.endsWith(extension) &&
    files.every((file) => file.name.endsWith(extension))
      ? extension
      : ''
  const title = single ? files[0].name : label + suffix + (f.array ? ' 전체' : '')
  const detail = [
    single && f.base64 ? '' : single ? f.label : answer ? example || '값 없음' : f.type,
    f.base64 ? (files.length ? 'Base64 복원' : 'Base64') : '',
  ]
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
  if (!isShown(f)) return null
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
        data-used={member ? used : undefined}
        {...(member && attrs(source))}
      >
        {!disabled && <GripVertical className="grip114" />}
        {member ? <span className="tag114">{index + 1}</span> : <TypeIcon field={f} />}
        <button
          className="item114"
          disabled={!answer}
          title={member ? file.name : [f.label, title, detail].filter(Boolean).join(' · ')}
          onClick={preview}
        >
          {member ? (
            file.name
          ) : (
            <>
              <b>{title}</b>
              <small>{detail}</small>
            </>
          )}
        </button>
        {answer && (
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
          <span className="used114" role="img" aria-label={destination} title={destination}>
            <Check />
          </span>
        )}
        {!disabled && (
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
            {!used && <span>다음 작업</span>}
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
      data-group={f.array && files.length > 0}
      {...attrs(ref)}
    >
      {row(files[0])}
      {f.array && files.map(row)}
    </div>
  )
}
function Input114({ step, api, param: t, trial }) {
  const { p, dropProps, map, readOnly, resultFor } = api
  const { op, l } = step.calls[0]
  const src = l.inputs[t.name]
  const parts = t.in === 'file' ? httpFileInputs(op) : []
  const ref = src?.files?.length === 1 ? src.files[0] : src?.result
  const origin = ref && p.byId.get(ref.job_id)
  const files =
    origin && origin.calls[0]?.l.id === ref.connection_id ? resultFor(origin)?.files?.[ref.field] : null
  const selected = ref?.selection
  const name = inputName(op, t)
  const mapping = inputText(p, src, trial)
  const empty = !src && !trial?.length
  const filename = selected
    ? selected.by === 'name'
      ? selected.name
      : files?.[selected.index]?.name || selected.index + 1 + '번째 파일'
    : files?.length === 1
      ? files[0].name
      : null
  const jsonPath = op.request_settings?.bindings?.find((b) => b.input === t.name)?.path
  const target =
    parts.length > 1
      ? parts.map((part) => (part.path ? pathLabel(part.path) : part.label)).join(' + ')
      : jsonPath
        ? pathLabel(jsonPath)
        : t.wire_name || t.name
  const array = t.in === 'file' ? parts.some((f) => f.array) : t.type === 'array'
  const base64 = t.base64 || parts.some((f) => f.base64)
  const unresolved = selected && origin && resultFor(origin) && !selectedFile114(files, selected)
  const count = selected ? 1 : files?.length || trial?.length
  const edit = () => map(step, t)
  return (
    <div className="twins114" data-empty={empty} {...dropProps(step, t)}>
      <div className="source114">
        <button
          className="input114"
          data-input={t.name}
          title={mapping}
          aria-label={empty ? name + ' · ' + mapping : undefined}
          aria-description={origin ? name + ' · ' + mapping : undefined}
          disabled={readOnly}
          onClick={edit}
        >
          {!empty && <TypeIcon field={parts[0] || t} />}
          {origin ? (
            <>
              <span className="tag114">{origin.no}</span>{' '}
              <span className="item114">
                <b>{filename || labelOf(fieldFor(p, ref)) || ref.field}</b>
              </span>
            </>
          ) : (
            <span className="item114">
              {!empty && <b>{name}</b>}
              <small>{mapping}</small>
            </span>
          )}
          {selected ? <Settings2 /> : <ChevronDown />}
        </button>
        {selected && (
          <button className="criterion114" title={mapping} disabled={readOnly} onClick={edit}>
            선택 기준{' '}
            <span>
              {selected.by === 'name' ? '파일명 일치' : '순서 기준 · ' + (selected.index + 1) + '번째'}
              <ChevronDown />
            </span>
          </button>
        )}
      </div>
      <button
        className="target114"
        title={parts[0]?.path && parts.length === 1 ? pathLabel(parts[0].path) : target}
        disabled={readOnly}
        onClick={edit}
      >
        <span className="arrow114" aria-hidden="true" />
        <span className="field114">
          <b>
            {name}
            {t.required && <span className="required114"> *</span>}
          </b>
          {target && target !== name && <code>{target}</code>}
        </span>
        {unresolved ? (
          <span className="required114">선택 확인</span>
        ) : (
          array && <span className="array114">배열{count ? ' ' + count : ''}</span>
        )}
        {base64 && <small>Base64</small>}
      </button>
    </div>
  )
}
export function Task114({ step, api }) {
  const {
    p,
    selected,
    choose,
    rename,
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
  const held = step.node.flow_inputs || []
  const active = selected === step.key
  const legacy = step.calls.length > 1 || (call && !op) || step.node.api_binding
  return (
    <article
      data-key={step.key}
      className={'task114' + (active ? ' picked114' : '')}
      onClick={() => choose(step.key)}
    >
      <header className="line114">
        <span className="num114">{step.no}</span>
        {readOnly ? (
          <b>{step.title}</b>
        ) : (
          <Editable
            className="title114"
            value={step.title}
            label="작업 이름"
            maxLength={80}
            onChange={(v) => rename(step.key, v)}
          />
        )}
        {op && (
          <button className="op114" onClick={() => details(step)}>
            <span className="method114" data-method={op.method}>
              {op.method}
            </span>
            {call.title}
          </button>
        )}
        <span className="space114" />
        {answer && (
          <span className="status114">
            <CheckCircle2 /> {answer.status === 'skipped' ? '건너뜀' : '실행 성공'}
          </span>
        )}
        {stale && <span>재실행 필요</span>}
        {!readOnly &&
          !legacy &&
          (op ? (
            <button className={active ? 'blue114' : 'outline114'} onClick={() => run(step)}>
              {answer ? <RotateCw /> : <Play />}
              {answer ? '다시 실행' : 'API 실행'}
            </button>
          ) : (
            <button onClick={() => manual(step)}>
              <UserRound />
              작업 내용
            </button>
          ))}
        {!readOnly && (
          <button aria-label={step.no + ' 작업 설정'} onClick={() => details(step)}>
            <Settings2 />
          </button>
        )}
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
                작업 INPUT{' '}
                {!op && !readOnly && (
                  <button aria-label="작업 INPUT 추가" onClick={() => map(step)}>
                    <Plus />
                  </button>
                )}
              </div>
              <div className="line114">
                {op ? 'API 요청 항목' : '수행'}
                {op && (
                  <button onClick={() => exchange(step, 'request')}>
                    <Braces /> 요청 JSON
                  </button>
                )}
              </div>
            </div>
            {op?.inputs.map((t) => (
              <Input114 key={t.name} step={step} api={api} param={t} trial={trial[t.name]} />
            ))}
            {(!op || !op.inputs.length || held.length > 0) && (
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
              산출물
              {!op && !readOnly && (
                <button aria-label="산출물 추가" onClick={() => api.output(step)}>
                  <Plus />
                </button>
              )}
              {op && (
                <button disabled={!answer} onClick={() => exchange(step, 'response')}>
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
            ) : op && ports(call).length ? (
              ports(call)
                .sort((a, b) => Number(b.type === 'file') - Number(a.type === 'file'))
                .map((f) => <Product114 key={f.key} {...{ api, step, call, field: f, answer }} />)
            ) : (
              <small>없음</small>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
