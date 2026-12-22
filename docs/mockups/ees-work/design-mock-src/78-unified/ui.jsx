import { useEffect, useId, useRef, useState, useLayoutEffect } from 'react'
import { Btn, IconBtn, Select, Toggle, Editable, SearchBox, cls, num } from '@app/workbench/Controls.jsx'
import logo from '@app/logo.svg'
import {
  X,
  GitBranch,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Check,
  ChevronRight,
  TriangleAlert,
  Info,
  Download,
  UploadCloud,
  FileUp,
  CircleHelp,
  CheckCircle2,
  ShieldCheck,
  RotateCcw,
  LoaderCircle,
  Eye,
} from 'lucide-react'
import { letter, ext, sizeLabel, workbook, download, openTable, openOriginals } from './files.mjs'
import { examples, book, logSamples, sampleSheets } from './model.mjs'
export { Btn, IconBtn, Select, Toggle, Editable, SearchBox, cls, num, logo }
export const icons = { status: GitBranch, sheet: FileSpreadsheet, raw: FileText, proof: Paperclip }
export function useNarrow(width) {
  const query = '(max-width: ' + width + 'px)'
  const [v, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const fn = () => set(media.matches)
    fn()
    media.addEventListener('change', fn)
    return () => media.removeEventListener('change', fn)
  }, [query])
  return v
}
export function Cap({ icon: I, children, action, className }) {
  return (
    <div className={cls('cap77', className)}>
      {I && <I size={16} />}
      <h3>{children}</h3>
      <div className="fill" />
      {action}
    </div>
  )
}
export function TextBtn({ icon: I, children, onClick, className, ...props }) {
  return (
    <button type="button" className={cls('act77', className)} onClick={onClick} {...props}>
      {I && <I size={15} />}
      {children}
    </button>
  )
}
export function Tag({ tone = 'blue', icon: I, children }) {
  return (
    <span className={cls('tag77', 'tone-' + tone)}>
      {I && <I size={13} />}
      {children}
    </span>
  )
}
export function Icon({ icon: I, tone = 'blue', size = 19, small = false }) {
  return (
    <span className={cls('symbol77', 'tone-' + tone, small && 'sm77')}>
      <I size={size} />
    </span>
  )
}
export function Tip({ children, tone = 'soft', action, icon: I }) {
  const Sym = I || (tone === 'warn' ? TriangleAlert : tone === 'green' ? CheckCircle2 : Info)
  return (
    <div className={cls('tip77', 'tone-' + tone)}>
      <Sym size={16} />
      <div>{children}</div>
      {action}
    </div>
  )
}
export function Entry({ label, value, onChange, hint, placeholder = '', maxLength = 72, ...props }) {
  const id = useId()
  return (
    <div className="entry77">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        {...props}
      />
      {hint && <small>{hint}</small>}
    </div>
  )
}
export function Choice({ onClick, active, children, sub, icon: I, tone, meta }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cls('choice77', active && 'isOn')}
    >
      {I ? <Icon icon={I} tone={tone} /> : <i className="radio77" />}
      <span className="stretch77">
        <b>{children}</b>
        {sub && <small>{sub}</small>}
      </span>
      {meta || (I && active && <Check size={18} />)}
    </button>
  )
}
export function Tabs({ choices, value, set, label }) {
  return (
    <div role="group" aria-label={label} className="tabs77">
      {choices.map(([id, text, I]) => (
        <button key={id} aria-pressed={value === id} type="button" onClick={() => set(id)}>
          {I && <I size={16} />}
          {text}
        </button>
      ))}
    </div>
  )
}
export function Modal({
  title,
  subtitle,
  icon: I,
  children,
  close,
  foot,
  size = 'md',
  code,
  bodyClass,
  quiet = false,
}) {
  const ref = useRef(null),
    id = useId()
  useLayoutEffect(() => {
    const previous = document.activeElement
    const el = ref.current
    el.showModal()
    const first = el.querySelector('[data-initial]') || el.querySelector('h2')
    first?.focus({ preventScroll: true })
    return () => {
      el.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={cls('win77', 'win-' + size)}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      aria-labelledby={id}
      onClick={(e) => {
        if (!quiet && e.target === ref.current) {
          const r = e.target.getBoundingClientRect()
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
        }
      }}
    >
      <div className="winHead77">
        {I && <Icon icon={I} />}
        <div className="stretch77">
          <div className="row77">
            <h2 id={id} tabIndex={-1}>
              {title}
            </h2>
            {code && <span className="screenTag77">{code}</span>}
          </div>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <IconBtn icon={X} label="창 닫기" onClick={close} />
      </div>
      <div className={cls('winBody77', bodyClass)}>{children}</div>
      {foot && <div className="winFoot77">{foot}</div>}
    </dialog>
  )
}
export function FileList({ files, onRemove, detail = false, compact = false }) {
  const [focus, setFocus] = useState(null)
  const selected = files.find((v) => v === focus)
  return (
    <div className={cls('files77', compact && 'compact77')}>
      {files.map((f, i) => {
        const sheet = ['csv', 'xlsx'].includes(ext(f.name)),
          I = sheet ? FileSpreadsheet : FileText
        return (
          <div key={f.name + i} className="file77">
            <div className="row77">
              <Icon icon={I} tone={sheet ? 'sheet' : 'blue'} small={compact} size={compact ? 17 : 20} />
              <div className="stretch77">
                <b className="ellipsis77" title={f.name}>
                  {f.name}
                </b>
                <small>
                  {ext(f.name).toUpperCase()} · {sizeLabel(f.size)}
                  {f.sample ? ' · 연습 자료' : ''}
                </small>
              </div>
              {detail && (f.excerpt || f.preview || f.sample) && (
                <IconBtn small label={f.name + ' 미리보기'} icon={Eye} onClick={() => setFocus(f)} />
              )}
              {f.sample && (
                <IconBtn
                  small
                  label={f.name + ' 내려받기'}
                  icon={Download}
                  onClick={() =>
                    download(f.name, ext(f.name) === 'xlsx' ? workbook(sampleSheets) : f.excerpt)
                  }
                />
              )}
              {onRemove && <IconBtn small label={f.name + ' 빼기'} icon={X} onClick={() => onRemove(i)} />}
            </div>
          </div>
        )
      })}
      {detail && selected && <FilePreview file={selected} close={() => setFocus(null)} />}
    </div>
  )
}
export function Drop({
  kind = 'sheet',
  receive,
  types,
  max = 3,
  mini = false,
  existing = [],
  label,
  disabled = false,
}) {
  const [drag, setDrag] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    ref = useRef()
  const reading = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const sheet = kind === 'sheet'
  const allowed = sheet ? ['xlsx', 'csv'] : types || ['log', 'txt', 'xlsx', 'csv']
  async function take(list) {
    if (reading.current || !list.length || disabled) return
    setBusy(true)
    reading.current = true
    setError('')
    try {
      if (sheet && list.length !== 1) throw Error('표로 사용할 파일 하나만 골라 주세요.')
      if (!sheet && list.length + existing.length > max)
        throw Error('파일을 최대 ' + max + '개까지 선택할 수 있습니다.')
      if (list.some((f) => existing.some((x) => x.name === f.name)))
        throw Error('같은 이름의 파일이 이미 있습니다. 먼저 이전 파일을 빼 주세요.')
      const result = sheet ? await openTable(list[0]) : await openOriginals(list, allowed, max)
      if (alive.current) receive(result)
    } catch (e) {
      if (alive.current)
        setError(/[가-힣]/.test(e.message) ? e.message : '일반 파일로 저장한 뒤 다시 골라 주세요.')
    } finally {
      reading.current = false
      if (alive.current) setBusy(false)
    }
  }
  const I = busy ? LoaderCircle : mini ? FileUp : UploadCloud
  return (
    <div className={cls('dropWrap77', mini && 'minidrop77')}>
      <input
        ref={ref}
        type="file"
        aria-label={label || '시험 파일 선택'}
        hidden
        tabIndex={-1}
        accept={allowed.map((t) => '.' + t).join(',')}
        multiple={!sheet && max > 1}
        onChange={(e) => {
          take(Array.from(e.target.files))
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className={cls('drop77', drag && 'drag77')}
        disabled={busy || disabled}
        onClick={() => ref.current.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          take(Array.from(e.dataTransfer.files))
        }}
      >
        <I size={mini ? 17 : 26} />
        <b>{busy ? '파일 읽는 중…' : label || (sheet ? '점검표 선택' : '파일 선택')}</b>
        {!mini && (
          <>
            <span>또는 여기에 파일을 끌어다 놓으세요</span>
            <small>
              {allowed.join(' · ').toUpperCase()}　{sheet ? '1개' : '최대 ' + max + '개'} · 파일당 3 MB
            </small>
          </>
        )}
      </button>
      {error && (
        <p className="bad77" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
export function listOptions(b) {
  return b?.sheets.map((x) => [x.name, x.name]) || []
}
export function DemoDownload({ kind = 'sheet' }) {
  return (
    <TextBtn
      icon={Download}
      onClick={() =>
        kind === 'raw'
          ? download(logSamples[0].name, logSamples[0].excerpt)
          : download(book.name, workbook(sampleSheets))
      }
    >
      연습 {kind === 'raw' ? '로그' : '엑셀'} 내려받기
    </TextBtn>
  )
}
export function Switcher({ kind, go, compact = false }) {
  return (
    <div className={cls('switcher77', compact && 'compact77')}>
      {examples.map((x) => (
        <button
          key={x.key}
          type="button"
          onClick={() => go(x.key)}
          aria-current={kind === x.key ? 'true' : undefined}
        >
          <Icon icon={icons[x.key]} tone={x.key} size={compact ? 16 : 21} small={compact} />
          <span className="stretch77">
            <b>{compact ? x.label : x.title}</b>
            {!compact && <small>{x.help}</small>}
          </span>
          {kind === x.key ? <Check size={16} /> : <ChevronRight size={16} />}
        </button>
      ))}
    </div>
  )
}
export function Guided({ kind, close, go, reset, create }) {
  return (
    <Modal
      title="업무 절차와 실행 조건"
      icon={CircleHelp}
      close={close}
      code="78"
      size="md"
      foot={
        <>
          <Btn icon={RotateCcw} className="flat" onClick={reset}>
            현재 절차 초기화
          </Btn>
          <div className="fill" />
          <Btn primary onClick={close}>
            닫기
          </Btn>
        </>
      }
    >
      <div className="stack77">
        <p>
          <b>작업을 누르면</b> 어떤 값이 오고 가는지, 조건마다 어디로 가는지 설정할 수 있습니다.{' '}
          <b>이 작업만 시험</b>은 선택한 작업의 결과와 다음 경로만 확인합니다.
        </p>
        <Switcher kind={kind} go={go} />
        <div className="row77 wrap77">
          <TextBtn icon={FileUp} onClick={create}>
            새 파일로 시작
          </TextBtn>
          <div className="fill" />
          {kind !== 'status' && <DemoDownload kind={kind} />}
        </div>
        <Tip icon={ShieldCheck} tone="green">
          <b>검토 전용 · 합성 파일만 사용하세요.</b>
          <br />
          파일은 이 탭의 메모리에서만 읽습니다. API 호출과 기록은 모의 동작이며 새로고침하면 사라집니다. 직접
          내려받은 파일은 기기에 남습니다.
        </Tip>
        <div className="guideDetail77">
          <b>시안에 추가한 기능</b>
          <p>
            파일·목록 조회와 증빙, 실행 조건과 결과 전달, 작업·단계별 시험은 도입을 검토하는 기능입니다.
            조건은 위에서부터 처음 맞는 하나를 사용합니다. ‘입력·결과’에서 전달을 꺼도 실행 순서는 유지됩니다.
            ‘여기서 종료’를 고르면 다음 작업이 실행되지 않습니다.
          </p>
        </div>
        <div className="row77 wrap77">
          <span className="muted77">main · 4a5e51d1</span>
          <div className="fill" />
          <TextBtn icon={Download} onClick={downloadPristine}>
            오프라인 시안 받기
          </TextBtn>
        </div>
      </div>
    </Modal>
  )
}
function FilePreview({ file, close }) {
  const [i, set] = useState(0)
  const tabs = file.preview || (ext(file.name) === 'xlsx' && file.sample ? sampleSheets : null)
  const sheet = tabs?.[i],
    rows = sheet?.rows || []
  const columns = Array.from({ length: Math.max(1, ...rows.map((r) => r.length)) }, (_, j) => j)
  return (
    <Modal
      title={file.name}
      icon={sheet ? FileSpreadsheet : FileText}
      code="78-07"
      size={sheet ? 'lg' : 'md'}
      close={close}
      subtitle="이번에 선택한 원본의 일부입니다. 시안에서는 외부로 전송되지 않습니다."
      foot={
        <Btn primary icon={Check} onClick={close}>
          미리보기 닫기
        </Btn>
      }
    >
      <div className="stack77">
        {sheet ? (
          <>
            <div className="row77 wrap77">
              <Select
                label="미리 볼 시트"
                value={String(i)}
                onChange={(v) => set(Number(v))}
                options={tabs.map((s, i) => [String(i), s.name])}
              />
              <span className="muted77">
                전체 {sheet.total ?? rows.length}행 중 {rows.length}행
              </span>
            </div>
            {sheet.omitted > 0 && <Tip tone="warn">수식과 오류 셀은 빈칸으로 표시합니다.</Tip>}
            <div className="tabScroll77" role="region" tabIndex={0} aria-label="첨부 파일 미리보기">
              <table className="data77">
                <thead>
                  <tr>
                    <th>행</th>
                    {columns.map((j) => (
                      <th key={j}>{letter(j)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, k) => (
                    <tr key={k}>
                      <th scope="row">{k + 1}</th>
                      {columns.map((j) => (
                        <td key={j} title={row[j]}>
                          {row[j] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <pre className="logExcerpt77">{file.excerpt || '내용이 비어 있습니다.'}</pre>
            {file.truncated && <p className="note77">처음 1,600자만 표시합니다.</p>}
          </>
        )}
      </div>
    </Modal>
  )
}
// Export only the approved static source and an empty mount point.
// Never clone the running app, any inputs, extensions, or host-injected scripts.
function downloadPristine() {
  const head = document.createElement('head')
  const trusted =
    'meta[charset],meta[name="viewport"],meta[http-equiv="Content-Security-Policy"],title,style[data-mock-fonts],template#legacy,style#design78,link[rel="icon"]'
  for (const source of document.head.querySelectorAll(trusted)) {
    if (source.tagName === 'LINK' && !source.href.startsWith('data:image/')) continue
    head.append(source.cloneNode(true))
  }
  const body = document.createElement('body'),
    root = document.createElement('div')
  root.id = 'root'
  body.append(root)
  for (const id of ['editor78', 'dependency-licenses', 'font-licenses']) {
    const source = document.getElementById(id)
    if (source?.tagName === 'SCRIPT' && !source.hasAttribute('src')) body.append(source.cloneNode(true))
  }
  const html =
    '<!doctype html>\n<html lang="ko" data-edition="78" data-source="main-4a5e51d1">' +
    head.outerHTML +
    body.outerHTML +
    '</html>'
  download('EES-Workflow-78.html', new Blob([html], { type: 'text/html;charset=utf-8' }))
}
