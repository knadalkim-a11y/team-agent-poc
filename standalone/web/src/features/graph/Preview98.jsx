import React from 'react'
import {
  ChevronRight,
  Check,
  RotateCcw,
  ArrowRight,
  Flag,
  GitMerge,
  FlaskConical,
  ClipboardCheck,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { Form, Callout, Button, Intro, Field, Select, Summary, Value, NextPath } from './PanelParts98.jsx'
import { circumstances } from '../../domain/graph/sim98.js'
import { describe } from '../../domain/graph/edit98.js'

function Settings({ k }) {
  const { design: d, p, f } = useFlow(),
    trace = d.caseTrace
  const step = p.byId.get(k),
    v = d.values[k] || {},
    s = trace.jobs[k]
  const { route, fields, samples } = circumstances(p, step)
  const api = step.calls.length > 0,
    judge = route.judge
  const change = (part) => d.assume((old) => ({ ...old, [k]: { ...old[k], ...part } }))
  const first = route.rules?.[0]?.caption || '조치 필요'
  const next = route.otherCaption || '확인 완료'
  if (!api && !judge) return null
  return (
    <section className="predict98">
      <strong>{describe(f, k)}</strong>
      {s.skipped && <small>앞 작업의 결과가 0건이라 이 API를 호출하지 않아요.</small>}
      {api && !s.skipped && (
        <Select
          label={step.no + ' API 결과'}
          hide
          value={v.outcome || 'ok'}
          change={(outcome) => change({ outcome })}
          options={[
            ['ok', '조회 성공'],
            ['empty', '결과 없음 · 0건'],
            ['fail', '호출 실패'],
          ]}
        />
      )}
      {api &&
        !s.skipped &&
        (v.outcome || 'ok') === 'ok' &&
        fields.map((field) => (
          <Value
            key={field.key}
            label={field.label + (field.unit ? ' (' + field.unit + ')' : '')}
            aria={step.no + ' ' + field.label}
            f={field}
            value={v.fields?.[field.key] ?? samples[field.key]}
            change={(value) => change({ fields: { ...v.fields, [field.key]: value } })}
          />
        ))}
      {judge && s.review && (
        <Select
          label={step.no + ' 담당자 판정'}
          hide
          value={v.judge || 'completed'}
          change={(judge) => change({ judge })}
          options={[
            ['action_required', first],
            ['completed', next],
            ['wait', '판정 보류 · 대기'],
          ]}
        />
      )}
      {s.edge && !s.problem && (
        <small>{s.edge.id === 'end' ? '여기서 종료' : s.edge.text + ' → ' + describe(f, s.to)}</small>
      )}
    </section>
  )
}
export function Preview98() {
  const { design: d, p, f, select, j, startScope } = useFlow(),
    trace = d.caseTrace
  if (!trace) return null
  const settings = trace.order.filter((k) => {
    const t = p.byId.get(k)
    return t.calls.length || t.node.route?.judge
  })
  const a = d.changes
  return (
    <Form
      title="경로 미리보기"
      foot={
        <>
          <Button icon={RotateCcw} onClick={() => d.assume({})}>
            가정 초기화
          </Button>
          <Button
            primary
            icon={FlaskConical}
            onClick={() => {
              d.close()
              startScope('all', p.steps[0].key)
            }}
          >
            시험 실행
          </Button>
        </>
      }
    >
      <p className="small98">가정한 결과로 경로를 따라가요. API 호출이나 실행 기록은 남지 않아요.</p>
      {j && !trace.order.includes(j.job.id) && (
        <NextPath from={j.job.id} label={j.no + ' 작업을 지나는 조건 보기'} />
      )}
      <Callout warn={!!trace.block} good={trace.success}>
        {trace.reason}
        {!!trace.block && (
          <Button
            className="text98"
            onClick={() =>
              p.byId.get(trace.block).calls.length
                ? d.show('data', { from: trace.block })
                : select(trace.block)
            }
          >
            입력·작업 설정 확인
          </Button>
        )}
      </Callout>
      {settings.length > 0 && (
        <div className="predicts98">
          {settings.map((k) => (
            <Settings key={k} k={k} />
          ))}
        </div>
      )}
      <div className="trail98">
        <h3>지나는 작업 {trace.order.length}개</h3>
        {trace.order.map((k, i) => {
          const x = trace.jobs[k],
            joint = new Set(f.byJob[k].job.incoming.map((a) => a.from)).size > 1
          return (
            <button key={k} type="button" onClick={() => select(k)}>
              <i>{i + 1}</i>
              <span>
                <b>{x.title}</b>
                {joint && (
                  <small>
                    <GitMerge size={13} />
                    합류 · 한 번 실행
                  </small>
                )}
                {x.inputs.map((s, h) => (
                  <small key={h}>{s}</small>
                ))}
                {x.problem && <small>{x.problem}</small>}
              </span>
              <ChevronRight size={15} />
            </button>
          )
        })}
      </div>
      <div className="section98">
        <h3>같은 가정으로 비교</h3>
        <span className="small98">
          {d.baseline === p
            ? '지금의 절차가 비교 기준이에요.'
            : '편집 전과 현재의 경로와 전달값을 비교해요.'}
        </span>
        {a ? (
          <>
            <b>{a.label}</b>
            <Summary
              items={[
                ['기준', a.left],
                ['현재', a.right],
              ]}
            />
          </>
        ) : (
          d.baseline !== p && <Callout good>경로와 전달값이 같아요.</Callout>
        )}
        <Button icon={Flag} disabled={d.baseline === p} onClick={d.remember}>
          현재 절차를 비교 기준으로
        </Button>
        <p className="small98">
          이 기준은 편집하는 동안만 유지돼요. 검증 기준을 저장하려면 시험 실행을 사용하세요.
        </p>
      </div>
    </Form>
  )
}
