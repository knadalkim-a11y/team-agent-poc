import { useState } from 'react'
import {
  CircleStop,
  ArrowRight,
  ArrowUpLeft,
  ChevronRight,
  ChevronDown,
  CornerDownRight,
  GitBranch,
  Link2,
  UserRoundCheck,
} from 'lucide-react'
import './values.css'

const icons = {
  end: CircleStop,
  origin: CornerDownRight,
  api: Link2,
  human: UserRoundCheck,
  branch: GitBranch,
}
function Name({ field: f, keys }) {
  return (
    <span className="name111" title={f.key}>
      {f.label}
      {keys && f.key !== f.label && <code>{f.key}</code>}
    </span>
  )
}
function Cell({ f, vertical, keys, selected, choose, kinds }) {
  const flags = kinds?.(f) || []
  const active = selected === f
  return (
    <button
      type="button"
      className="cell111"
      data-field={f.key}
      data-point={active || undefined}
      aria-pressed={active}
      onClick={() => choose(f)}
      aria-description={flags.length ? '사용 위치 보기' : undefined}
    >
      {vertical && <Name field={f} keys={keys} />}
      <strong>{f.value}</strong>
      {flags.map((type) => {
        const Icon = icons[type]
        return <Icon key={type} size={15} aria-hidden />
      })}
    </button>
  )
}

// A single record reads vertically. Multi-row results retain their column context.
export function ValueTable({ rows, label, selected, choose, keys = false, kinds, input = false, empty }) {
  const [limit, show] = useState(8)
  if (!rows[0]?.length) return <p className="note111">{empty || '표시할 항목이 없습니다.'}</p>
  const props = { keys, selected, choose, kinds }
  if (rows.length === 1)
    return (
      <div className="values111" role="group" aria-label={label} data-kind={input ? 'input' : 'output'}>
        {rows[0].map((f) => (
          <Cell key={f.key} vertical f={f} {...props} />
        ))}
      </div>
    )
  const n = Math.max(limit, selected ? rows.findIndex((r) => r.includes(selected)) + 1 : 0)
  return (
    <div className="values111" data-kind="output">
      <div className="grid111" role="region" aria-label={label} tabIndex={0}>
        <table aria-label={label}>
          <thead>
            <tr>
              {rows[0].map((f) => (
                <th key={f.key} scope="col">
                  <Name field={f} keys={keys} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, n).map((row, i) => (
              <tr key={row[0].row ?? i}>
                {row.map((f) => (
                  <td key={f.key}>
                    <Cell f={f} {...props} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > n && (
        <button className="more111" type="button" onClick={() => show(n + 12)}>
          결과 더 보기 · {rows.length - n}건 남음 <ChevronDown size={14} />
        </button>
      )}
    </div>
  )
}

export function Usage({ kind, heading, children }) {
  const Icon = icons[kind]
  return (
    <div className={'usage111 ' + (kind === 'human' ? 'humanReview91' : '')} data-usage={kind}>
      <div className="usageHead111">
        <Icon size={15} aria-hidden />
        {heading}
      </div>
      {children}
    </div>
  )
}
export function ValueLink({ value, hint, name, onClick, back = false, description }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      className="valueLink111"
      {...(onClick ? { type: 'button', onClick, 'aria-description': description } : {})}
    >
      {back && <ArrowUpLeft size={15} aria-hidden />}
      {!back && value != null && (
        <>
          <strong>{value}</strong>
          <ArrowRight size={15} aria-hidden />
        </>
      )}
      <span>
        <small>{hint}</small>
        <b>{name}</b>
      </span>
      {back && value != null && <strong>{value}</strong>}
      {onClick && <ChevronRight size={15} aria-hidden />}
    </Tag>
  )
}
