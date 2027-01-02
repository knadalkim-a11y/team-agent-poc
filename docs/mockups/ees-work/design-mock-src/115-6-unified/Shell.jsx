import { useEffect, useRef, useState } from 'react'
import {
  Braces,
  ChevronDown,
  CircleHelp,
  History,
  Layers,
  Map,
  Monitor,
  Moon,
  PanelLeft,
  PanelsTopLeft,
  Plus,
  FlaskConical,
  Trash2,
  MapPin,
  Search,
  Settings2,
  Star,
  Sun,
  X,
} from 'lucide-react'
import logo from '@app/logo.svg'
import '../115-3-unified/shell.css'
import { selection } from '../115-4-unified/workflow.js'

const links = [
  [Map, '업무 지도'],
  [PanelsTopLeft, '업무 절차'],
  [History, '실행 기록'],
  [Braces, '도구'],
]

export default function Shell({ children, onNew, onPick, saved: all, active, open, notify, stale }) {
  const [query, filter] = useState('')
  const [service, choose] = useState('')
  const [stars, setStars] = useState([])
  const [onlyStar, starOnly] = useState(false)
  const library = useRef(null)
  const input = useRef(null)
  const group = (t) => t.service || '저장한 도구'
  const selectedService = all.some((t) => group(t) === service) ? service : ''
  const keyword = query.trim().toLowerCase()
  const list = all.filter(
    (t) =>
      (!onlyStar || stars.includes(t.id)) &&
      (!selectedService || group(t) === selectedService) &&
      [t.name, t.url, t.method, ...t.rows.flatMap((r) => [r.key, r.label])]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
  )
  function clearFilters() {
    filter('')
    choose('')
    starOnly(false)
  }
  function outside() {
    notify('이 목업에서는 도구 등록과 시험 호출을 확인할 수 있어요.')
  }
  function showSearch() {
    if (!library.current.open) library.current.showModal()
    requestAnimationFrame(() => input.current?.focus())
  }
  function create() {
    library.current?.close()
    onNew()
  }
  useEffect(() => {
    function key(e) {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.target.closest('input,textarea,select,[contenteditable]') &&
        !document.querySelector('dialog[open],[role=dialog]')
      ) {
        e.preventDefault()
        showSearch()
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const menu = links.map(([Icon, label]) => (
    <button
      key={label}
      aria-current={label === '도구' ? 'page' : undefined}
      onClick={label === '도구' ? showSearch : outside}
    >
      <Icon size={19} aria-hidden />
      {label}
    </button>
  ))
  const newTool = (
    <button className="s115c-new" onClick={create}>
      <Plus size={16} aria-hidden />새 도구
    </button>
  )
  const catalog = (
    <aside className="s115c-lib" aria-label="도구 목록">
      <div className="s115c-drawerhead">
        <strong>도구 목록</strong>
        <button aria-label="도구 목록 닫기" onClick={() => library.current.close()}>
          <X size={18} />
        </button>
      </div>
      <label className="s115c-search">
        <Search size={16} aria-hidden />
        <input
          type="search"
          placeholder="도구 검색"
          aria-label="도구 검색어"
          ref={input}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {!query && <kbd>/</kbd>}
      </label>
      <div className="s115c-filter">
        <label>
          <select aria-label="서비스" value={selectedService} onChange={(e) => choose(e.target.value)}>
            <option value="">모든 서비스</option>
            {[...new Set(all.map(group))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden />
        </label>
        <button
          onClick={() => starOnly(!onlyStar)}
          aria-label="즐겨찾기만 보기"
          aria-pressed={onlyStar}
          title="즐겨찾기만 보기"
        >
          <Star size={15} fill={onlyStar ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="s115c-count">
        <span>API {list.length}개</span>
        <span>게시본 사용 위치</span>
      </div>
      <div className="s115c-list">
        {list.map((t) => {
          const marked = stars.includes(t.id)
          const { inputs, outputs } = selection(t)
          return (
            <div className="s115c-item" key={t.id}>
              <button
                className="s115c-select"
                aria-current={active?.id === t.id ? 'true' : undefined}
                onClick={() => {
                  library.current?.close()
                  onPick(t)
                }}
              >
                <b data-method={t.method}>{t.method}</b>
                <span>
                  <strong title={t.name}>{t.name}</strong>
                  <small>
                    {t.version}판 · {t.legacy ? '표시 이름 미설정' : t.service} · 입력 {inputs.length} ·
                    산출물 {outputs.length}
                  </small>
                </span>
                <small className="m6-count" data-used={!!t.links.length}>
                  {t.links.length}곳
                </small>
              </button>
              <button
                className="s115c-star"
                title={marked ? '즐겨찾기 해제' : '즐겨찾기 추가'}
                aria-pressed={marked}
                aria-label={t.name + ' 즐겨찾기'}
                onClick={() => setStars(marked ? stars.filter((id) => id !== t.id) : [...stars, t.id])}
              >
                <Star size={14} fill={marked ? 'currentColor' : 'none'} />
              </button>
            </div>
          )
        })}
        {!list.length && (
          <div className="s115c-empty">
            표시할 API가 없습니다
            <button onClick={clearFilters}>필터 초기화</button>
          </div>
        )}
      </div>
    </aside>
  )
  return (
    <div className="s115c-shell m6-shell" data-edit={!!active}>
      <nav className="s115c-rail" aria-label="주 메뉴">
        <div>
          <img src={logo} width="30" height="30" alt="EES Workflow" />
        </div>
        <button className="s115c-all" onClick={outside}>
          <Layers size={18} aria-hidden />
          전체
        </button>
        {menu}
        <div className="s115c-themes">
          {[
            [Monitor, '시스템 설정'],
            [Sun, '밝게'],
            [Moon, '어둡게'],
          ].map(([Icon, label], i) => (
            <button key={label} onClick={outside} aria-label={label} title={label} aria-pressed={!i}>
              <Icon size={14} />
            </button>
          ))}
        </div>
        <button className="s115c-help" aria-label="도움말" onClick={outside}>
          <CircleHelp size={18} />
        </button>
        <button onClick={outside}>
          <Settings2 size={19} aria-hidden />
          관리 설정
        </button>
        <button className="s115c-user" onClick={outside} aria-label="내 계정">
          보
        </button>
      </nav>
      <div className="s115c-main">
        <div className="s115c-heading">
          <button
            className="s115c-opener"
            aria-haspopup="dialog"
            aria-controls="s115c-tools"
            aria-keyshortcuts="/"
            onClick={showSearch}
            title="도구 목록 열기 (/)"
          >
            <PanelLeft size={17} aria-hidden /> 도구 목록
          </button>
          <span className="s115c-slash" aria-hidden>
            /
          </span>
          <h1>{active ? 'HTTP 도구 수정' : 'HTTP 도구 등록'}</h1>
          {active && (
            <>
              <span className="m6-version" title={active.service}>
                {active.version}판
              </span>
              <button
                className="m6-uses"
                data-uses
                onClick={() => open({ uses: true })}
                title="게시본 사용 위치"
              >
                <MapPin size={15} />
                <span>게시본 </span>사용 위치 <b>{active.links.length}곳</b>
              </button>
              {!active.managed && !stale && (
                <button
                  className="m6-delete"
                  data-delete
                  aria-label="도구 삭제"
                  title="도구 삭제"
                  onClick={() => open({ remove: true })}
                >
                  <Trash2 size={15} />
                  <span>삭제</span>
                </button>
              )}
            </>
          )}
          <i className="m6-space" />
          <span className="s115c-note">목업 115-6 · 외부 전송 없음</span>
          <button
            title="목업 설정 및 초기화"
            aria-label="목업 설정 및 초기화"
            data-demo
            onClick={() => open({ demo: true })}
          >
            <FlaskConical size={16} />
          </button>
          {newTool}
        </div>
        <div className="s115c-work">
          <dialog
            ref={library}
            id="s115c-tools"
            className="s115c-dialog"
            aria-label="도구 목록"
            onClick={(e) => {
              if (e.target === e.currentTarget) library.current.close()
            }}
          >
            {catalog}
          </dialog>
          <div className="s115c-slot">{children}</div>
        </div>
      </div>
    </div>
  )
}
