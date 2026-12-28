import { returnsMany } from '../../domain/connections/preview.js'
import React, { useMemo, useState } from 'react'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import {
  FileSpreadsheet,
  Paperclip,
  Keyboard,
  Pin,
  GripVertical,
  Link2,
  Check,
  ArrowDown,
  Link2Off,
  ArrowRight,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import {
  choices98,
  availableRepairs,
  canBackup,
  applyData,
  repairPlan,
} from '../../domain/graph/data98.js'
import { pathIssues, receivesResult100 } from '../../domain/graph/editor.js'
import { join, labelOf, makeKey, valueText } from '../../domain/connections/plan.js'
import { Intro, Form, Field, Select, Button, Summary, Warnings, Callout, Chain } from './PanelParts98.jsx'
import { attempt } from './useDesign98.js'
import { newId } from '../../domain/graph/actions.js'

export function Repairs98({ plan, repairs, set }) {
  const { p } = useFlow()
  if (!plan.draft) return null
  const fixes = availableRepairs(plan.draft, p.ops)
  if (!fixes.length) return null
  const selected = repairs.selected || []
  return (
    <div className="section98">
      <h3>결과가 없을 때만 보완</h3>
      {fixes.map((item, i) => (
        <div key={i} className="assist98">
          <span>{item.title}</span>
          <Button
            aria-pressed={selected.includes(i)}
            icon={selected.includes(i) ? Check : Link2}
            onClick={() => {
              const next = selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i]
              set({
                selected: next,
                plan: repairPlan(
                  plan,
                  p.ops,
                  fixes.filter((x, h) => next.includes(h)),
                ),
              })
            }}
          >
            처음 입력한 {item.match.label} 사용
          </Button>
        </div>
      ))}
      {repairs.plan && !repairs.plan.warnings.length && (
        <Callout good>성공 경로는 API 결과를 그대로 사용해요. 누락된 필수값이 없어요.</Callout>
      )}
    </div>
  )
}
function sourceName(p, src) {
  const ref = src?.result
  if (ref) {
    const s = p.byId.get(ref.job_id),
      call = s?.calls.find((c) => c.l.id === ref.connection_id)
    return (
      (s?.no || '') +
      ' ' +
      (call?.title || '이전 작업') +
      ' · ' +
      (call?.fields.find((f) => f.key === ref.field)?.label || ref.field)
    )
  }
  if (src?.shared) return '최초 입력 · ' + src.shared.label
  if (src?.input) return '수행할 때 입력'
  if (src?.table) return '첨부한 표 · ' + src.table.field
  return src && 'constant' in src ? '지정값 · ' + valueText(src.constant) : '사용 안 함'
}
export function Data98() {
  const { design: d, p, f, def, select } = useFlow(),
    k = d.data.from
  const step = p.byId.get(k)
  const [api, setApi] = useState(d.data.api || step.calls[0]?.l.id)
  const call = step.calls.find((c) => c.l.id === api) || step.calls[0]
  const fields = call?.op?.inputs || []
  const [name, target] = useState(d.data.name || '')
  const field = fields.find((t) => t.name === name) || fields[0]
  const current = field && call.l.inputs[field.name]
  const file = field?.in === 'file'
  const [draft, write] = useState(null),
    [hover, on] = useState(false)
  function update(value) {
    d.setStaged(!!value)
    d.report('')
    write(value)
  }
  const sources = call ? choices98(p, step, call, field) : []
  const apply = (key) => {
    const match = sources.find((t) => t.key === key)
    if (!match) return
    const { source, field: out } = match
    const next = join(source, out, field)
    const origin = p.byId.get(source.job_id)?.calls.find((c) => c.l.id === source.connection_id)
    if (file || (!returnsMany(origin) && next.result.mode !== 'batch')) next.result.mode = 'one'
    update(next)
  }
  const value = draft || current
  const ref = value?.result
  const manual = value?.input && !value.shared
  const fixed = value && Object.hasOwn(value, 'constant')
  const self = () => update(current?.input && !current.shared ? current : { input: newId('field') })
  const previous = () => {
    if (sources.length === 1) apply(sources[0].key)
    else document.querySelector('.sources98 button')?.focus()
  }
  const preset = () =>
    update({ constant: current?.constant ?? call.op.test_values?.[field.name] ?? field.enum?.[0] ?? '' })
  const facts = useMemo(() => pathIssues(p, true), [p])
  const fallback =
    field && ref && !file
      ? canBackup(p, k, { name: field.name, f: field, label: labelOf(field), src: value }, facts)
      : null
  const missing = !!ref && ref.job_id !== k && !receivesResult100(p, facts.get(k), ref)
  const plan = draft ? attempt(() => applyData(def, p, k, call, field, draft)) : null
  function patch(part) {
    update({ result: { ...ref, ...part } })
  }
  function setFallback() {
    const v = { ...ref }
    if (ref.fallback98) delete v.fallback98
    else v.fallback98 = fallback
    update({ result: v })
  }
  const selected = ref && JSON.stringify([ref.job_id, ref.connection_id, ref.field])
  return (
    <Form
      title="API 입력 연결"
      submit={() => d.run(plan, 'API 입력을 연결했어요.')}
      disabled={!draft || !!plan?.error}
      label="연결 적용"
    >
      <Intro k={k} kind="값을 받을 작업" />
      {step.calls.length > 1 && (
        <Select
          label="받는 API"
          value={call?.l.id}
          options={step.calls.map((c, i) => [c.l.id, i + 1 + ' · ' + c.title])}
          change={(v) => {
            if (!d.checkForm()) {
              setApi(v)
              target('')
              update(null)
            }
          }}
        />
      )}
      {field ? (
        <>
          <Select
            label="연결할 입력"
            value={field.name}
            change={(v) => {
              if (!d.checkForm()) {
                target(v)
                update(null)
              }
            }}
            options={fields.map((t) => [t.name, labelOf(t) + (t.required ? ' · 필수' : '')])}
          />
          <div className="section98">
            <h3>{file ? '어떤 파일을 보낼까요?' : '값을 어디서 가져올까요?'}</h3>
            <div className="sourceModes99">
              <Button icon={file ? Paperclip : Keyboard} aria-pressed={!!manual} onClick={self}>
                {file ? '직접 첨부' : field.enum?.length ? '목록 선택' : '직접 입력'}
              </Button>
              {!file && (
                <Button icon={Pin} aria-pressed={!!fixed} onClick={preset}>
                  고정값
                </Button>
              )}
              <Button
                icon={file ? FileSpreadsheet : Link2}
                aria-pressed={!!ref}
                disabled={!sources.length}
                onClick={previous}
              >
                {file ? '앞 API의 파일' : '앞 API 결과'}
              </Button>
            </div>
            {fixed && (
              <ParamValue
                p={field}
                label={labelOf(field) + ' 고정값'}
                value={value.constant}
                onChange={(constant) => update({ constant })}
              />
            )}
            {file && manual && <p>실행할 때 ‘{call.title}’의 입력란에서 원본을 한 번 첨부해요.</p>}
            {!file && manual && <p>작업을 선택하면 오른쪽에 ‘{labelOf(field)}’ 입력란이 보여요.</p>}
            {sources.length > 0 && <h3>{file ? '연결 가능한 결과 파일' : '앞에서 받은 결과'}</h3>}
            {sources.length ? (
              <>
                <small>항목을 누르거나 아래 칸으로 끌어 놓으세요.</small>
                <div className="sources98">
                  {sources.map((a) => (
                    <button
                      key={a.key}
                      type="button"
                      draggable={true}
                      aria-pressed={selected === a.key}
                      onClick={() => apply(a.key)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-ees98', a.key)
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                    >
                      <GripVertical size={14} />
                      <span>
                        <b>{a.label}</b>
                        <small>{a.title}</small>
                      </span>
                      {selected === a.key && <Check size={15} />}
                    </button>
                  ))}
                </div>
              </>
            ) : file && !call.op?.fileMode99 ? (
              <small>외부 API에는 직접 첨부한 원본을 확인한 뒤 전송합니다.</small>
            ) : file ? (
              <small>앞 API가 파일을 반환하면 여기서 연결할 수 있어요.</small>
            ) : null}
            <div
              className={'socket98' + (hover ? ' over98' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                e.dataTransfer.dropEffect = 'copy'
                on(true)
              }}
              onDragLeave={() => on(false)}
              onDrop={(e) => {
                e.preventDefault()
                on(false)
                apply(e.dataTransfer.getData('application/x-ees98'))
              }}
            >
              <span>
                {file && manual ? '실행 시 파일 첨부' : value ? sourceName(p, value) : '여기에 놓기'}
              </span>
              <ArrowDown size={14} />
              <b>
                {call.title} · {labelOf(field)}
              </b>
            </div>
          </div>
          {!file && ref && ref.mode !== 'batch' && (
            <Select
              label="여러 건이면"
              value={ref.mode}
              change={(mode) => patch({ mode })}
              options={[
                ['one', '한 건만 사용 · 여러 건이면 중지'],
                ['each', '각각 한 번씩 실행'],
              ]}
            />
          )}
          {ref?.mode === 'batch' && <Callout>여러 값을 목록 하나로 모아 전달해요.</Callout>}
          {missing && !ref.fallback98 && (
            <Callout warn>
              앞의 API 결과가 없는 경로가 있어요. {labelOf(field)} 입력을 보완하세요.
            </Callout>
          )}
          {(fallback || ref?.fallback98) && (
            <div className="section98">
              <h3>결과가 없을 때만</h3>
              <Button
                aria-pressed={!!ref.fallback98}
                icon={ref.fallback98 ? Check : Link2}
                onClick={setFallback}
              >
                처음 입력한 {(fallback || ref.fallback98).label} 사용
              </Button>
            </div>
          )}
          {!file && ref && (
            <Button className="text98" icon={Link2Off} onClick={() => update({ input: newId('field') })}>
              이 작업에서 새로 입력받기
            </Button>
          )}
          <Warnings plan={plan} />
        </>
      ) : (
        <Callout>이 API는 별도 입력이 필요하지 않아요.</Callout>
      )}
      {call && (
        <Button
          onClick={() => {
            if (!d.checkForm()) select(makeKey(k, call.l.id))
          }}
        >
          API 설정 열기
        </Button>
      )}
    </Form>
  )
}
