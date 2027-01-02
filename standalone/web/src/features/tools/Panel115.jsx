import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ListFilter,
  Pencil,
  ArrowDownLeft,
  ChevronDown,
  Search,
  Plus,
  CheckCircle2,
  Code2,
  X,
} from 'lucide-react'
import { Field } from './Field115.jsx'
import { titleOf, included, formatLabel, isInput } from './editor115.js'
import { Details, Value } from './Values115.jsx'
export default function Panel115({
  d,
  out,
  rows,
  update,
  tested,
  open,
  focus,
  problems,
  bulk,
  format,
  raw,
  addRow,
}) {
  const key = out ? 'outputs' : 'rows'
  const [selected, expand] = useState(-1),
    [search, setSearch] = useState(null)
  const ref = useRef()
  const [only, filter] = useState(false),
    [editing, pin] = useState(-1)
  const used = (r) => (out ? included(r) : isInput(r))
  const count = rows.filter(used).length
  const resetSearch = () => {
    setSearch(null)
    filter(false)
    pin(-1)
  }
  const binary = !out && d.mode === 'binary'
  const label = out ? '응답' : '요청'
  const Arrow = out ? ArrowDownLeft : ArrowUpRight
  const locked = out && d.method === 'HEAD'
  function locate(index, target) {
    requestAnimationFrame(() => {
      const el = ref.current?.querySelector('[data-row="' + index + '"]')
      if (el) {
        el.scrollIntoView({ block: 'nearest' })
        el.querySelector(
          target === 'details'
            ? '[data-itemkey]'
            : target === 'label'
              ? '[data-rename]'
              : '.u3-value input,.u3-value button,.u3-value select',
        )?.focus({ preventScroll: true })
      }
    })
  }
  useEffect(() => {
    resetSearch()
    expand(-1)
    if (ref.current) ref.current.scrollTop = 0
  }, [d.mode])
  useEffect(() => {
    if (focus?.out !== out) return
    resetSearch()
    if (focus.index === undefined) {
      expand(-1)
      if (ref.current) ref.current.scrollTop = 0
      if (out && matchMedia('(max-width: 1040px)').matches)
        requestAnimationFrame(() => ref.current?.closest('section')?.scrollIntoView({ block: 'start' }))
      return
    }
    expand(focus.target === 'details' ? focus.index : -1)
    locate(focus.index, focus.target)
  }, [focus])
  const match = rows
    .map((r, i) => [r, i])
    .filter(
      ([r, i]) =>
        i === selected ||
        ((!only || used(r)) &&
          (i === editing ||
            !search ||
            [r.key, r.label, titleOf(r)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))),
    )
  function add() {
    resetSearch()
    if (!addRow(out)) return
    expand(rows.length)
    locate(rows.length, 'details')
  }
  const all = match.length > 0 && match.every(([r]) => included(r))
  function includeGroup() {
    bulk(
      match.map(([r]) => r),
      !all,
    )
    if (only) filter(false)
  }
  return (
    <section className="u3-panel" data-side={key} aria-label={label + ' 항목'}>
      <header className="u3-phead">
        <h2>
          <span>
            <Arrow size={18} />
          </span>
          {label}
          <small>{rows.length}</small>
        </h2>
        {!out && d.supportsBody && (
          <button
            className="u3-mode"
            aria-label={'전송 형식 ' + formatLabel(d)}
            title="전송 형식 변경"
            data-format
            onClick={format}
          >
            {formatLabel(d)}
            <ChevronDown size={14} />
          </button>
        )}
        {out && tested && (
          <span className="u3-ok">
            <CheckCircle2 size={14} />
            {tested.preview ? '미리보기' : 'HTTP ' + (tested.status || '성공')}
          </span>
        )}
        <i />
        {rows.length > 1 && (
          <button
            className="u5-filter"
            aria-pressed={only}
            title={only ? '전체 항목 보기' : out ? '산출물만 보기' : '작업 입력만 보기'}
            aria-label={out ? '산출물만 보기' : '작업 입력만 보기'}
            onClick={() => {
              expand(-1)
              filter(!only)
              pin(-1)
            }}
          >
            <ListFilter size={16} />
            <span>
              {out ? '산출물' : '입력'} {count}
            </span>
          </button>
        )}
        {(rows.length >= 6 || search !== null) && (
          <button
            className="u3-sicon"
            aria-label={label + ' 항목 검색'}
            title="항목 검색"
            onClick={() => setSearch(search === null ? '' : null)}
          >
            <Search size={16} />
          </button>
        )}
        {(!out || tested) && (
          <button
            className="u3-raw"
            aria-label={label + ' 원문 보기'}
            title={label + ' 원문 보기'}
            onClick={() => raw(out)}
          >
            <Code2 size={17} />
            <span>원문 보기</span>
          </button>
        )}
        {!locked && !binary && rows.length > 0 && (
          <button className="u3-add" aria-label={label + ' 항목 추가'} onClick={add}>
            <Plus size={16} />
            <span>항목 추가</span>
          </button>
        )}
      </header>
      {search !== null && (
        <div className="u3-search">
          <Search size={15} />
          <input
            autoFocus
            aria-label={label + ' 항목 찾기'}
            placeholder="이름, 키, 타입으로 찾기"
            value={search}
            onChange={(e) => {
              expand(-1)
              pin(-1)
              setSearch(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearch(null)
            }}
          />
          <button aria-label="검색 닫기" onClick={() => setSearch(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      {rows.length > 0 && (
        <div className="u3-grid u3-head">
          <span>
            표시 이름 <Pencil size={12} />
          </span>
          <span>{out ? '타입 · 수신' : '타입 · 전송'}</span>
          {out ? (
            <button
              className="u5-bulk"
              aria-label={all ? '산출물 모두 끄기' : '산출물 모두 켜기'}
              title={all ? '현재 목록 전체 숨기기' : '현재 목록 전체 표시'}
              disabled={!match.length}
              onClick={includeGroup}
            >
              산출물 <span>{all ? '모두 끄기' : '모두 켜기'}</span>
            </button>
          ) : (
            <span>업무 절차</span>
          )}
          <span>{out ? '시험 결과' : '시험값 / 고정값'}</span>
        </div>
      )}
      <div className="u3-items" ref={ref}>
        {match.map(([r, i]) => {
          const toggle = () => {
            expand(selected === i ? -1 : i)
            if (selected !== i)
              requestAnimationFrame(() =>
                ref.current
                  ?.querySelector('[data-row="' + i + '"]')
                  ?.scrollIntoView({ block: 'nearest' }),
              )
          }
          return (
            <Field
              key={i}
              {...{
                r,
                d,
                out,
                index: i,
                expanded: selected === i,
                toggle,
                tested,
                open,
                issue: problems.get(r),
                Value,
                Details,
              }}
              update={(patch) => {
                if (search) pin(i)
                update(r, patch, out)
              }}
              remove={() => {
                expand(-1)
                update(r, { remove: true }, out)
              }}
            />
          )
        })}
        {!match.length && (
          <div className="u3-empty">
            {rows.length ? (
              <>
                <span>{only ? '표시할 항목이 없습니다.' : '검색 결과가 없습니다.'}</span>
                <button onClick={resetSearch}>전체 항목 보기</button>
              </>
            ) : (
              <>
                <span>
                  {out ? '응답을 업무 절차의 산출물로 사용합니다.' : 'API에 보낼 항목을 추가하세요.'}
                </span>
                <button disabled={locked} onClick={add}>
                  <Plus size={15} />
                  {label} 항목 추가
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
