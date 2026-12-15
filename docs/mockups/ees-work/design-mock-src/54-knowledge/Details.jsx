import { useState } from 'react'
import {
  Braces,
  Split,
  ArrowUpRight,
  ChevronRight,
  Pencil,
  Network,
  ArrowRight,
  Link2,
  UserRound,
  CornerDownRight,
} from 'lucide-react'
import { apiOf, bindings, nextUses, source, two } from './model'

export function Details({ jobs, op, hot, setHot, tab, setTab, bind, open, onMap, focusField, openImpact }) {
  const a = apiOf(op)
  const uses = nextUses(jobs, op)
  const labels = [['입력 설정', Object.keys(op.inputs).length], ['결과 사용처', uses.length], ['API 명세']]
  return (
    <section className="details">
      <div className="bindingTabs">
        {labels.map(([name, count], i) => (
          <button
            key={i}
            className={tab === i ? 'active' : ''}
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
          >
            {name}
            {count !== undefined && <small>{count}</small>}
          </button>
        ))}
        <div className="push" />
        <button className="atlasJump" onClick={() => onMap(op.api)}>
          <Network size={15} />
          <span>API 관계 보기</span>
        </button>
      </div>
      {tab === 0 && (
        <div className="valueTable">
          <div className="valueHeader">
            <span>입력 항목</span>
            <span>값을 가져오는 곳</span>
            <span>연결 필드</span>
            <span>예시 값</span>
          </div>
          {Object.entries(op.inputs).map(([k, v]) => {
            const { origin, value } = source(jobs, op, k)
            return (
              <button
                data-binding={k}
                key={k}
                className={'valueLine ' + (hot === 'i' + k || focusField === k ? 'highlighted' : '')}
                onPointerEnter={() => setHot('i' + k)}
                onPointerLeave={() => setHot('')}
                onClick={() => bind(k)}
              >
                <span>
                  <b>{a.inputs[k].name}</b>
                  <code>{k}</code>
                </span>
                <span>
                  {origin ? (
                    <>
                      <small>{origin.no}</small>
                      {origin.name}
                    </>
                  ) : (
                    bindings[v.kind]
                  )}
                </span>
                <span>{origin ? <code className="keyMark">{v.key}</code> : '—'}</span>
                <code>{value}</code>
                <Pencil size={15} />
              </button>
            )
          })}
        </div>
      )}
      {tab === 1 && (
        <div className="valueTable destTable">
          <div className="valueHeader">
            <span>결과 필드</span>
            <span>값을 받는 작업</span>
            <span>입력 항목</span>
            <span>예시 값</span>
          </div>
          {Object.entries(a.outputs).map(([k, f]) => {
            const items = uses.filter((v) => v.key === k)
            if (!items.length)
              return (
                <div className="valueLine inactive" key={k}>
                  <span>
                    <b>{f.name}</b>
                    <code>{k}</code>
                  </span>
                  <span>후속 연결 없음</span>
                  <span>—</span>
                  <code>{f.example}</code>
                </div>
              )
            return items.map(({ to, input }) => (
              <button
                className={'valueLine ' + (hot === 'o' + k || focusField === k ? 'highlighted' : '')}
                key={to.id + input}
                onClick={() => open(to.id, input)}
                onPointerEnter={() => setHot('o' + k)}
                onPointerLeave={() => setHot('')}
              >
                <span>
                  <b>{f.name}</b>
                  <code>{k}</code>
                </span>
                <span>
                  <small>{to.no}</small>
                  {to.name}
                </span>
                <span>
                  <code className="keyMark">{input}</code>
                </span>
                <code>{f.example}</code>
                <ChevronRight size={15} />
              </button>
            ))
          })}
        </div>
      )}
      {tab === 1 && openImpact && uses.length > 0 && (
        <div className="impactJumps">
          <span>
            <Split size={14} />
            영향 범위
          </span>
          {[...new Set(uses.map((item) => item.key))].map((key) => (
            <button key={key} onClick={() => openImpact(op.api + '.' + key)}>
              {a.outputs[key].name}
              <ArrowUpRight size={14} />
            </button>
          ))}
        </div>
      )}
      {tab === 2 && (
        <div className="spec">
          <div className="specIntro">
            <span className="request">
              <b>{a.method}</b>
              <code>{a.path}</code>
            </span>
            <p>{a.description}</p>
          </div>
          {['inputs', 'outputs'].map((k, i) => (
            <div key={k} className="specSide">
              <strong>{i ? '응답' : '요청'}</strong>
              {Object.entries(a[k]).map(([key, f]) => (
                <div key={key}>
                  <code>{key}</code>
                  <span>{f.name}</span>
                  <small>{f.type}</small>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function Flow({ proc, jobs, op, open }) {
  const data = jobs.flatMap((j) => nextUses(jobs, j))
  const [linked, only] = useState(false)
  const connected = new Set(data.flatMap((x) => [x.from.id, x.to.id]))
  const shown = linked ? jobs.filter((j) => connected.has(j.id)) : jobs
  return (
    <div className="overview">
      <div className="overHead">
        <div>
          <h2>전체 흐름</h2>
          <p>
            {proc.stages.length}단계 · 작업 {shown.length}개 · 값 전달 {data.length}곳
          </p>
        </div>
        {!!data.length && (
          <button
            className={'btn outline ' + (linked ? 'active' : '')}
            aria-pressed={linked}
            onClick={() => only(!linked)}
          >
            <Link2 size={16} />
            연결된 작업만
          </button>
        )}
      </div>
      {proc.stages.map(
        (stage, i) =>
          shown.some((j) => j.stage === stage.id) && (
            <section key={stage.id} className="flowStage">
              <div className="flowCaption">
                <span>{two(i + 1)}</span>
                <h3>{stage.name}</h3>
              </div>
              <div className="flowRows">
                {shown
                  .filter((j) => j.stage === stage.id)
                  .map((j) => {
                    const inputs = Object.entries(j.inputs || {}).filter(([, v]) => v.kind === 'result')
                    const a = apiOf(j)
                    return (
                      <div key={j.id} className={'flowJob ' + (op.id === j.id ? 'active' : '')}>
                        <button className="flowName" onClick={() => open(j.id)}>
                          <span>{j.no}</span>
                          {a ? <Braces size={16} /> : <UserRound size={16} />}
                          <b>{j.name}</b>
                          <ChevronRight size={15} />
                        </button>
                        {a ? (
                          <div className="flowInfo">
                            <button onClick={() => open(j.id)}>
                              <span className="request">
                                <b>GET</b>
                                <code>{a.path}</code>
                              </span>
                            </button>
                            {inputs.map(([k, v]) => {
                              const { origin } = source(jobs, j, k)
                              return (
                                <button className="mapped" key={k} onClick={() => open(j.id, k)}>
                                  <CornerDownRight size={14} />
                                  <span>
                                    {origin.no} {origin.name}
                                  </span>
                                  <code>{v.key}</code>
                                  <ArrowRight size={14} />
                                  <code>{k}</code>
                                </button>
                              )
                            })}
                          </div>
                        ) : (
                          <p>{j.description}</p>
                        )}
                      </div>
                    )
                  })}
              </div>
            </section>
          ),
      )}
    </div>
  )
}
