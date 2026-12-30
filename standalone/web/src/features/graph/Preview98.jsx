import { ChevronRight, GitMerge } from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { Form, Select } from './PanelParts98.jsx'

export function Preview98() {
  const { design, p, f, select } = useFlow()
  const trace = design.caseTrace
  if (!trace) return null
  return (
    <Form title="경로 미리보기">
      <p className="small98">
        조건을 고르면 연결선이 강조됩니다. API를 호출하거나 결과를 만들지 않습니다.
      </p>
      <div className="trail98">
        <h3>지나는 작업 {trace.order.length}개</h3>
        {trace.order.map((key, i) => {
          const step = p.byId.get(key)
          const row = trace.jobs[key]
          const join = new Set(f.byJob[key].job.incoming.map((a) => a.from)).size > 1
          return (
            <div key={key} className="pathChoice">
              <button type="button" onClick={() => select(key)}>
                <i>{i + 1}</i>
                <span>
                  <b>{step.title}</b>
                  {join && (
                    <small>
                      <GitMerge size={13} />
                      합류
                    </small>
                  )}
                </span>
                <ChevronRight size={15} />
              </button>
              {row.exits.length > 1 && (
                <Select
                  label="이 경우"
                  aria={step.no + ' ' + step.title + ' 경로 선택'}
                  value={row.key}
                  change={(id) => design.chooseBranch((old) => ({ ...old, [key]: id }))}
                  options={row.exits.map((e) => [
                    e.id,
                    e.text + ' → ' + (p.byId.get(e.to)?.title || '종료'),
                  ])}
                />
              )}
            </div>
          )
        })}
      </div>
    </Form>
  )
}
