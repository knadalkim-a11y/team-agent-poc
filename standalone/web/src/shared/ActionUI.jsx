import React, { useEffect, useState, useRef } from 'react'
import { AlertCircle, ArrowLeft, CheckCircle2, LoaderCircle } from 'lucide-react'
import { useWork } from './WorkspaceUI.jsx'

export function useAction(locks) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  async function run(fn) {
    if (locks.pending) return
    locks.pending = true
    setPending(true)
    setError('')
    setNotice('')
    try {
      return await fn()
    } catch (e) {
      if (active.current) setError(e.message || '작업을 마치지 못했습니다. 저장 상태를 확인하세요.')
    } finally {
      locks.pending = false
      if (active.current) setPending(false)
    }
  }
  return { pending, run, error, setError, notice, setNotice }
}

// Drop superseded reads, including a response from another role or system.
export function useLoad(fetcher, deps) {
  const [state, set] = useState({})
  const [retry, reload] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    set({})
    Promise.resolve()
      .then(() => !ctrl.signal.aborted && fetcher(ctrl.signal))
      .then(
        (value) => {
          if (!ctrl.signal.aborted) set({ value })
        },
        (error) => {
          if (!ctrl.signal.aborted) set({ error: error.message || '자료를 읽지 못했습니다.' })
        },
      )
    return () => ctrl.abort()
  }, [...deps, retry])
  return { ...state, reload: () => reload((n) => n + 1) }
}
export function Wait({ state, title, inline = false }) {
  const { Header, back } = useWork()
  return (
    <>
      {!inline && <Header title={title} />}
      <div className="aWait" role={state.error ? 'alert' : 'status'}>
        {state.error ? (
          <>
            <AlertCircle size={26} />
            <p>{state.error}</p>
            <div className="row">
              <button className="btn" onClick={back}>
                <ArrowLeft size={15} />
                돌아가기
              </button>
              <button className="btn primary" onClick={state.reload}>
                다시 시도
              </button>
            </div>
          </>
        ) : (
          <>
            <LoaderCircle className="aSpin" size={22} />
            불러오는 중
          </>
        )}
      </div>
    </>
  )
}
export function Message({ state }) {
  return state.pending ? (
    <span className="aMessage" role="status">
      <LoaderCircle size={15} className="aSpin" />
      처리 중
    </span>
  ) : state.error ? (
    <span className="aMessage err" role="alert">
      <AlertCircle size={16} />
      {state.error}
    </span>
  ) : state.notice ? (
    <span className="aMessage" role="status">
      <CheckCircle2 size={16} />
      {state.notice}
    </span>
  ) : null
}
export function Field({ label, value, change, options, placeholder, rows, children, ...props }) {
  const attrs = {
    'aria-label': label,
    ...props,
    value: value ?? '',
    onChange: (e) => change(e.target.value),
    placeholder,
  }
  return (
    <label className="aField">
      <span>{label}</span>
      {children ||
        (options ? (
          <select {...attrs}>
            {options.map((o) => {
              const [key, name, disabled] = Array.isArray(o) ? o : [o, o]
              return (
                <option key={key} value={key} disabled={disabled}>
                  {name}
                </option>
              )
            })}
          </select>
        ) : rows ? (
          <textarea rows={rows} {...attrs} />
        ) : (
          <input {...attrs} />
        ))}
    </label>
  )
}
export function Banner({ labels, title, children }) {
  return (
    <div className="aBanner">
      <div>
        <div className="aKicker">
          {labels.filter(Boolean).map((n, i) => (
            <span key={i}>{n}</span>
          ))}
        </div>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  )
}
export function Road({ title, count, children, footer }) {
  return (
    <div className="aRoad">
      <div className="row">
        <h3>{title}</h3>
        <span className="grow" />
        <small>{count}</small>
      </div>
      <div className="aRoadBody">{children}</div>
      {footer && <div className="aInserts">{footer}</div>}
    </div>
  )
}
