import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  Bookmark,
  FileInput,
  ShieldCheck,
  Pencil,
  Workflow as Nodes,
  Code2,
  AlertCircle,
  RefreshCw,
  Check,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-kr'
import '@app/app/theme.css'
import '../115-2-unified/screen.css'
import { FileSelect, Preview, Modal } from '../115-unified/dialogs'
import { book } from '../115-unified/model'
import { Format } from '../115-2-unified/Format'
import { blank, convert, fromSpec, invalid, isFile, visible, mime } from '../115-2-unified/model'
import { parseSpec } from '../115-2-unified/spec'
import { longLabels, longSample, longValues } from '../115-3-unified/longSample'
import SpecDialog from '../115-3-unified/SpecDialog'
import Shell from './Shell'
import { Inspect } from '../115-3-unified/Inspect'
import Panel from './Panel'
import '../115-3-unified/screen.css'
import Workflow from './Workflow'
import {
  configure,
  useOf,
  selection,
  forCall,
  checkWorkflow,
  storeTool,
  keepSettings,
} from './workflow.js'
function read(op, text) {
  const tool = configure(fromSpec(op, text), text)
  if (text.trim() !== longSample) return tool
  return {
    ...tool,
    rows: tool.rows.map((r) => ({
      ...r,
      label: longLabels[r.key] || r.label,
      value: ['equipmentId', 'inspectionDate'].includes(r.key) ? longValues[r.key] : '',
      usage: r.key === 'plantCode' ? 'fixed' : r.usage,
      constant: r.key === 'plantCode' ? 'P01' : '',
      files: isFile(r) ? [book] : [],
    })),
    outputs: tool.outputs.map((r) => ({
      ...r,
      label: longLabels[r.key] || r.label,
      include: ['result', 'issueCount'].includes(r.key),
    })),
  }
}
const initial = () => read(parseSpec(longSample)[0], longSample)
function Settings({ d, close }) {
  return (
    <Modal
      title="인증 및 헤더"
      close={close}
      foot={
        <button className="btn primary" onClick={close}>
          확인
        </button>
      }
    >
      <div className="runDemo">
        <p className="muted">예시 연결을 사용합니다. 인증 정보는 입력할 필요가 없습니다.</p>
        <section>
          <h4>인증</h4>
          <div>인증 없음</div>
        </section>
        <section>
          <h4>요청 헤더</h4>
          <div>
            Accept <code>application/json</code>
          </div>
          {d.method === 'POST' && (
            <div>
              Content-Type <code>{mime(d)}</code>
            </div>
          )}
        </section>
      </div>
    </Modal>
  )
}
function App() {
  const [d, set] = useState(initial),
    [dialog, open] = useState(null),
    [notice, say] = useState(''),
    [saved, remember] = useState([]),
    [error, fail] = useState(''),
    [tested, passed] = useState(false),
    [seq, bump] = useState(0)
  const [focus, go] = useState(null),
    [side, view] = useState('rows'),
    [stored, flag] = useState(false)
  const [work, showWork] = useState(true),
    [jump, jumpTo] = useState(null)
  const selected = selection(d),
    call = forCall(d),
    problems = checkWorkflow(d)
  const editor = useRef(),
    timeout = useRef(),
    original = useRef(d)
  const notify = (msg) => {
    clearTimeout(timeout.current)
    say(msg)
    timeout.current = setTimeout(() => say(''), 3200)
  }
  const close = () => open(null)
  const change = (next) => {
    set(next)
    flag(false)
    passed(false)
    fail('')
    say('')
  }
  function replace(tool) {
    const next = { ...blank(), ...tool }
    original.current = next
    close()
    change(next)
    bump((x) => x + 1)
    view('rows')
    jumpTo(null)
    showWork(!!tool.id)
    go(null)
    editor.current.scrollTop = 0
  }
  function update(r, patch, output = false) {
    const field = output ? 'outputs' : 'rows'
    const next = { ...d, [field]: d[field].map((item) => (item === r ? { ...item, ...patch } : item)) }
    if (!output && ((patch.required && r.usage === 'omit') || (patch.array && r.usage === 'fixed')))
      next.rows = next.rows.map((item, i) =>
        d.rows[i] === r ? { ...item, usage: 'input', constant: '' } : item,
      )
    if (!output && d.mode === 'binary' && patch.key !== undefined) next.fileKey = patch.key
    if (!output && r.beforeBinary && (patch.type || patch.files))
      next.rows = next.rows.map((item) =>
        item.beforeBinary ? { ...item, beforeBinary: { ...item.beforeBinary, files: item.files } } : item,
      )
    if (Object.keys(patch).length === 1 && Object.hasOwn(patch, 'label')) modify(next, false)
    else change(next)
  }
  function modify(next, retest) {
    if (retest) return change(next)
    set(next)
    flag(false)
    fail('')
    say('')
  }
  function navigateRule(r) {
    showWork(true)
    jumpTo({ out: d.outputs.includes(r), key: r.key })
  }
  function showPanel(out = false, index, details = false) {
    view(out ? 'outputs' : 'rows')
    go({ out, index, details })
  }
  function run() {
    const fixedError = visible(d).find((r) => problems.has(r) && useOf(r) === 'fixed')
    if (fixedError) {
      navigateRule(fixedError)
      return
    }
    showWork(false)
    const reason = invalid(call)
    fail(reason)
    passed(!reason)
    if (!reason) {
      showPanel(true)
      return
    }
    if (reason.includes('주소') || reason.includes('경로')) {
      requestAnimationFrame(() => editor.current?.querySelector('[data-url]')?.focus())
      return
    }
    for (const out of [false, true]) {
      const rows = out ? d.outputs : visible(d)
      const bad = rows.findIndex(
        (r, i) =>
          !r.key.trim() ||
          /[\x00-\x20"\\]/.test(r.key) ||
          rows.slice(0, i).some((v) => v.key === r.key) ||
          (out && r.raw && (rows.length > 1 || r.array)),
      )
      if (bad >= 0) {
        showPanel(out, bad, true)
        return
      }
    }
    const index = visible(d).findIndex(
      (r) => reason.startsWith((r.label || r.key) + ' ') || reason.startsWith((r.label || r.key) + '의 '),
    )
    showPanel(false, index < 0 ? undefined : index)
  }
  function save() {
    if (problems.size) {
      const [r] = problems.keys()
      navigateRule(r)
      notify('업무 절차에 표시할 이름과 고정값을 확인하세요.')
      return
    }
    const tool = storeTool(d, d.id || 'saved-' + Date.now())
    remember([tool, ...saved.filter((t) => t.id !== tool.id)])
    set({ ...d, id: tool.id })
    flag(true)
    notify('도구 목록에 저장했습니다. 새로고침하면 초기화됩니다.')
  }
  function restore() {
    const source = original.current
    const rows = source.rows.map((r) => {
      const old = d.rows.find((v) => v.key === r.key && v.type === r.type)
      return old ? { ...r, files: old.files?.slice(0, r.array ? 3 : 1), value: old.value } : r
    })
    change(keepSettings({ ...source, rows, name: d.name, outputs: d.outputs, id: d.id }, d))
    notify('요청을 불러온 명세로 복원했습니다.')
  }
  const onMethod = (e) => {
    const method = e.target.value
    const next = convert({ ...d, method }, method === 'GET' ? 'query' : d.postMode || 'json')
    if (method === 'GET') {
      next.postMode = d.mode
    }
    change(next)
    if (method === 'GET' && d.rows.some(isFile))
      notify('GET에서는 파일이 제외됩니다. POST로 바꾸면 다시 보입니다.')
  }
  return (
    <>
      <Shell
        saved={saved}
        onNew={() => replace(blank())}
        onPick={replace}
        active={d.id || null}
        onReset={() => {
          replace(initial())
          showWork(true)
          remember([])
          notify('점검표 종합 분석 예시로 초기화했습니다.')
        }}
        notify={notify}
      >
        <div className="u3 w4" data-work={work} ref={editor} data-view={side}>
          <div className="u3-page">
            <div className="u3-controls">
              <div className="u3-top">
                <label className="u3-title" title="API 이름 수정">
                  <span aria-hidden="true">{d.name || 'API 이름 입력'}</span>
                  <input
                    size="1"
                    aria-label="API 이름"
                    value={d.name}
                    placeholder="API 이름 입력"
                    onChange={(e) => {
                      set({ ...d, name: e.target.value })
                      flag(false)
                    }}
                  />
                  <Pencil size={16} />
                </label>
                <button className="u3-open" onClick={() => open({ spec: true })}>
                  <FileInput size={16} />
                  OpenAPI 불러오기
                </button>
                <i />
                <div className="u3-actions">
                  <button data-run className={tested ? '' : 'primary'} onClick={run}>
                    {tested ? <RefreshCw size={16} /> : <Play size={16} />}{' '}
                    {tested ? '다시 시험' : '시험 호출'}
                  </button>
                  <button
                    data-save
                    className={tested ? 'primary' : ''}
                    onClick={save}
                    title={
                      !tested
                        ? '시험 호출 후 저장할 수 있습니다.'
                        : !d.name.trim()
                          ? 'API 이름을 입력하세요.'
                          : '현재 브라우저에서 임시 저장'
                    }
                    disabled={!tested || !d.name.trim() || stored}
                  >
                    {stored ? <Check size={16} /> : <Bookmark size={16} />}
                    {stored ? '저장됨' : '도구로 저장'}
                  </button>
                </div>
              </div>
              <div className="w4-nav">
                <button
                  data-api-tab
                  aria-pressed={!work}
                  onClick={() => {
                    showWork(false)
                    jumpTo(null)
                  }}
                >
                  <Code2 size={17} />
                  API 설정 · 시험
                </button>
                <button
                  data-work-tab
                  aria-pressed={work}
                  onClick={() => {
                    showWork(true)
                    jumpTo(null)
                  }}
                >
                  <Nodes size={16} />
                  업무 절차 설정{problems.size > 0 && <span className="w4-pending">{problems.size}</span>}
                </button>
                <span>
                  입력 <b>{selected.inputs.length}</b> · 산출물 <b>{selected.outputs.length}</b>
                </span>
              </div>
              {!work && (
                <div className="u3-bar">
                  <div className="u3-location">
                    <select
                      aria-label="요청 방식"
                      value={d.method}
                      data-method={d.method}
                      onChange={onMethod}
                    >
                      <option>GET</option>
                      <option>POST</option>
                    </select>
                    <input
                      data-url
                      aria-label="HTTP 전체 주소"
                      value={d.url}
                      placeholder="https://api.example.com"
                      onChange={(e) => change({ ...d, url: e.target.value.trim() })}
                    />
                  </div>
                  <button
                    className="u3-settings"
                    onClick={() => open({ settings: true })}
                    aria-label="인증 및 헤더"
                  >
                    <ShieldCheck size={17} />
                    <span>인증 · 헤더</span>
                  </button>
                </div>
              )}
            </div>
            {work ? (
              <Workflow key={seq} {...{ d, modify, jump }} />
            ) : (
              <>
                {error && (
                  <div role="alert" className="u3-error">
                    <AlertCircle size={16} />
                    {error}
                  </div>
                )}
                <div className="u3-pickside">
                  {['rows', 'outputs'].map((s, i) => (
                    <button key={s} onClick={() => view(s)} aria-pressed={side === s}>
                      {i ? '응답' : '요청'} {i ? d.outputs.length : visible(d).length}
                    </button>
                  ))}
                </div>
                <div className="u3-columns" key={seq}>
                  <Panel
                    {...{
                      d,
                      change,
                      update,
                      tested,
                      open: (options) =>
                        options.editRule ? navigateRule(options.editRule) : open(options),
                      restore,
                      focus,
                    }}
                  />
                  <Panel
                    out
                    {...{
                      d,
                      change,
                      update,
                      tested,
                      open: (options) =>
                        options.editRule ? navigateRule(options.editRule) : open(options),
                      restore,
                      focus,
                    }}
                  />
                </div>
              </>
            )}
            <div className="u3-hint">
              <span>
                {work && !stored
                  ? '표시 이름만 작업 카드에 보입니다. 실제 요청과 응답에는 원래 키를 사용합니다.'
                  : tested
                    ? stored
                      ? '이 화면에서만 저장됩니다. 새로고침하면 초기화됩니다.'
                      : d.name.trim()
                        ? '예시 응답을 확인한 뒤 도구를 저장하세요.'
                        : '저장하려면 API 이름을 입력하세요.'
                    : d.spec
                      ? '항목을 펼쳐 이름, 타입, 필수 여부와 배열을 수정할 수 있습니다.'
                      : 'OpenAPI를 불러오거나 항목을 직접 추가하세요.'}
              </span>
              <span>시험값과 파일은 저장되지 않습니다. 고정값은 저장됩니다.</span>
            </div>
          </div>
        </div>
      </Shell>
      {dialog?.settings && <Settings {...{ d, close }} />}
      {dialog?.inspect && <Inspect {...{ d: call, close, response: dialog.response }} />}
      {dialog?.spec && (
        <SpecDialog
          initialText={d.spec || ''}
          close={close}
          apply={(op, text) => {
            replace(read(op, text))
            notify('OpenAPI에서 요청·응답 항목을 불러왔습니다.')
          }}
        />
      )}
      {dialog?.format && (
        <Format
          d={d}
          close={close}
          apply={(next) => {
            close()
            change(keepSettings(next, d))
            if (next.allowed.length > 1 && next.allowed.includes(next.mode)) original.current = next
          }}
        />
      )}

      {dialog?.select && (
        <FileSelect
          row={dialog.select}
          close={close}
          apply={(files) => {
            update(dialog.select, { files })
            close()
          }}
        />
      )}
      {dialog?.preview && <Preview file={dialog.preview} close={close} />}
      {notice && (
        <div className="toast115" role="status">
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
