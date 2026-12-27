import { ArrowLeft, ArrowRight, UserRoundCheck, CircleHelp, CornerDownRight } from 'lucide-react'
import { scenarioOrigin, stepName } from '../../domain/simulation/scenario.js'
import { formatFieldValue } from '../../domain/dataflow/describe.js'
import { InlineStatus } from '../../shared/InlineStatus.jsx'

export function ScenarioEvidence({ p, result, focus, back, choose, edit }) {
  const s = p.byId.get(focus.key)
  if (!s) return null
  const t = result.trace.steps.find((row) => row.key === s.key)
  const shown = t?.calls.filter((call) => !focus.linkId || call.evidence.id === focus.linkId) || []
  const blocked = t?.wait && !t.checked
  const diff = result.at === s.key
  const canOpen = t && !blocked && t.edge?.to && result.trace.steps.some((r) => r.key === t.edge.to)
  return (
    <InlineStatus
      title="시뮬레이션 근거"
      tag="가정값"
      close={back}
      footer={
        <div className="checksFooter95">
          <button onClick={back}>
            <ArrowLeft size={15} />
            비교 결과
          </button>
          <button className="primary95" onClick={() => edit(s.key, focus.linkId)}>
            이 작업 편집
          </button>
        </div>
      }
    >
      <div className="sim95 evidence95">
        <p className="caption95">
          {result.spec.name} · {s.stage}단계
        </p>
        <h3>
          {s.no} {s.title}
        </h3>
        {diff && (
          <div className="diff95" data-tone={result.verdict}>
            <b>{result.verdict === 'miss' ? '첫 차이' : '미확인'}</b>
            <p>{result.reason}</p>
          </div>
        )}
        {!t && (
          <p className="muted95">
            {result.trace.waiting && s.index > p.byId.get(result.trace.waiting).index
              ? '담당자 확인 이후의 작업입니다. 확인을 가정하기 전까지는 결과가 없습니다.'
              : '이 상황에서 거치지 않는 작업입니다.'}
          </p>
        )}
        {t?.calls.length > 1 && (
          <div className="order95">
            {t.calls.map((c, i) => (
              <button
                type="button"
                key={c.evidence.id}
                aria-pressed={focus.linkId === c.evidence.id}
                onClick={() =>
                  choose({ key: s.key, linkId: focus.linkId === c.evidence.id ? '' : c.evidence.id })
                }
              >
                {i + 1}. {c.title}
              </button>
            ))}
          </div>
        )}
        {t && focus.linkId && !shown.length && (
          <p className="muted95">이 API의 결과는 확인하지 못했습니다.</p>
        )}
        {shown.map((c) => {
          const input = s.inputs.filter((a) => a.link.id === c.evidence.id)
          return (
            <section className="receipt95" key={c.evidence.id}>
              <h4>{c.title}</h4>
              <p className="caption95">입력 · {c.inputs.length}건</p>
              {c.inputs.slice(0, 4).map((row, i) => (
                <div key={i} className="pairs95">
                  {!input.length && <span>입력 항목 없음</span>}
                  {input.map((a) => (
                    <div key={a.name}>
                      <span>{a.label}</span>
                      <b>{formatFieldValue(a.name + ' ' + a.label, row[a.name])}</b>
                      <small>
                        <CornerDownRight size={13} />
                        {result.spec.data?.some(
                          (d) =>
                            d.job === s.key &&
                            d.id === c.evidence.id &&
                            d.field === a.name &&
                            d.substitute,
                        )
                          ? '시험용으로 대신 넣은 값'
                          : a.src.result
                            ? scenarioOrigin(p, a.src.result)
                            : a.src.input
                              ? '처음에 넣은 값'
                              : a.src.shared
                                ? '앞서 입력한 값'
                                : '설정한 값'}
                      </small>
                    </div>
                  ))}
                </div>
              ))}
              {c.inputs.length > 4 && <small>처음 4건만 표시합니다.</small>}
              <p className="caption95">가정한 결과 · {c.failed ? '조회 실패' : c.rows.length + '건'}</p>
              {c.rows.slice(0, 4).map((row, i) => (
                <div key={i} className="pairs95">
                  {c.fields.map((f) => (
                    <div key={f.key}>
                      <span>{f.label}</span>
                      <b>{formatFieldValue(f.key + ' ' + f.label, row[f.key])}</b>
                    </div>
                  ))}
                </div>
              ))}
              {c.rows.length > 4 && <small>처음 4건만 표시합니다.</small>}
            </section>
          )
        })}
        {t && (blocked || t.checked) && (
          <section className="receipt95">
            <h4>
              <UserRoundCheck size={17} />
              {blocked
                ? '담당자 확인 대기'
                : t.edge?.text === '확인 불가'
                  ? '확인 불가 가정 · 미점검'
                  : '담당자 확인을 가정함'}
            </h4>
            <p>{s.node.completion?.rule || s.node.instructions || '담당자가 직접 확인합니다.'}</p>
            {t.proofRequired && t.edge?.text !== '확인 불가' && (
              <p className="muted95">실제 수행 시 근거를 기록해야 합니다.</p>
            )}
          </section>
        )}
        {t && !blocked && t.edge && (
          <div className="next95">
            <div className="caption95">다음 경로 · {t.edge.text}</div>
            {canOpen ? (
              <button className="link95" onClick={() => choose({ key: t.edge.to })}>
                {stepName(p, t.edge.to)} <ArrowRight size={14} />
              </button>
            ) : (
              <p>{stepName(p, t.edge.to)}</p>
            )}
          </div>
        )}
      </div>
    </InlineStatus>
  )
}
