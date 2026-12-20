import React from 'react'
import {
  Hand,
  Braces,
  Calculator,
  Network,
  ListFilter,
  Database,
  Repeat2,
  Table2,
  ChevronDown,
  AlertCircle,
  ArrowRight,
  SlidersHorizontal,
} from 'lucide-react'
import { describe, modes, groups, showVal } from './engine.mjs'
export const symbol = {
  manual: Hand,
  linked: Braces,
  query: Database,
  api: Database,
  join: Network,
  transform: Calculator,
  filter: ListFilter,
  history: Repeat2,
  summary: Table2,
}
export function Glyph({ kind, size = 18 }) {
  const Icon = symbol[kind] || SlidersHorizontal
  return (
    <span className={'g-glyph g-' + (kind === 'api' ? 'query' : kind)}>
      <Icon size={size} />
    </span>
  )
}
export function IconBtn({ label, icon: Icon, size = 16, className = '', ...attrs }) {
  return (
    <button type="button" title={label} aria-label={label} className={'g-ico ' + className} {...attrs}>
      <Icon size={size} />
    </button>
  )
}
export function Select({ label, value, options, onChange, className = '', ...attrs }) {
  return (
    <div className={'g-select ' + className}>
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)} {...attrs}>
        {(Array.isArray(options) ? options : Object.entries(options)).map((choice) => {
          const [v, text] = Array.isArray(choice) ? choice : [choice, choice]
          return (
            <option key={v} value={v}>
              {text}
            </option>
          )
        })}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Field({ title, children, extra, className = '' }) {
  return (
    <div className={'g-field ' + className}>
      <div className="g-caption">
        <span>{title}</span>
        {extra}
      </div>
      {children}
    </div>
  )
}
export function Warning({ children }) {
  return (
    <div className="g-warn" role="status">
      <AlertCircle size={15} />
      <span>{children}</span>
    </div>
  )
}
export function Segment({ label, options, value, set }) {
  return (
    <div role="group" aria-label={label} className="g-switch">
      {Object.entries(options).map(([key, title]) => (
        <button type="button" key={key} aria-pressed={value === key} onClick={() => set(key)}>
          {title}
        </button>
      ))}
    </div>
  )
}
import { summaryFor } from './work.mjs'
export function summaryText({ job: j, input, rows, api, skipped, problem }) {
  if (problem) return problem
  if (skipped) return j.gate ? '분기 조건을 충족하지 않아 건너뜀' : '전달할 항목이 없어 호출 생략'
  const prefix = input ? input.number + ' · ' : ''
  switch (j.kind) {
    case 'linked':
      return (
        j.api_connections.length +
        '개 API · ' +
        (j.human_confirmation !== false ? '담당자 확인' : '조회 결과 사용')
      )
    case 'work':
      return summaryFor(j, input)
    case 'manual':
      return (
        (input ? input.number + ' 결과 참고 · ' : '') +
        (j.instructions || j.criteria || '담당자가 직접 수행')
      )
    case 'api': {
      const fixed =
        api?.inputs
          .map((p) => j.args[p.key])
          .filter((a) => a?.from === 'fixed' && a.value !== '')
          .map((a) => a.value) || []
      return (
        api?.system +
        ' API · ' +
        (input
          ? prefix + modes[j.mode] + ' · 결과 ' + rows.length + '행'
          : fixed.length
            ? fixed.join(' · ')
            : api.method + ' ' + api.path)
      )
    }
    case 'filter':
      return (
        j.rules
          .slice(0, 2)
          .map((c) => describe(c, input?.fields))
          .join(j.match === 'all' ? ' 및 ' : ' 또는 ') +
        (j.rules.length > 2 ? ' 외 ' + (j.rules.length - 2) + '개' : '')
      )
    case 'summary':
      return (
        (j.group === 'group'
          ? (input?.fields.find((f) => f.key === j.by)?.label || '항목') + '별 요약'
          : groups[j.group]) +
        ' · 원본 ' +
        input?.rows.length +
        '행'
      )
    case 'transform':
      return prefix + '새 열 · ' + j.alias
    case 'join':
      return prefix + (j.keep ? '기준 작업의 모든 행' : '일치하는 행만')
  }
}
export const unit = (s) =>
  s.skipped
    ? '건너뜀'
    : s.job.kind === 'linked'
      ? 'API ' + s.job.api_connections.length + '개'
      : s.job.kind === 'work'
        ? s.issues
          ? '확인 ' + s.issues + '건'
          : s.rows.length + (s.unitName || '건')
        : s.job.kind === 'manual'
          ? '직접 수행'
          : s.job.kind === 'api' && s.job.mode !== 'once'
            ? s.calls + '회 호출'
            : s.rows.length + '행'
export const name = (s) => s.number + ' ' + (s.job.name || '이름 없는 작업')
export function DataCell({ field, row }) {
  const value = row.vals[field.key]
  const color =
    field.key === 'outcome' || field.role === 'state'
      ? ['실패', '사용 중지', '조회 실패', '응답 누락', '응답 중복'].includes(value)
        ? 'stop'
        : [
              '점검 필요',
              '결과 없음',
              '검토 대기',
              '지침 없음',
              '이력 없음',
              '이력 확인 필요',
              '기준 미확인',
              '범위 미확인',
            ].includes(value)
          ? 'warn'
          : 'good'
      : ''
  return (
    <span className={color ? 'g-value ' + color : ''} title={showVal(value)}>
      {showVal(value)}
    </span>
  )
}
export function Table({
  fields,
  rows,
  label = '결과 표',
  small = true,
  limit,
  leading,
  onPick,
  highlight,
}) {
  const shown = limit ? fields.slice(0, limit) : fields
  return (
    <div className="g-gridbox n-tablewrap" tabIndex={0} role="region" aria-label={label}>
      <table className={'g-table n-grid' + (small ? ' g-small' : '')}>
        <thead>
          <tr>
            {leading && <th className="g-cb" aria-label="선택" />}
            {shown.map((f) => (
              <th key={f.key} data-t={f.type} title={f.label}>
                {f.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.key} className={highlight?.(row) || ''}>
              {leading && <td className="g-cb">{leading(row)}</td>}
              {shown.map((f, i) => (
                <td key={f.key} data-t={f.type}>
                  {onPick && !i ? (
                    <button className="g-textlink" onClick={() => onPick(row, index)}>
                      <DataCell field={f} row={row} />
                    </button>
                  ) : (
                    <DataCell field={f} row={row} />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="g-empty">표시할 결과가 없습니다.</p>}
    </div>
  )
}
