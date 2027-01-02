import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Play, Bookmark, Eye, FileInput } from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-kr'
import '@app/app/theme.css'
import '@app/features/tools/direct108.css'
import '@app/features/tools/composer109.css'
import '@app/features/tools/registry114.css'
import '@app/features/tools/toolWorkspace.css'
import { FileSelect, Preview } from '../115-unified/dialogs'
import {
  activeFiles,
  blank,
  convert,
  fromSpec,
  initial,
  invalid,
  isFile,
  savedTool,
  visible,
} from './model'
import { Format, Execution } from './Format'
import Shell from './Shell'
import Trial from './Trial'
import Registry from './Registry'
import SpecDialog from './SpecDialog'
import './screen.css'

function App() {
  const [d, set] = useState(initial),
    [dialog, open] = useState(null),
    [notice, say] = useState(''),
    [saved, remember] = useState([]),
    [error, fail] = useState(''),
    [tested, passed] = useState(false),
    [seq, bump] = useState(0)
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
    editor.current.scrollTop = 0
  }
  function update(r, patch, output = false) {
    const field = output ? 'outputs' : 'rows'
    const next = { ...d, [field]: d[field].map((item) => (item === r ? { ...item, ...patch } : item)) }
    if (!output && d.mode === 'binary' && patch.key !== undefined) next.fileKey = patch.key
    if (!output && r.beforeBinary && (patch.type || patch.files))
      next.rows = next.rows.map((item) =>
        item.beforeBinary ? { ...item, beforeBinary: { ...item.beforeBinary, files: item.files } } : item,
      )
    change(next)
  }
  function toTrial() {
    close()
    requestAnimationFrame(() =>
      editor.current.querySelector('[data-trial-title]').scrollIntoView({ block: 'start' }),
    )
  }
  function onConfig() {
    editor.current.scrollTop = 0
    editor.current
      .querySelector('[data-format],.registry114 header .add115')
      ?.focus({ preventScroll: true })
  }
  const openFormat = () => open({ format: true })
  function run() {
    const reason = invalid(d)
    fail(reason)
    passed(!reason)
    toTrial()
    if (reason) notify(reason)
    else notify('시험 완료 · 예시 응답을 확인하세요.')
  }
  function save() {
    const tool = savedTool(d, d.id || 'saved-' + Date.now())
    remember([tool, ...saved.filter((t) => t.id !== tool.id)])
    set({ ...d, id: tool.id })
    notify('도구 목록에 저장했습니다. 새로고침하면 초기화됩니다.')
  }
  function restore() {
    const source = original.current
    const rows = source.rows.map((r) => {
      const old = d.rows.find((v) => v.key === r.key && v.type === r.type)
      return old ? { ...r, files: old.files?.slice(0, r.array ? 3 : 1), value: old.value } : r
    })
    change({ ...source, rows, name: d.name, outputs: d.outputs, id: d.id })
    notify('요청을 불러온 명세로 복원했습니다.')
  }
  const call = activeFiles(d).length ? '파일 시험 전송' : '시험 호출'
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
          remember([])
          notify('점검표 분석 예시로 초기화했습니다.')
        }}
        notify={notify}
      >
        <div className="toolWorkspace">
          <div className="toolWorkspaceEditor wb76">
            <div className="app76">
              <section ref={editor} className="direct108 direct109" aria-label="주소로 호출">
                <div className="wrap108">
                  <div className="titleLine108">
                    <h1 className="title106">HTTP 도구 등록</h1>
                    <button
                      type="button"
                      className="neutral108 openSpec109"
                      onClick={() => open({ spec: true })}
                    >
                      <FileInput size={16} />
                      OpenAPI 불러오기
                    </button>
                    <button type="button" className="light108" onClick={() => open({ demo: true })}>
                      <Eye size={16} />
                      실행 화면 미리보기
                    </button>
                  </div>
                  <form className="composer109" onSubmit={(e) => e.preventDefault()} autoComplete="off">
                    <fieldset>
                      <div className="bar108">
                        <label className="registryName114">
                          API 이름
                          <input
                            type="text"
                            placeholder="API 이름 입력"
                            value={d.name}
                            onChange={(e) => set({ ...d, name: e.target.value })}
                          />
                        </label>
                        <div className="entry108">
                          <span className="addressHead114">요청 방식</span>
                          <span className="addressHead114">API 경로</span>
                          <select
                            className="method108"
                            aria-label="요청 방식"
                            value={d.method}
                            onChange={onMethod}
                          >
                            <option>GET</option>
                            <option>POST</option>
                          </select>
                          <textarea
                            className="address108"
                            rows={1}
                            aria-label="HTTP 전체 주소"
                            placeholder="https://api.example.com"
                            value={d.url}
                            onChange={(e) => change({ ...d, url: e.target.value.trim() })}
                          />
                        </div>
                        <button className="call108 primary108" type="button" data-run onClick={run}>
                          <Play size={16} />
                          {call}
                        </button>
                      </div>
                    </fieldset>
                    <div className="composeGrid109" key={seq}>
                      <Registry {...{ d, update, change, openFormat, restore, toTrial }} />
                      <Trial
                        {...{ d, update, run, tested, error, notify, onConfig }}
                        rows={visible(d)}
                        openFile={(r) => open({ select: r })}
                        preview={(file) => open({ preview: file })}
                      />
                    </div>
                  </form>
                </div>
              </section>
              <footer className="finish108 saveBar114">
                <span>
                  {tested
                    ? d.name.trim()
                      ? '시험 완료 · 이 화면에서만 저장됩니다.'
                      : '저장하려면 API 이름을 입력하세요.'
                    : error || '시험 호출 후 저장할 수 있습니다. 외부로 전송되지 않습니다.'}
                </span>
                <button
                  className="btn primary"
                  type="button"
                  onClick={save}
                  disabled={!tested || !d.name.trim()}
                >
                  <Bookmark size={16} />
                  도구로 저장
                </button>
              </footer>
            </div>
          </div>
        </div>
      </Shell>
      {dialog?.spec && (
        <SpecDialog
          initialText={d.spec || ''}
          close={close}
          apply={(op, text) => {
            replace(fromSpec(op, text))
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
            change(next)
            if (next.allowed.length > 1 && next.allowed.includes(next.mode)) original.current = next
          }}
        />
      )}
      {dialog?.demo && <Execution {...{ d, close, toTrial }} />}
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
