import { useRef, useState, useEffect } from 'react'
import {
  X,
  Check,
  Search,
  FileText,
  Braces,
  UserRound,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  ClipboardList,
  Clock3,
  GitFork,
} from 'lucide-react'
import { num, targetsFor, flatten } from './data'
export function Modal({ title, children, close, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="dialogHeader">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="닫기">
            <X size={20} />
          </button>
        </div>
        <div className="dialogBody">{children}</div>
      </div>
    </dialog>
  )
}
export function EditForm({ kind, item, cancel, submit }) {
  const adding = kind.startsWith('add')
  const [name, setName] = useState(adding ? '' : item.name)
  const [desc, setDesc] = useState(adding ? '' : item.desc)
  const stage = kind === 'addStage',
    proc = kind === 'procedure'
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && (!stage || desc.trim()))
          submit(
            stage ? { name: name.trim(), first: desc.trim() } : { name: name.trim(), desc: desc.trim() },
          )
      }}
    >
      <label>
        {proc ? '절차' : stage ? '단계' : '작업'} 이름
        <input autoFocus value={name} maxLength={64} required onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        {stage ? '첫 작업 이름' : proc ? '절차 목적' : '수행 안내'}
        {stage ? (
          <input value={desc} maxLength={64} required onChange={(e) => setDesc(e.target.value)} />
        ) : (
          <textarea rows="3" value={desc} maxLength={250} onChange={(e) => setDesc(e.target.value)} />
        )}
      </label>
      {adding && <div className="note">시안에서는 담당자가 확인하는 수동 작업으로 추가됩니다.</div>}
      <div className="dialogActions">
        <button type="button" className="btn" onClick={cancel}>
          취소
        </button>
        <button disabled={!name.trim() || (stage && !desc.trim())} className="btn primary">
          {adding ? '추가' : '적용'}
        </button>
      </div>
    </form>
  )
}
export function BindForm({ job, all, index, cancel, apply }) {
  const [k, n, id, key, v] = job.inputs[index]
  const prior = all
    .slice(
      0,
      all.findIndex((j) => j.id === job.id),
    )
    .filter((j) => j.outputs)
  const [origin, setOrigin] = useState(id || (key === '고정값' ? 'constant' : 'context'))
  const [field, setField] = useState(key)
  const [constant, setConstant] = useState(id ? '' : v)
  const other = prior.find((j) => j.id === origin)
  const value = other?.outputs.find((x) => x[0] === field)?.[2] || constant
  function change(e) {
    const next = e.target.value
    setOrigin(next)
    if (next === 'constant') setField('고정값')
    else if (next === 'context') {
      setField(key)
      setConstant(v)
    } else setField(prior.find((j) => j.id === next).outputs[0][0])
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const inputs = structuredClone(job.inputs)
        inputs[index] = [k, n, other?.id || null, field, value.trim()]
        apply({ inputs })
      }}
    >
      <h3>
        {n} <code>{k}</code>
      </h3>
      <label>
        입력 출처
        <select value={origin} onChange={change}>
          {prior.map((j) => (
            <option value={j.id} key={j.id}>
              {j.num} {j.name}
            </option>
          ))}
          {!id && key !== '고정값' && <option value="context">{key}</option>}
          <option value="constant">고정값</option>
        </select>
      </label>
      {other && (
        <label>
          연결 필드
          <select value={field} onChange={(e) => setField(e.target.value)}>
            {other.outputs.map(([k, n]) => (
              <option key={k} value={k}>
                {n} · {k}
              </option>
            ))}
          </select>
        </label>
      )}
      {origin === 'constant' ? (
        <label>
          고정값
          <input value={constant} onChange={(e) => setConstant(e.target.value)} required maxLength={64} />
        </label>
      ) : (
        <div className="note">예시 값　{value}</div>
      )}
      <p className="tip">
        시안에서는 연결을 바꿔 볼 수 있습니다. 실제 데이터의 호환성은 검증하지 않습니다.
      </p>
      <div className="dialogActions">
        <button className="btn" type="button" onClick={cancel}>
          취소
        </button>
        <button className="btn primary" disabled={!value.trim()}>
          적용
        </button>
      </div>
    </form>
  )
}
export function Trial({ all, id, go }) {
  const [index, select] = useState(all.findIndex((j) => j.id === id))
  const job = all[index]
  return (
    <div className="trial">
      <div className="trialnav">
        <button className="icon" aria-label="이전" disabled={index === 0} onClick={() => select(index - 1)}>
          <ChevronLeft />
        </button>
        <span>
          {index + 1} / {all.length}
        </span>
        <button
          className="icon"
          aria-label="다음"
          disabled={index === all.length - 1}
          onClick={() => select(index + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <h3>
        {job.num}　{job.name}
      </h3>
      <p>{job.desc}</p>
      <div className="note">예시 데이터로 실행 과정을 미리 봅니다. 실제 요청은 보내지 않습니다.</div>
      {job.api && (
        <>
          <h4>입력</h4>
          {job.inputs.map(([k, n, id, f, v]) => (
            <div className="kv" key={k}>
              <span>
                {n} <code>{k}</code>
              </span>
              <b>{v}</b>
            </div>
          ))}
          <h4>호출 API</h4>
          <div className="apiPath">
            <b>GET</b>
            <code>{job.path}</code>
          </div>
          <h4>결과 예시</h4>
          {job.outputs.map(([k, n, v]) => (
            <div className="kv" key={k}>
              <span>
                {n} <code>{k}</code>
              </span>
              <b>{v}</b>
            </div>
          ))}
        </>
      )}
      <div className="dialogActions">
        <button className="btn" onClick={() => go(job.id)}>
          이 작업 편집
        </button>
        <button
          className="btn primary"
          onClick={() => (index === all.length - 1 ? go(id) : select(index + 1))}
        >
          {index === all.length - 1 ? '미리보기 종료' : '다음 작업'}
        </button>
      </div>
    </div>
  )
}
export function Library({ kind, procs, ix, pick, go, all, site, setSite }) {
  const [q, setQ] = useState('')
  const [scope, choose] = useState(site)
  if (kind === 'scope')
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setSite(scope)
        }}
      >
        {['공장', '시스템'].map((n, i) => (
          <label key={i}>
            {n}
            <select
              value={scope[i]}
              onChange={(e) => choose(scope.map((v, j) => (i === j ? e.target.value : v)))}
            >
              {(i ? ['EMS', 'MES'] : ['전체 공장', '1공장', '2공장']).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <div className="note">작업 위치 선택 예시입니다. 표시되는 절차와 데이터는 동일합니다.</div>
        <div className="dialogActions">
          <button className="btn primary">적용</button>
        </div>
      </form>
    )
  if (kind === 'log')
    return (
      <div className="emptyLog">
        <Clock3 />
        <h3>실행 기록이 없습니다.</h3>
        <p>시안의 시험 결과는 실행 기록에 남지 않습니다.</p>
      </div>
    )
  if (kind === 'work')
    return (
      <div className="emptyLog">
        <ClipboardList />
        <h3>게시된 업무가 없습니다.</h3>
        <p>이 시안에서는 미게시 상태의 절차를 편집할 수 있습니다.</p>
      </div>
    )
  const tools = kind === 'tools'
  const rows = tools
    ? all
        .filter((j) => j.api)
        .map((j) => [j.api, j.num + ' ' + j.name + '  ·  ' + j.path, () => go(j.id), false])
    : procs.map((p, i) => [
        p.name,
        p.stages.length + '단계  ·  작업 ' + flatten(p).length + '개',
        () => pick(i),
        ix === i,
      ])
  const filtered = rows.filter((r) => (r[0] + r[1]).toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <>
      <label className="search">
        <Search />
        <input
          autoFocus
          type="search"
          placeholder={tools ? '도구 이름 또는 경로 검색' : '절차 검색'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className="optionList">
        {filtered.map(([title, sub, onClick, checked], i) => (
          <button key={i} onClick={onClick}>
            {tools ? <Braces /> : <FileText />}
            <span>
              {title}
              <small>{sub}</small>
            </span>
            {checked ? <Check /> : <ChevronRight />}
          </button>
        ))}
        {!filtered.length && <p>일치하는 항목이 없습니다.</p>}
      </div>
    </>
  )
}

export function Overview({ proc, all, job, go }) {
  const [apiOnly, setApiOnly] = useState(false)
  return (
    <article className="overview">
      <div className="jobTitle">
        <h2>전체 흐름</h2>
        <button
          className={'btn edit ' + (apiOnly ? 'chosen' : '')}
          aria-pressed={apiOnly}
          onClick={() => setApiOnly(!apiOnly)}
        >
          <GitFork />
          연결된 작업만
        </button>
      </div>
      <p className="description">작업의 결과가 어떤 후속 입력으로 이어지는지 확인합니다.</p>
      {proc.stages.map((s, i) => {
        const jobs = all.filter(
          (j) => j.stage === s.id && (!apiOnly || targetsFor(all, j).length || j.inputs?.some((x) => x[2])),
        )
        return jobs.length ? (
          <div className="mapStage" key={s.id}>
            <h3>
              <span>{num(i + 1)}</span>
              {s.label}
            </h3>
            {jobs.map((j) => {
              const dests = targetsFor(all, j)
              return (
                <div key={j.id} className={'mapJob ' + (job.id === j.id ? 'selected' : '')}>
                  <button className="mapName" onClick={() => go(j.id)}>
                    {j.api ? <Braces /> : <UserRound />}
                    {j.num} {j.name}
                  </button>
                  <div className="targets">
                    {dests.length ? (
                      dests.map(({ job: d, input, output }, k) => (
                        <button key={k} onClick={() => go(d.id)}>
                          <code>{output[0]}</code>
                          <ArrowRight />
                          <span>
                            {d.num} {d.name}
                          </span>
                          <code>{input[0]}</code>
                        </button>
                      ))
                    ) : (
                      <span>{j.api ? '연결된 후속 입력 없음' : '담당자 확인'}</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : null
      })}
      {apiOnly && !all.some((j) => j.inputs?.some((x) => x[2])) && (
        <div className="empty">작업 간 입력 연결이 없습니다.</div>
      )}
    </article>
  )
}
