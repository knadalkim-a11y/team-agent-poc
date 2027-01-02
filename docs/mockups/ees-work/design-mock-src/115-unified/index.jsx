import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  Paperclip,
  Upload,
  FileSpreadsheet,
  FileUp,
  ArrowRight,
  ChevronDown,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleHelp,
  File,
  Braces,
  Play,
  Bookmark,
  Settings2,
  Eye,
  Info,
  RotateCcw,
  Menu,
  X,
  PenLine,
  AlertCircle,
  FileJson,
  Workflow,
  Code2,
  ChevronRight,
  FlaskConical,
  Hash,
  Type,
} from 'lucide-react'
import logo from '@app/logo.svg'
import { Current, Importer, EditRow, FileSelect, Preview } from './dialogs'
import {
  book,
  report,
  modes,
  types,
  label,
  visible,
  mime,
  changed,
  fileRows,
  filesOf,
  size,
  check,
  fixture,
  empty,
  wire,
} from './model'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-kr'
import './screen.css'

const modeIcon = { multi: Paperclip, json: Braces, binary: FileUp }
const labels = { multi: '파일 첨부', json: 'JSON · Base64', binary: '파일 원본만', plain: '형식 미지정' }
const isFile = (r) => r.type === 'file'
function Glyph({ r }) {
  const Icon = isFile(r) ? (r.ext === 'XLSX' ? FileSpreadsheet : File) : r.type === 'string' ? Type : Hash
  return (
    <i className={isFile(r) ? 'glyph file' : 'glyph'}>
      <Icon />
    </i>
  )
}
function Item({ r, title, small }) {
  return (
    <span className="item">
      <Glyph r={r} />
      <span>
        <strong>
          {title || r.label}
          {r.required && !small && <em> *</em>}
        </strong>
        {!small && (
          <small>
            {r.key}
            {r.array ? '[]' : ''}
          </small>
        )}
      </span>
    </span>
  )
}
const formula = (d, r) =>
  d.mode === 'json'
    ? r.fileObject
      ? 'Base64 파일 객체'
      : 'Base64 문자열'
    : d.mode === 'binary'
      ? '원본 바이트'
      : '원본 + 파일명'
function Setting({ r, d, out, edit, choose, set, open, asFile }) {
  return (
    <div className="field">
      <button className="key" onClick={edit} aria-label={r.label + ' 항목 편집'}>
        <Item r={r} />
      </button>
      <div className="meta">
        {isFile(r) ? <b className="green">{r.ext || '파일'}</b> : types[r.type]}
        {r.array && <small>배열</small>}
      </div>
      {out ? (
        <div className="out-val">
          {isFile(r) ? <span className="restore">{r.raw ? '원본 파일' : 'Base64 복원'}</span> : '일반 값'}
        </div>
      ) : isFile(r) ? (
        <div className="trial-file">
          <button className="fieldbox clickable" onClick={choose} title="시험 파일 선택">
            <span>
              {r.files?.length
                ? r.files[0].name + (r.files.length > 1 ? ' 외 ' + (r.files.length - 1) + '개' : '')
                : '시험 파일 선택'}
            </span>
            <ChevronDown />
          </button>
          {r.files?.[0]?.rows && (
            <button
              aria-label="시험 파일 미리보기"
              className="icon"
              onClick={() => open({ file: r.files[0] })}
            >
              <Eye />
            </button>
          )}
        </div>
      ) : r.type === 'boolean' && !r.array ? (
        <select
          aria-label={r.label + ' 시험값'}
          value={r.value}
          onChange={(e) => set({ value: e.target.value })}
        >
          <option value="">선택</option>
          <option>true</option>
          <option>false</option>
        </select>
      ) : (
        <div className="trial-file">
          <input
            className="fieldbox"
            aria-label={r.label + ' 시험값'}
            placeholder={r.array ? '쉼표로 구분' : '시험값 입력'}
            value={r.value}
            onChange={(e) => set({ value: e.target.value })}
          />
          {asFile && (
            <button className="text now" onClick={asFile}>
              파일로 지정
            </button>
          )}
        </div>
      )}
      <button className="icon edit" onClick={edit} aria-label={r.key + ' 설정'}>
        <Settings2 />
      </button>
    </div>
  )
}
function Details({ d, out, change, open }) {
  const rows = out ? d.outputs : visible(d)
  const key = out ? 'outputs' : 'rows'
  const binary = !out && d.mode === 'binary'
  const canAdd = !(binary || rows.length >= 12)
  const hasFile = fileRows(d).length > 0
  const Icon = out ? ArrowDownLeft : ArrowUpRight
  return (
    <section className="pane fields">
      <div className="head">
        <h2>
          <Icon />
          {out ? '응답 항목' : '요청 항목'} <span className="count">{rows.length}</span>
        </h2>
        {canAdd && (
          <button className="text" onClick={() => open({ edit: true, out })}>
            <Plus />
            항목 추가
          </button>
        )}
      </div>
      {rows.length ? (
        <>
          <div className="field table-head">
            <span>항목 이름</span>
            <span>유형</span>
            <span>{out ? '수신 방식' : '시험값'}</span>
          </div>
          {rows.map((r, i) => {
            const set = (patch) =>
              change({ [key]: d[key].map((a) => (a === r ? { ...r, ...patch } : a)) })
            return (
              <Setting
                key={i}
                {...{ r, out, d, open, set }}
                edit={() => open({ edit: true, out, row: r })}
                choose={() => open({ select: r })}
                asFile={
                  !out && !hasFile && r.type === 'string'
                    ? () => set({ type: 'file', ext: '파일', files: [], value: '' })
                    : null
                }
              />
            )
          })}
        </>
      ) : (
        <p className="empty">추가할 {out ? '응답' : '요청'} 항목을 선택하세요.</p>
      )}
    </section>
  )
}

function Inspector({ d, open, run, tested, view, setView, err, skipped, toggle }) {
  const [raw, detail] = useState(false),
    [full, expand] = useState(false)
  const reply = view === 'response' && tested
  const files = filesOf(d)
  const fields = visible(d)
  const chooseView = (n) => {
    setView(n)
    expand(false)
  }
  const content = reply
    ? JSON.stringify(
        Object.fromEntries(
          d.outputs.map((r) => [
            r.key,
            isFile(r)
              ? r.raw
                ? '[파일 원본]'
                : full
                  ? report.data
                  : report.data.slice(0, 24) + '…'
              : r.type === 'boolean'
                ? true
                : r.type === 'string'
                  ? '완료'
                  : 2,
          ]),
        ),
        null,
        2,
      )
    : wire(d, full)
  return (
    <div className="right">
      <section className="pane inspector">
        <div className="tabs">
          <button onClick={() => chooseView('request')} aria-pressed={!reply}>
            요청 미리보기
          </button>
          <button disabled={!tested} aria-pressed={reply} onClick={() => chooseView('response')}>
            응답{tested && <i />}
          </button>
          <span className="grow" />
          <button
            className="code-btn"
            onClick={() => {
              detail(!raw)
              expand(false)
            }}
            aria-pressed={raw}
          >
            <Code2 />
            {raw ? '항목 보기' : '원문'}
          </button>
        </div>
        <div className="ins-body">
          <div className="row">
            <b className="type-label">{reply ? '시험 응답' : 'Content-Type'}</b>
            {reply ? (
              <span className="success">
                <CheckCircle2 />
                200 OK
              </span>
            ) : (
              <code className="mime">{mime(d)}</code>
            )}
          </div>
          {raw ? (
            <>
              <pre className="http">{content}</pre>
              {((!reply && d.mode === 'json' && files.length > 0) ||
                (reply && d.outputs.some(isFile))) && (
                <button className="text" onClick={() => expand(!full)}>
                  {full ? 'Base64 접기' : 'Base64 전체 보기'}
                </button>
              )}
              <small className="muted">
                {reply
                  ? '예시 응답입니다.'
                  : '항목을 기준으로 구성한 예시입니다. 원본 파일은 크기로 표시합니다.'}
              </small>
            </>
          ) : reply ? (
            <div className="reply">
              {!d.outputs.length && <p>응답 항목이 없습니다.</p>}
              {d.outputs.map((r, i) =>
                isFile(r) ? (
                  <div key={i} className="recv">
                    <div className="row">
                      <b className="green">
                        {skipped.includes(r.key) ? '파일 감지' : '파일로 받기 설정됨'}
                      </b>
                      <span className="grow" />
                      <button className="text" onClick={() => toggle(r.key)}>
                        {skipped.includes(r.key) ? '파일로 받기' : '파일 받기 해제'}
                      </button>
                    </div>
                    <button className="book" onClick={() => open({ file: report })}>
                      <Glyph r={r} />
                      <span>
                        <b>{report.name}</b>
                        <small>
                          {r.key} · {r.raw ? '원본' : 'Base64 복원'} · {size(report)}
                        </small>
                      </span>
                      <Eye />
                    </button>
                  </div>
                ) : (
                  <div className="pair" key={i}>
                    <span>{r.label}</span>
                    <strong>{r.type === 'boolean' ? 'true' : r.type === 'string' ? '완료' : '2'}</strong>
                  </div>
                ),
              )}
              <p className="muted">예시 응답입니다. 실제 API를 호출하지 않았습니다.</p>
            </div>
          ) : (
            <div className="bodyview">
              {fields.map((r, i) =>
                isFile(r) ? (
                  <div className="file-preview" key={i}>
                    <div className="row">
                      <span className="k">{d.mode === 'binary' ? '본문' : r.key}</span>
                      <span className="grow" />
                      <b className="badge-green">{formula(d, r)}</b>
                    </div>
                    {(r.files || []).length ? (
                      r.files.map((f, j) => (
                        <div key={j}>
                          <div className="file-data">
                            <Glyph r={r} />
                            <div>
                              <b>{f.name}</b>
                              <small>
                                {size(f)}
                                {d.mode === 'json'
                                  ? ' → ' + f.data.length.toLocaleString('ko-KR') + '자'
                                  : ''}
                              </small>
                            </div>
                            {f.rows && (
                              <button
                                className="icon"
                                aria-label="원본 미리보기"
                                onClick={() => open({ file: f })}
                              >
                                <Eye />
                              </button>
                            )}
                          </div>
                          {d.mode === 'json' && <code className="data64">{f.data.slice(0, 32)}…</code>}
                        </div>
                      ))
                    ) : (
                      <div className="missing">선택한 파일 없음</div>
                    )}
                  </div>
                ) : (
                  <div className="pair" key={i}>
                    <span className="k">{r.key}</span>
                    <strong>{r.value || '—'}</strong>
                  </div>
                ),
              )}
            </div>
          )}
          {err && (
            <p role="alert" className="warn">
              {err}
            </p>
          )}
          <button className="run" onClick={run}>
            <Play />
            {tested ? '다시 시험 호출' : '시험 호출'}
          </button>
          {!reply && (
            <div className="sim">
              <FlaskConical />
              목업에서는 외부로 전송하지 않습니다.
            </div>
          )}
        </div>
      </section>
      <section className="pane workflow">
        <h2>
          <Workflow />
          업무절차 미리보기
        </h2>
        <div className="contract">
          {[fields, d.outputs.filter((r) => !skipped.includes(r.key))].map((list, i) => (
            <div key={i}>
              <div className="caption">{i ? '산출물' : '작업 INPUT'}</div>
              {list.map((r, j) => (
                <Item key={j} r={r} small />
              ))}
              {!list.length && <span className="muted">없음</span>}
            </div>
          ))}
          <span className="arrow">
            <ArrowRight />
          </span>
        </div>
      </section>
    </div>
  )
}
function App() {
  const [d, update] = useState(() => fixture('multi'))
  const [sidebar, showSide] = useState(false),
    [selected, select] = useState('multi'),
    [saved, store] = useState([])
  const [modal, open] = useState(null),
    [err, error] = useState(''),
    [tested, test] = useState(false),
    [view, setView] = useState('request')
  const [skipped, skip] = useState([]),
    [note, notify] = useState('')
  const nameRef = useRef(null)
  const close = () => open(null)
  const rows = visible(d)
  const differs = changed(d)
  const hasFile = fileRows(d).length > 0
  const isPlain = !hasFile && d.mode === 'json'
  const current = saved.find((x) => x.id === selected)
  const change = (patch) => {
    update((old) => ({ ...old, ...patch }))
    error('')
    setView('request')
    test(false)
    notify('')
  }
  const replace = (next, id) => {
    update(next)
    select(id)
    skip([])
    close()
    showSide(false)
    setView('request')
    error('')
    notify('')
    test(false)
    window.scrollTo(0, 0)
  }
  const apply = (next) => replace(next, 'custom')
  const switchMode = (mode) => {
    if (mode === d.mode && hasFile) return
    let list = d.rows
    if (!hasFile && mode === 'binary') list = [{ ...empty().rows[0], key: 'body' }, ...list]
    if (mode === 'binary') {
      const first = list.find(isFile)
      list = list.map((r) =>
        r === first ? { ...r, array: false, required: true, files: r.files?.slice(0, 1) || [] } : r,
      )
    }
    change({ mode, rows: list })
  }
  const run = () => {
    const message = check(d)
    error(message || '')
    test(!message)
    setView(message ? 'request' : 'response')
    setTimeout(() => document.querySelector('.inspector')?.scrollIntoView({ block: 'nearest' }), 40)
  }
  const save = () => {
    if (!tested) {
      error(check(d) || '먼저 시험 호출로 요청 내용을 확인하세요.')
      setTimeout(() => document.querySelector('.inspector')?.scrollIntoView({ block: 'nearest' }), 10)
      return
    }
    if (!d.name.trim()) {
      nameRef.current.focus()
      return
    }
    const id = current?.id || 'saved' + Date.now()
    const doc = {
      ...d,
      binaryMime: d.mode === 'binary' ? mime(d) : undefined,
      source: undefined,
      original: undefined,
      originalShape: undefined,
      warnings: [],
      rows: rows.map((r) => ({ ...r, value: '', files: [] })),
      outputs: d.outputs.filter((r) => !skipped.includes(r.key)),
    }
    store([...saved.filter((x) => x.id !== id), { id, doc }])
    replace(doc, id)
    notify('이 화면에 저장했어요. 시험값과 시험 파일은 제외했습니다.')
  }
  const editing = modal?.out ? 'outputs' : 'rows'
  const edit = (r) => {
    const original = modal.row
    const next = original
      ? d[editing].flatMap((a) => (a === original ? (r ? [r] : []) : [a]))
      : [...d[editing], r]
    change({ [editing]: next })
    skip(skipped.filter((k) => k !== original?.key))
    close()
  }
  const upload = (files) => {
    change({ rows: d.rows.map((r) => (r === modal.select ? { ...r, files } : r)) })
    close()
  }
  const formatWarning = d.mode !== d.original && d.original
  return (
    <div className="app">
      {sidebar && <button className="scrim" aria-label="메뉴 닫기" onClick={() => showSide(false)} />}
      <aside className={sidebar ? 'shown' : ''}>
        <div className="brand">
          <img src={logo} alt="" />
          EES Workflow
          <button className="icon mobile" onClick={() => showSide(false)} aria-label="닫기">
            <X />
          </button>
        </div>
        <button className="new btn" onClick={() => replace(empty(), 'new')}>
          <Plus />새 도구
        </button>
        <nav>
          <div className="navgroup">등록 예시</div>
          {Object.keys(labels).map((k) => {
            const Icon = modeIcon[k] || FileJson
            return (
              <button
                className="navlink"
                key={k}
                onClick={() => replace(fixture(k), k)}
                aria-current={k === selected ? 'page' : undefined}
              >
                <Icon />
                {labels[k]}
                {k === selected && <ChevronRight />}
              </button>
            )
          })}
          <div className="navgroup row">
            저장한 도구 <span className="count">{saved.length}</span>
          </div>
          {!saved.length ? (
            <p className="unsaved">저장한 도구가 없습니다.</p>
          ) : (
            saved.map((s) => (
              <button
                className="navlink"
                key={s.id}
                onClick={() => replace(s.doc, s.id)}
                aria-current={s.id === selected ? 'page' : undefined}
              >
                <Bookmark />
                {s.doc.name}
              </button>
            ))
          )}
        </nav>
        <div className="bottom">
          <button
            onClick={() => {
              showSide(false)
              open('guide')
            }}
          >
            <CircleHelp />
            현재 제품 설정 위치
          </button>
          <button
            onClick={() => {
              store([])
              replace(fixture('multi'), 'multi')
            }}
          >
            <RotateCcw />
            목업 초기화
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="mast">
          <button className="icon mobile" aria-label="도구 목록" onClick={() => showSide(true)}>
            <Menu />
          </button>
          <h1>{current ? '도구 편집' : '도구 등록'}</h1>
          <span className="version">목업 115</span>
          <span className="grow" />
          <button className="btn" data-action="import" onClick={() => open('import')}>
            <FileUp />
            OpenAPI 불러오기
          </button>
          <button className="btn primary" onClick={save}>
            <Bookmark />
            {current ? '변경 저장' : '도구로 저장'}
          </button>
        </header>
        <main>
          {note && (
            <div className="note" role="status">
              <CheckCircle2 />
              {note}
              <button className="icon" aria-label="확인" onClick={() => notify('')}>
                <X />
              </button>
            </div>
          )}
          <div className="endpoint">
            <label className="toolname">
              <input
                aria-label="도구 이름"
                placeholder="도구 이름 입력"
                ref={nameRef}
                value={d.name}
                onChange={(e) => update({ ...d, name: e.target.value })}
                maxLength={80}
              />
              <PenLine />
            </label>
            <div className="address">
              <b>POST</b>
              <input
                value={d.url}
                spellCheck={false}
                aria-label="API 주소"
                placeholder="https://api.example.test/v1/..."
                onChange={(e) => change({ url: e.target.value })}
              />
            </div>
          </div>
          <div className="cols">
            <div className="left">
              <section className="pane transmission">
                <div className="head">
                  <h2>
                    <Upload />
                    파일 전송 방식
                  </h2>
                  {d.source ? (
                    <button
                      className={'badge ' + (differs || !hasFile ? 'custom' : '')}
                      onClick={() => open('import')}
                    >
                      {differs ? <PenLine /> : !hasFile ? <AlertCircle /> : <Check />}
                      {differs ? '직접 변경' : !hasFile ? '파일 확인 필요' : 'OpenAPI 자동 설정'}
                      <ChevronRight />
                    </button>
                  ) : (
                    <span className="muted">{current ? '저장한 설정' : '직접 설정'}</span>
                  )}
                </div>
                <div className="modegrid">
                  {Object.entries(modes).map(([m, obj]) => {
                    const Icon = modeIcon[m]
                    return (
                      <button
                        key={m}
                        data-mode={m}
                        className="mode"
                        aria-pressed={d.mode === m}
                        onClick={() => switchMode(m)}
                      >
                        <Icon />
                        <span>
                          <b>{m === 'json' && isPlain ? 'JSON 문자열' : obj.title}</b>
                          <small>{obj.sub}</small>
                        </span>
                        <i>{d.mode === m && <Check />}</i>
                      </button>
                    )
                  })}
                </div>
                <div className="hint">
                  <Info />
                  {!hasFile ? '요청 항목에서 파일로 보낼 값을 지정하세요.' : modes[d.mode].hint}
                </div>
                {differs && (
                  <div className="different">
                    {formatWarning
                      ? '명세와 전송 방식이 다릅니다. API 지원 여부를 확인하세요.'
                      : '명세의 요청 항목을 변경했습니다.'}
                    <button className="text" onClick={() => open('import')}>
                      명세 확인
                    </button>
                  </div>
                )}
              </section>
              <Details {...{ d, change, open }} out={false} />
              <Details {...{ d, change, open }} out />
            </div>
            <Inspector
              key={selected + '_' + view + '_' + String(tested)}
              {...{ d, open, run, tested, view, setView, err, skipped }}
              toggle={(k) => skip(skipped.includes(k) ? skipped.filter((v) => v !== k) : [...skipped, k])}
            />
          </div>
        </main>
      </div>
      {modal === 'guide' && <Current mode={d.mode} close={close} />}
      {modal === 'import' && <Importer {...{ d, close, apply }} />}
      {modal?.edit && <EditRow {...{ d, close, ...modal }} apply={edit} remove={() => edit(null)} />}
      {modal?.select && <FileSelect row={modal.select} apply={upload} close={close} />}
      {modal?.file && <Preview file={modal.file} close={close} />}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
