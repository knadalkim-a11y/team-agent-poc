import { useId, useRef, useLayoutEffect } from 'react'
import { X } from 'lucide-react'
import { IconBtn, cls } from './Controls.jsx'
export function Cap({ icon: I, children, action, className }) {
  return (
    <div className={cls('cap77', className)}>
      {I && <I size={16} />}
      <h3>{children}</h3>
      <div className="fill" />
      {action}
    </div>
  )
}
export function TextBtn({ icon: I, children, onClick, className, ...props }) {
  return (
    <button type="button" className={cls('act77', className)} onClick={onClick} {...props}>
      {I && <I size={15} />}
      {children}
    </button>
  )
}
export function Tag({ tone = 'blue', icon: I, children }) {
  return (
    <span className={cls('tag77', 'tone-' + tone)}>
      {I && <I size={13} />}
      {children}
    </span>
  )
}
export function Icon({ icon: I, tone = 'blue', size = 19, small = false }) {
  return (
    <span className={cls('symbol77', 'tone-' + tone, small && 'sm77')}>
      <I size={size} />
    </span>
  )
}
export function Tabs({ choices, value, set, label }) {
  return (
    <div role="group" aria-label={label} className="tabs77">
      {choices.map(([id, text, I]) => (
        <button key={id} aria-pressed={value === id} type="button" onClick={() => set(id)}>
          {I && <I size={16} />}
          {text}
        </button>
      ))}
    </div>
  )
}
export function Modal({
  title,
  subtitle,
  icon: I,
  children,
  close,
  foot,
  size = 'md',
  code,
  bodyClass,
  quiet = false,
}) {
  const ref = useRef(null),
    id = useId()
  useLayoutEffect(() => {
    const previous = document.activeElement
    const el = ref.current
    el.showModal()
    const first = el.querySelector('[data-initial]') || el.querySelector('h2')
    first?.focus({ preventScroll: true })
    return () => {
      el.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={cls('win77', 'win-' + size)}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      aria-labelledby={id}
      onClick={(e) => {
        if (!quiet && e.target === ref.current) {
          const r = e.target.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            close()
        }
      }}
    >
      <div className="winHead77">
        {I && <Icon icon={I} />}
        <div className="stretch77">
          <div className="row77">
            <h2 id={id} tabIndex={-1}>
              {title}
            </h2>
            {code && <span className="screenTag77">{code}</span>}
          </div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <IconBtn icon={X} label="창 닫기" onClick={close} />
      </div>
      <div className={cls('winBody77', bodyClass)}>{children}</div>
      {foot && <div className="winFoot77">{foot}</div>}
    </dialog>
  )
}
