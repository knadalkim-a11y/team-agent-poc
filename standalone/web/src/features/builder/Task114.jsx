import {
  ArrowRight,
  Braces,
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
import { inputRefs, labelOf, valueText, makeKey } from '../../domain/connections/plan.js'
import { httpFileInputs } from '../../domain/connections/fileInputs.js'
import { displayRef, ports, portRef } from '../../domain/graph/cards114.js'
import { TypeIcon, inputName } from './CardDialogs114.jsx'

export function inputText(p, src, trial) {
  if (src?.join)
    return (
      '조합 · ' +
      src.join.map((r) => ('constant' in r ? r.constant : displayRef(p, r))).join(src.separator)
    )
  if (src?.files || src?.result)
    return inputRefs(src)
      .map((r) => displayRef(p, r))
      .join(' + ')
  if (src?.table) return '입력 표 · ' + src.table.field
  if (trial?.length) return trial.map((f) => f.name).join(', ')
  if (src && Object.hasOwn(src, 'constant')) return '직접 입력 · ' + valueText(src.constant)
  return src?.input ? '값 입력' : '선택 안 함'
}
export function outputValues(answer, f) {
  return answer?.items?.map((it) => it.row[f.key]).filter((v) => v !== undefined) || []
}
function Product114({ api, step, call, field: f, answer }) {
  const { readOnly, beginDrag, inspect, add, isShown } = api
  const ref = portRef(step, call, f)
  const files = answer?.files?.[f.key] || []
  const values = outputValues(answer, f)
  const example = files.length
    ? files.length === 1
      ? files[0].name
      : files.length + '개'
    : values.length > 1
      ? values.length + '건'
      : valueText(values[0])
  const single = files.length === 1 && !f.array
  const title = single ? files[0].name : (f.label || f.key) + (f.array ? ' 전체' : '')
  const detail = [
    single && f.base64 ? '' : single ? f.label : answer ? example || '값 없음' : f.type,
    f.base64 ? (answer ? 'Base64 복원' : 'Base64') : '',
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
  return (
    <div className={'output114' + (files.length ? ' ready114' : '')} data-output={f.key} {...attrs(ref)}>
      <div className="line114">
        {!disabled && <GripVertical className="grip114" />}
        <TypeIcon field={f} />
        <button
          className="item114"
          disabled={!answer}
          title={[f.label, title, detail].filter(Boolean).join(' · ')}
          onClick={() => inspect(step, call, f, files[0])}
        >
          <b>{title}</b>
          <small>{detail}</small>
        </button>
        {answer && (
          <button aria-label={f.label + ' 미리보기'} onClick={() => inspect(step, call, f, files[0])}>
            <Eye />
          </button>
        )}
        {!disabled && (
          <button
            className="next114"
            aria-label={f.label + ' 다음 작업'}
            onClick={(e) => {
              e.stopPropagation()
              add({ ref })
            }}
          >
            <CornerDownRight />
            <span>다음 작업</span>
          </button>
        )}
      </div>
      {f.array &&
        files.map((file, i) => {
          const member = { ...ref, selection: { by: 'position', index: i } }
          return (
            <div className="line114 part114" data-member={i} key={i} {...attrs(member)}>
              <GripVertical />
              <button className="item114" onClick={() => inspect(step, call, f, file)}>
                {i + 1}. {file.name}
              </button>
              {!disabled && (
                <button
                  aria-label={file.name + ' 다음 작업'}
                  onClick={(e) => {
                    e.stopPropagation()
                    add({ ref: member })
                  }}
                >
                  <CornerDownRight />
                </button>
              )}
            </div>
          )
        })}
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
            <span className="method114">{op.method}</span>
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
            <button className="outline114" onClick={() => run(step)}>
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
            {op?.inputs.map((t) => {
              const src = link.inputs[t.name]
              const parts = t.in === 'file' ? httpFileInputs(op) : []
              const selected = src?.files?.length === 1 && src.files[0].selection
              const mapping = inputText(p, src, trial[t.name])
              return (
                <div key={t.name} className="twins114" {...dropProps(step, t)}>
                  <button
                    className="input114"
                    data-input={t.name}
                    title={mapping}
                    disabled={readOnly}
                    onClick={() => map(step, t)}
                  >
                    <TypeIcon field={t.in === 'file' ? { type: 'file' } : t} />
                    <span className="item114">
                      <b>
                        {selected
                          ? selected.by === 'name'
                            ? selected.name
                            : selected.index + 1 + '번째 파일'
                          : inputName(op, t)}
                      </b>
                      <small>
                        {selected
                          ? displayRef(p, { ...src.files[0], selection: undefined }) +
                            (selected.by === 'name' ? ' · 파일명 일치' : ' · 순서 기준')
                          : mapping}
                      </small>
                    </span>
                    <ChevronDown />
                  </button>
                  <button className="target114" disabled={readOnly} onClick={() => map(step, t)}>
                    <ArrowRight />
                    <b>
                      {inputName(op, t)}
                      {t.required && <span className="required114"> *</span>}
                    </b>
                    <small>
                      {[
                        parts.length ? parts.map((f) => f.label).join(' + ') : t.wire_name || t.name,
                        parts.some((f) => f.base64) ? 'Base64' : '',
                        (t.in === 'file' ? parts.some((f) => f.array) : t.type === 'array') ? '배열' : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </button>
                </div>
              )
            })}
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
