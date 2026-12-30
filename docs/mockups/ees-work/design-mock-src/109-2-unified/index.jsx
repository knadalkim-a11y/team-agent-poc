import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Maximize2,
  Copy,
  List,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Braces,
  Settings2,
  LockKeyhole,
  TextCursorInput,
  Workflow,
  Check,
  RotateCcw,
  FileText,
  Upload,
  ClipboardPaste,
  PenLine,
  Eye,
  SlidersHorizontal,
  Play,
  X,
  CheckCircle2,
  FileSearch,
  ArrowLeft,
  TriangleAlert,
} from 'lucide-react'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/noto-sans-kr/wght.css'
import logo from '@app/logo.svg'
import { partName } from '@app/features/tools/requestBody109.js'
import { parseParams, renderParams, indentParams } from './paramDraft.js'
import './screen.css'

const example = { analysisType: '안전 점검', memo: '누유 여부 확인', equipmentId: 'EQ-1042' }
const known = {
  analysisType: '분석 유형',
  memo: '확인할 내용',
  equipmentId: '설비 번호',
  id: 'ID',
  line: '생산 라인',
  category: '분류',
  limit: '최대 건수',
  type: '유형',
  date: '날짜',
  active: '활성 여부',
  name: '이름',
  language: '언어',
  query: '검색어',
  partNo: '부품 번호',
  title: '제목',
  mode: '모드',
  format: '형식',
  count: '건수',
  threshold: '기준값',
  status: '상태',
}
const prior = [
  { id: 'machine', name: '설비 번호', value: 'EQ-1042' },
  { id: 'line', name: '생산 라인', value: 'A-02' },
  { id: 'item', name: '설비명', value: '냉각 펌프' },
  { id: 'id', name: '설비 ID', value: 123 },
  { id: 'quantity', name: '점검 건수', value: 6 },
  { id: 'active', name: '가동 여부', value: true },
]
const sources = {
  fixed: { text: '고정값', Icon: LockKeyhole },
  user: { text: '사용자 입력', Icon: TextCursorInput },
  prior: { text: '이전 작업 결과', Icon: Workflow },
}
const pathId = (path) => JSON.stringify(path)
const pathText = (p) =>
  p.reduce((s, k) => (typeof k === 'number' ? s + '[' + k + ']' : s ? s + '.' + k : k), '')
const outputs = (row) => prior.filter((p) => typeof p.value === row.type)
function buildModel(text, initial = false, oldRows = []) {
  if (text.length > 4096) throw Error('이 시안에서는 JSON을 4,096자까지 입력할 수 있습니다.')
  const { template, leaves } = parseParams(text)
  if (
    leaves.some(
      ({ path, value }) =>
        path.some(
          (k) =>
            typeof k === 'string' &&
            (!k.trim() || /password|secret|token|authorization|api[-_]?key/i.test(k)),
        ) ||
        (typeof value === 'string' && /^(Bearer|Basic)\s/i.test(value)),
    )
  )
    throw Error('빈 이름과 인증 정보는 제외하고 요청 항목만 붙여넣으세요.')
  const rows = leaves.map((leaf) => {
    const id = pathId(leaf.path),
      key = leaf.path.at(-1)
    const old = oldRows.find((r) => r.id === id && r.type === leaf.type)
    const source = initial
      ? key === 'equipmentId'
        ? 'prior'
        : key === 'memo'
          ? 'user'
          : 'fixed'
      : old?.source || 'fixed'
    return {
      ...leaf,
      id,
      source,
      link: old?.link || outputs(leaf)[0]?.id,
      label:
        old?.label ||
        (leaf.path.length === 1 && Object.hasOwn(known, key) && known[key]) ||
        pathText(leaf.path),
      raw: leaf.value === null ? 'null' : String(leaf.value),
    }
  })
  return { rows, template }
}
const apiExample = {
  multipart: true,
  url: 'https://api.example.test/v1/documents/analyze',
  file: 'file',
  params: 'params',
  timeout: '60',
  wait: '75',
  type: 'application/pdf',
}
function number(s) {
  if (String(s).trim() === '' || !Number.isFinite(Number(s))) throw Error('숫자를 입력하세요.')
  return Number(s)
}
function typed(row, raw) {
  if (row.type === 'null') return null
  if (row.type === 'number') return number(raw)
  if (row.type === 'boolean') return raw === 'true'
  return raw
}
function compose(model, inputs) {
  const changes = model.rows.flatMap((r) => {
    try {
      const value =
        r.source === 'prior'
          ? outputs(r).find((v) => v.id === r.link)?.value
          : typed(r, inputs && r.source === 'user' ? inputs[r.id] : r.raw)
      if (value === undefined) throw Error('이전 작업의 결과를 선택하세요.')
      return Object.is(value, r.value) ? [] : [{ path: r.path, value }]
    } catch (e) {
      throw Error(r.label + ' · ' + e.message)
    }
  })
  const text = renderParams(model.template, changes)
  if (text.length > 4096) throw Error('이 시안에서는 JSON을 4,096자까지 입력할 수 있습니다.')
  return text
}
function Select({ title, value, onChange, children, icon: Icon, styleName = '' }) {
  return (
    <div className={'select ' + styleName}>
      {Icon && <Icon size={16} />}
      <select value={value} aria-label={title} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={16} />
    </div>
  )
}
function Value({ row, value, change, name, required = false }) {
  if (row.type === 'null') return <span className="hint">null</span>
  if (row.type === 'boolean')
    return (
      <Select title={name} value={value} onChange={change}>
        {required && <option value="">선택하세요</option>}
        <option value="true">예</option>
        <option value="false">아니요</option>
      </Select>
    )
  return (
    <input
      aria-label={name}
      required={required}
      value={value}
      placeholder={required ? row.label + ' 입력' : '값 입력'}
      type={row.type === 'number' ? 'number' : 'text'}
      step="any"
      onChange={(e) => change(e.target.value)}
    />
  )
}
function MappingRow({ row, patch, edit }) {
  const label = row.label
  return (
    <div className="mapping">
      <button
        type="button"
        className="fieldName"
        title="이름 수정"
        onClick={edit}
        aria-label={label + ' 이름 수정'}
      >
        <span>{label}</span>
        <PenLine size={14} />
      </button>
      <Select
        title={label + ' 값의 출처'}
        styleName={'source ' + row.source}
        value={row.source}
        icon={sources[row.source].Icon}
        onChange={(source) => patch({ source })}
      >
        {Object.entries(sources)
          .filter(
            ([key]) =>
              key === 'fixed' || (row.type !== 'null' && (key !== 'prior' || outputs(row).length)),
          )
          .map(([key, s]) => (
            <option value={key} key={key}>
              {s.text}
            </option>
          ))}
      </Select>
      {row.source === 'prior' ? (
        <Select title={label + ' 이전 작업 결과'} value={row.link} onChange={(link) => patch({ link })}>
          {outputs(row).map((p) => (
            <option key={p.id} value={p.id}>
              설비 조회 · {p.name}
            </option>
          ))}
        </Select>
      ) : row.source === 'user' ? (
        <Value name={label + ' 시험값'} row={row} value={row.raw} change={(raw) => patch({ raw })} />
      ) : (
        <Value name={label + ' 고정값'} row={row} value={row.raw} change={(raw) => patch({ raw })} />
      )}
    </div>
  )
}
function Modal({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" type="button" aria-label="닫기" onClick={close}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
function Settings({ api, apply, close, model }) {
  const [data, set] = useState(api),
    [err, warn] = useState('')
  const f = (key, label, props = {}) => (
    <label>
      {label}
      <input
        value={data[key]}
        onChange={(e) => set({ ...data, [key]: e.target.value })}
        required
        {...props}
      />
    </label>
  )
  return (
    <Modal close={close} title="API 설정">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            const u = new URL(data.url)
            if (
              !['http:', 'https:'].includes(u.protocol) ||
              u.username ||
              u.password ||
              u.search ||
              u.hash
            )
              throw Error()
          } catch {
            return warn('인증 정보나 조회 조건 없이 HTTP 주소를 입력하세요.')
          }
          if (!data.multipart) return apply(data)
          try {
            const params = partName(data.params),
              file = partName(data.file)
            if (new Set([params, file, 'timeoutSeconds'].map((s) => s.toLowerCase())).size !== 3)
              return warn('파일과 폼 항목 이름을 서로 다르게 지정하세요.')
            const type = data.type.trim().toLowerCase()
            if (
              type.startsWith('multipart/') ||
              !/^[a-z0-9][a-z0-9.+_-]*\/[a-z0-9][a-z0-9.+_-]*$/.test(type)
            )
              return warn('파일 형식을 application/pdf처럼 입력하세요.')
            apply({ ...data, params, file, type })
          } catch (error) {
            warn(error.message)
          }
        }}
      >
        <div className="modalInner">
          <label>
            요청 형식
            <Select
              title="요청 형식"
              value={data.multipart ? 'multi' : 'json'}
              onChange={(v) => set({ ...data, multipart: v === 'multi' })}
            >
              <option value="multi">파일과 폼 · multipart/form-data</option>
              <option value="json">JSON 본문 · application/json</option>
            </Select>
          </label>
          {f('url', '요청 주소', { type: 'url' })}
          {data.multipart && (
            <>
              <div className="pair">
                {f('file', '파일 전송 이름', { maxLength: 80 })}
                {f('type', '파일 형식', { maxLength: 128 })}
              </div>
              {f('params', 'JSON 문자열을 보낼 폼 이름', { maxLength: 80 })}
              {f('timeout', 'timeoutSeconds (초)', { type: 'number', min: 1 })}
            </>
          )}
          {f('wait', '앱 응답 대기 시간 (초)', { type: 'number', min: 1, max: 90 })}
          <details>
            <summary>항목 이름과 JSON 경로</summary>
            {model.rows.map((r) => (
              <div className="pathline" key={r.id}>
                {r.label}
                <code>{pathText(r.path)}</code>
              </div>
            ))}
          </details>
          {err && <p role="alert">{err}</p>}
        </div>
        <footer>
          <button type="button" onClick={close}>
            취소
          </button>
          <button className="primary">적용</button>
        </footer>
      </form>
    </Modal>
  )
}
function EditLabel({ row, model, close, apply }) {
  const [name, change] = useState(row.label),
    bad = !name.trim() || model.rows.some((r) => r.id !== row.id && r.label === name.trim())
  return (
    <Modal title="항목 이름 수정" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!bad) apply(name.trim())
        }}
      >
        <div className="modalInner">
          <label>
            화면에 표시할 이름
            <input value={name} maxLength={70} autoFocus onChange={(e) => change(e.target.value)} />
          </label>
          <p className="hint">
            API에 보낼 이름은 <code>{pathText(row.path)}</code>으로 유지합니다.
          </p>
          {bad && <p role="alert">다른 항목과 구분할 이름을 입력하세요.</p>}
        </div>
        <footer>
          <button type="button" onClick={close}>
            취소
          </button>
          <button disabled={bad} className="primary">
            적용
          </button>
        </footer>
      </form>
    </Modal>
  )
}
function Switch({ name, items, selected, choose }) {
  return (
    <div className="switch" role="group" aria-label={name}>
      {items.map(([v, label]) => (
        <button key={v} type="button" onClick={() => choose(v)} aria-pressed={selected === v}>
          {label}
        </button>
      ))}
    </div>
  )
}
function IconButton({ label, onClick, children }) {
  return (
    <button type="button" className="icon" title={label} aria-label={label} onClick={onClick}>
      {children}
    </button>
  )
}
function CopyText({ text, name }) {
  const [ok, mark] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = 0
      ;(document.querySelector('dialog[open]') || document.body).append(area)
      area.select()
      const copied = document.execCommand('copy')
      area.remove()
      if (!copied) return
    }
    mark(true)
    setTimeout(() => mark(false), 1600)
  }
  return (
    <button
      className="link"
      type="button"
      onClick={copy}
      title={name + ' 복사'}
      aria-label={name + ' 복사'}
    >
      {ok ? <Check /> : <Copy />}
      {ok ? '복사됨' : '복사'}
    </button>
  )
}
function highlight(line) {
  return line
    .split(/("(?:\\.|[^"\\])*"\s*:?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g)
    .map((part, i) =>
      i % 2 === 0 ? (
        part
      ) : (
        <span key={i} className={part.endsWith(':') ? 'key' : part.startsWith('"') ? 'string' : 'number'}>
          {part}
        </span>
      ),
    )
}
function Code({ text }) {
  return (
    <pre className="codeview" tabIndex={0}>
      {text.split('\n').map((line, i) => (
        <span className="codeLine" key={i}>
          <i aria-hidden="true" data-line={i + 1} />
          <code>{highlight(line)}</code>
        </span>
      ))}
    </pre>
  )
}
function JsonEditor({ input, value, onChange, expanded = false }) {
  const paint = useRef()
  function scroll(e) {
    paint.current.scrollLeft = e.target.scrollLeft
    paint.current.scrollTop = e.target.scrollTop
  }
  return (
    <div className="editor">
      <pre ref={paint} aria-hidden="true">
        {value.split('\n').map((line, i) => (
          <span key={i}>
            {highlight(line)}
            {'\n'}
          </span>
        ))}
      </pre>
      <textarea
        ref={input}
        wrap="off"
        className="rawInput"
        spellCheck={false}
        autoComplete="off"
        aria-label={expanded ? '요청 JSON 크게 보기' : '요청 JSON 원문'}
        placeholder="JSON 예시를 붙여넣으세요"
        value={value}
        onScroll={scroll}
        onChange={onChange}
      />
    </div>
  )
}
function FileLine({ file, onFile, user = false }) {
  const input = useRef(null)
  function set(file) {
    if (file) onFile(file.name)
  }
  return (
    <div
      className={'file' + (file ? ' chosen' : '')}
      onDrop={(e) => {
        e.preventDefault()
        set(e.dataTransfer.files[0])
      }}
      onDragOver={(e) => e.preventDefault()}
    >
      <input
        type="file"
        hidden
        ref={input}
        aria-label="분석할 파일 선택"
        onChange={(e) => {
          set(e.target.files[0])
          e.target.value = ''
        }}
      />
      {file ? (
        <>
          <div className="fileBadge">
            <FileText />
          </div>
          <span className="grow">{file}</span>
          <button type="button" className="link" onClick={() => input.current.click()}>
            바꾸기
          </button>
          {user && (
            <IconButton label="첨부 해제" onClick={() => onFile('')}>
              <X />
            </IconButton>
          )}
        </>
      ) : (
        <>
          <button className="drop" type="button" onClick={() => input.current.click()}>
            <Upload size={23} />
            파일을 선택하거나 끌어 놓으세요
          </button>
          <button className="link" type="button" onClick={() => onFile('작업표준서.pdf')}>
            예시 파일 사용
          </button>
        </>
      )}
    </div>
  )
}
function response(model, values, file) {
  const paramText = compose(model, values)
  const payload = JSON.parse(paramText)
  const result = {
    status: 'completed',
    document: file || '점검 자료',
    result: {
      equipmentId: payload.equipmentId ?? 'EQ-1042',
      summary: '펌프 연결부에 누유 흔적이 있습니다.',
      findings: [{ page: 3, level: '주의', action: '연결부 패킹 점검' }],
    },
  }
  return { raw: JSON.stringify(result, null, 2), result, paramText }
}
function Summary({ data }) {
  const { document, result } = data
  return (
    <div className="summary">
      <div className="ok">
        <CheckCircle2 />
        분석 완료
      </div>
      <dl>
        <dt>문서</dt>
        <dd>{document}</dd>
        <dt>설비 번호</dt>
        <dd>{String(result.equipmentId)}</dd>
      </dl>
      <div className="finding">
        <span>
          <TriangleAlert />
          주의 · 3쪽
        </span>
        <p>{result.summary}</p>
        <strong>권장 조치</strong>
        <p>{result.findings[0].action}</p>
      </div>
    </div>
  )
}
function Details({ api, text, file, close, last }) {
  const [tab, choose] = useState(last ? 'last' : 'test')
  if (last && tab === 'last') {
    file = last.file
    text = last.params
  }
  return (
    <Modal title="전송 구성" close={close}>
      <div className="modalInner">
        {last && (
          <Switch
            name="전송 구성 비교"
            items={[
              ['test', '시험값'],
              ['last', '실행 화면에서 입력한 값'],
            ]}
            selected={tab}
            choose={choose}
          />
        )}
        <div className="apiType">
          <span>POST</span>
          <code>{api.url}</code>
        </div>
        <p className="hint">{api.multipart ? 'multipart/form-data' : 'application/json'}</p>
        {api.multipart && (
          <div className="part">
            <small>파일 · {api.file}</small>
            <div>
              {file} <code>{api.type}</code>
            </div>
          </div>
        )}
        <div className="part">
          <small>{api.multipart ? '문자열 · ' + api.params : 'JSON 본문'}</small>
          <Code text={text} />
        </div>
        {api.multipart && (
          <div className="part">
            <small>문자열 · timeoutSeconds</small>
            <div> {api.timeout}</div>
          </div>
        )}
      </div>
      <footer>
        <CopyText text={text} name="전송 JSON" />
        <button className="primary" onClick={close}>
          확인
        </button>
      </footer>
    </Modal>
  )
}
function UserScreen({ model, api, back, state, setState }) {
  const { file, values } = state
  const [notice, message] = useState(''),
    [done, complete] = useState(false)
  const rows = model.rows.filter((r) => r.source === 'user')
  function submit(e) {
    e.preventDefault()
    if (api.multipart && !file) return message('분석할 파일을 선택하세요.')
    const missing = rows.find((r) => !values[r.id]?.trim())
    if (missing) return message(missing.label + ' 값을 입력하세요.')
    try {
      const params = compose(model, values)
      setState({ ...state, last: { file, params } })
      complete(true)
      message('')
    } catch {
      message('입력한 값을 확인하세요.')
    }
  }
  return (
    <main className="runner">
      <button type="button" className="link" onClick={back}>
        <ArrowLeft />
        도구 설정으로
      </button>
      <div className="paper runCard">
        <div className="runTitle">
          <span className="heroIcon">
            <FileSearch />
          </span>
          <div>
            <small>설비 점검 · 두 번째 작업</small>
            <h1>점검 문서 분석</h1>
          </div>
        </div>
        {done ? (
          <>
            <Summary data={response(model, values, api.multipart ? file : '').result} />
            <button className="outline" onClick={() => complete(false)}>
              <RotateCcw />
              다시 입력
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            {api.multipart && (
              <div className="fieldBlock">
                <b>분석할 파일</b>
                <FileLine
                  file={file}
                  user
                  onFile={(f) => {
                    setState({ ...state, file: f })
                    message('')
                  }}
                />
              </div>
            )}
            {rows.map((r) => (
              <label key={r.id}>
                {r.label}
                <Value
                  row={r}
                  name={r.label}
                  value={values[r.id] ?? ''}
                  required
                  change={(v) => {
                    setState({ ...state, values: { ...values, [r.id]: v } })
                    message('')
                  }}
                />
              </label>
            ))}
            {notice && <p role="alert">{notice}</p>}
            <button type="submit" className="primary">
              <Play />
              분석하기
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
function initial() {
  return buildModel(JSON.stringify(example, null, 2), true)
}
function Builder({ reset }) {
  const [model, setModel] = useState(initial),
    [api, setApi] = useState(apiExample)
  const [mode, toggle] = useState('config'),
    [request, view] = useState(location.hash === '#json' ? 'raw' : 'fields'),
    [format, changeFormat] = useState('json')
  const [file, setFile] = useState('작업표준서.pdf'),
    [panel, show] = useState(null),
    [raw, edit] = useState(() => compose(model))
  const [runData, runtime] = useState({ file: '', values: {} }),
    [error, warn] = useState(''),
    [dirty, changed] = useState(false)
  const [sample, display] = useState(() => response(model, null, file)),
    [ran, inc] = useState(0)
  const [wide, enlarge] = useState(''),
    [busy, wait] = useState(false)
  const reply = useRef(),
    input = useRef()
  function update(next) {
    warn('')
    setModel(next)
    changed(true)
    runtime({ file: '', values: {} })
  }
  function patch(row, values) {
    update({ ...model, rows: model.rows.map((r) => (row === r ? { ...r, ...values } : r)) })
  }
  function generate() {
    if (request !== 'raw') return model
    const next = buildModel(raw, false, model.rows)
    const prev = JSON.parse(compose(model))
    for (const r of next.rows) {
      let value = prev
      for (const k of r.path) value = value?.[k]
      if (r.source === 'prior' && r.value !== value) r.source = 'fixed'
    }
    return next
  }
  function commit() {
    try {
      const m = generate()
      compose(m)
      if (request === 'raw') setModel(m)
      warn('')
      return m
    } catch (e) {
      warn(e.message)
      return null
    }
  }
  function changeView(next) {
    if (next === request) return
    try {
      if (next === 'raw') edit(compose(model))
      else if (!commit()) return
      warn('')
      view(next)
    } catch (e) {
      warn(e.message)
    }
  }
  function switchScreen(next) {
    if (next === 'user' && !commit()) return
    toggle(next)
    window.scrollTo(0, 0)
  }
  function tryCall() {
    const m = commit()
    if (!m) return
    const data = response(m, null, api.multipart ? file : '')
    wait(true)
    changed(false)
    setTimeout(() => {
      display(data)
      inc((n) => n + 1)
      wait(false)
      if (window.innerWidth < 980) reply.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    }, 230)
  }
  function wire() {
    const m = commit()
    if (!m) return
    show('wire')
  }

  function pretty() {
    try {
      const m = generate()
      const formatted = indentParams(compose(m))
      if (formatted.length > 4096) throw Error('들여쓰기를 하면 4,096자를 넘어 원문을 유지합니다.')
      edit(formatted)
      warn('')
    } catch (e) {
      warn(e.message)
    }
  }
  const config = mode === 'config'
  const subtitle = api.multipart ? api.params + ' · JSON 문자열' : '요청 본문 · JSON'
  return (
    <>
      <header className="topbar">
        <div className="topInner">
          <div className="brand">
            <img width="30" height="30" alt="" src={logo} />
            EES Workflow
          </div>
          <nav aria-label="화면 전환">
            <button aria-current={config ? 'page' : undefined} onClick={() => switchScreen('config')}>
              <SlidersHorizontal />
              도구 설정
            </button>
            <button aria-current={!config ? 'page' : undefined} onClick={() => switchScreen('user')}>
              <Eye />
              실행 화면
            </button>
          </nav>
          <div className="right">
            <span className="notice">109-2 시안 · 저장·전송 없음</span>
            <IconButton label="처음으로" onClick={reset}>
              <RotateCcw />
            </IconButton>
          </div>
        </div>
      </header>
      {!config ? (
        <UserScreen
          model={model}
          api={api}
          back={() => switchScreen('config')}
          state={runData}
          setState={runtime}
        />
      ) : (
        <main className="workspace">
          <div className="heading">
            <div>
              <div className="crumb">
                설비 점검 <ChevronRight /> 작업 2
              </div>
              <h1>점검 문서 분석</h1>
            </div>
            <div className="actions">
              <button className="outline" onClick={() => show('settings')}>
                <Settings2 />
                API 설정
              </button>
              <button disabled={busy} onClick={tryCall} className="primary">
                <Play />
                {busy ? '확인 중' : '시험 호출'}
              </button>
            </div>
          </div>
          <div className="columns">
            <section aria-label="요청" className="paper request">
              <header>
                <h2>요청</h2>
                <Switch
                  name="요청 보기"
                  items={[
                    ['fields', '항목별'],
                    ['raw', 'JSON 원문'],
                  ]}
                  selected={request}
                  choose={changeView}
                />
              </header>
              <div className="requestBody">
                {api.multipart && (
                  <FileLine
                    file={file}
                    onFile={(f) => {
                      setFile(f)
                      changed(true)
                    }}
                  />
                )}
                {request === 'fields' ? (
                  <>
                    <div className="mapping labels">
                      <span>항목 이름</span>
                      <span>값의 출처</span>
                      <span>값 또는 시험값</span>
                    </div>
                    {model.rows.map((r) => (
                      <MappingRow key={r.id} row={r} patch={(v) => patch(r, v)} edit={() => show(r)} />
                    ))}
                    {!model.rows.length && <p className="hint">JSON 원문에서 항목을 추가하세요.</p>}
                    {model.rows.some((r) => r.source === 'user') && (
                      <p className="tip">
                        실행할 때는 사용자가 직접 입력합니다. 시험값은 채워지지 않습니다.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="spread rawHeading">
                      <strong>{subtitle}</strong>
                      <button type="button" className="link" onClick={pretty}>
                        <Braces />
                        들여쓰기
                      </button>
                    </div>
                    <JsonEditor
                      input={input}
                      value={raw}
                      onChange={(e) => {
                        edit(e.target.value)
                        runtime({ file: '', values: {} })
                        warn('')
                        changed(true)
                      }}
                    />
                    <p className="tip">
                      새 항목은 고정값으로 시작합니다. 이전 결과를 직접 바꾸면 해당 값이 고정됩니다.
                    </p>
                  </>
                )}
                {error && <p role="alert">{error}</p>}
              </div>
              <footer>
                <button className="link" onClick={wire}>
                  <List />
                  전송 구성 보기
                </button>
                {request === 'fields' ? (
                  <button
                    className="link"
                    onClick={() => {
                      changeView('raw')
                      requestAnimationFrame(() => input.current?.select())
                    }}
                  >
                    <ClipboardPaste />
                    JSON 붙여넣기
                  </button>
                ) : (
                  <div className="actions">
                    <CopyText text={raw} name="요청 JSON" />
                    <IconButton label="요청 확대" onClick={() => enlarge('request')}>
                      <Maximize2 />
                    </IconButton>
                  </div>
                )}
              </footer>
            </section>
            <section aria-label="응답" className="paper reply" ref={reply}>
              <header>
                <div className="status">
                  <h2>응답</h2>
                  <span className="success">
                    <Check size={14} />
                    {ran ? '모의' : '예시'} 200 OK
                  </span>
                </div>
                <Switch
                  name="응답 보기"
                  items={[
                    ['json', 'JSON 원문'],
                    ['summary', '요약'],
                  ]}
                  selected={format}
                  choose={changeFormat}
                />
              </header>
              {format === 'json' ? <Code text={sample.raw} /> : <Summary data={sample.result} />}
              <footer>
                <small role="status">
                  {dirty
                    ? '요청 변경됨 · 다시 시험하세요'
                    : ran
                      ? '모의 응답 · ' + ran + '회 호출'
                      : '예시 응답'}
                </small>
                <div className="actions">
                  <CopyText text={sample.raw} name="응답 JSON" />
                  <IconButton label="응답 확대" onClick={() => enlarge('response')}>
                    <Maximize2 />
                  </IconButton>
                </div>
              </footer>
            </section>
          </div>
          <div className="bottom">
            <button className="next" onClick={() => switchScreen('user')}>
              <Eye />
              사용자 화면 미리보기
              <ArrowRight />
            </button>
          </div>
        </main>
      )}
      {wide && (
        <Modal title={wide === 'request' ? subtitle : '응답 JSON 원문'} close={() => enlarge('')}>
          <div className="large">
            {wide === 'request' ? (
              <JsonEditor
                expanded
                value={raw}
                onChange={(e) => {
                  edit(e.target.value)
                  runtime({ file: '', values: {} })
                  changed(true)
                  warn('')
                }}
              />
            ) : (
              <Code text={sample.raw} />
            )}
          </div>
          <footer>
            <CopyText text={wide === 'request' ? raw : sample.raw} name="원문" />
            <button className="primary" onClick={() => enlarge('')}>
              닫기
            </button>
          </footer>
        </Modal>
      )}
      {panel === 'settings' && (
        <Settings
          api={api}
          model={model}
          close={() => show(null)}
          apply={(a) => {
            setApi(a)
            runtime({ file: '', values: {} })
            changed(true)
            show(null)
          }}
        />
      )}
      {panel === 'wire' && (
        <Details
          api={api}
          text={compose(model)}
          file={file}
          last={runData.last}
          close={() => show(null)}
        />
      )}
      {typeof panel === 'object' && panel && (
        <EditLabel
          row={panel}
          model={model}
          close={() => show(null)}
          apply={(n) => {
            patch(panel, { label: n })
            show(null)
          }}
        />
      )}
    </>
  )
}
function App() {
  const [id, set] = useState(0)
  return <Builder key={id} reset={() => set((i) => i + 1)} />
}
createRoot(document.getElementById('root')).render(<App />)
