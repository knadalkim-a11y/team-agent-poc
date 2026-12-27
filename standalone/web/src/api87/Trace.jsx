import { useState } from 'react'
import { ArrowRight, CornerDownRight } from 'lucide-react'
import { transfers85 } from '../ports85.js'
import { emptyLabel84 } from '../unit84.js'
import { issueLabel91, sensitive } from '../graph89/wires.js'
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

// Both the live graph and the record use the same redaction and expansion rules.
export function DataRows84({ items, labels }) {
  const [more, expand] = useState(false)
  const keys = [...new Set(items.flatMap((item) => Object.keys(item.row)))]
  if (!items.length) return null
  if (!keys.length) return <small>설정에서 선택한 반환 항목이 없습니다.</small>
  if (items.length === 1)
    return (
      <dl className="dataList84">
        {keys.map((k) => (
          <div key={k}>
            <dt>{labels[k] || k}</dt>
            <dd
              className={
                items[0].row[k] == null || ['이상', '미기록', '경고'].includes(items[0].row[k])
                  ? 'attention84'
                  : ''
              }
            >
              {sensitive.test(k + ' ' + labels[k]) ? '숨김' : emptyLabel84(items[0].row[k])}
            </dd>
          </div>
        ))}
      </dl>
    )
  return (
    <>
      <div
        className="scrollTable84"
        tabIndex={0}
        role="region"
        aria-label={'조회 결과 ' + items.length + '건'}
      >
        <table>
          <thead>
            <tr>
              {keys.map((k) => (
                <th key={k}>{labels[k] || k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(more ? items : items.slice(0, 5)).map((item, i) => (
              <tr key={item.id || i}>
                {keys.map((k) => (
                  <td
                    key={k}
                    className={
                      item.row[k] == null || ['미기록', '이상'].includes(item.row[k]) ? 'attention84' : ''
                    }
                  >
                    {sensitive.test(k + ' ' + labels[k]) ? '숨김' : emptyLabel84(item.row[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > 5 && (
        <button className="subtle84" type="button" onClick={() => expand(!more)}>
          {more ? '5건만 보기' : '전체 ' + items.length + '건 보기'}
          <ChevronDown size={14} />
        </button>
      )}
    </>
  )
}
export function SavedOutput84({ calls }) {
  return (
    <div className="saved84">
      {calls.map((c, i) => (
        <div key={i}>
          <b>
            {c.name} ·{' '}
            {issueLabel91(c.status)
              ? issueLabel91(c.status)
              : c.status === 'skipped'
                ? '호출 생략'
                : c.requests?.length > 1
                  ? '입력별 결과'
                  : c.count + '건'}
          </b>
          <>
            {c.requests?.length > 1 ? (
              <RequestRows87 call={c} />
            ) : (
              <>
                {c.requests?.length === 1 && (
                  <div className="sentHint87">보낸 값 · {requestLabel87(c, c.requests[0])}</div>
                )}
                {c.status === 'skipped' ? (
                  <p>전달할 값이 없어 호출하지 않았습니다.</p>
                ) : !c.count && !issueLabel91(c.status) ? (
                  <p>조건에 맞는 결과가 없습니다.</p>
                ) : (
                  <DataRows84 items={c.items} labels={c.fields} />
                )}
              </>
            )}
          </>
        </div>
      ))}
    </div>
  )
}
