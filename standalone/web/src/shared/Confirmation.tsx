import { createContext, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

type Decision = {
  title: string
  detail: string
  accept: string
  destructive?: boolean
}
type Open = Decision & { owner: symbol; resolve: (yes: boolean) => void }
type Controls = {
  show: (owner: symbol, decision: Decision) => Promise<boolean>
  dismiss: (owner: symbol) => void
}
const Context = createContext<Controls | null>(null)

// The browser's top layer makes the parent dialog, if any, inert and restores focus on close.
function Question({ request, finish }: { request: Open; finish: (yes: boolean) => void }) {
  const element = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const description = useId()
  useLayoutEffect(() => {
    const el = element.current!
    el.showModal()
    el.querySelector<HTMLButtonElement>('button')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={element}
      className="sheet confirmation"
      role="alertdialog"
      aria-labelledby={heading}
      aria-describedby={description}
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        finish(false)
      }}
      onClick={(event) => {
        if (event.target === element.current) finish(false)
      }}
    >
      <div>
        <h2 id={heading}>{request.title}</h2>
        <p id={description}>{request.detail}</p>
        <footer>
          <button type="button" className="btn" onClick={() => finish(false)}>
            {request.accept ? '취소' : '닫기'}
          </button>
          {request.accept && (
            <button
              type="button"
              className={'btn primary' + (request.destructive ? ' destructive' : '')}
              onClick={() => finish(true)}
            >
              {request.accept}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  )
}

export function Confirmations({ children }: { children: ReactNode }) {
  const active = useRef<Open | null>(null)
  const [visible, setVisible] = useState<Open | null>(null)
  const finish = useCallback((answer: boolean) => {
    const current = active.current
    active.current = null
    setVisible(null)
    current?.resolve(answer)
  }, [])
  const [controls] = useState<Controls>(() => ({
    show: (owner, decision) =>
      new Promise<boolean>((resolve) => {
        if (active.current) return resolve(false)
        active.current = { ...decision, owner, resolve }
        setVisible(active.current)
      }),
    dismiss: (owner) => {
      if (active.current?.owner === owner) finish(false)
    },
  }))
  useLayoutEffect(
    () => () => {
      active.current?.resolve(false)
      active.current = null
    },
    [],
  )
  return (
    <Context.Provider value={controls}>
      {children}
      {visible && <Question request={visible} finish={finish} />}
    </Context.Provider>
  )
}

export function useConfirmation() {
  const controls = useContext(Context)!
  const [owner] = useState(() => Symbol())
  useLayoutEffect(() => () => controls.dismiss(owner), [owner, controls])
  return useCallback(
    (title: string, detail: string, accept: string, destructive = false) =>
      controls.show(owner, { title, detail, accept, destructive }),
    [controls, owner],
  )
}
