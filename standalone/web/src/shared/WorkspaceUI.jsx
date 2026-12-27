import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Activity,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Info,
  ListChecks,
  Search,
  Siren,
  Sparkles,
  Settings2,
  Star,
  UserRound,
  Wrench,
  X,
} from 'lucide-react'
import { categories, statusName } from '../features/procedures/model.js'

export const Workspace = createContext(null)
export const useWork = () => useContext(Workspace)
export const purposeIcons = { setup: Settings2, ops: Activity, incident: Siren }

export function useMedia(query) {
  const [match, set] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => set(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return match
}
export function useSize(ref) {
  const [size, set] = useState([0, 0])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const w = el.clientWidth,
        h = el.clientHeight
      set((prev) => (prev[0] === w && prev[1] === h ? prev : [w, h]))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

export function Icon({ label, children, className = '', ...props }) {
  return (
    <button type="button" title={label} aria-label={label} className={'icon ' + className} {...props}>
      {children}
    </button>
  )
}

export function Favorite({ item, api = false }) {
  const { pins, togglePin } = useWork()
  const id = (api ? 'api:' : 'proc:') + item.id,
    active = pins.includes(id)
  return (
    <Icon
      label={item.name + ' 즐겨찾기 ' + (active ? '해제' : '추가')}
      className={'favorite ' + (active ? 'on' : '')}
      aria-pressed={active}
      onClick={() => togglePin(id)}
    >
      <Star size={18} fill={active ? 'currentColor' : 'none'} />
    </Icon>
  )
}
export function Purpose({ category }) {
  const Mark = purposeIcons[category] || ClipboardCheck
  return (
    <span className={'purpose ' + category}>
      <Mark size={13} />
      {categories[category] || '미지정'}
    </span>
  )
}
export function ProcIcon({ proc }) {
  const Glyph = proc.category === 'ops' ? ClipboardCheck : purposeIcons[proc.category] || FileText
  return (
    <span className={'mark ' + proc.category}>
      <Glyph size={18} />
    </span>
  )
}
export function JobIcon({ job, size = 15 }) {
  const Mark = job.api ? Braces : job.mode === 'tool' ? Wrench : job.mode === 'ai' ? Sparkles : UserRound
  return <Mark size={size} className={job.api ? 'blue' : 'muted'} />
}

export function State({ value }) {
  return <span className={'state state-' + value}>{statusName(value)}</span>
}

export function SearchBox({
  value,
  change,
  placeholder = '절차, 작업, API 검색',
  shortHint,
  autoFocus = false,
  primary = false,
}) {
  const input = useRef()
  return (
    <div className="search">
      <Search size={16} />
      <input
        type="text"
        ref={input}
        aria-label={placeholder}
        placeholder={shortHint || placeholder}
        title={shortHint ? placeholder : undefined}
        data-search={primary ? 'primary' : 'secondary'}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation()
            e.preventDefault()
            change('')
          }
        }}
      />
      {value ? (
        <Icon
          label="검색어 지우기"
          onClick={() => {
            change('')
            input.current?.focus()
          }}
        >
          <X size={14} />
        </Icon>
      ) : (
        primary && <kbd>/</kbd>
      )}
    </div>
  )
}
export function Select({ label, value, change, options, className = '' }) {
  return (
    <span className={'select ' + className}>
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([k, text]) => (
          <option key={k} value={k}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </span>
  )
}

export function Tabs({ items, value, change, label, className = '' }) {
  return (
    <nav aria-label={label} className={'tabs ' + className}>
      {items.map(([key, text, count, Mark]) => (
        <button
          key={key}
          type="button"
          className={value === key ? 'active' : ''}
          aria-pressed={value === key}
          onClick={() => change(key)}
        >
          {Mark && <Mark size={16} />} {text}
          {count != null && <span className="count">{count}</span>}
        </button>
      ))}
    </nav>
  )
}
export function Empty({ title, children, action }) {
  return (
    <div role="status" className="empty">
      <FileText size={25} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

// Native nested dialogs keep Tab and Escape inside the active surface,
// including when the product is already using a modal for the map.
export function Modal({ title, close, children, large = false, className = '' }) {
  const element = useRef()
  useLayoutEffect(() => {
    const el = element.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={element}
      className={'sheet ' + (large ? 'large ' : '') + className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === element.current) close()
      }}
    >
      <div className="modalBody">
        <div className="row sheetHead">
          <h2>{title}</h2>
          <Icon label="닫기" onClick={close}>
            <X size={19} />
          </Icon>
        </div>
        <div className="sheetContent">{children}</div>
      </div>
    </dialog>
  )
}

export function Heading({ proc, children }) {
  return (
    <div className="procHeading">
      <div className="row">
        <Purpose category={proc.category} />
        <small>{proc.system_id}</small>
        <span className="muted">·</span>
        <small>게시 {proc.version}판</small>
        <div className="grow" />
        {children}
      </div>
      <div className="row">
        <h2>{proc.name}</h2>
        <Favorite item={proc} />
      </div>
    </div>
  )
}

export function Facts({ proc }) {
  return (
    <span className="facts">
      {proc.stages.length}단계 · 작업 {proc.jobs.length}개 · API {proc.count}개
    </span>
  )
}

export function ProcedureLink({ proc, job, sub, onClick }) {
  return (
    <button className="jump" onClick={onClick}>
      <ProcIcon proc={proc} />
      <span>
        <strong>{job ? job.no + ' ' + job.name : proc.name}</strong>
        <small>{sub || proc.system_id + ' · 게시 ' + proc.version + '판'}</small>
      </span>
      <ChevronRight size={15} />
    </button>
  )
}
export function CheckLine({ job }) {
  return (
    <>
      {job.requested_outputs?.length > 0 && (
        <div className="check">
          <ListChecks size={15} />
          <b>필요한 결과</b>
          <span>
            {job.requested_outputs
              .map((label) => label + (job.manual_outputs?.includes(label) ? ' (직접 확인)' : ''))
              .join(' · ')}
          </span>
        </div>
      )}
      {job.check_items?.length > 0 && (
        <div className="check">
          <ListChecks size={15} />
          <b>확인 항목</b>
          <ol>
            {job.check_items.map((name, index) => (
              <li key={index}>{name}</li>
            ))}
          </ol>
        </div>
      )}
      {job.confirmation && (
        <div className="check">
          <Check size={15} />
          <b>완료 기준</b>
          <span>{job.confirmation}</span>
        </div>
      )}
      {job.confirmation_notes && (
        <div className="check note">
          <Info size={15} />
          <b>확정 후 참고</b>
          <span>{job.confirmation_notes}</span>
        </div>
      )}
    </>
  )
}
