import React, { useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowRight,
  Play,
  CheckCircle2,
  FileSearch,
  CircleAlert,
  ClipboardList,
  Inbox,
} from 'lucide-react'
import { benchState, rememberBench, forgetBench } from './benchState.js'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { wireValues } from '../../domain/connections/inputs.js'
import { valueText } from '../../domain/connections/plan.js'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { describeInputs } from './discovery.js'
import { ReviewRequest, Method } from './Method.jsx'
import {
  examplesFor,
  metadataOnly,
  previewOnly,
  sampleValues,
  hasFileInput,
} from '../../domain/connections/methods.js'

export function ShowRows({ op, rows }) {
  const fields = op.fields
  const list = rows.length > 1 || !!op.result_path
  const [expand, setExpand] = useState(false)
  if (!rows.length)
    return (
      <div className="emptyResult88">
        <Inbox size={22} />
        <strong>조회 결과 0건</strong>
        <span>조건에 맞는 결과가 없습니다. 입력값을 바꿔 보세요.</span>
      </div>
    )
  const show = (v) => (v === null || v === undefined || v === '' ? '값 없음' : valueText(v))
  if (!list)
    return (
      <dl className="pairs88">
        {fields.map((f) => {
          const value = show(rows[0][f.path])
          return (
            <React.Fragment key={f.path}>
              <dt>{f.label || f.path}</dt>
              <dd>
                <span
                  className={value === '이상' ? 'alertValue88' : value === '정상' ? 'goodValue88' : ''}
                >
                  {value}
                </span>
              </dd>
            </React.Fragment>
          )
        })}
      </dl>
    )
  return (
    <>
      <div className="tableClip88" role="region" aria-label="조회한 결과" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {fields.map((f) => (
                <th scope="col" key={f.path}>
                  {f.label || f.path}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, expand ? rows.length : 5).map((row, i) => (
              <tr key={i}>
                {fields.map((f) => (
                  <td key={f.path}>{show(row[f.path])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 5 && (
        <button type="button" className="link" onClick={() => setExpand(!expand)}>
          {expand ? '5건만 보기' : rows.length + '건 모두 보기'}
        </button>
      )}
    </>
  )
}
export function ResponseColumns({ op }) {
  return (
    <div className="columns88">
      {op.fields.length ? (
        op.fields.map((f) => <span key={f.path}>{f.label || f.path}</span>)
      ) : (
        <span>정해진 결과 항목 없음</span>
      )}
    </div>
  )
}
export default function Bench({ op, trial, setTrial, allowed }) {
  const { bridge, launch } = useWork()
  const prior = allowed && benchState(bridge, op)
  const [values, set] = useState(() => prior?.values || sampleValues(op)),
    [busy, pending] = useState(false),
    [error, fail] = useState(() => prior?.error || '')
  const [initial, setInitial] = useState(() => !!(allowed && op.local && (!prior || prior.initial)))
  const preview = previewOnly(op),
    preset = examplesFor(op),
    out = useRef(null),
    wrap = useRef(null)
  useLayoutEffect(() => {
    if (allowed && !hasFileInput(op)) rememberBench(bridge, op, { values, trial, error, initial })
    else forgetBench(bridge, op)
  }, [values, trial, error, initial, allowed])
  const displayed = trial
  const statusOnly = metadataOnly(op) && displayed && (!op.fields.length || !displayed.rows.length)
  const label = preview ? '요청 미리보기' : '시험 조회'
  function input(name, v) {
    setTrial(null)
    setInitial(false)
    fail('')
    set((entries) => ({ ...entries, [name]: v }))
  }
  async function execute() {
    if (busy || !allowed) return
    fail('')
    setInitial(false)
    setTrial(null)
    try {
      const args = wireValues(op.inputs, values)
      if (preview) {
        setTrial({ args, preview: true })
        return
      }
      pending(true)
      const { result } = await bridge.submit({
        action: 'api_test',
        api_id: op.id,
        version: op.version,
        expected_revision: op.revision,
        arguments: args,
        transient: true,
      })
      if (result.status !== 'succeeded' || result.completeness === 'partial')
        throw Error('조회를 마치지 못했습니다. 입력값을 확인하세요.')
      setTrial({ args, rows: result.items.map((i) => i.row), status: result.http_status })
    } catch (e) {
      fail(e.message || '입력값을 확인하세요.')
    } finally {
      pending(false)
    }
  }
  useLayoutEffect(() => {
    if (!trial || !out.current || prior?.spot) return
    const el = out.current,
      parent = wrap.current?.closest('.toolPanel')
    if (parent && el.getBoundingClientRect().bottom > parent.getBoundingClientRect().bottom - 18)
      el.scrollIntoView({ block: 'nearest' })
  }, [trial])
  if (hasFileInput(op))
    return (
      <>
        <Method op={op} />
        <section className="file88">
          <strong>업무 절차에서 파일과 전송 대상을 확인한 뒤 분석합니다.</strong>
          <button
            className="btn"
            disabled={!allowed}
            onClick={() => launch({ kind: 'test', apiId: op.id, version: op.version })}
          >
            요청 미리보기
          </button>
        </section>
      </>
    )
  return (
    <>
      <Method op={op} args={displayed?.args || (initial && allowed ? values : {})} />
      <div className="io88" ref={wrap}>
        <section className="input88" aria-label="보낼 값">
          <header>
            <h3>보낼 값</h3>
            {initial && op.inputs.length > 0 && <span>입력 예시</span>}
          </header>
          <fieldset disabled={busy || !allowed}>
            {op.inputs.map((p) => (
              <div className="field88" key={p.name}>
                <div>
                  <b>{p.label || p.name}</b> <small>{p.required ? '필수' : '선택'}</small>
                </div>
                <ParamValue
                  p={p}
                  value={values[p.name] ?? ''}
                  onChange={(v) => input(p.name, v)}
                  label={(p.label || p.name) + ' 시험값'}
                />
                {p.hint && <small>{p.hint}</small>}
                {!!preset.length && op.inputs[0] === p && (
                  <div className="samples88">
                    <span>예시</span>
                    {preset.map(([v, name]) => (
                      <button
                        key={v}
                        title={name}
                        aria-label={name && !name.includes(String(v)) ? name + ' ' + v : undefined}
                        type="button"
                        aria-pressed={values[p.name] === v}
                        onClick={() => input(p.name, v)}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!op.inputs.length && <p>입력할 조건이 없습니다.</p>}
          </fieldset>
          {error && (
            <p className="error88" role="alert">
              <CircleAlert size={16} />
              {error}
            </p>
          )}
          <div className="send88">
            <small>
              {!allowed
                ? '시험 권한 필요'
                : preview
                  ? '전송하지 않음'
                  : op.local
                    ? '내장 API'
                    : '연결된 API 호출'}
            </small>
            <button className="btn primary" type="button" disabled={busy || !allowed} onClick={execute}>
              {preview ? <FileSearch size={16} /> : <Play size={16} />}
              {busy ? '조회 중' : label}
            </button>
          </div>
        </section>
        <div className="connect88" aria-hidden="true">
          <i>
            <ArrowRight size={19} />
          </i>
        </div>
        <section
          className="out88"
          aria-label={preview ? '전송 내용' : '받는 결과'}
          ref={out}
          aria-live="polite"
          aria-busy={busy}
        >
          <header>
            <h3>{preview ? '전송 내용' : '받는 결과'}</h3>
            {displayed && !preview && (
              <span className={initial ? 'sample88' : 'ok88'}>
                {trial && <CheckCircle2 size={14} />}
                {statusOnly ? 'HTTP ' + displayed.status : '조회 완료 · ' + displayed.rows.length + '건'}
              </span>
            )}
          </header>
          {!allowed ? (
            <>
              <p>현재 이 API를 시험할 권한이 없습니다.</p>
              <ResponseColumns op={op} />
            </>
          ) : busy ? (
            <p>조건에 맞는 결과를 찾고 있습니다.</p>
          ) : preview ? (
            trial ? (
              <ReviewRequest op={op} args={trial.args} />
            ) : (
              <div className="pending88">
                <ClipboardList size={23} />
                <b>보낼 값 확인</b>
                <span>입력한 내용을 미리 볼 수 있습니다. 실제 데이터는 바뀌지 않습니다.</span>
              </div>
            )
          ) : displayed ? (
            <>
              {trial && <div className="sent88">{describeInputs(op.inputs, trial.args)}</div>}
              {statusOnly ? <p>응답 상태 확인 완료</p> : <ShowRows op={op} rows={displayed.rows} />}
            </>
          ) : (
            <div className="expect88">
              <p>
                {error
                  ? '조회한 값이 없습니다. 입력 조건을 다시 확인하세요.'
                  : '시험 조회를 누르면 아래 항목에 해당하는 값을 볼 수 있습니다.'}
              </p>
              <ResponseColumns op={op} />
            </div>
          )}
        </section>
      </div>
    </>
  )
}
