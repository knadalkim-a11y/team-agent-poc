import { useSyncExternalStore } from 'react'
import { Monitor, Sun, Moon } from 'lucide-react'

const options = [
  ['system', '기기 설정', Monitor],
  ['light', '라이트 모드', Sun],
  ['dark', '다크 모드', Moon],
]
const store = 'ees.appearance'
const media = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)')
const root = typeof document === 'undefined' ? null : document.documentElement
const get = () => root?.dataset.choice || 'system'
const subs = new Set()
const subscribe = (fn) => {
  subs.add(fn)
  return () => subs.delete(fn)
}
function apply(choice, save) {
  if (!root) return
  const current = options.some(([v]) => v === choice) ? choice : 'system'
  root.dataset.choice = current
  root.dataset.theme = current === 'system' ? (media?.matches ? 'dark' : 'light') : current
  if (save) {
    try {
      localStorage.setItem(store, current)
    } catch {}
  }
  for (const fn of subs) fn()
}
if (root) {
  let choice
  try {
    choice = localStorage.getItem(store)
  } catch {
    /* device preference */
  }
  apply(choice, false)
}
media?.addEventListener('change', () => {
  if (get() === 'system') apply('system')
})
if (root)
  window.addEventListener('storage', (e) => {
    if (e.key === store) apply(e.newValue)
  })

export function Theme92({ mini = false }) {
  const value = useSyncExternalStore(subscribe, get, () => 'system')
  return (
    <div className={'appearance92' + (mini ? ' small92' : '')} role="group" aria-label="화면 테마">
      {options.map(([id, label, I]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => apply(id, true)}
          title={id === 'system' ? '기기 설정에 맞추기' : label}
          aria-label={label}
        >
          <I size={15} strokeWidth={1.85} aria-hidden="true" />
          {!mini && <span>{id === 'system' ? '기기' : id === 'light' ? '라이트' : '다크'}</span>}
        </button>
      ))}
    </div>
  )
}
