import { Theme92 } from '../workspace92/Theme.jsx'
import { Search, ShieldCheck, UserRound, History } from 'lucide-react'
import { useState, useLayoutEffect, useRef } from 'react'
import { Braces, ChevronDown, Workflow, Pencil, X } from 'lucide-react'
import { useWork } from '../shared.jsx'
import logo from '../logo.svg'
import './theme.css'
import './live.css'
export const cls = (...classes) => classes.filter(Boolean).join(' ')
export const num = (n) => String(n).padStart(2, '0')
export function Btn({
  icon: Icon,
  children,
  className,
  selected,
  small = false,
  primary = false,
  ...props
}) {
  return (
    <button
      type="button"
      className={cls('btn', small && 'small', selected && 'picked', primary && 'primary', className)}
      {...props}
    >
      {Icon && <Icon size={small ? 15 : 17} />} {children}
    </button>
  )
}
export function IconBtn({ icon: Icon, label, small = false, className, active = false, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cls('iconbtn', small && 'small', active && 'picked', className)}
      {...props}
    >
      <Icon size={small ? 15 : 18} />
    </button>
  )
}
export function Select({ label, options, value, onChange, className, children, ...props }) {
  return (
    <span className={cls('select', className)}>
      <select
        aria-label={label}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      >
        {children ||
          options.map((o) => {
            const [v, l, dis] = Array.isArray(o) ? o : [o, o, false]
            return (
              <option key={String(v)} value={v} disabled={!!dis}>
                {l}
              </option>
            )
          })}
      </select>
      <ChevronDown size={14} />
    </span>
  )
}
export function Toggle({ value, onChange, label, disabled }) {
  return (
    <button
      className="switch"
      type="button"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      aria-label={label}
      onClick={() => onChange(!value)}
    >
      <i />
    </button>
  )
}
export function Editable({
  value,
  label,
  placeholder = '이름 입력',
  onChange,
  className,
  auto = false,
  edit = false,
  maxLength = 85,
  show = true,
  onDone,
}) {
  const [open, setOpen] = useState(auto),
    [text, setText] = useState(value),
    ref = useRef(),
    cancel = useRef(false),
    advance = useRef(false)
  useLayoutEffect(() => {
    if (open) {
      ref.current?.focus({ preventScroll: true })
      ref.current?.select()
      ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [open])
  useLayoutEffect(() => {
    if (edit) {
      cancel.current = false
      advance.current = false
      setText(value)
      setOpen(true)
    }
  }, [edit])
  const done = (accept) => {
    setOpen(false)
    if (accept && value !== text.trim()) onChange(text.trim())
    onDone?.(!!(accept && text.trim() && advance.current))
    advance.current = false
  }
  if (open)
    return (
      <input
        className={cls('editing', className)}
        value={text}
        aria-label={label}
        ref={ref}
        maxLength={maxLength}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        onBlur={() => done(!cancel.current)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Enter') {
            advance.current = true
            e.preventDefault()
            e.target.blur()
          }
          if (e.key === 'Escape') {
            cancel.current = true
            e.stopPropagation()
            e.target.blur()
          }
        }}
      />
    )
  return (
    <button
      type="button"
      className={cls('editable', !value && 'unset', className)}
      onClick={(e) => {
        e.stopPropagation()
        cancel.current = false
        setText(value)
        setOpen(true)
      }}
      title={label}
      aria-label={value && label.startsWith(value + ' ') ? label : (value || placeholder) + ' · ' + label}
    >
      <span>{value || placeholder}</span>
      {show && <Pencil size={14} />}
    </button>
  )
}

// Keep the editor and the full-page API workbench in different focus scopes.
// Returning from registration never unmounts the procedure under construction.
export function Surface({ title, api = false, back, register, status, history, headerScope, children }) {
  const { WorkspaceLinks } = useWork() || {}
  const ref = useRef()
  useLayoutEffect(() => {
    if (!api) return
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [api])
  const content = (
    <div className="app76">
      <header className="top">
        <div className="brand">
          <img width="30" height="30" src={logo} alt="" />
          <b>
            EES <span>Workflow</span>
          </b>
        </div>
        <nav className={WorkspaceLinks ? 'spaceNav' : undefined} aria-label="편집 화면">
          {WorkspaceLinks ? (
            <>
              <WorkspaceLinks editor api={api} returnToDraft={api ? register : null} />
              {!api && register && (
                <button type="button" aria-label="API 등록" className="addTool" onClick={register}>
                  <Braces /> <span>API 등록</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className={!api ? 'on' : ''}
                aria-current={!api ? 'page' : undefined}
                onClick={back}
              >
                <Workflow /> {api && !register ? '도구' : '업무 절차'}
              </button>
              {(api || register) && (
                <button
                  className={api ? 'on' : ''}
                  aria-current={api ? 'page' : undefined}
                  onClick={api ? undefined : register}
                >
                  <Braces /> API 등록
                </button>
              )}
            </>
          )}
          {history && (
            <button type="button" className="trialHistory78" onClick={history} aria-label="시험 기록">
              <History />
              <span>시험 기록</span>
            </button>
          )}
        </nav>
        {headerScope}
        <div className="top-end">
          <Theme92 mini />
          {status}
          <IconBtn icon={X} label="닫기" onClick={back} />
        </div>
      </header>
      {children}
    </div>
  )
  return api ? (
    <dialog
      className="wb76"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        back()
      }}
    >
      {content}
    </dialog>
  ) : (
    <div className="wb76 wb77" aria-label={title}>
      {content}
    </div>
  )
}

export function JobIcon({ node, size = 20 }) {
  const api = node.api_connections.length > 0
  const I = api ? Braces : node.confirm ? ShieldCheck : UserRound
  return (
    <span className={cls('job-icon', api ? 'api' : node.confirm ? 'confirm' : 'manual')}>
      <I size={size} />
    </span>
  )
}
export function SearchBox({ value, onChange, label = '검색', auto = false }) {
  return (
    <div className="searchBox">
      <Search size={16} />
      <input
        autoComplete="off"
        aria-label={label}
        autoFocus={auto}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && <IconBtn label="검색어 지우기" icon={X} small onClick={() => onChange('')} />}
    </div>
  )
}
export function Flag({ children, tone = 'blue', icon: Icon }) {
  return (
    <span className={cls('flag', tone)}>
      {Icon && <Icon size={13} />}
      {children}
    </span>
  )
}
