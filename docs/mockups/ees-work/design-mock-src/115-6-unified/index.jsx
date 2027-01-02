import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  Bookmark,
  FileInput,
  ShieldCheck,
  Pencil,
  Workflow as Nodes,
  ArrowRight,
  Eye,
  AlertCircle,
  RefreshCw,
  Check,
  Undo2,
  ListPlus,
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
import Panel from '../115-5-unified/Panel'
import '../115-3-unified/screen.css'
import TaskPreview from '../115-4-unified/TaskPreview'
import '../115-5-unified/screen.css'
import { Review } from './Review'
import { blocked, catalog, changes, hasTrial, fillExample, revision, importEdits } from './catalog'
import './screen.css'
import {
  configure,
  useOf,
  selection,
  forCall,
  checkWorkflow,
  keepSettings,
} from '../115-4-unified/workflow.js'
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
function Overview({ selected, show }) {
  const names = (list) => list.map((r) => r.label || '이름 미입력').join(' · ') || '없음'
  return (
    <button className="u5-overview" data-work-preview onClick={show} aria-label="업무 절차 미리보기">
      <span className="u5-ov-title">
        <Nodes size={17} />
        업무 절차
      </span>
      <span className="u5-ov-list">
        <strong>입력 {selected.inputs.length}</strong>
        <span>{names(selected.inputs)}</span>
      </span>
      <ArrowRight size={16} />
      <span className="u5-ov-list">
        <strong>산출물 {selected.outputs.length}</strong>
        <span>{names(selected.outputs)}</span>
      </span>
      <span className="u5-ov-action">
        <Eye size={16} />
        미리보기
      </span>
    </button>
  )
}
function App() {
  const [saved, remember] = useState(() => catalog(initial()))
  const [base, select] = useState(saved[0])
  const [d, set] = useState(saved[0]),
    [dialog, open] = useState(null),
    [notice, say] = useState(''),
    [error, fail] = useState(''),
    [tested, passed] = useState(false),
    [seq, bump] = useState(0)
  const [focus, go] = useState(null),
    [stored, flag] = useState(false)

  const [epoch, restart] = useState(0)
  const [attempted, showProblems] = useState(false)
  const latest = saved.find((t) => t.id === base?.id)
  const stale = base && latest?.version !== base.version
  const diff = changes(base || blank(), d)
  const dirty = diff.length > 0
  const pending = dirty || (!stored && (hasTrial(d) || tested))
  const oldFile = base && visible(base).some(isFile)
  const newFile = visible(d).some(isFile)
  const copy =
    base &&
    ((oldFile && !newFile) ||
      (!oldFile && newFile && (base.method !== 'POST' || base.url.split('?')[0] !== d.url.split('?')[0])))
  const needsTest = !base || diff.some((x) => x.trial)
  const canSave = !base?.managed && !stale && !!d.name.trim() && dirty && (tested || !needsTest)
  const sample =
    base &&
    visible(d).some(
      (r) =>
        useOf(r) === 'input' &&
        (isFile(r) ? !r.files?.length && ['XLSX', '파일', undefined].includes(r.ext) : !r.value),
    )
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
    if (base?.managed && changes(base, next).length) {
      notify('기본 제공 도구의 요청과 응답은 고정되어 있습니다.')
      return
    }
    set(next)
    flag(false)
    passed(false)
    fail('')
    say('')
  }
  function leave(action, options = {}) {
    if (!pending) return action()
    open({ leave: action, ...options })
  }
  function pick(tool) {
    if (tool === base) return
    leave(() => replace(tool, tool))
  }
  function replace(tool, owner = null) {
    select(owner)
    showProblems(false)
    const next = { ...blank(), ...tool }
    original.current = next
    close()
    set(next)
    flag(false)
    passed(false)
    fail('')
    say('')
    bump((x) => x + 1)
    go(null)
    if (editor.current) editor.current.scrollTop = 0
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
    if (Object.keys(patch).every((k) => k === 'label' || k === 'include')) presentation(next)
    else change(next)
  }
  function presentation(next) {
    if (base?.managed) {
      notify('기본 제공 도구의 표시 설정은 고정되어 있습니다.')
      return
    }
    set(next)
    flag(false)
    fail('')
    say('')
  }
  function navigateRule(r) {
    const out = d.outputs.includes(r)
    go({
      out,
      index: (out ? d.outputs : visible(d)).indexOf(r),
      target: !out && useOf(r) === 'fixed' ? 'constant' : 'label',
    })
  }
  function showPanel(out = false, index, details = false) {
    go({ out, index, target: details ? 'details' : 'trial' })
  }
  function run() {
    const fixedError = visible(d).find((r) => problems.has(r) && useOf(r) === 'fixed')
    if (fixedError) {
      navigateRule(fixedError)
      return
    }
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
      showProblems(true)
      const [r] = problems.keys()
      navigateRule(r)
      notify('업무 절차에 표시할 이름과 고정값을 확인하세요.')
      return
    }
    if (!canSave) return
    if (base && !copy) open({ save: true })
    else commit()
  }
  function commit() {
    if (!canSave) return
    const tool = revision(d, copy ? null : base)
    remember([tool, ...saved.filter((t) => t.id !== tool.id)])
    const next = { ...d, id: tool.id }
    set(next)
    select(tool)
    if (!d.spec) original.current = tool
    flag(true)
    close()
    notify(
      base && !copy
        ? tool.version + '판으로 저장했습니다. 기존 연결은 유지됩니다.'
        : '새 도구를 목록에 저장했습니다.',
    )
  }
  function remove() {
    if (!base || stale || blocked(base)) return
    remember(saved.filter((t) => t.id !== base.id))
    replace(blank())
    notify('‘' + base.name + '’ 도구를 목록에서 삭제했습니다.')
  }
  function conflict() {
    if (!base || stale) return
    const next = { ...base, name: base.name + ' (공용)', version: base.version + 1 }
    remember(saved.map((t) => (t.id === next.id ? next : t)))
    close()
  }
  function reset() {
    open({
      title: '목업을 처음 상태로 되돌릴까요?',
      message: '직접 추가하거나 수정한 도구와 시험 내용은 사라지고 삭제한 예시 도구도 복원됩니다.',
      action: '초기화',
      leave: () => {
        const list = catalog(initial())
        remember(list)
        replace(list[0], list[0])
        restart(epoch + 1)
      },
    })
  }
  function applySpec(op, text) {
    const next = read(op, text)
    if (!base) {
      leave(
        () => {
          replace(next)
          notify('요청·응답 항목을 불러왔습니다.')
        },
        { title: '작성 중인 요청을 바꿀까요?', action: '불러오기' },
      )
      return
    }
    const same = base.url === next.url && base.method === next.method
    open({
      title: same ? '기존 도구에 명세를 다시 불러올까요?' : '다른 API를 새 도구로 열까요?',
      action: same ? '명세 불러오기' : '새 도구로 열기',
      message: same
        ? '원래 키와 타입, 배열 여부가 같은 항목은 표시 이름과 사용 방식을 유지합니다. 나머지 항목은 명세에 맞춰 바뀌고 시험값은 비워집니다. 저장 전까지 기존 판은 유지됩니다.'
        : '저장된 요청 방식이나 주소가 다릅니다. 현재 도구는 유지하고 새 도구 등록 화면에서 엽니다.' +
          (pending ? ' 저장하지 않은 변경 사항과 시험 내용은 사라집니다.' : ''),
      leave: () => replace(same ? importEdits(next, d) : next, same ? base : null),
    })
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
        key={epoch}
        saved={saved}
        onNew={() => leave(() => replace(blank()))}
        onPick={pick}
        active={base}
        {...{ notify, open, stale }}
      >
        <div className="u3 u5" data-managed={!!base?.managed} ref={editor}>
          <div className="u3-page">
            <div className="u3-controls">
              <div className="u3-top">
                <label className="u3-title" title="API 이름 수정">
                  <span aria-hidden="true">{d.name || 'API 이름 입력'}</span>
                  <input
                    size="1"
                    disabled={base?.managed}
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
                {!base?.managed && (
                  <button
                    aria-label="OpenAPI 불러오기"
                    title="OpenAPI 불러오기"
                    className="u3-open"
                    onClick={() => open({ spec: true })}
                  >
                    <FileInput size={16} />
                    <span>OpenAPI 불러오기</span>
                  </button>
                )}
                <i />
                {base && dirty && !stale && (
                  <button
                    className="m6-undo"
                    aria-label="수정 취소"
                    title="수정 취소"
                    data-undo
                    onClick={() =>
                      leave(() => replace(base, base), {
                        title: '수정한 내용을 취소할까요?',
                        message: base.version + '판의 설정으로 돌아가고 시험값과 시험 결과도 지웁니다.',
                        action: '되돌리기',
                      })
                    }
                  >
                    <Undo2 size={15} />
                    <span>수정 취소</span>
                  </button>
                )}
                {sample && (
                  <button
                    className="m6-fill"
                    data-fill
                    title="비어 있는 시험값과 시험 파일을 예시로 채우기"
                    aria-label="예시값 채우기"
                    onClick={() => {
                      change(fillExample(d))
                      notify('빈 시험 항목만 예시로 채웠습니다.')
                    }}
                  >
                    <ListPlus size={16} />
                    <span>예시값 채우기</span>
                  </button>
                )}
                <div className="u3-actions">
                  <button data-run className={tested || canSave ? '' : 'primary'} onClick={run}>
                    {tested ? <RefreshCw size={16} /> : <Play size={16} />}{' '}
                    {tested ? '다시 시험' : '시험 호출'}
                  </button>
                  <button
                    data-save
                    className={canSave || stored ? 'primary' : ''}
                    onClick={save}
                    title={
                      base?.managed
                        ? '기본 제공 도구입니다.'
                        : stale
                          ? '최신판을 열어 주세요.'
                          : !dirty && base
                            ? '저장할 설정 변경이 없습니다. 시험값과 파일은 저장되지 않습니다.'
                            : !d.name.trim()
                              ? 'API 이름을 입력하세요.'
                              : !tested && needsTest
                                ? '시험 호출 후 저장할 수 있습니다.'
                                : '현재 브라우저에서 임시 저장'
                    }
                    disabled={!canSave}
                  >
                    {stored ? <Check size={16} /> : <Bookmark size={16} />}
                    {stored
                      ? '저장됨'
                      : copy
                        ? '새 도구로 저장'
                        : base
                          ? '수정 내용 저장'
                          : '도구로 저장'}
                  </button>
                </div>
              </div>
              <div className="u3-bar">
                <div className="u3-location">
                  <select
                    disabled={base?.managed}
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
                    disabled={base?.managed}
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
            </div>
            {stale && (
              <div className="m6-banner" role="alert">
                <AlertCircle size={16} />
                <span>
                  다른 관리자가 {latest.version}판을 저장했습니다. 현재 입력은 유지되며 저장과 삭제는 잠시
                  중단됩니다.
                </span>
                <button data-reload onClick={() => pick(latest)}>
                  최신판 열기
                </button>
              </div>
            )}
            {base?.managed && (
              <div className="m6-banner">
                기본 제공 도구입니다. 시험 호출과 미리보기만 할 수 있습니다.
              </div>
            )}
            {base?.legacy && !stale && !needsTest && problems.size > 0 && (
              <div className="m6-banner m6-missing">
                <AlertCircle size={16} />
                기존 입력과 산출물을 유지했습니다. 업무 절차에 표시할 항목에만 이름을 입력하세요.
              </div>
            )}
            {!stale && copy && (
              <div className="m6-banner">
                <AlertCircle size={16} />
                {oldFile ? '파일 전송을 없애면' : '다른 경로에 파일을 추가하면'} 기존 도구를 유지하고 새
                도구로 저장합니다.
              </div>
            )}
            {!stale && !copy && base && dirty && needsTest && !tested && !error && (
              <div className="m6-banner" data-trial role="status">
                <AlertCircle size={16} />
                요청이나 응답 설정이 바뀌었습니다. 시험 호출 후 새 판을 저장하세요.
              </div>
            )}
            {error && (
              <div className="u3-error" role="alert">
                <AlertCircle size={16} />
                {error}
              </div>
            )}
            <div className="u3-columns" key={seq}>
              {[false, true].map((out) => (
                <Panel
                  key={String(out)}
                  {...{ d, out, change, presentation, update, tested, open, restore, focus }}
                  problems={base?.legacy && !attempted && !needsTest ? new Map() : problems}
                />
              ))}
            </div>
            <Overview selected={selected} show={() => open({ task: true })} />
          </div>
        </div>
      </Shell>
      <Review {...{ dialog, close, base, diff, pending, commit, remove, reset, conflict, stale }} />
      {dialog?.task && (
        <Modal
          title="업무 절차 미리보기"
          close={close}
          wide
          foot={
            <button className="btn primary" onClick={close}>
              닫기
            </button>
          }
        >
          <div className="u5-card">
            <TaskPreview name={d.name} {...selected} />
          </div>
          <p className="muted u5-note">
            작업에는 선택한 입력과 산출물의 표시 이름만 보입니다. 고정값은 자동으로 전송됩니다.
          </p>
        </Modal>
      )}
      {dialog?.settings && <Settings {...{ d, close }} />}
      {dialog?.inspect && <Inspect {...{ d: call, close, response: dialog.response }} />}
      {dialog?.spec && <SpecDialog initialText={d.spec || ''} close={close} apply={applySpec} />}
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
      {notice && !dialog && (
        <div className="toast115" role="status">
          {notice}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
