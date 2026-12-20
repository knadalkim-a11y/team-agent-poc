import React, { useState, useMemo, useEffect, useRef } from 'react'
import {
  FileDown,
  Info,
  Database,
  ArrowLeft,
  Search,
  ChevronDown,
  ChevronRight,
  Play,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Check,
  LoaderCircle,
  RefreshCw,
  Braces,
  ArrowUpDown,
  Link2,
} from 'lucide-react'
import { Glyph, DataCell, Warning, Select, Field, name, unit, summaryText, Table } from './common.jsx'
import { previewTitle, Typed } from './inspector.jsx'
import { uid } from './schema.mjs'
import { compute, showVal, ref } from './engine.mjs'

export function download(fields, rows) {
  const quote = (s) => {
    let value = String(s ?? '')
    if (typeof s === 'string' && /^\s*[=+\-@]/.test(value)) value = "'" + value
    return '"' + value.replaceAll('"', '""') + '"'
  }
  const lines = [fields.map((f) => f.label), ...rows.map((r) => fields.map((f) => r.vals[f.key]))]
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + lines.map((row) => row.map(quote).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'EES-result.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1200)
}
function traceRequests(item, row) {
  const trace = [],
    seen = new Set(),
    requests = new Map(),
    arr = []
  function walk(s) {
    if (!s || seen.has(s)) return
    seen.add(s)
    walk(s.input)
    walk(s.other)
    trace.push(s)
    for (const req of s.requests) requests.set(req.key, { req, s })
  }
  walk(item)
  const visited = new Set(),
    ids = new Set()
  function rows(r) {
    if (!r || visited.has(r)) return
    visited.add(r)
    const pair = requests.get(r.request)
    if (pair && !ids.has(pair.req.key)) {
      ids.add(pair.req.key)
      arr.push(pair)
      for (const x of pair.req.from) rows(x)
    }
    for (const x of r.parents || []) rows(x)
  }
  rows(row)
  return { trace, arr }
}
function Detail({ item, row }) {
  const { trace, arr } = traceRequests(item, row)
  return (
    <div className="g-trace n-trace">
      <div className="g-trail">
        {trace.map((s, i) => (
          <React.Fragment key={s.job.id}>
            {i > 0 && <ChevronRight size={13} />}
            <span>{name(s)}</span>
          </React.Fragment>
        ))}
      </div>
      <div className="n-pairs">
        {item.fields.map((f) => (
          <span key={f.key}>
            <small>{f.label}</small>
            <b>{showVal(row.vals[f.key])}</b>
          </span>
        ))}
      </div>
      {arr.map(({ req, s }, index) => (
        <details key={req.key} className="n-tracecall" open={!index}>
          <summary>
            {s.number} {req.name || s.api?.name} · 호출 {req.index} ·{' '}
            {req.failed ? '실패' : req.results.length + '행'}
          </summary>
          <code>{req.url}</code>
          {!!req.from.length && (
            <>
              <h4>전달한 원본</h4>
              <Table
                fields={req.inputFields || s.input?.fields || []}
                rows={req.from}
                label="전달한 원본"
              />
            </>
          )}
          {req.failed ? (
            <Warning>이 호출의 결과가 누락되었습니다.</Warning>
          ) : req.results.length ? (
            <>
              <h4>호출 결과</h4>
              <Table
                fields={req.rawFields || s.fields.filter((f) => !f.key.startsWith('in:'))}
                rows={req.results}
                label="호출 결과"
              />
            </>
          ) : (
            <p className="g-help">조건에 맞는 응답이 없습니다.</p>
          )}
        </details>
      ))}
    </div>
  )
}
import { Evidence } from '@app/connections/Panel.jsx'
export function ResultTable({ item, compact = false }) {
  return item.connections ? (
    <Evidence key={item.job.id} results={item.connections} />
  ) : (
    <GenericTable item={item} compact={compact} />
  )
}
function GenericTable({ item, compact = false }) {
  const [term, set] = useState(''),
    [expanded, expand] = useState(''),
    [sort, order] = useState(null),
    [limit, more] = useState(60)
  const fields = item.fields
  const rows = item.rows.filter((r) =>
    fields.some((f) =>
      showVal(r.vals[f.key]).toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()),
    ),
  )
  if (sort)
    rows.sort((a, b) => {
      const x = a.vals[sort.key],
        y = b.vals[sort.key]
      return (
        sort.dir *
        (typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x ?? '').localeCompare(String(y ?? ''), 'ko', { numeric: true }))
      )
    })
  return (
    <section className={'g-report' + (compact ? ' short' : '')}>
      <div className="g-reportbar">
        <div className="g-resultname">
          <strong>{previewTitle(item)}</strong>
          <span>{rows.length}행</span>
        </div>
        <div className="grow" />
        <div className="g-search">
          <Search size={15} />
          <input
            type="search"
            value={term}
            onChange={(e) => set(e.target.value)}
            placeholder="결과 검색"
            aria-label="결과 검색"
          />
        </div>
        <button className="btn" onClick={() => download(fields, rows)} disabled={!rows.length}>
          <FileDown size={15} />
          CSV
        </button>
      </div>
      <div className="g-gridbox n-report-table" tabIndex="0" role="region" aria-label="전체 결과">
        <table className="g-table n-grid">
          <thead>
            <tr>
              {fields.map((f) => (
                <th
                  key={f.key}
                  aria-sort={f.key === sort?.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                >
                  <button onClick={() => order({ key: f.key, dir: f.key === sort?.key ? -sort.dir : 1 })}>
                    {f.label}
                    {f.key === sort?.key ? (
                      <ChevronDown
                        size={13}
                        style={{ transform: sort.dir === 1 ? 'rotate(180deg)' : 'none' }}
                      />
                    ) : (
                      <ArrowUpDown size={12} />
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((row) => {
              const on = expanded === row.key
              return (
                <React.Fragment key={row.key}>
                  <tr className={on ? 'g-expanded' : ''}>
                    {fields.map((f, i) => (
                      <td key={f.key}>
                        {i === 0 ? (
                          <button
                            className="g-detailbtn"
                            aria-expanded={on}
                            onClick={() => expand(on ? '' : row.key)}
                          >
                            {on ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            <DataCell row={row} field={f} />
                          </button>
                        ) : (
                          <DataCell row={row} field={f} />
                        )}
                      </td>
                    ))}
                  </tr>
                  {on && (
                    <tr>
                      <td colSpan={fields.length} className="g-expandedcell">
                        <Detail item={item} row={row} />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              )
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="g-empty">
            {term
              ? '검색과 일치하는 결과가 없습니다.'
              : item.skipped
                ? '실행 조건에 따라 건너뛴 작업입니다.'
                : '표시할 결과가 없습니다.'}
          </p>
        )}
        {rows.length > limit && (
          <button className="btn" onClick={() => more(limit + 60)}>
            다음 60행 표시
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <small>첫 열을 누르면 해당 행의 출처와 호출별 입력·응답을 확인할 수 있습니다.</small>
      )}
    </section>
  )
}
export function TableDialog({ g, item }) {
  return (
    <>
      <div className="g-recap">
        <Glyph kind={item.job.kind} />
        <div>
          <h3>{name(item)}</h3>
          <small>{summaryText(item)}</small>
        </div>
        <span className="grow" />
        <small>모의 데이터</small>
      </div>
      <ResultTable item={item} />
      <div className="g-dialogfoot">
        <button
          className="btn"
          onClick={() => {
            g.close()
            g.pick(item.job.id)
          }}
        >
          작업 설정
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={() => g.show('trial')}>
          <Play size={14} />
          시험 실행
        </button>
      </div>
    </>
  )
}
const schedule = (p) =>
  p.steps.flatMap((step) =>
    step.requests.length
      ? step.requests.map((req) => ({ step, req }))
      : [{ step, manual: step.job.kind === 'manual' && !step.skipped }],
  )
function Steps({ plan, index, queue, idle }) {
  return (
    <ol className="g-runsteps">
      {plan.steps.map((s) => {
        const current = queue[index],
          todo = queue.filter((q) => q.step === s),
          done = queue.slice(0, index).filter((q) => q.step === s)
        const active = current?.step === s && !idle,
          complete = done.length === todo.length && !idle,
          failed = done.some((q) => q.req?.failed)
        const status = s.problem
          ? '설정 필요'
          : s.skipped
            ? '건너뜀'
            : s.calls
              ? s.calls + '회 · ' + s.rows.length + '행'
              : unit(s)
        return (
          <li key={s.job.id} aria-current={active ? 'step' : undefined}>
            <Glyph
              kind={s.job.kind === 'api' && s.job.mode !== 'once' ? 'history' : s.job.kind}
              size={16}
            />
            <div className="g-flexcol">
              <strong>{name(s)}</strong>
              <small>{active && current.req ? current.req.url : summaryText(s)}</small>
              {!!s.calls && (
                <details className="n-requests">
                  <summary>호출별 입력 {s.calls}건</summary>
                  {s.requests.map((r, i) => (
                    <div className="n-request" key={r.key}>
                      <code>{r.url}</code>
                      <small>
                        {!idle && i < done.length
                          ? r.failed
                            ? '실패'
                            : r.results.length + '행'
                          : '예정'}
                      </small>
                    </div>
                  ))}
                </details>
              )}
            </div>
            <div className="grow" />
            <div className="g-status">
              {failed ? (
                <span className="g-bad">1건 실패</span>
              ) : active ? (
                <span className="g-active">
                  {current.manual ? (
                    '확인 대기'
                  ) : (
                    <>
                      <LoaderCircle className="g-rot" size={14} />
                      {todo.length > 1 ? done.length + ' / ' + todo.length : '처리 중'}
                    </>
                  )}
                </span>
              ) : complete ? (
                <span className="g-success">
                  <CheckCircle2 size={14} />
                  {s.job.kind === 'manual' && !s.skipped ? '완료' : status}
                </span>
              ) : (
                <span>{idle ? status : '대기'}</span>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
export function RunResult({ g, report, onRetry, busy, onAgain }) {
  const plan = useMemo(
    () => compute(report.doc, report.catalog, new Set(report.fail ? [report.fail] : []), report.bindings),
    [report],
  )
  const [id, pick] = useState(plan.output?.job.id)
  const outputs = plan.steps.filter((s) => s.job.kind !== 'manual')
  const item = outputs.find((s) => s.job.id === id) || plan.output
  const fail = plan.steps.flatMap((s) => s.requests).find((r) => r.failed)
  return (
    <>
      <div className="g-runheader">
        {fail ? (
          <AlertTriangle className="g-bad" size={22} />
        ) : (
          <CheckCircle2 className="g-success" size={22} />
        )}
        <div>
          <h3>{fail ? '일부 호출 실패' : '시험 실행 완료'}</h3>
          <small>
            {report.doc.name} · API {report.calls + report.retries}회
            {report.retries ? ' (재시도 1회 포함)' : ''} · 모의 데이터
          </small>
        </div>
        <span className="grow" />
        {item && (
          <Select
            label="작업별 실행 결과"
            value={item.job.id}
            options={outputs.map((s) => [s.job.id, name(s)])}
            onChange={pick}
          />
        )}
      </div>
      {fail && (
        <div className="g-failure">
          <div>
            호출 {fail.index}의 응답이 누락되었습니다.<code className="n-failed">{fail.url}</code>
          </div>
          {onRetry && (
            <button className="btn" disabled={busy} onClick={onRetry}>
              <RefreshCw className={busy ? 'g-rot' : ''} size={15} />
              {busy ? '재시도 중' : '실패 1건 재시도'}
            </button>
          )}
        </div>
      )}
      <details className="g-runlog" open={!item}>
        <summary>작업별 실행 내역 · {plan.steps.length}개</summary>
        <Steps plan={plan} queue={schedule(plan)} index={Infinity} />
      </details>
      {item && <ResultTable key={item.job.id} item={item} compact />}
      <div className="g-dialogfoot">
        {onAgain ? (
          <button className="btn" onClick={onAgain} disabled={busy}>
            <RefreshCw size={14} />
            다시 설정
          </button>
        ) : (
          <button className="btn" onClick={() => g.show('runs')}>
            <ArrowLeft size={14} />
            시험 기록
          </button>
        )}
        <span className="grow" />
        <button className="btn primary" onClick={g.close}>
          {onAgain ? '편집으로 돌아가기' : '확인'}
        </button>
      </div>
    </>
  )
}
export function Trial({ g }) {
  const { doc, catalog } = g
  const [bindings, update] = useState({}),
    [report, finish] = useState(null),
    [index, progress] = useState(-1),
    [fail, inject] = useState(''),
    [paused, pause] = useState(false),
    [busy, retry] = useState(false)
  const plan = useMemo(
    () => compute(doc, catalog, new Set(index >= 0 && fail ? [fail] : []), bindings),
    [doc, catalog, bindings, index >= 0, fail],
  )
  const queue = useMemo(() => schedule(plan), [plan])
  const idle = index < 0
  const now = queue[index]
  const requests = plan.steps.findLast((s) => s.calls)?.requests || []
  const prompts = g.plan.steps.flatMap((s) =>
    (s.api?.inputs || [])
      .filter((p) => s.job.args[p.key]?.from === 'prompt')
      .map((p) => ({ s, p, id: s.job.id + '|' + p.key })),
  )
  const advance = () => progress((i) => i + 1)
  const pane = useRef()
  useEffect(() => {
    if (report || idle || paused) return
    if (index === queue.length) {
      const snap = {
        id: uid(),
        at: Date.now(),
        doc,
        fail,
        bindings,
        calls: plan.calls,
        retries: 0,
        catalog: catalog.filter((a) => plan.steps.some((s) => s.job.api === ref(a))),
      }
      finish(snap)
      g.addRun(snap)
      return
    }
    if (now?.manual) {
      pane.current?.scrollIntoView({ block: 'nearest' })
      return
    }
    const timer = setTimeout(advance, queue.length > 20 ? 70 : now?.req ? 270 : 320)
    return () => clearTimeout(timer)
  }, [index, paused, report])
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => {
      const ok = { ...report, fail: '', retries: 1 }
      finish(ok)
      g.addRun(ok)
      retry(false)
    }, 480)
    return () => clearTimeout(timer)
  }, [busy, report])
  if (report)
    return (
      <RunResult
        g={g}
        report={report}
        busy={busy}
        onRetry={() => retry(true)}
        onAgain={() => {
          progress(-1)
          finish(null)
          inject('')
        }}
      />
    )
  const calls = queue.slice(0, Math.max(index, 0)).filter((x) => x.req).length
  const previous = now?.manual
    ? plan.steps.slice(0, plan.steps.indexOf(now.step)).findLast((s) => s.fields.length)
    : null
  return (
    <>
      <div className="g-runheader">
        <div>
          <h3>{doc.name || '새 업무 절차'}</h3>
          <small>
            {doc.system} · {doc.stages.length}단계 · 작업 {plan.steps.length}개
          </small>
        </div>
        <div className="grow" />
        <span className="g-active">
          <Database size={15} />
          {idle ? '예상 API 호출 ' + plan.calls + '회' : calls + ' / ' + plan.calls + '회 호출'}
        </span>
      </div>
      {idle && prompts.length > 0 && (
        <div className="n-prompts">
          {prompts.map(({ s, p, id }) => (
            <Field key={id} title={s.number + ' · ' + p.label}>
              <Typed
                type={p.type}
                value={bindings[id] ?? s.job.args[p.key].value}
                label={'실행 입력 ' + p.label}
                set={(v) => {
                  update({ ...bindings, [id]: v })
                  inject('')
                }}
              />
            </Field>
          ))}
        </div>
      )}
      {!idle && (
        <progress className="g-progress" aria-label="시험 실행 진행률" max={queue.length} value={index} />
      )}
      <Steps plan={plan} index={Math.max(0, index)} queue={queue} idle={idle} />
      {plan.problem ? (
        <Warning>{plan.problem}</Warning>
      ) : (
        idle &&
        requests.length > 0 && (
          <>
            <label className="g-inject">
              <input
                type="checkbox"
                checked={!!fail}
                onChange={(e) => inject(e.target.checked ? requests[0].key : '')}
              />
              실패 상황 테스트 · 호출 1건 실패
            </label>
            {fail && (
              <Select
                label="실패시킬 호출"
                options={requests.map((r) => [r.key, r.index + ' · ' + r.url])}
                value={fail}
                onChange={inject}
              />
            )}
          </>
        )
      )}
      {now?.manual && (
        <div className="g-manual" ref={pane}>
          <strong>{now.step.job.name}</strong>
          <p>{now.step.job.instructions || '작업을 마친 뒤 완료를 확인하세요.'}</p>
          {now.step.job.criteria && <small>완료 기준 · {now.step.job.criteria}</small>}
          {previous && <Table label="확인할 결과" rows={previous.rows} fields={previous.fields} />}
        </div>
      )}
      <p className="g-help">
        <Info size={15} />
        예시 데이터로만 실행합니다. 실제 API 호출이나 설비 변경은 없습니다.
      </p>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          {idle ? '취소' : '실행 중단'}
        </button>
        <div className="grow" />
        {plan.problem ? (
          <button className="btn primary" onClick={g.fix}>
            설정 확인
          </button>
        ) : idle ? (
          <button className="btn primary" onClick={() => progress(0)}>
            <Play size={14} fill="currentColor" />
            모의 실행 시작
          </button>
        ) : now?.manual && !paused ? (
          <button className="btn primary" onClick={advance}>
            <Check size={15} />
            작업 완료
          </button>
        ) : (
          <button className="btn" onClick={() => pause(!paused)}>
            {paused ? '계속 실행' : '일시 정지'}
          </button>
        )}
      </div>
    </>
  )
}
