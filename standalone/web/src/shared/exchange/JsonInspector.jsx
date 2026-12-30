import { useState, useMemo, useRef, useLayoutEffect } from 'react'
import { ChevronDown, ChevronRight, Check, Copy, Search, X } from 'lucide-react'
import { linesForJson } from '../../domain/dataflow/jsonLines.js'
import './json.css'

const pretty = (value) => JSON.stringify(value, null, 2)
function pathText(keys) {
  return (
    keys.reduce(
      (path, key) =>
        path +
        (typeof key === 'number'
          ? '[' + key + ']'
          : /[.\[\]]/.test(key) || !key
            ? '[' + JSON.stringify(key) + ']'
            : (path ? '.' : '') + key),
      '',
    ) || '$'
  )
}

export function CopyButton({ label, value, caption = false }) {
  const [state, setState] = useState('')
  const fallback = useRef(null)
  const text = () => (typeof value === 'function' ? value() : value)
  useLayoutEffect(() => {
    if (state === 'manual') fallback.current?.select()
    if (state !== 'copied') return
    const t = setTimeout(() => setState(''), 1900)
    return () => clearTimeout(t)
  }, [state])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text())
      setState('copied')
    } catch {
      // On a private HTTP origin clipboard.writeText is usually unavailable.
      setState('manual')
    }
  }
  return (
    <>
      <button
        type="button"
        className="copy111"
        aria-label={label + ' 복사'}
        title={label + ' 복사'}
        onClick={copy}
      >
        {state === 'copied' ? <Check size={15} /> : <Copy size={15} />}
        {caption && <span>복사</span>}
      </button>
      {state === 'copied' && (
        <span role="status" className="copied110">
          복사됨
        </span>
      )}
      {state === 'manual' && (
        <label className="manual110">
          Ctrl+C로 복사
          <textarea
            ref={fallback}
            aria-label={label + ' 복사할 내용'}
            readOnly
            value={text()}
            onFocus={(e) => e.target.select()}
            onBlur={() => setState('')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setState('')
              }
            }}
          />
        </label>
      )}
    </>
  )
}

// Passive by default. A selectable scalar can point to a known field without writing to the draft.
export function JsonInspector({
  data,
  label,
  resolve,
  onSelect,
  selected,
  tools,
  formats,
  notice,
  compact = false,
}) {
  const [closed, fold] = useState(new Set())
  const [search, setSearch] = useState(null)
  const [limit, show] = useState(135)
  const [picked, pick] = useState(null)
  const scroll = useRef()
  const q = (search || '').trim()
  const lines = useMemo(() => linesForJson(data, closed, q, limit + 1), [data, closed, q, limit])
  function toggle(id) {
    const next = new Set(closed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    fold(next)
  }
  function find(value) {
    if (picked) {
      pick(null)
      onSelect?.(null)
    }
    setSearch(value)
    show(135)
    scroll.current?.scrollTo(0, 0)
  }
  const json = useMemo(() => pretty(data), [data])
  useLayoutEffect(() => {
    pick(null)
    setSearch(null)
    fold(new Set())
    show(135)
    scroll.current?.scrollTo(0, 0)
  }, [json, label])
  const value = picked?.value
  return (
    <section className={'json110' + (compact ? ' short110' : '')} aria-label={label}>
      <div className="codeTools110">
        {formats || <span className="codeLabel110">{label}</span>}
        <button
          type="button"
          aria-label={label + ' 검색'}
          title="항목이나 값 검색"
          aria-pressed={search != null}
          onClick={() => find(search == null ? '' : null)}
        >
          <Search size={15} />
        </button>
        <CopyButton label={label} value={json} caption={!!formats} />
        {tools}
      </div>
      {notice}
      {search != null && (
        <div className="search110">
          <input
            autoFocus
            aria-label={label + '에서 찾기'}
            type="text"
            placeholder="항목이나 값 찾기"
            value={search}
            onChange={(e) => find(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                find(null)
              }
            }}
          />
          <span role="status">
            {q && (lines.length > limit ? limit + '개 이상' : lines.length + '개')}
          </span>
          <button type="button" aria-label="검색 닫기" onClick={() => find(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      <div
        className="codeLines110 codeview"
        ref={scroll}
        tabIndex={0}
        role="region"
        aria-label={label + ' 내용'}
      >
        {!!q && !lines.length && <div className="empty110">일치하는 값이 없습니다.</div>}
        {lines.slice(0, limit).map((line) => {
          const name = pathText(line.path)
          const leaf =
            !line.end && !line.foldable && (line.value === null || typeof line.value !== 'object')
          const ref = leaf && resolve?.(line.path)
          const active = ref
            ? selected === ref && (!picked || picked.id === line.id)
            : picked?.id === line.id
          const lineBody = (
            <>
              {q && <small>{name}</small>}
              <span className="codeKey110">{line.label}</span>
              <span data-type={leaf ? typeof line.value : ''}>{line.text}</span>
              {line.comma}
            </>
          )
          return (
            <div
              key={line.id}
              className="codeLine110"
              style={{ '--indent110': q ? 0 : line.path.length }}
            >
              {line.foldable && !q && (
                <button
                  type="button"
                  className="fold110"
                  aria-label={name + (line.folded ? ' 펼치기' : ' 접기')}
                  aria-expanded={!line.folded}
                  onClick={() => toggle(line.id)}
                >
                  {line.folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                </button>
              )}
              {leaf ? (
                <button
                  type="button"
                  className={'value110' + (ref ? ' field110' : '')}
                  aria-pressed={active}
                  aria-description={name + ' 값 선택' + (ref?.label ? ' · ' + ref.label : '')}
                  title={ref ? (ref.label || name) + ' 사용' : name + ' 복사할 값 선택'}
                  onClick={() => {
                    const next = active && picked?.id === line.id ? null : line
                    pick(next)
                    onSelect?.((next && ref) || null, next?.value, next?.path)
                  }}
                >
                  {lineBody}
                </button>
              ) : (
                <span>{lineBody}</span>
              )}
            </div>
          )
        })}
        {lines.length > limit && (
          <button type="button" className="more110" onClick={() => show((n) => n + 135)}>
            더 보기
          </button>
        )}
      </div>
      {picked && (
        <div className="copyPicked110">
          <code>{pathText(picked.path)}</code>
          <CopyButton
            key={picked.id}
            label="선택한 값"
            value={typeof value === 'string' ? value : pretty(value)}
          />
        </div>
      )}
    </section>
  )
}
