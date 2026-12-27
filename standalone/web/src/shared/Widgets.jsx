import { useId } from 'react'
import { Pic, cx } from './GraphControls.jsx'
import { ChevronRight, ChevronDown, Info, TriangleAlert } from 'lucide-react'
export function FieldHead({ action, children }) {
  return (
    <div className="fieldHead80">
      <h3>{children}</h3>
      {action}
    </div>
  )
}
export function Text({
  label,
  value,
  change,
  auto = false,
  rows,
  placeholder = '',
  hint,
  limit,
  empty = false,
  ...rest
}) {
  const Tag = rows ? 'textarea' : 'input'
  const uid = useId()
  return (
    <div className={cx('field80', auto && 'rename80')}>
      <label htmlFor={uid}>{label}</label>
      <Tag
        id={uid}
        value={value}
        data-auto-name={auto ? 'true' : undefined}
        rows={rows}
        aria-invalid={empty}
        maxLength={limit || (rows ? 1000 : 160)}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (!rows && e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
        }}
        {...rest}
      />
      {hint && <small>{hint}</small>}
    </div>
  )
}
const opt = (v) => (Array.isArray(v) ? v : [v, v])
export function Select({ label, value, change, options, empty, aria, disabled = false }) {
  const uid = useId()
  return (
    <div className="field80">
      {label && <label htmlFor={uid}>{label}</label>}
      <div className="select80">
        <select
          id={uid}
          value={value}
          onChange={(e) => change(e.target.value)}
          aria-label={aria}
          disabled={disabled}
        >
          {empty && (
            <option value="" disabled>
              {empty}
            </option>
          )}
          {options.map(opt).map(([v, n]) => (
            <option key={v} value={v}>
              {n}
            </option>
          ))}
        </select>
        <Pic size={15} icon={ChevronDown} />
      </div>
    </div>
  )
}
export function Toggle({ label, value, change, info, fixed = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      className="switch80"
      onClick={() => {
        if (!fixed) change(!value)
      }}
      aria-disabled={fixed}
    >
      <span>
        <b>{label}</b>
        {info && <small>{info}</small>}
      </span>
      {fixed ? <em>필수</em> : <i />}
    </button>
  )
}
export function Switches({ value, change, options, label }) {
  return (
    <div className="choices80" role="group" aria-label={label}>
      {options.map(opt).map(([v, title, disabled]) => (
        <button key={v} disabled={disabled} aria-pressed={value === v} onClick={() => change(v)}>
          {title}
        </button>
      ))}
    </div>
  )
}
export function Section({ children, className }) {
  return <section className={cx('section80', className)}>{children}</section>
}
export function Alert({ items }) {
  return (
    <div className="warning80" role="status">
      <Pic icon={TriangleAlert} size={15} />
      <div>
        {items.map((x, i) => (
          <p key={i}>{x.message}</p>
        ))}
      </div>
    </div>
  )
}
export function Notice({ children }) {
  return (
    <div className="notice80">
      <Pic icon={Info} size={15} />
      <span>{children}</span>
    </div>
  )
}
export function LinkRow({ no, title, info, icon, go, warn = false }) {
  return (
    <button className={cx('row80', warn && 'warn80')} onClick={go}>
      {no && <i>{no}</i>}
      <b>{title}</b>
      {info && (
        <small>
          {icon && <Pic icon={icon} size={13} />}
          {info}
        </small>
      )}
      <Pic icon={ChevronRight} size={15} />
    </button>
  )
}
