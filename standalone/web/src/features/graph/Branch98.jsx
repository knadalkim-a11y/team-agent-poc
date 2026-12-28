import { Operand105 } from './Operand105.jsx'
import React, { useMemo, useState } from 'react'
import { Plus, Trash2, GitMerge, ChevronDown, ArrowDown, CornerDownRight } from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { addBranch, describe } from '../../domain/graph/edit98.js'
import { predicates, operators, policy, selectedCall, multiRows } from '../../domain/graph/routing.js'
import { typed, numberType } from '../../domain/graph/sim98.js'
import { Form, Intro, Select, Field, Value, Button, Callout, Warnings, forward } from './PanelParts98.jsx'
import { attempt } from './useDesign98.js'

const arm = (label, mode = 'task') => ({ label, mode, name: '', to: '' })
const make = (f) => ({
  field: f.key,
  rhs: undefined,
  op: numberType(f) ? 'gte' : 'eq',
  match: 'any',
  value: f.type === 'boolean' ? 'true' : '',
})
export function Branch98() {
  const { design: d, p, f, def } = useFlow()
  const { from } = d.data
  const source = f.byJob[from].job,
    node = source.step,
    api = node.calls.length > 0
  const original = source.exits.find((e) => e.id === 'ok')?.to || ''
  const [type, set] = useState(api ? 'api' : 'judge')
  const judge = type === 'judge'
  const [link, use] = useState(policy(p, from).connection_id || node.calls.at(-1)?.l.id)
  const by = { connection_id: link }
  const fields = predicates(p, from, by)
  const selected = selectedCall(p, from, by)
  const many =
    !!selected?.op?.result_path ||
    Object.values(selected?.l.inputs || {}).some((v) => (v.result || v.table)?.mode === 'each')
  const [rules, update] = useState(() => [make(fields[0])])
  const [arms, write] = useState(() => [arm('조치 필요'), arm('확인 완료')])
  const [join, meet] = useState(original ? 'next' : 'new')
  const [name, rename] = useState('')
  const [empty, nothing] = useState(source.exits.find((e) => e.id === 'empty')?.to || '')
  const [fail, failure] = useState(source.exits.find((e) => e.id === 'fail')?.to || '')
  const [hold, setHold] = useState(false)
  const fieldOf = (r) => fields.find((f) => f.key === r.field) || fields[0]
  const targets = forward(f, from)
  const normal = arms.some((a) => a.mode === 'task' || a.mode === 'join')
  const jr = normal ? join : 'stop'
  const aV = arms.map((a) => (a.mode === 'join' && jr === 'stop' ? { ...a, mode: 'stop' } : a))
  const config = {
    type,
    link,
    join: jr,
    name,
    arms: aV,
    empty: judge && hold ? 'verify' : empty,
    fail,
    rules: rules.map((r) => ({ ...r, value: r.rhs ? undefined : typed(fieldOf(r), r.value) })),
  }
  const missing =
    arms.some((a) => (a.mode === 'task' && !a.name.trim()) || (judge && !a.label.trim())) ||
    (jr === 'new' && !name.trim()) ||
    (!judge && rules.some((r) => !r.rhs && !String(r.value).trim()))
  const plan = missing ? null : attempt(() => addBranch(def, p, from, config))
  function submit() {
    if (missing)
      return d.report(
        !judge && rules.some((r) => !r.rhs && !String(r.value).trim())
          ? '비교할 결과값을 입력하세요.'
          : judge && arms.some((a) => !a.label.trim())
            ? '각 판정의 이름을 입력하세요.'
            : '빈 작업 이름을 입력하거나, 작업을 건너뛰려면 ‘바로 합류’를 선택하세요.',
      )
    d.run(plan, '분기를 만들었어요. 새 작업을 선택하면 그 안에 다시 분기할 수 있어요.')
  }
  const updateArm = (i, part) => write((rows) => rows.map((a, j) => (j === i ? { ...a, ...part } : a)))
  const updateRule = (i, part) => update((rows) => rows.map((a, j) => (j === i ? { ...a, ...part } : a)))
  const leave = (i) => {
    write((rows) => rows.filter((_, j) => i !== j))
    update((rows) => rows.filter((_, j) => i !== j))
  }
  const add = () => {
    const prev = rules.at(-1)
    update([
      ...rules,
      {
        ...prev,
        rhs: undefined,
        value: fieldOf(prev).type === 'boolean' ? String(prev.value !== 'true') : '',
      },
    ])
    write([...arms.slice(0, -1), arm(''), arms.at(-1)])
  }
  const toMany = jr === 'new' ? '새 공통 작업' : jr === 'next' ? describe(f, original) : describe(f, jr)
  const destinations = [
    ['', '여기서 종료'],
    ...(jr !== 'stop' ? [['join', '합류 · ' + toMany]] : []),
    ...targets,
  ]
  return (
    <Form title="분기 만들기" label="분기 만들기" submit={submit}>
      <Intro k={from} />
      {api ? (
        <Select
          label="무엇으로 나눌까요?"
          value={type}
          change={(v) => {
            set(v)
            if (v === 'judge' && arms.length > 2) {
              write([arms[0], arms.at(-1)])
              update([rules[0]])
            }
          }}
          options={[
            ['api', 'API 결과에 따라'],
            ['judge', '담당자가 직접 판정'],
          ]}
        />
      ) : null}
      {api && !judge && node.calls.length > 1 && (
        <Select
          label="기준 API"
          options={node.calls.map((c) => [c.l.id, c.title])}
          value={link}
          change={(v) => {
            use(v)
            update([make(predicates(p, from, { connection_id: v })[0])])
            write([arms[0], arms.at(-1)])
          }}
        />
      )}
      <p className="small98">
        {judge
          ? '담당자가 한 경로를 선택해요. 판정을 보류하면 이 작업에서 기다려요.'
          : '위에서 처음 맞는 경로 하나만 실행해요.'}
      </p>
      <div className="arms98">
        {arms.map((a, i) => {
          const last = i === arms.length - 1,
            r = rules[i],
            field = r ? fieldOf(r) : null
          const lab = '경로 ' + (i + 1)
          return (
            <React.Fragment key={i}>
              {!judge && last && rules.length < 6 && (
                <Button icon={Plus} className="more98" onClick={add}>
                  조건 경로 추가
                </Button>
              )}
              <div className="arm98">
                <div className="armHead98">
                  <b>{judge ? lab : last ? '그 외 결과' : '조건 ' + (i + 1)}</b>
                  {!judge && !last && rules.length > 1 && (
                    <Button icon={Trash2} onClick={() => leave(i)} aria-label={lab + ' 삭제'} />
                  )}
                </div>
                {judge ? (
                  <Field
                    label={lab + ' 판정 이름'}
                    hide
                    max={40}
                    value={a.label}
                    change={(v) => updateArm(i, { label: v })}
                  />
                ) : (
                  !last && (
                    <>
                      <Select
                        label={lab + ' 결과 항목'}
                        hide
                        value={r.field}
                        options={fields.map((f) => [
                          f.key,
                          f.label + (f.unit ? ' (' + f.unit + ')' : ''),
                        ])}
                        change={(v) => updateRule(i, make(fields.find((f) => f.key === v)))}
                      />
                      <Operand105
                        p={p}
                        from={from}
                        api={link}
                        field={field}
                        value={r.rhs}
                        label={lab + ' 비교 기준'}
                        change={(rhs) => updateRule(i, { rhs })}
                      />
                      <div className={r.rhs ? '' : 'pair98'}>
                        <Select
                          label={lab + ' 비교 방법'}
                          hide
                          value={r.op}
                          options={operators(field)}
                          change={(op) => updateRule(i, { op })}
                        />
                        {!r.rhs && (
                          <Value
                            f={field}
                            label={lab + ' 비교 값'}
                            hide
                            value={r.value}
                            change={(value) => updateRule(i, { value })}
                          />
                        )}
                      </div>
                      {many && r.field && (
                        <Select
                          label={lab + ' 여러 건 처리'}
                          hide
                          value={r.match}
                          options={[
                            ['any', '하나라도 맞을 때'],
                            ['all', '모두 맞을 때'],
                          ]}
                          change={(match) => updateRule(i, { match })}
                        />
                      )}
                    </>
                  )
                )}
                <div className="next98">
                  <CornerDownRight size={16} />
                  <Select
                    label={lab + ' 처리'}
                    hide
                    value={a.mode}
                    change={(mode) => {
                      updateArm(i, { mode, to: targets[0]?.[0] || '' })
                      if (mode === 'join' && join === 'stop') meet(original ? 'next' : 'new')
                    }}
                    options={[
                      ['task', '새 작업 추가'],
                      ['join', '바로 합류'],
                      ...(targets.length ? [['direct', '기존 작업으로 이동']] : []),
                      ['stop', '여기서 종료'],
                    ]}
                  />
                </div>
                {a.mode === 'task' && (
                  <Field
                    label={lab + ' 작업 이름'}
                    hide
                    placeholder="작업 이름 입력"
                    value={a.name}
                    change={(name) => updateArm(i, { name })}
                  />
                )}
                {a.mode === 'direct' && (
                  <Select
                    label={lab + ' 도착지'}
                    hide
                    value={a.to}
                    change={(to) => updateArm(i, { to })}
                    options={targets}
                  />
                )}
                {a.mode === 'stop' && <small>이 경로는 합류하지 않아요.</small>}
              </div>
            </React.Fragment>
          )
        })}
      </div>
      {normal && (
        <div className="together98">
          <h3>
            <GitMerge size={15} />
            경로가 끝나면
          </h3>
          <Select
            label="합류할 곳"
            hide
            value={join}
            change={(v) => {
              meet(v)
              if (v === 'stop') {
                write(aV.map((a) => (a.mode === 'join' ? { ...a, mode: 'stop' } : a)))
                if (empty === 'join') nothing('')
                if (fail === 'join') failure('')
              }
            }}
            options={[
              ...(original ? [['next', describe(f, original) + '에서 합류']] : []),
              ['new', '새 공통 작업에서 합류'],
              ...targets.filter((t) => t[0] !== original).map(([k, t]) => [k, t + '에서 합류']),
              ['stop', '합류 없이 종료'],
            ]}
          />
          {join === 'new' && (
            <Field
              label="공통 작업 이름"
              hide
              placeholder="공통 작업 이름 입력"
              value={name}
              change={rename}
            />
          )}
          {join !== 'stop' && (
            <small>
              도착한 경로에서 한 번만 실행해요.
              {join === 'new' && original ? ' 이후 ' + describe(f, original) + '으로 이어져요.' : ''}
            </small>
          )}
        </div>
      )}
      {api && (
        <details className="moreBox98">
          <summary>
            결과 없음·호출 실패 <span>{!empty && !fail && !(judge && hold) ? '종료' : '경로 설정'}</span>
          </summary>
          <Select
            label="결과 없음"
            options={judge ? [['verify', '담당자가 판정'], ...destinations] : destinations}
            value={judge && hold ? 'verify' : empty}
            change={(v) => {
              setHold(v === 'verify')
              nothing(v === 'verify' ? '' : v)
            }}
          />
          <Select label="호출 실패" options={destinations} value={fail} change={failure} />
        </details>
      )}
      <Warnings plan={plan} />
    </Form>
  )
}
