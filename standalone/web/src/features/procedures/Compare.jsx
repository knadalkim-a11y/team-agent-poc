import { useMemo } from 'react'
import { ArrowDown, ArrowRight, Braces, ChevronDown, GitBranch, UserRoundCheck } from 'lucide-react'
import { useWork, ProcIcon } from '../../shared/WorkspaceUI.jsx'
import { useLoad, Wait } from '../../shared/ActionUI.jsx'
import { loadPublication } from '../execution/session.js'
import { graph } from '../../domain/graph/editor.js'
import { comparable, routeLayouts, tracePath, samples } from '../../domain/graph/paths97.js'
import { Connections } from '../graph/Connections.jsx'
import { RouteGrid } from '../graph/RouteGrid.jsx'
import { RouteMap98 } from '../graph/RouteMap98.jsx'

export function firstPair(proc, all) {
  return all.find((p) => p.id !== proc?.id && comparable(p)) || all.find((p) => p.id !== proc?.id)
}

function Toggles({ label, options, choice, change }) {
  return (
    <div className="set97" role="group" aria-label={label}>
      <strong>{label}</strong>
      <div>
        {options.map(([key, title]) => (
          <button key={key} type="button" onClick={() => change(key)} aria-pressed={key === choice}>
            {title}
          </button>
        ))}
      </div>
    </div>
  )
}

function MiniJob({ job, f, trace, open, part }) {
  const active = trace?.jobs[job.id]
  const no = f.byJob[job.id].no
  const name = job.title,
    Icon = job.apis.length ? Braces : UserRoundCheck
  const meta = job.apis.length
    ? job.apis.map((a) => a.title).join(' → ')
    : job.route.judge
      ? '담당자 판정'
      : job.step.node.confirmation_note_required
        ? '확인 메모 필수'
        : '담당자 확인'
  return (
    <button
      type="button"
      className={
        'miniJob97' + (active ? ' reached97' : trace ? ' muted97' : '') + (part ? ' part97' : '')
      }
      data-target={job.id}
      title={no + ' ' + name + ' · 해당 작업 열기'}
      onClick={() => open(job.id)}
    >
      <span className={'glyph97 ' + (job.apis.length ? 'api97' : 'manual97')}>
        <Icon size={16} aria-hidden />
      </span>
      <span className="miniContent97">
        <span className="name97">
          <small>{no}</small>
          <b>{name}</b>
        </span>
        {(!part || !!job.apis.length) && meta !== name && (
          <span className="small97">
            {job.apis.length === 1 && <span className="apiPrefix97">API</span>}
            {meta}
          </span>
        )}
      </span>
      {active && (
        <span
          className="markPath97"
          aria-label={'선택 경로의 ' + (trace.order.indexOf(job.id) + 1) + '번째 작업'}
        >
          {trace.order.indexOf(job.id) + 1}
        </span>
      )}
    </button>
  )
}
function SimplePath({ f, job, open }) {
  const exits = job.exits.filter((e) => e.to && f.byJob[e.to])
  if (!exits.length) return null
  if (exits.length === 1)
    return (
      <div className="simplePass97">
        <ArrowDown size={16} />
      </div>
    )
  return (
    <div className="simpleChoices97">
      {exits.map((e) => (
        <button key={e.id} onClick={() => open(e.to)}>
          {e.text}
          <ArrowRight size={13} />
          {f.byJob[e.to].no}
        </button>
      ))}
    </div>
  )
}

function Column({ base, proc, other, all, label, change, open, trace }) {
  const f = useMemo(() => graph(base.p, base.proc), [base])
  const { layouts, splits, merged } = useMemo(() => routeLayouts(f), [f])
  const go = (key) => open(proc, key)
  const card = (job, part = false) => <MiniJob job={job} f={f} trace={trace} open={go} part={part} />
  const selected = trace?.order.map((k) => f.byJob[k])
  return (
    <section className="comparisonColumn97" aria-label={label + ' 절차 · ' + proc.name}>
      <header className="compareHead97">
        <ProcIcon proc={proc} />
        <div className="compareSelect97">
          <label>
            <b>{proc.name}</b>
            <ChevronDown size={16} />
            <select
              value={proc.id}
              aria-label={label + ' 절차 선택'}
              onChange={(e) => change(e.target.value)}
            >
              {all
                .filter((p) => p.id !== other.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <small>
            {proc.system_id} · {proc.stages.length}단계 ·{' '}
            {selected ? (
              <>
                <b>경로상 작업 {selected.length}개</b> · 전체 {proc.jobs.length}개
              </>
            ) : (
              '작업 ' + proc.jobs.length + '개'
            )}
          </small>
        </div>
        <button className="openOne97 btn" onClick={() => open(proc)} aria-label={proc.name + ' 열기'}>
          절차 열기
        </button>
      </header>
      <div className="compareMap97">
        {(!merged.size || !comparable(proc)) &&
        f.jobs.some((a) => a.job.exits.length > 1 || a.job.incoming.length > 1) ? (
          <RouteMap98
            flow={{ f, procedure: proc }}
            renderJob={card}
            compare
            open={go}
            trace={trace}
            heading={({ stage, no }) => (
              <div className="miniStage97">
                <h3>
                  <span>{no}단계</span> {stage.title}
                </h3>
              </div>
            )}
          />
        ) : (
          <>
            {merged.size > 0 && <Connections layouts={layouts} trace={trace} />}
            {f.stages.map(({ stage, no }) => {
              const layout = layouts.get(stage.id)
              return (
                <section key={stage.id} className="miniStage97">
                  <h3>
                    <span>{no}단계</span> {stage.title}
                  </h3>
                  {layout?.kind ? (
                    <RouteGrid
                      compare
                      layout={layout}
                      trace={trace}
                      flow={{ f, procedure: proc }}
                      renderJob={(z) => card(z, true)}
                    />
                  ) : (
                    stage.jobs.map((job) => (
                      <div className="baseNode97" key={job.id}>
                        {card(job)}
                        {splits.has(job.id) ? (
                          <div className={'miniDecision97' + (trace ? ' reached97' : '')}>
                            <span>
                              <GitBranch size={13} />{' '}
                              {job.exits.some((e) => e.text.startsWith('가동 상태 = '))
                                ? '가동 상태에 따라'
                                : '결과에 따라'}
                            </span>
                          </div>
                        ) : (
                          <SimplePath job={job} f={f} open={go} />
                        )}
                      </div>
                    ))
                  )}
                </section>
              )
            })}
          </>
        )}
      </div>
      <div className="pathSummary97" aria-live="polite">
        {selected ? (
          <>
            <strong>선택 경로</strong>
            <span>
              {selected.map((item, i) => (
                <span key={item.no}>
                  {i > 0 && <ArrowRight size={13} />}
                  <button onClick={() => go(item.job.id)} title={item.no + ' ' + item.job.title}>
                    {item.job.title}
                  </button>
                </span>
              ))}
            </span>
          </>
        ) : (
          <span>{base.proc.description || base.definition.description}</span>
        )}
      </div>
    </section>
  )
}

function Both({ pair, all, bases, open }) {
  const { route, patch } = useWork()
  const possible = pair.every(comparable)
  const sample =
    possible && samples.some(([s]) => s === route.sample) ? route.sample : possible ? 'empty' : 'all'
  const verdict = route.verdict === 'normal' ? 'normal' : 'issue'
  const traces = bases.map((b) => tracePath(b.p, sample, verdict))
  const judgment = traces.some((t) => t?.asks)
  function change(i, id) {
    const next = i === 0 ? [id, pair[1].id] : [pair[0].id, id]
    patch({
      id: next[0],
      version: undefined,
      job: undefined,
      compare: next[1],
      sample: undefined,
      verdict: undefined,
    })
  }
  return (
    <div className="compare97" data-show-path={sample !== 'all' || undefined}>
      <div className="conditionsBar97">
        {possible ? (
          <>
            <Toggles
              label="조회 결과"
              options={samples}
              choice={sample}
              change={(v) => patch({ sample: v })}
            />
            {judgment && (
              <Toggles
                label="교대 전 현장 판정"
                options={[
                  ['normal', '정상'],
                  ['issue', '이상'],
                ]}
                choice={verdict}
                change={(v) => patch({ verdict: v })}
              />
            )}
            <span className="note97">
              {sample !== 'all' && (
                <>
                  <span className="blueLine97" />
                  선택한 경로
                  <i />
                </>
              )}
              실제 실행 없음
            </span>
          </>
        ) : (
          <span className="neutral97">
            두 절차의 전체 흐름을 비교합니다. 작업을 선택하면 해당 절차로 이동합니다.
          </span>
        )}
      </div>
      <div
        className={'compareScroll97' + (possible ? ' align97' : '')}
        tabIndex={0}
        role="region"
        aria-label="두 절차의 작업 흐름"
      >
        {pair.map((proc, i) => (
          <Column
            key={proc.id}
            proc={proc}
            other={pair[1 - i]}
            base={bases[i]}
            label={i === 0 ? '첫 번째' : '두 번째'}
            all={all}
            trace={traces[i]}
            change={(id) => change(i, id)}
            open={open}
          />
        ))}
      </div>
    </div>
  )
}

export function Comparison({ proc, peer, open }) {
  const { data, bridge } = useWork()
  const pair = [proc, peer]
  const load = useLoad(
    (signal) => Promise.all(pair.map((p) => loadPublication(bridge, p, data.contracts, null, signal))),
    [bridge, proc.id, proc.version, peer.id, peer.version],
  )
  if (!load.value) return <Wait inline title="절차 비교" state={load} />
  return <Both pair={pair} all={data.workflows} bases={load.value} open={open} />
}
