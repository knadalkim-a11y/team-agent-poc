import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Bookmark,
  Braces,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  History,
  Layers3,
  Link2,
  List,
  LockKeyhole,
  Maximize2,
  PanelsTopLeft,
  PanelLeft,
  Play,
  RefreshCcw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Table2,
  UserRoundCheck,
  X,
  Map,
  Star,
  CircleAlert,
  Workflow,
  CalendarDays,
} from 'lucide-react'
import logo from '@app/logo.svg'
import '@app/app/theme.css'
import '@app/app/shell.css'
import './screen.css'

const { body, sheets } = SAMPLE_EXCEL
const { fileData, fileName } = body.data
const bytes = Uint8Array.from(atob(fileData), (c) => c.charCodeAt(0))
const fileSize = (bytes.length / 1024).toFixed(1) + ' KB'
const initial = { enabled: true, path: 'data.fileData', namePath: 'data.fileName', name: '생산실적.xlsx' }
const request = { date: '2026-12-30', plant: '1공장' }
const url = 'https://mes.example.com/api/reports/daily'
const procedure = '일일 생산 실적 확인'
const shortData = fileData.slice(0, 13) + '…'
const choices = ['data.fileData', 'data.fileName', 'status']
const Icon = ({ as: Tag, ...props }) => <Tag size={16} {...props} />
function Button({ icon, kind = '', children, ...props }) {
  return (
    <button className={'btn ' + kind} {...props}>
      {icon && <Icon as={icon} />}
      {children}
    </button>
  )
}
function Tiny({ icon, title, ...props }) {
  return (
    <button className="tiny" title={title} aria-label={title} {...props}>
      <Icon as={icon} />
    </button>
  )
}
function Select({ label, value, items, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="pick">
        <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
          {items.map(([v, t]) => (
            <option key={v} value={v}>
              {t || v}
            </option>
          ))}
        </select>
        <ChevronDown size={15} />
      </span>
    </label>
  )
}
function Modal({ title, close, children, wide = false }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'overlay ' + (wide ? 'sheet' : '')}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div>
        <div className="heading">
          <h3>{title}</h3>
          <Tiny icon={X} title="닫기" onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Tag() {
  return (
    <span className="stamp">
      <b>112</b> 시안 · 저장·실행 안 됨
    </span>
  )
}
function ExcelIcon() {
  return (
    <span className="xlIcon" aria-hidden="true">
      <FileSpreadsheet size={27} strokeWidth={1.8} />
    </span>
  )
}
function download(name) {
  const link = document.createElement('a')
  const src = URL.createObjectURL(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  )
  link.href = src
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(src), 15000)
}
function FileCard({ name, show, full = false }) {
  return (
    <div className={'fileCard ' + (full ? 'isFull' : '')}>
      <div className="fileInfo">
        <ExcelIcon />
        <div className="fileName">
          <strong>{name}</strong>
          <small>
            Excel 통합 문서 <span>·</span> {fileSize} <span>·</span> 시트 {sheets.length}개
          </small>
        </div>
        {!full && <Tiny icon={Eye} title="엑셀 미리보기" onClick={show} />}
      </div>
      {full && (
        <div className="pair">
          <Button icon={Eye} onClick={show}>
            미리보기
          </Button>
          <Button kind="green" icon={Download} onClick={() => download(name)}>
            다운로드
          </Button>
        </div>
      )}
    </div>
  )
}
function Sheet({ name, close }) {
  const [i, setI] = useState(0)
  const data = sheets[i]
  return (
    <Modal title="엑셀 미리보기" close={close} wide>
      <div className="sheetInfo">
        <ExcelIcon />
        <div className="fileName">
          <strong>{name}</strong>
          <small>
            {fileSize} · 시트 {sheets.length}개
          </small>
        </div>
        <Button icon={Download} kind="green" onClick={() => download(name)}>
          다운로드
        </Button>
      </div>
      <div className="gridbox" tabIndex={0}>
        <table aria-label={data.name}>
          <thead>
            <tr>
              <th></th>
              {data.headers.map((key, j) => (
                <th key={key}>{String.fromCharCode(65 + j)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>1</th>
              {data.headers.map((h) => (
                <td key={h}>{h}</td>
              ))}
            </tr>
            {data.rows.map((row, id) => (
              <tr key={row[0]}>
                <th>{id + 2}</th>
                {row.map((v, j) => (
                  <td key={j}>{j === 6 ? (v * 100).toFixed(1) + '%' : v.toLocaleString('ko-KR')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sheetBottom">
        {sheets.map((s, j) => (
          <button key={s.name} aria-pressed={i === j} onClick={() => setI(j)}>
            <Table2 size={15} />
            {s.name}
          </button>
        ))}
        <small>
          {data.rows.length}행 · {data.headers.length}열
        </small>
      </div>
    </Modal>
  )
}
const syntax = (line) =>
  line.split(/("(?:[^"\\]|\\.)*")/g).map((s, i, a) =>
    i % 2 ? (
      <span key={i} className={a[i + 1]?.startsWith(':') ? 'key' : 'value'}>
        {s}
      </span>
    ) : (
      s
    ),
  )
function Json({ object, highlight, large = false }) {
  const [expanded, expand] = useState(false)
  const text = JSON.stringify(object, null, 2)
  return (
    <div className={'json ' + (large ? 'large' : '')}>
      {text.split('\n').map((line, i) => {
        const isData = line.includes(fileData)
        return (
          <div key={i} className={'jsonrow ' + (isData && highlight ? 'emphasis' : '')}>
            <span>{i + 1}</span>
            <code>{syntax(isData && !expanded ? line.replace(fileData, shortData) : line)}</code>
            {isData && (
              <button className="dataHint" aria-expanded={expanded} onClick={() => expand(!expanded)}>
                {expanded ? '접기' : 'Base64'}
                <ChevronDown size={12} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
function CopyJson({ data }) {
  const [done, set] = useState(false)
  return (
    <Tiny
      icon={done ? Check : Copy}
      title={done ? '복사됨' : 'JSON 복사'}
      onClick={async () => {
        const text = JSON.stringify(data, null, 2)
        try {
          await navigator.clipboard.writeText(text)
        } catch {
          const t = document.createElement('textarea')
          t.value = text
          t.style.position = 'fixed'
          document.body.append(t)
          t.select()
          document.execCommand('copy')
          t.remove()
        }
        set(true)
        setTimeout(() => set(false), 1200)
      }}
    />
  )
}
function ViewTabs({ views, active, select }) {
  return (
    <div className="tabset">
      {views.map((v, i) => (
        <button key={v} aria-pressed={active === i} onClick={() => select(i)}>
          {v}
        </button>
      ))}
    </div>
  )
}
function Inspector({ config, patch, name, issue, open, values, busy }) {
  const [req, mode] = useState(1)
  const [raw, format] = useState(1)
  const object = req
    ? body
    : {
        method: 'POST',
        url,
        headers: { Authorization: 'Bearer ••••••••', 'Content-Type': 'application/json' },
        body: values,
      }
  return (
    <section id="inspector" className="surface response">
      <div className="respHead">
        <ViewTabs views={['전송한 요청', '응답']} active={req} select={mode} />
        <div className="statusline">
          {busy ? (
            '호출 중…'
          ) : (
            <>
              <span>284 ms</span>
              <span className="good">
                <CheckCircle2 size={14} /> HTTP 200
              </span>
            </>
          )}
        </div>
      </div>
      <div className="formatBar">
        {req ? (
          <ViewTabs views={['표로 보기', '원본 JSON']} active={raw} select={format} />
        ) : (
          <b>JSON 보기</b>
        )}
        <span className="spacer" />
        <CopyJson data={object} />
        <Tiny title="JSON 확대" icon={Maximize2} onClick={() => open({ type: 'json', object })} />
      </div>
      {raw || !req ? (
        <Json object={object} highlight={config.enabled} />
      ) : (
        <div className="keyTable">
          {[
            ['status', 'OK'],
            ['data.fileName', fileName],
            ['data.fileData', shortData],
          ].map(([key, value]) => (
            <div key={key}>
              <code>{key}</code>
              <span>{value}</span>
            </div>
          ))}
        </div>
      )}
      {req ? (
        <div className="mapping" data-new-screen="112-file-mapping">
          <div className="switchTitle">
            <div>
              <FileSpreadsheet size={19} />
              <b>파일로 받기</b>
            </div>
            <button
              className="toggle"
              role="switch"
              aria-label="파일로 받기"
              aria-checked={config.enabled}
              onClick={() => patch({ enabled: !config.enabled })}
            >
              <span />
            </button>
          </div>
          {!config.enabled ? (
            <p className="helper">응답의 Base64 데이터를 파일로 변환해 업무 절차에 표시합니다.</p>
          ) : (
            <>
              <div className="mappingFields">
                <Select
                  label="파일 데이터"
                  value={config.path}
                  items={choices.map((k) => [k])}
                  onChange={(path) => patch({ path })}
                />
                <Select
                  label="파일 이름"
                  value={config.namePath}
                  items={[['data.fileName'], ['custom', '직접 입력']]}
                  onChange={(namePath) => patch({ namePath })}
                />
              </div>
              {config.namePath === 'custom' && (
                <input
                  aria-label="파일 이름 직접 입력"
                  maxLength={72}
                  value={config.name}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="보고서.xlsx"
                />
              )}
              {issue ? (
                <p className="error" role="alert">
                  <CircleAlert size={16} />
                  {issue}
                </p>
              ) : (
                <>
                  <FileCard name={name} show={() => open({ type: 'preview' })} />
                  <span className="smallnote">
                    <CheckCircle2 size={14} />
                    업무 절차에서 엑셀 파일로 표시됩니다.
                  </span>
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="smallnote requestNote">
          <ShieldCheck size={15} /> 토큰 값 가림
        </div>
      )}
    </section>
  )
}
function LeftPanel({ values, update, input, setInput }) {
  const [active, set] = useState(1)
  const [headers, setHeaders] = useState(false)
  const [auth, setAuth] = useState(true)
  const [bodyOpen, setBody] = useState(true)

  const [draft, setDraft] = useState(null)
  const attrs = Object.keys(request)
  const titles = ['date', 'plant']
  return (
    <div className="leftStack">
      <section className="surface">
        <button className="sectionTitle" aria-expanded={auth} onClick={() => setAuth(!auth)}>
          <ShieldCheck size={18} />
          인증
          <ChevronDown size={15} />
          <span className="spacer" />
          <span className="connected">
            <CheckCircle2 size={14} />
            연결됨
          </span>
        </button>
        {auth && (
          <div className="authGrid">
            <div>
              <small>사용 범위</small>
              <b>
                <ShieldCheck size={15} />
                서비스 공용
              </b>
            </div>
            <div>
              <small>인증 방식</small>
              <b>Bearer Token</b>
            </div>
            <div>
              <small>서비스 토큰</small>
              <b>
                <LockKeyhole size={14} />
                ••••••••
              </b>
            </div>
          </div>
        )}
      </section>
      <section className="surface">
        <button className="sectionTitle" aria-expanded={headers} onClick={() => setHeaders(!headers)}>
          <ClipboardList size={18} />
          헤더
          <ChevronDown size={15} />
          <span className="spacer" />
          <small>Content-Type · application/json</small>
        </button>
        {headers && (
          <div className="subRow">
            <code>Content-Type</code>
            <code>application/json</code>
          </div>
        )}
      </section>
      <section className="surface">
        <button className="sectionTitle" aria-expanded={bodyOpen} onClick={() => setBody(!bodyOpen)}>
          <Layers3 size={18} />
          바디
          <ChevronDown size={15} />
          <span className="spacer" />
          <small>JSON</small>
        </button>
        {bodyOpen && (
          <div className="fieldsWrap">
            <ViewTabs
              views={['JSON 원문', '항목별 입력']}
              active={active}
              select={(i) => {
                if (draft == null) set(i)
              }}
            />
            {active ? (
              <>
                <div className="requestGrid">
                  <div>항목</div>
                  <div>값의 출처</div>
                  <div>고정값 / 시험값</div>
                  {titles.map((key, j) => (
                    <div key={key} className="dataRow">
                      <label htmlFor={'field-' + key}>
                        <code>{key}</code>
                        <em>필수</em>
                      </label>
                      <Select
                        label={key + ' 값의 출처'}
                        value={input[j]}
                        items={['고정값', '사용자 입력', '이전 작업 결과'].map((x) => [x])}
                        onChange={(x) => set(input.map((t, k) => (j === k ? x : t)))}
                      />
                      <input
                        id={'field-' + key}
                        value={values[key]}
                        aria-label={key + ' 값'}
                        onChange={(e) => update({ ...values, [key]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
                <p className="helper">사용자 입력과 이전 작업 결과에는 시험값을 넣으세요.</p>
              </>
            ) : (
              <>
                <textarea
                  value={draft ?? JSON.stringify(values, null, 2)}
                  aria-label="요청 바디"
                  onChange={(e) => {
                    const text = e.target.value
                    setDraft(text)
                    try {
                      const v = JSON.parse(text)
                      if (Object.keys(v).length === 2 && attrs.every((k) => typeof v[k] === 'string'))
                        update(v)
                    } catch {}
                  }}
                  onBlur={() => setDraft(null)}
                />
                <small>시안에서는 date와 plant 값을 변경할 수 있습니다.</small>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
function Editor({ config, patch, name, issue, open, go, values, update, input, setInput }) {
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0)
  const problem =
    issue || (!values.date.trim() || !values.plant.trim() ? '바디의 필수 항목을 입력하세요.' : '')
  function call() {
    setBusy(true)
    setTimeout(() => {
      setBusy(false)
      setRound((n) => n + 1)
      document.querySelector('#inspector')?.scrollIntoView({ block: 'nearest' })
    }, 400)
  }
  return (
    <div className="editor">
      <div className="mast">
        <div className="identity">
          <img src={logo} alt="" />
          EES Workflow
        </div>
        <nav className="topNav">
          <span>업무 지도</span>
          <button onClick={go}>업무 절차</button>
          <span>실행 기록</span>
          <button aria-current="page">도구</button>
        </nav>
        <span className="spacer" />
        <Tag />
        <Button kind="navAction" icon={Workflow} onClick={go} disabled={!!problem}>
          업무 절차 보기
          <ArrowRight size={15} />
        </Button>
      </div>
      <div className="compose">
        <div className="titleRow">
          <h1>HTTP 도구 등록</h1>
          <span className="spacer" />
          <Button kind="bare" icon={RotateCcw} onClick={() => open({ type: 'reset' })}>
            예시 초기화
          </Button>
        </div>
        <div className="endpoint">
          <div className="address">
            <b>POST</b>
            <code>{url}</code>
          </div>
          <Button icon={RefreshCcw} onClick={call} disabled={(!!problem && !issue) || busy}>
            {busy ? '호출 중' : '다시 호출'}
          </Button>
        </div>
        <div className="cols">
          <LeftPanel {...{ values, update, input, setInput }} />
          <Inspector key={round} {...{ config, patch, name, issue, open, values, busy }} />
        </div>
        <div className="saveRow">
          {problem && !issue && <span className="error">{problem}</span>}
          <Button
            kind="primary"
            icon={Bookmark}
            disabled={!!problem || busy}
            onClick={() => open({ type: 'save' })}
          >
            도구로 저장
          </Button>
        </div>
      </div>
    </div>
  )
}

function SideList() {
  return (
    <div className="catalog">
      <div className="quickFind">
        <Search size={15} />
        절차, 작업, API 검색
        <span className="spacer" />
        <kbd>/</kbd>
      </div>
      <div className="groups">
        <b>전체</b>
        <span>셋업</span>
        <span>운영</span>
        <span>장애대응</span>
      </div>
      <div className="catalogCaption">
        <span>절차 5개</span>
        <span className="spacer" />
        <Star size={13} />
        게시순
      </div>
      {[procedure, '교대 전 설비 점검', '설비 이상 점검', 'LOT 온도 검증', '설비 알람 대응'].map(
        (title, i) => (
          <div className={'catalogRow ' + (!i ? 'selected' : '')} key={title}>
            <span className="pic">
              <ClipboardCheck size={17} />
            </span>
            <div>
              <b>{title}</b>
              <small>
                {['MES', 'EMS', 'EMS', 'APC', 'EMS'][i]} · {i === 1 ? 3 : 2}단계 · 작업 {i === 1 ? 4 : 2}
                개
              </small>
            </div>
            {!i && <ChevronRight size={15} />}
          </div>
        ),
      )}
    </div>
  )
}
function NavRail({ back }) {
  return (
    <aside className="sideRail">
      <img src={logo} width="30" alt="EES" />
      <span>
        <Layers3 />
        전체
      </span>
      <span>
        <Map />
        업무 지도
      </span>
      <span aria-current="page">
        <PanelsTopLeft />
        업무 절차
      </span>
      <span>
        <History />
        실행 기록
      </span>
      <button onClick={back}>
        <Braces />
        도구
      </button>
      <span className="spacer" />
      <span>
        <Settings2 />
        관리 설정
      </span>
    </aside>
  )
}
function Canvas({ step, select, done, name, tool, open }) {
  return (
    <div className="canvasArea">
      <div className="flowHeader">
        <b>GSOP 작업 흐름</b>
        <span className="spacer" />
        <Button icon={ArrowLeftRight} kind="compact" onClick={() => open({ type: 'io' })}>
          API 입출력
        </Button>
      </div>
      <div className="canvas">
        <div className="nodes">
          <button className={'node ' + (step === 0 ? 'chosen' : '')} onClick={() => select(0)}>
            <span className="marker">
              <Play size={11} />
              시작
            </span>
            <span className="nodeHead">
              <i>
                <Braces size={17} />
              </i>
              <span className="seq">01</span>
              <strong>생산 실적 조회</strong>
              <span className="spacer" />
              <span className="good">
                <Check size={14} />
                수행 완료
              </span>
            </span>
            <span className="nodeBody">
              <span className="nodeLine">
                <span className="num">1</span>
                {tool}
                <span className="spacer" />
                <b>{name ? '파일 1개' : '1건'}</b>
              </span>
              <span className="nodeFile">
                {name ? (
                  <>
                    <FileSpreadsheet size={18} />
                    {name}
                  </>
                ) : (
                  <>조회 결과 · 1건</>
                )}
              </span>
            </span>
          </button>
          <div className="flowLine">
            <span>
              <Link2 size={13} />
              {name ? '엑셀 파일 전달' : '결과 전달'}
            </span>
          </div>
          <button className={'node ' + (step === 1 ? 'chosen' : '')} onClick={() => select(1)}>
            <span className="nodeHead">
              <i>
                <UserRoundCheck size={17} />
              </i>
              <span className="seq">02</span>
              <strong>실적 확인</strong>
              <span className="spacer" />
              {done ? (
                <span className="good">
                  <Check size={14} />
                  확인 완료
                </span>
              ) : (
                <span className="waiting">
                  <Clock3 size={14} />
                  확인 대기
                </span>
              )}
            </span>
            <span className="nodeBody">
              <span className="checkBox">
                <ClipboardCheck size={18} />
                {name ? '생산 실적 보고서 확인' : '조회 결과 확인'}
              </span>
            </span>
            <span className="marker end">종료</span>
          </button>
        </div>
      </div>
      <div className="flowFooter">
        <span>
          <List size={15} /> GSOP 표
        </span>
        <span>작업 2개</span>
        <span className="spacer" />
        <span>100%</span>
      </div>
    </div>
  )
}
function WorkflowPage({ name, go, open, values, tool, show, step, select, done, complete, notes, note }) {
  const [list, setList] = useState(true)
  const [flow, toggle] = useState(false)
  return (
    <div className="work">
      <NavRail back={go} />
      <div className="workTop">
        <Tiny title="절차 목록 접기 또는 열기" icon={PanelLeft} onClick={() => setList(!list)} />
        <span className="crumb112">
          <Layers3 size={16} /> 절차 목록
          <ChevronRight size={14} />
          <span>MES</span>
          <span>운영</span>
        </span>
        <h1>{procedure}</h1>
        <span className="spacer" />
        <Tag />
        <Button kind="navAction" icon={ArrowLeft} onClick={go}>
          도구 설정 보기
        </Button>
      </div>
      <div className={'workBody ' + (list ? '' : 'hideList') + (flow ? ' mobileFlow' : '')}>
        {list && <SideList />}
        <div className="progressLine">
          <span className="good">
            <span className="dot" />
            {done ? '수행 완료' : '진행 중'}
          </span>
          <span className={'progressBar ' + (done ? 'all' : '')}>
            <i />
          </span>
          <b>{done ? 2 : 1} / 2개 완료</b>
          <span className="spacer" />
          <small>2026.12.30 17:20 시작</small>
          <button onClick={() => toggle(!flow)}>
            {flow ? '결과 보기' : '흐름 보기'}
            <ChevronRight size={15} />
          </button>
        </div>
        <Canvas {...{ step, select, done, name, tool, open }} />
        <section className="results" data-new-screen="112-file-output">
          <div className="resultTitle">
            <div className="pic">{step ? <ClipboardCheck size={22} /> : <Braces size={21} />}</div>
            <div>
              <small>
                {!step ? '수행 완료' : done ? '확인 완료' : '담당자 확인 대기'}{' '}
                <span>전체 실행 · {done ? '완료' : '수행 중'}</span>
              </small>
              <h2>{step ? '02 실적 확인' : '01 생산 실적 조회'}</h2>
            </div>
          </div>
          <div className="resultContext">
            <CalendarDays size={16} />
            조회일<b>{values.date}</b>
            <span className="spacer" />
            <strong>{values.plant}</strong>
          </div>
          <div className="resultContent">
            <div className="blockTitle">
              <i>1</i>
              <h3>{name ? '받은 파일' : 'API 조회 결과'}</h3>
              <span className="spacer" />
              <span className="good">
                <CheckCircle2 size={14} />
                수신 완료
              </span>
            </div>
            {name ? (
              <FileCard full name={name} show={show} />
            ) : (
              <div className="plainResult">
                <b>status</b> OK <span>·</span> 1건
              </div>
            )}
            <button className="traceLink" onClick={() => open({ type: 'io' })}>
              <ArrowLeftRight size={15} />
              <span>{tool}</span>입출력 보기
              <ChevronRight size={15} />
            </button>
            {step ? (
              <div className="confirmBox">
                <div className="blockTitle">
                  <i>2</i>
                  <h3>담당자가 확인할 일</h3>
                </div>
                {done ? (
                  <div className="confirmed">
                    <CheckCircle2 size={16} />
                    생산 실적 확인을 마쳤습니다.
                  </div>
                ) : (
                  <p>
                    {name
                      ? '보고서에서 라인별 생산 수량과 불량 수량을 확인하세요.'
                      : '조회 결과를 확인하세요.'}
                  </p>
                )}
                {(!done || notes) && (
                  <label>
                    확인 메모 <small>선택</small>
                    <textarea
                      value={notes}
                      readOnly={done}
                      onChange={(e) => note(e.target.value)}
                      placeholder="확인한 내용이나 남은 일을 적으세요."
                    />
                  </label>
                )}
              </div>
            ) : (
              <div className="confirmBox">
                <div className="blockTitle">
                  <i>2</i>
                  <h3>다음 작업</h3>
                </div>
                <button className="nextjob" onClick={() => select(1)}>
                  <UserRoundCheck size={16} />
                  02 실적 확인
                  <span className="spacer" />
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>
          <div className="resultFoot">
            {step && !done ? (
              <>
                <Button icon={ArrowLeft} onClick={() => select(0)}>
                  이전 작업
                </Button>
                <Button icon={Check} kind="primary" onClick={() => complete(true)}>
                  확인 완료
                </Button>
              </>
            ) : !step ? (
              <Button icon={ArrowRight} kind="primary" onClick={() => select(1)}>
                실적 확인으로
              </Button>
            ) : (
              <Button icon={RotateCcw} onClick={() => complete(false)}>
                확인 전으로 돌아가기
              </Button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
function App() {
  const [page, setPage] = useState(location.hash === '#workflow' ? 'workflow' : 'tools')
  const [config, configure] = useState(initial)
  const [input, setInput] = useState(['사용자 입력', '고정값'])
  const [values, update] = useState(request)
  const [modal, open] = useState(null)
  const [tool, rename] = useState('일일 생산 실적 조회')
  const [draft, edit] = useState(tool)
  const [step, select] = useState(1)
  const [done, complete] = useState(false)
  const [notes, note] = useState('')
  const [revision, refresh] = useState(0)
  const name = config.enabled ? (config.namePath === 'custom' ? config.name.trim() : fileName) : ''
  const issue = !config.enabled
    ? ''
    : config.path !== 'data.fileData'
      ? '이 항목에서 엑셀 파일을 찾지 못했습니다. data.fileData를 선택하세요.'
      : !/^.+\.xlsx$/i.test(name) || /[\\/:*?"<>|\x00-\x1f]/.test(name)
        ? '확장자가 .xlsx인 파일 이름을 입력하세요.'
        : ''
  function show() {
    open({ type: 'preview' })
  }
  function close() {
    open(null)
  }
  function go(to) {
    close()
    if (to === 'workflow' && (issue || !values.date.trim() || !values.plant.trim())) {
      document.querySelector('.error')?.scrollIntoView({ block: 'center' })
      return
    }
    location.hash = to
    setPage(to)
    document.getElementById('root').scrollTop = 0
  }
  useEffect(() => {
    function sync() {
      setPage(location.hash === '#workflow' ? 'workflow' : 'tools')
      close()
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  function patch(data) {
    configure((x) => ({ ...x, ...data }))
    complete(false)
    note('')
  }
  function reset() {
    configure(initial)
    setInput(['사용자 입력', '고정값'])
    rename('일일 생산 실적 조회')
    complete(false)
    update(request)
    select(1)
    note('')
    refresh((n) => n + 1)
    go('tools')
  }
  const content = { values, open, show, name }
  return (
    <div className="prototype">
      {page === 'tools' ? (
        <Editor
          key={revision}
          input={input}
          setInput={setInput}
          {...content}
          config={config}
          patch={patch}
          issue={issue}
          update={(v) => {
            update(v)
            complete(false)
            note('')
          }}
          go={() => go('workflow')}
          open={(m) => {
            edit(tool)
            open(m)
          }}
        />
      ) : (
        <WorkflowPage
          {...content}
          go={() => go('tools')}
          {...{ tool, step, select, done, complete, notes, note }}
        />
      )}
      {modal?.type === 'preview' && <Sheet name={name} close={close} />}
      {modal?.type === 'reset' && (
        <Modal title="예시 초기화" close={close}>
          <div className="dialogForm">시안의 파일 설정과 확인 메모를 처음 상태로 되돌릴까요?</div>
          <div className="dialogFoot">
            <Button onClick={close}>취소</Button>
            <Button kind="primary" onClick={reset}>
              초기화
            </Button>
          </div>
        </Modal>
      )}
      {modal?.type === 'json' && (
        <Modal title="JSON 원문" close={close} wide>
          <Json large object={modal.object} highlight={config.enabled} />
        </Modal>
      )}
      {modal?.type === 'save' && (
        <Modal title="도구로 저장" close={close}>
          <div className="dialogForm">
            <label>
              도구 이름
              <input
                autoComplete="off"
                maxLength={30}
                value={draft}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            {name && (
              <div className="saveInfo">
                <FileSpreadsheet size={17} />
                파일로 받기 <ChevronRight size={14} />
                {config.path}
              </div>
            )}
            <p className="helper">시안에서는 설정한 결과를 업무 절차 예시로 보여 줍니다.</p>
          </div>
          <div className="dialogFoot">
            <Button onClick={close}>취소</Button>
            <Button
              kind="primary"
              disabled={!draft.trim()}
              onClick={() => {
                rename(draft.trim())
                select(1)
                go('workflow')
              }}
            >
              업무 절차에서 보기
              <ArrowRight size={16} />
            </Button>
          </div>
        </Modal>
      )}
      {modal?.type === 'io' && (
        <Modal title={tool + ' · API 입출력'} close={close}>
          <div className="dialogForm">
            <b>입력값 JSON</b>
            <Json object={values} />
            <b>저장값 JSON</b>
            <Json
              object={name ? { status: 'OK', file: { name, size: bytes.length } } : { status: 'OK' }}
            />
            {name && <FileCard full name={name} show={show} />}
          </div>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
