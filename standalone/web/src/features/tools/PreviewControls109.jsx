import { useEffect, useRef } from 'react'
import { X, ChevronDown } from 'lucide-react'
export function Select({ title, value, onChange, children, icon: Icon, styleName = '' }) {
  return (
    <div className={'select ' + styleName}>
      {Icon && <Icon size={16} />}
      <select value={value} aria-label={title} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={16} />
    </div>
  )
}
export function Modal({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="viewDialog109"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" type="button" aria-label="닫기" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
export function IconButton({ label, onClick, children }) {
  return (
    <button type="button" className="icon" title={label} aria-label={label} onClick={onClick}>
      {children}
    </button>
  )
}
export function highlight(line) {
  return line
    .split(/("(?:\\.|[^"\\])*"\s*:?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g)
    .map((part, i) =>
      i % 2 === 0 ? (
        part
      ) : (
        <span key={i} className={part.endsWith(':') ? 'key' : part.startsWith('"') ? 'string' : 'number'}>
          {part}
        </span>
      ),
    )
}
export function Code({ text }) {
  if (text.length > 80000 || text.split('\n').length > 1200)
    return (
      <pre tabIndex={0} className="codeview large109">
        {text}
      </pre>
    )
  return (
    <pre className="codeview" tabIndex={0}>
      {text.split('\n').map((line, i) => (
        <span className="codeLine" key={i}>
          <i aria-hidden="true" data-line={i + 1} />
          <code>{highlight(line)}</code>
        </span>
      ))}
    </pre>
  )
}
