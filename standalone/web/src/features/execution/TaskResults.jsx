import React, { useState } from 'react'
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { Icon } from '../../shared/WorkspaceUI.jsx'
import { Evidence } from '../connections/ConnectionPanel.jsx'
import { asText } from '../../domain/graph/actions.js'

// Keep the row order and field labels captured at execution time. Values
// displayed here are never copied into a new API request by the browser.
export function Results({ result, initial }) {
  const [query, search] = useState('')
  const [page, jump] = useState(0)
  if (result?.connections) return <Evidence results={result.connections} initial={initial} />
  if (result?.preview)
    return (
      <section className="aResult">
        <b>전송 예정 내용</b>
        <code>
          {result.method} {result.path}
        </code>
        <span>입력 항목 · {result.argument_names?.join(', ') || '없음'}</span>
        <small>변경 요청을 보내지 않았습니다.</small>
      </section>
    )
  if (result?.is_proposal && typeof result.proposal === 'string') {
    return (
      <section className="aResult" aria-label="AI 검토 원문">
        <div className="aProposal">
          <div className="row">
            <Sparkles size={16} />
            <b>AI 초안</b>
            <span className="grow" />
            <small>{result.model?.id}</small>
          </div>
          <p>{result.proposal}</p>
        </div>
        <details className="aDetails">
          <summary>생성 근거와 응답 상세</summary>
          <pre tabIndex={0}>{JSON.stringify(result, null, 2)}</pre>
        </details>
      </section>
    )
  }
  if (result?.human_input && !result.items?.length) {
    return (
      <section className="aResult">
        <b>직접 입력한 값</b>
        <dl className="aEntered">
          {Object.entries(result.human_input).map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{asText(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
    )
  }
  if (!result || result.source !== 'api')
    return (
      <section className="aResult">
        <pre tabIndex={0}>{JSON.stringify(result, null, 2)}</pre>
      </section>
    )
  const items = result.items || [],
    labels = result.field_labels || {}
  const columns = Object.keys(labels)
  const rows = items.filter(
    (item) => !query || asText(item.row).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const size = 12,
    total = Math.ceil(rows.length / size),
    current = Math.max(0, Math.min(page, total - 1))
  const value = (row, name) =>
    Object.hasOwn(row, name) ? (row[name] === null ? 'null' : asText(row[name])) : '—'
  return (
    <section className="aResult">
      <div className="row wrap">
        <b>
          {query ? '검색 ' + rows.length + '건 / ' : ''}결과 {items.length}건
        </b>
        <span className="grow" />
        {result.http_status && <small>HTTP {result.http_status}</small>}
      </div>
      {result.completeness === 'partial' && (
        <p className="aMessage err">일부 결과만 조회했습니다. 누락된 항목을 확인하세요.</p>
      )}
      {result.completeness === 'empty' && <p>해당 조건에 일치하는 결과가 없습니다.</p>}
      {result.completeness === 'unknown' && (
        <p role="alert">조회가 완료되지 않았습니다. 요청과 연결 상태를 확인하세요.</p>
      )}
      {items.length > size && (
        <input
          type="search"
          value={query}
          aria-label="결과에서 검색"
          placeholder="결과에서 검색"
          onChange={(e) => {
            search(e.target.value)
            jump(0)
          }}
        />
      )}
      {query && !rows.length && <p>일치하는 결과가 없습니다.</p>}
      {!!rows.length && !!columns.length && (
        <div className="aTable" tabIndex={0} role="region" aria-label="조회 결과">
          <table>
            <thead>
              <tr>
                {columns.map((k) => (
                  <th key={k} scope="col">
                    {labels[k] || k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(current * size, (current + 1) * size).map((item, i) => (
                <tr key={item.id || i}>
                  {columns.map((k) => (
                    <td key={k}>{value(item.row || {}, k)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 1 && (
        <div className="row">
          <span className="grow" />
          <Icon label="이전 결과" disabled={!current} onClick={() => jump(current - 1)}>
            <ChevronLeft size={15} />
          </Icon>
          <small>
            {current + 1} / {total}
          </small>
          <Icon label="다음 결과" disabled={current + 1 >= total} onClick={() => jump(current + 1)}>
            <ChevronRight size={15} />
          </Icon>
        </div>
      )}
      <details className="aDetails">
        <summary>응답 상세</summary>
        <pre tabIndex={0}>{JSON.stringify(result, null, 2)}</pre>
      </details>
    </section>
  )
}
