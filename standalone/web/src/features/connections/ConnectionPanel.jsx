import { originLines } from '../../shared/sheet.js'
import React, { useState, useEffect } from 'react'
import {
  Plus,
  ChevronRight,
  Braces,
  Check,
  ArrowDown,
  Eye,
  UserRound,
  TriangleAlert,
  Link2,
} from 'lucide-react'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import Configure from './Configure.jsx'
import {
  linksOf,
  sourcesFor,
  connectionSummary,
  pin,
  connName,
  validateLink,
  withLinks,
  valueText,
} from '../../domain/connections/plan.js'

export function ApiTrail({ node, catalog }) {
  const links = linksOf(node)
  return (
    <span className="c71-trail">
      {links.map((link, i) => (
        <React.Fragment key={link.id}>
          {i > 0 && <span aria-hidden="true"> → </span>}
          {connName(link, pin(catalog, link))}
        </React.Fragment>
      ))}
    </span>
  )
}
export function Panel({
  node,
  catalog,
  steps,
  number,
  patch,
  results,
  sampleLabel,
  preview,
  register,
  initial,
  onClose,
  children,
}) {
  const links = linksOf(node)
  const [editor, open] = useState(null),
    [tab, choose] = useState(null)
  const required = !links.length || node.human_confirmation !== false
  useEffect(() => {
    if (initial) open({ index: links.length, initial })
  }, [initial])
  const close = () => {
    open(null)
    onClose?.()
  }
  function connect(list) {
    patch(withLinks(node, list))
    close()
  }
  const prev = steps.slice(
    0,
    steps.findIndex((s) => s.node.id === node.id),
  )
  const add = () => open({ index: links.length })
  return (
    <div className="c71-panel">
      {!!links.length && node.instructions && <p className="c71-instructions">{node.instructions}</p>}
      <div className="c71-head">
        <strong>
          연결된 API <span>{links.length}</span>
        </strong>
        {!!links.length && (
          <button type="button" className="c71-link" disabled={links.length >= 16} onClick={add}>
            <Plus size={16} />
            API 연결
          </button>
        )}
      </div>
      {links.length === 0 ? (
        <div className="c71-empty">
          <button type="button" className="btn" onClick={add}>
            <Plus size={16} />
            API 연결
          </button>
          <p>직접 수행할 작업은 연결 없이 두세요.</p>
        </div>
      ) : (
        <ol className="c71-flow">
          {links.map((item, index) => {
            const op = pin(catalog, item)
            const sources = sourcesFor(prev, node, index, catalog)
            const error = validateLink(item, op, sources)
            const result = results?.find((r) => r.id === item.id)
            const belongs = Object.values(item.inputs).some((v) => v.result)
            return (
              <li key={item.id} className={error ? 'c71-invalid' : ''}>
                <span className="c71-track">
                  <b>{index + 1}</b>
                  {index < links.length - 1 && <ArrowDown size={14} />}
                </span>
                <div className="c71-item">
                  <button
                    className="c71-choose"
                    title={index + 1 + '번 ' + connName(item, op) + ' 설정'}
                    onClick={() => open({ index })}
                  >
                    <span>
                      <b>{connName(item, op)}</b>
                      <ChevronRight size={16} />
                    </span>
                    <small>
                      {error ? (
                        <>
                          <TriangleAlert size={13} /> {error}
                        </>
                      ) : (
                        <>
                          {belongs && <Link2 size={13} />} {connectionSummary(item, op, sources)}
                        </>
                      )}
                    </small>
                  </button>
                  {result && (
                    <button className="c71-sample" onClick={() => choose(item.id)}>
                      <Eye size={14} />
                      <span>
                        {sampleLabel ? '예시 · ' : ''}
                        {countText(result)}
                      </span>
                      <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {links.length >= 16 && <small>한 작업에 API를 16개까지 연결할 수 있습니다.</small>}
      <div className="c71-review">
        <div className="c71-head">
          <strong>
            <UserRound size={16} />
            {links.length ? '담당자 확인' : '직접 수행'}
          </strong>
          {!!links.length && (
            <button
              type="button"
              role="switch"
              aria-label="담당자 확인"
              aria-checked={required}
              className="c71-switch"
              onClick={() => patch({ human_confirmation: !required })}
            >
              <span>
                <Check size={11} />
              </span>
            </button>
          )}
        </div>
        {links.length > 0 && (
          <p>
            {required
              ? '모든 조회가 끝나면 담당자가 확인할 때까지 다음 작업을 멈춥니다.'
              : '조회가 모두 성공하면 담당자 확인 없이 다음 작업을 진행할 수 있습니다.'}
          </p>
        )}
        {required && (
          <>
            <label className="c71-label">
              {links.length ? '확인할 내용' : '수행 내용'}
              <textarea
                aria-label={links.length ? '확인할 내용' : '수행 내용'}
                rows={2}
                className="c71-input"
                placeholder={
                  links.length
                    ? '예) 이력이 없는 지그를 현장 기록과 대조합니다.'
                    : '평소 하던 일을 적어 주세요.'
                }
                maxLength={1200}
                value={links.length ? node.confirmation_notes || '' : node.instructions || ''}
                onChange={(e) =>
                  patch(
                    { [links.length ? 'confirmation_notes' : 'instructions']: e.target.value },
                    'instruction',
                  )
                }
              />
            </label>
            <label className="c71-check">
              <input
                type="checkbox"
                checked={!!node.confirmation_note_required}
                onChange={(e) => patch({ confirmation_note_required: e.target.checked })}
              />
              확인할 때 메모 필수
            </label>
          </>
        )}
      </div>
      {children}
      {editor && (
        <Configure
          {...editor}
          node={node}
          catalog={catalog}
          number={number}
          steps={steps}
          close={close}
          apply={connect}
          register={register}
          preview={preview}
        />
      )}
      {tab && results && (
        <Modal title="API 결과 미리보기" className="c71-dialog" large close={() => choose(null)}>
          <Evidence results={results} initial={tab} example sampleLabel={sampleLabel} />
        </Modal>
      )}
    </div>
  )
}
export function countText(r) {
  if (r.status === 'skipped') return '전달할 결과 없음 · 조회 생략'
  const req = r.requests?.length || 0
  if (r.status === 'failed' && !req) return '입력값 확인 필요 · 호출 전 중단'
  const absent = (r.requests || []).filter((v) => v.status === 'succeeded' && !v.received).length
  const failed = (r.requests || []).filter((v) => v.status !== 'succeeded').length
  const parts = [
    r.per && req ? '원본 ' + r.requests.reduce((n, v) => n + v.source_count, 0) + '건' : null,
    req > 1 || (req && r.per) ? req + '회 조회' : null,
    r.received > r.count ? r.received + '건 중 ' + r.count + '건 선별' : '결과 ' + r.count + '건',
    absent && req > 1 ? '결과 없음' + ' ' + absent + '건' : null,
    failed ? '실패 ' + failed + '건' : null,
  ]
  return parts.filter(Boolean).join(' · ')
}
function ResultRows({ result }) {
  const [filter, set] = useState(''),
    [page, go] = useState(0)
  const calls = result.requests || []
  const request = calls.find((r) => r.id === filter)
  const rows = (result.items || []).filter((r) => !filter || r.request_id === filter)
  const fields = Object.entries(result.field_labels || {})
  const params = Object.entries(result.input_labels || {})
  const text = (r) => {
    const lines = originLines(r)
    const args =
      params
        .map(([key, name]) =>
          Object.hasOwn(r.values || {}, key) ? name + ' ' + valueText(r.values[key]) : '',
        )
        .filter(Boolean)
        .join(' · ') || '입력 없음'
    return (
      args +
      (lines.length
        ? ' · 원본 ' +
          lines.slice(0, 6).join(', ') +
          '행' +
          (lines.length > 6 ? ' 외 ' + (lines.length - 6) + '행' : '')
        : '')
    )
  }
  const visible = rows.slice(page * 10, (page + 1) * 10)
  const [expand, show] = useState(false)
  const empties = calls.filter((r) => r.status === 'succeeded' && !r.received)
  const failures = calls.filter((r) => r.status !== 'succeeded')
  const showCalls = calls.length > 1 || failures.length > 0 || calls[0]?.source_count > 1
  return (
    <div className="c71-result">
      <div className="c71-head">
        <strong>{countText(result)}</strong>
        {showCalls && (
          <button className="c71-link" onClick={() => show(!expand)} aria-expanded={expand}>
            {expand ? '조회 내역 접기' : '요청별로 보기'}
          </button>
        )}
      </div>
      {!!result.source_text && <small>{result.source_text}</small>}
      {!!failures.length && (
        <p className="c71-issue">조회에 실패했습니다. 실패한 호출은 결과 0건으로 처리하지 않습니다.</p>
      )}
      {!!empties.length && (
        <small>
          결과 없음 · {empties.slice(0, 3).map(text).join(', ')}
          {empties.length > 3 ? ' 외 ' + (empties.length - 3) + '건' : ''}
        </small>
      )}
      {showCalls && expand && (
        <div className="c71-calllist">
          <button
            aria-pressed={!request}
            onClick={() => {
              set('')
              go(0)
            }}
          >
            모든 조회 <span>{result.count}건</span>
          </button>
          {calls.map((r, i) => (
            <button
              key={r.id}
              aria-pressed={r.id === filter}
              onClick={() => {
                set(r.id)
                go(0)
              }}
            >
              <span>
                {i + 1}. {text(r)}
                {r.source_count > 1 && ' · 원본 ' + r.source_count + '건'}
              </span>
              <b>{r.status !== 'succeeded' ? '실패' : r.count + '건'}</b>
            </button>
          ))}
        </div>
      )}
      {(request || calls.length === 1) && <small>사용한 값 · {text(request || calls[0])}</small>}
      {request && (
        <button
          className="c71-link"
          onClick={() => {
            set('')
            go(0)
          }}
        >
          전체 결과로 돌아가기
        </button>
      )}
      {!!rows.length && !!fields.length && (
        <div className="c71-table" tabIndex={0} role="region" aria-label={result.name + ' 조회 결과'}>
          <table>
            <thead>
              <tr>
                {fields.map(([key, label]) => (
                  <th key={key}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((entry, i) => (
                <tr key={entry.id || i}>
                  {fields.map(([key]) => (
                    <td key={key}>{valueText(entry.row[key])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {rows.length > 10 && (
        <div className="c71-page">
          <button className="c71-link" disabled={page === 0} onClick={() => go(page - 1)}>
            이전
          </button>
          <small>
            {page * 10 + 1}–{page * 10 + visible.length} / {rows.length}건
          </small>
          <button
            className="c71-link"
            disabled={(page + 1) * 10 >= rows.length}
            onClick={() => go(page + 1)}
          >
            다음
          </button>
        </div>
      )}
    </div>
  )
}
export function Evidence({ results, initial, example = false, sampleLabel = '시안용 데이터' }) {
  const [tab, set] = useState(initial || results.at(-1)?.id)
  const result = results.find((r) => r.id === tab) || results.at(-1)
  if (!result) return null
  return (
    <section className="c71-evidence">
      <div className="c71-head">
        <strong>
          <Braces size={16} />
          {example ? '예상 결과' : 'API별 결과'}
        </strong>
        {example && <small>{sampleLabel}</small>}
      </div>
      <div className="c71-tabs" role="group" aria-label="결과를 볼 API">
        {results.map((r, i) => (
          <button aria-pressed={r === result} key={r.id} onClick={() => set(r.id)}>
            {i + 1}. {r.name}
          </button>
        ))}
      </div>
      <ResultRows key={result.id} result={result} />
    </section>
  )
}
