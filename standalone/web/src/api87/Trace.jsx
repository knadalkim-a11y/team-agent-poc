import { useState } from 'react'
import { ArrowRight, CornerDownRight } from 'lucide-react'
import { transfers85 } from '../ports85.js'
import { issueLabel91 } from '../graph89/wires.js'
import { pairs87, readable, requestLabel87 } from './lineage.js'
export { requestLabel87 }

export function RequestRows87({ call: c, max = 6, compact = false }) {
  const [expand, set] = useState(false)
  const { groups, fields, common, key } = pairs87(c)
  const keys = Object.keys(fields)
  const rows = groups.flatMap(({ req, items, failed, title, source }) =>
    (items.length ? items : [null]).map((it, i) => ({
      it,
      first: i === 0,
      title,
      source,
      req,
      failed,
      count: items.length,
    })),
  )
  const shown = expand ? rows : rows.slice(0, max)
  const received = c.received ?? (c.items || []).length
  const count = (c.items || []).length
  const name = c.input_labels?.[key] || key || '요청'
  if (!groups.length) return <p className="skip87">넘겨받은 값이 없어 이 API는 호출하지 않았습니다.</p>
  return (
    <div className="pair87">
      {(!compact || common || received > count) && (
        <div className="pairTop87">
          <span>{c.requests.length}회 조회</span>
          <ArrowRight size={14} />
          <b>
            {received > count ? received + '건 중 ' : ''}
            {count}건{received > count ? ' 선별' : ''}
          </b>
          {common && <small>{common}</small>}
        </div>
      )}
      <div className="pairArea87" role="region" tabIndex={0} aria-label={c.name + ' 입력별 결과'}>
        <table>
          <thead>
            <tr>
              <th scope="col">
                {name}
                <ArrowRight size={13} aria-hidden="true" />
              </th>
              {keys.map((k) => (
                <th key={k} scope="col">
                  {fields[k] || k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ it, first, title, source, req, failed, count }, i) => (
              <tr key={req.id + '-' + i} className={first ? 'break87' : ''}>
                {first && (
                  <th scope="rowgroup" title={source} rowSpan={Math.min(shown.length - i, count || 1)}>
                    {title}
                    {count > 1 && <small>{count}건</small>}
                  </th>
                )}
                {!it ? (
                  <td colSpan={Math.max(1, keys.length)}>
                    {failed
                      ? '조회 실패'
                      : issueLabel91(req.status) || (req.received ? '선별 후 0건' : '결과 0건')}
                  </td>
                ) : (
                  keys.map((k) => <td key={k}>{readable(it.row[k], k + ' ' + fields[k])}</td>)
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > max && (
        <button type="button" onClick={() => set(!expand)}>
          {expand ? '접기' : '표 전체 보기 · ' + rows.length + '행'}
        </button>
      )}
    </div>
  )
}
// Retain short transfers even when earlier response details are folded.
export function Wire87({ values, field, dest }) {
  const n = values.length,
    brief = values.map((v) => readable(v, field)).join(', ')
  return (
    <span className="wire87">
      {field} <b>{n <= 3 && brief.length <= 34 ? brief : n + '건'}</b>
      {dest ? ' · ' + dest + '에' : ''} 전달
    </span>
  )
}
export function Chain87({ job, calls, definition }) {
  const transfers = transfers85(
    calls.map((c) => ({ ...c, key: job })),
    definition,
  )
  return (
    <div className="chain87">
      {calls.map((c, i) => {
        const downstream = transfers[i]
        const inputs = c.requests?.[0]
        const first = c.items?.[0]?.row || {}
        return (
          <div key={c.id} className="chainStep87">
            <strong>
              {i + 1}. {c.name}
            </strong>
            {c.requests?.length > 1 ? (
              <RequestRows87 call={c} />
            ) : (
              <>
                {inputs && <p>{requestLabel87(c, inputs)}</p>}
                {downstream.length ? (
                  downstream.map(({ title, field, values }, n) => (
                    <div className="via87" key={n}>
                      <CornerDownRight size={15} />
                      <Wire87 field={field} values={values} dest={title} />
                    </div>
                  ))
                ) : (
                  <p>
                    {issueLabel91(c.status)
                      ? issueLabel91(c.status)
                      : c.status === 'skipped'
                        ? '호출 생략'
                        : !c.items?.length
                          ? '결과 0건'
                          : Object.entries(first)
                              .slice(0, 3)
                              .map(([k, v]) => (
                                <span key={k}>
                                  {c.field_labels[k] || k}{' '}
                                  <b>{readable(v, k + ' ' + c.field_labels[k])}</b>{' '}
                                </span>
                              ))}
                    {c.items?.length > 1 && ' 외 ' + (c.items.length - 1) + '건'}
                  </p>
                )}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
