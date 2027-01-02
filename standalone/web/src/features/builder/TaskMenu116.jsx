import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, Ellipsis, Pencil, Trash2 } from 'lucide-react'
import { Dialog114 } from './CardDialogs114.jsx'
import './taskMenu116.css'

// React Flow cards have a transformed parent. Keep the menu in the same workbench
// but outside the zoomable canvas and its clipping region.
export function TaskMenu116({ step, rename, duplicate, remove }) {
  const trigger = useRef(null),
    popup = useRef(null)
  const [first, setFirst] = useState(null)
  const [editing, setEditing] = useState(false)
  const id = useId()
  const visible = first !== null
  const items = [
    ['이름 수정', Pencil, () => setEditing(true)],
    ['작업 복제', Copy, duplicate],
    ['작업 삭제', Trash2, remove],
  ]
  function dismiss() {
    setFirst(null)
    trigger.current?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (!visible) return
    const box = popup.current,
      button = trigger.current
    const align = () => {
      const r = button.getBoundingClientRect()
      const maxY = window.innerHeight - box.offsetHeight - 8
      const top = r.bottom + 5 <= maxY ? r.bottom + 5 : r.top - box.offsetHeight - 5
      box.style.top = Math.max(8, Math.min(top, maxY)) + 'px'
      box.style.left =
        Math.max(8, Math.min(r.right - box.offsetWidth, window.innerWidth - box.offsetWidth - 8)) + 'px'
    }
    function outside(event) {
      if (!box.contains(event.target) && !button.contains(event.target)) setFirst(null)
    }
    align()
    box.children[first]?.focus({ preventScroll: true })
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    window.addEventListener('scroll', align, true)
    window.addEventListener('resize', align)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      window.removeEventListener('scroll', align, true)
      window.removeEventListener('resize', align)
    }
  }, [first, visible])

  function keys(e) {
    e.stopPropagation()
    if (e.key === 'Tab' || e.key === 'Escape') {
      if (e.key === 'Escape') e.preventDefault()
      dismiss()
      return
    }
    const buttons = Array.from(popup.current.children)
    const here = buttons.indexOf(document.activeElement)
    const index = {
      Home: 0,
      End: buttons.length - 1,
      ArrowDown: (here + 1) % buttons.length,
      ArrowUp: (here + buttons.length - 1) % buttons.length,
    }[e.key]
    if (index != null) {
      e.preventDefault()
      buttons[index].focus()
    }
  }
  const label = step.no + ' 작업 메뉴'
  const host = trigger.current?.closest('.wb76')
  return (
    <>
      <button
        type="button"
        className="ttMore nodrag nopan"
        ref={trigger}
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={visible}
        aria-controls={visible ? id : undefined}
        onClick={(e) => {
          e.stopPropagation()
          setFirst(visible ? null : 0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            e.stopPropagation()
            setFirst(e.key === 'ArrowDown' ? 0 : items.length - 1)
          }
        }}
      >
        <Ellipsis />
      </button>
      {visible &&
        createPortal(
          <div
            role="menu"
            className="taskMenu116"
            ref={popup}
            id={id}
            aria-label={label}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={keys}
          >
            {items.map(([name, Icon, run]) => (
              <button
                type="button"
                key={name}
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  dismiss()
                  run()
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </div>,
          host,
        )}
      {editing &&
        createPortal(
          <Dialog114 title="작업 이름 수정" close={() => setEditing(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault()
                const name = e.currentTarget.elements.namedItem('title').value.trim()
                if (!name) return
                if (name !== step.title) rename(name)
                setEditing(false)
              }}
            >
              <input
                name="title"
                aria-label="작업 이름"
                required
                pattern=".*\S.*"
                maxLength={80}
                autoFocus
                defaultValue={step.title}
              />
              <footer>
                <button type="button" onClick={() => setEditing(false)}>
                  취소
                </button>
                <button className="blue114" type="submit">
                  적용
                </button>
              </footer>
            </form>
          </Dialog114>,
          host,
        )}
    </>
  )
}
