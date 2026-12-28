import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { optionValue } from '../domain/graph/actions.js'
import { typed, valueText } from '../domain/connections/plan.js'
import { optionName } from '../domain/connections/inputs.js'
import { Select, Btn, IconBtn } from './Controls.jsx'
function ListValue({ choices: values, label, value, onChange }) {
  const [open, toggle] = useState(false),
    [custom, setCustom] = useState(''),
    [query, setQuery] = useState('')
  const rows = Array.isArray(value) ? value : []
  const combined = [...new Set([...rows, ...values])]
  const visible = combined.filter((v) => valueText(v).toLowerCase().includes(query.trim().toLowerCase()))
  function pick(v) {
    const picked = rows.includes(v) ? rows.filter((x) => x !== v) : [...rows, v]
    onChange(picked.length ? picked : '')
  }
  function include() {
    const v = custom.trim()
    if (!v) return
    if (!rows.includes(v)) pick(v)
    setCustom('')
  }
  return (
    <div className="list-value">
      <button
        type="button"
        title={label}
        aria-label={label + ' · ' + (rows.length ? rows.length + '개 선택' : '목록에서 선택')}
        aria-expanded={open}
        className="list-choice"
        onClick={() => toggle(!open)}
      >
        <span>
          {rows.length === 0
            ? '목록에서 선택'
            : rows.length === 1
              ? valueText(rows[0])
              : rows.length + '개 선택'}
        </span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="list-pick" role="group" aria-label={label + ' 값 선택'}>
          {combined.length > 7 && (
            <input
              className="field-input"
              aria-label={label + ' 값 검색'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="찾기"
            />
          )}
          <div className="value-list">
            {visible.map((v, i) => (
              <label key={String(v) + i}>
                <input type="checkbox" checked={rows.includes(v)} onChange={() => pick(v)} />
                {valueText(v)}
              </label>
            ))}
          </div>
          {!values.length && (
            <div className="extra-value">
              <input
                aria-label="목록에 추가할 값"
                placeholder="항목 입력"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && e.key === 'Enter') include()
                }}
              />
              <IconBtn small icon={Plus} label="목록에 값 추가" onClick={include} />
            </div>
          )}
          <div className="spread">
            <Btn small className="flat" disabled={!rows.length} onClick={() => onChange('')}>
              비우기
            </Btn>
            <Btn small className="flat tinted" onClick={() => toggle(false)}>
              완료
            </Btn>
          </div>
        </div>
      )}
    </div>
  )
}
export function ParamValue({ p, value, onChange, label, examples = [] }) {
  const title = label || p.label || p.name
  const values = p.enum?.length
    ? p.enum
    : p.options?.map(optionValue) || (p.type === 'boolean' ? [true, false] : [])
  if (values.length)
    return (
      <Select
        label={title}
        value={String(value ?? '')}
        options={[['', '값 선택'], ...values.map((v) => [String(v), optionName(p, v)])]}
        onChange={(v) => onChange(values.find((x) => String(x) === v) ?? '')}
      />
    )
  if (p.type === 'array' && p.in !== 'body')
    return <ListValue choices={examples} label={title} value={value} onChange={onChange} />
  if (['object', 'array'].includes(p.type))
    return (
      <textarea
        className="field-input"
        rows={3}
        placeholder={p.type === 'array' ? '["A", "B"]' : '{"id":"A"}'}
        aria-label={title}
        value={typeof value === 'object' && value !== null ? JSON.stringify(value) : (value ?? '')}
        onChange={(e) => onChange(typed(e.target.value, p.type))}
      />
    )
  const number = ['integer', 'number'].includes(p.type)
  return (
    <input
      type={number ? 'number' : p.format === 'date' ? 'date' : 'text'}
      className="field-input"
      step={p.type === 'number' ? 'any' : undefined}
      aria-label={title}
      autoComplete="off"
      value={value ?? ''}
      placeholder={
        p.example
          ? '예) ' + p.example
          : title === '설비 ID'
            ? '예) EQ-0001'
            : p.required
              ? '필수 입력'
              : '선택 입력'
      }
      onChange={(e) => onChange(number ? typed(e.target.value, p.type) : e.target.value)}
    />
  )
}
