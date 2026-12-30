import { useState, useEffect, useMemo, useRef } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesCombined,
  Table2,
  ArrowUpDown,
  Square,
  SquareCheck,
  FileSearch,
  X,
  ChevronDown,
} from 'lucide-react'
import { cls, Select, IconBtn } from './Controls.jsx'
import { valueText } from '../domain/connections/plan.js'
import { shapeOf } from '../domain/connections/inputs.js'

import { optionName } from '../domain/connections/inputs.js'
const text = (v) => (String(v ?? '').trim() === '' ? '값 없음' : valueText(v))
function Series({ items, day, metrics, result, op }) {
  // Draw one request at a time, even when its arguments aren't repeated in the response.
  const returned = new Set(items.map((item) => item.request_id))
  const options = (result.requests || [])
    .filter((r) => returned.has(r.id))
    .map((r, index) => [
      r.id,
      index +
        1 +
        '번 · ' +
        (Object.entries(r.values)
          .map(([name, v]) => {
            const p = op.inputs.find((p) => p.name === name)
            return (p?.label || name) + ' ' + optionName(p, v)
          })
          .join(' · ') || '전체 조회'),
    ])
  const [group, selectGroup] = useState('')
  const active = options.find(([id]) => id === group)?.[0] || options[0]?.[0]
  const data = options.length > 1 ? items.filter((it) => it.request_id === active) : items
  const [chosen, choose] = useState('')
  const measure = metrics.find((f) => f.path === chosen) || metrics[0]
  const values = data
    .map(({ row }) => ({ x: String(row[day.path]), y: row[measure.path] }))
    .filter((d) => typeof d.y === 'number' && Number.isFinite(Date.parse(d.x)))
    .sort((a, b) => a.x.localeCompare(b.x))
  const low = Math.min(...values.map((d) => d.y), 0),
    hi = Math.max(...values.map((d) => d.y), 0)
  const start = Date.parse(values[0]?.x),
    end = Date.parse(values.at(-1)?.x)
  const x = (i) =>
    26 +
    252 *
      (start === end
        ? values.length === 1
          ? 0.5
          : i / (values.length - 1)
        : (Date.parse(values[i].x) - start) / (end - start))
  const y = (v) => 119 - (89 * (v - low)) / (hi - low || 1)
  const [hover, setHover] = useState(null)
  const i = hover == null || !values[hover] ? values.length - 1 : hover
  if (!values.length) return <p className="soft">표시할 숫자가 없습니다.</p>
  return (
    <div className="trend">
      {options.length > 1 && (
        <Select
          className="trend-group"
          label="추이 조회 대상"
          options={options}
          value={active}
          onChange={(v) => {
            setHover(null)
            selectGroup(v)
          }}
        />
      )}
      <div className="horizontal">
        {metrics.length > 1 ? (
          <Select
            label="그래프 항목"
            value={measure.path}
            onChange={choose}
            options={metrics.map((m) => [m.path, m.label])}
          />
        ) : (
          <strong>{measure.label}</strong>
        )}
        <span className="fill" />
        <span>
          {values[i].x}　<b>{values[i].y}</b>
        </span>
      </div>
      <svg
        viewBox="0 0 308 150"
        role="img"
        aria-label={values
          .slice(0, 20)
          .map((d) => d.x + ' ' + d.y)
          .join(', ')}
        onMouseLeave={() => setHover(null)}
      >
        {[0, 1, 2, 3].map((n) => (
          <path
            key={n}
            d={'M15 ' + (30 + (89 * n) / 3) + 'H293'}
            stroke="#dde5f2"
            strokeDasharray={n === 3 ? null : '3 3'}
          />
        ))}
        <polyline
          points={values.map((d, i) => x(i) + ',' + y(d.y)).join(' ')}
          stroke="#285bda"
          strokeWidth="2.4"
          fill="none"
          strokeLinejoin="round"
        />
        {values.map((d, n) => (
          <g key={n} onMouseEnter={() => setHover(n)} onClick={() => setHover(n)}>
            <circle
              cx={x(n)}
              cy={y(d.y)}
              r={n === i ? 4.6 : 3.5}
              stroke="#2450c8"
              strokeWidth={2}
              fill={i === n ? '#2450c8' : 'white'}
            />
            {values.length <= 8 && (
              <text x={x(n)} y={y(d.y) - 10} textAnchor="middle">
                {d.y}
              </text>
            )}
            <circle cx={x(n)} cy={y(d.y)} r="12" fill="transparent">
              <title>{d.x + ' · ' + d.y}</title>
            </circle>
          </g>
        ))}
        <text x="14" y="140">
          {values[0].x}
        </text>
        <text x="294" y="140" textAnchor="end">
          {values.at(-1).x}
        </text>
      </svg>
    </div>
  )
}
function ScrollableTable({ children }) {
  const ref = useRef(null)
  const [edge, mark] = useState(0)
  function measure() {
    const el = ref.current
    if (!el) return
    const start = el.scrollLeft > 1
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    mark(Number(start) + 2 * Number(end))
  }
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current)
    observer.observe(ref.current.firstElementChild)
    measure()
    return () => observer.disconnect()
  }, [])
  function more(direction) {
    const el = ref.current
    const step = Math.max(96, Math.floor(el.clientWidth * 0.68))
    el.scrollBy({
      left: step * direction,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  return (
    <>
      <div
        ref={ref}
        onScroll={measure}
        className="result-table"
        tabIndex={0}
        role="region"
        aria-label="조회 결과 표"
      >
        {children}
      </div>
      {!!edge && (
        <div className="more-columns">
          <IconBtn
            small
            icon={ChevronLeft}
            disabled={!(edge & 1)}
            onClick={() => more(-1)}
            label="왼쪽 열 보기"
          />
          <span>옆으로 더 보기</span>
          <IconBtn
            small
            icon={ChevronRight}
            disabled={!(edge & 2)}
            onClick={() => more(1)}
            label="오른쪽 열 보기"
          />
        </div>
      )}
    </>
  )
}
export function Results({ op, fields, result, outputs, toggle, limit = 6, mode, empty, onValue }) {
  const [page, toPage] = useState(0)
  const [order, sort] = useState(null)
  const [chart, graph] = useState(false)
  const [selected, open] = useState('')
  const details = !!result?.requests?.length && !toggle
  const identity = (item) => JSON.stringify([item?.id, item?.request_id, item?.row])
  const detail = useRef()
  useEffect(() => {
    if (selected) detail.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  const currentRow = result?.items?.find((item) => identity(item) === selected)
  const request = currentRow && result.requests?.find((r) => r.id === currentRow.request_id)
  const chooseRow = (item) => open(identity(item) === selected ? '' : identity(item))
  const items = result?.items || []
  const pages = Math.max(1, Math.ceil(items.length / limit))
  const current = Math.min(page, pages - 1)
  const grid = useMemo(() => {
    if (!order || !fields.some((f) => f.path === order.path)) return items
    const c = new Intl.Collator('ko', { numeric: true })
    return [...items].sort(
      (a, b) => order.sign * c.compare(text(a.row[order.path]), text(b.row[order.path])),
    )
  }, [items, order, fields])
  const day = fields.find(
    (f) =>
      f.type === 'date' || (items.length && items.every((i) => /^\d{4}-\d\d-\d\d/.test(i.row[f.path]))),
  )
  const metrics = fields.filter((f) => ['number', 'integer'].includes(f.type))
  const plot = day && metrics.length > 0 && items.length > 1 && !toggle
  const shape = mode || shapeOf(op, fields, items)
  const enableSort = items.length > 1 && !toggle
  const sortable = (f) => order?.path === f.path
  const sortCol = (f) => {
    open('')
    sort((prev) =>
      prev?.path !== f.path ? { path: f.path, sign: 1 } : prev.sign === 1 ? { ...prev, sign: -1 } : null,
    )
    toPage(0)
  }
  if (!fields.length) return <p className="result-note">사용할 결과를 하나 이상 고르세요.</p>
  if (!items.length && !toggle)
    return (
      <div className="no-rows">
        <FileSearch size={20} />
        <span>{empty || '조건에 맞는 결과가 없습니다. 입력값을 바꿔 다시 조회하세요.'}</span>
      </div>
    )
  if (!toggle && (shape === 'record' || shape === 'value'))
    return (
      <dl className={cls('reshaped', shape)}>
        {fields.map((f) => (
          <div key={f.path}>
            <dt>{f.label}</dt>
            <dd>{text(items[0].row[f.path])}</dd>
          </div>
        ))}
      </dl>
    )
  return (
    <div className="result-display">
      {plot && (
        <div className="plot-switch">
          <button type="button" aria-pressed={!chart} onClick={() => graph(false)}>
            <Table2 size={14} />표
          </button>
          <button type="button" aria-pressed={chart} onClick={() => graph(true)}>
            <ChartNoAxesCombined size={15} />
            추이
          </button>
        </div>
      )}
      {plot && chart ? (
        <Series items={items} day={day} metrics={metrics} result={result} op={op} />
      ) : (
        <>
          <ScrollableTable>
            <table aria-label={op.name + ' 조회 결과'}>
              <thead>
                <tr>
                  {fields.map((f) => {
                    const picked = outputs?.includes(f.path)
                    const Icon = toggle
                      ? picked
                        ? SquareCheck
                        : Square
                      : sortable(f)
                        ? order.sign === 1
                          ? ArrowUp
                          : ArrowDown
                        : ArrowUpDown
                    return (
                      <th
                        key={f.path}
                        scope="col"
                        className={cls(picked && toggle && 'chosen-col')}
                        aria-sort={
                          sortable(f) ? (order.sign === 1 ? 'ascending' : 'descending') : undefined
                        }
                      >
                        {toggle || enableSort ? (
                          <button
                            type="button"
                            aria-pressed={toggle ? picked : undefined}
                            aria-label={f.label + (toggle ? ' 결과 열' : ' 정렬')}
                            onClick={() => (toggle ? toggle(f.path) : sortCol(f))}
                          >
                            {toggle && <Icon size={15} />}
                            <span>{f.label}</span>
                            {!toggle && <Icon size={12} />}
                          </button>
                        ) : (
                          f.label
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {grid.slice(limit * current, limit * current + limit).map((v, i) => (
                  <tr
                    key={v.id || i}
                    className={cls(details && 'row-action', v === currentRow && 'row-open')}
                    onClick={details ? () => chooseRow(v) : undefined}
                  >
                    {fields.map((f, ix) => {
                      const val = v.row[f.path]
                      return (
                        <td
                          key={f.path}
                          title={text(val)}
                          className={cls(
                            (val == null || val === '') && 'cell-gap',
                            /^[A-Za-z0-9_.:/-]{1,20}$/.test(text(val)) && 'short-code',
                            toggle && !outputs.includes(f.path) && 'cell-muted',
                          )}
                        >
                          {onValue && (
                            <button
                              type="button"
                              className="pickValue111"
                              aria-description={f.label + ' 사용'}
                              onClick={(e) => {
                                e.stopPropagation()
                                onValue(f, val)
                              }}
                            >
                              {text(val)}
                            </button>
                          )}
                          {details && ix === 0 ? (
                            <button
                              type="button"
                              aria-expanded={v === currentRow}
                              className="row-detail"
                              aria-label={text(val) + ' · ' + (current * limit + i + 1) + '행 상세'}
                            >
                              {!onValue && text(val)}
                              <ChevronDown size={12} />
                            </button>
                          ) : (
                            !onValue && text(val)
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollableTable>
          {request && currentRow && (
            <section className="result-detail" ref={detail}>
              <div className="horizontal">
                <strong>{grid.indexOf(currentRow) + 1}행 상세</strong>
                <span className="fill" />
                <IconBtn small icon={X} label="행 상세 닫기" onClick={() => open('')} />
              </div>
              <div className="small-caption">조회에 사용한 값</div>
              <dl>
                {Object.keys(request.values).length ? (
                  Object.entries(request.values).map(([k, v]) => (
                    <div key={k}>
                      <dt>{op.inputs.find((p) => p.name === k)?.label || k}</dt>
                      <dd>
                        {op.inputs.find((p) => p.name === k)?.aliases?.length
                          ? optionName(
                              op.inputs.find((p) => p.name === k),
                              v,
                            )
                          : text(v)}
                      </dd>
                    </div>
                  ))
                ) : (
                  <div>
                    <dt>조회 범위</dt>
                    <dd>전체</dd>
                  </div>
                )}
              </dl>
              {request.sourceIndexes?.length > 1 && (
                <p className="input-note">
                  앞 작업 {request.sourceIndexes.length}건의 입력이 같아서 한 번만 조회했습니다.
                </p>
              )}
              <div className="small-caption">이 행의 결과</div>
              <dl>
                {fields.map((f) => (
                  <div key={f.path}>
                    <dt>{f.label}</dt>
                    <dd>{text(currentRow.row[f.path])}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {!items.length && <p className="result-note">{empty || '조건에 맞는 결과가 없습니다.'}</p>}
          {pages > 1 && (
            <div className="grid-pages">
              <span>
                {current * limit + 1}–{Math.min((current + 1) * limit, items.length)} / {items.length}건
              </span>
              <IconBtn
                small
                label="이전 결과"
                icon={ChevronLeft}
                disabled={!current}
                onClick={() => {
                  open('')
                  toPage(current - 1)
                }}
              />
              <IconBtn
                small
                label="다음 결과"
                icon={ChevronRight}
                disabled={current >= pages - 1}
                onClick={() => {
                  open('')
                  toPage(current + 1)
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}
