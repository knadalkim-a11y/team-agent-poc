import { useState, useEffect, useRef } from 'react'
import { X, ChevronDown, Check, Copy, Table2 } from 'lucide-react'
const Icon = ({ as: Tag, ...props }) => <Tag size={16} {...props} />
export function Button({ icon, kind = '', children, ...props }) {
  return (
    <button className={'btn ' + kind} {...props}>
      {icon && <Icon as={icon} />}
      {children}
    </button>
  )
}
export function Tiny({ icon, title, ...props }) {
  return (
    <button className="tiny" title={title} aria-label={title} {...props}>
      <Icon as={icon} />
    </button>
  )
}
export function Select({ label, value, items, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="pick">
        <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
          {items.map(([v, t]) => (
            <option key={v} value={v}>
              {t || v}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </span>
    </label>
  )
}
export function Modal({ title, close, children, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'overlay ' + (wide ? 'sheet' : '')}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div>
        <div className="heading">
          <h3>{title}</h3>
          <Tiny icon={X} title="닫기" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function CopyJson({ data }) {
  const [done, set] = useState(false)
  return (
    <Tiny
      icon={done ? Check : Copy}
      title={done ? '복사됨' : 'JSON 복사'}
      onClick={async () => {
        const text = JSON.stringify(data, null, 2)
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          const t = document.createElement('textarea')
          t.value = text
          t.style.position = 'fixed'
          document.body.append(t)
          t.select()
          document.execCommand('copy')
          t.remove()
        }
        set(true)
        setTimeout(() => set(false), 1200)
      }}
    />
  )
}
export function ViewTabs({ views, active, select }) {
  return (
    <div className="tabset">
      {views.map((v, i) => (
        <button key={v} aria-pressed={active === i} onClick={() => select(i)}>
          {v}
        </button>
      ))}
    </div>
  )
}

export function GridData({ sheets }) {
  const [i, setI] = useState(0)
  const data = sheets[i]
  return (
    <>
      <div className="gridbox" tabIndex={0}>
        <table aria-label={data.name}>
          <thead>
            <tr>
              <th></th>
              {data.headers.map((key, j) => (
                <th key={key}>{String.fromCharCode(65 + j)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>1</th>
              {data.headers.map((h) => (
                <td key={h}>{h}</td>
              ))}
            </tr>
            {data.rows.map((row, id) => (
              <tr key={row[0]}>
                <th>{id + 2}</th>
                {row.map((v, j) => (
                  <td key={j}>{j === 6 ? (v * 100).toFixed(1) + '%' : v.toLocaleString('ko-KR')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sheetBottom">
        {sheets.map((s, j) => (
          <button key={s.name} aria-pressed={i === j} onClick={() => setI(j)}>
            <Table2 size={15} />
            {s.name}
          </button>
        ))}
        <small>
          {data.rows.length}행 · {data.headers.length}열
        </small>
      </div>
    </>
  )
}
