import { connName, connectionSummary } from '../../domain/connections/plan.js'

export function ConnectionList({ rows, active }) {
  return (
    <ol className="c71-chain-list">
      {rows.map(({ link, op, sources }, index) => (
        <li key={link.id} aria-current={active && active.id === link.id ? 'step' : undefined}>
          <span>{index + 1}</span>
          <div>
            <b>{connName(link, op)}</b>
            <small>{connectionSummary(link, op, sources)}</small>
          </div>
        </li>
      ))}
    </ol>
  )
}
