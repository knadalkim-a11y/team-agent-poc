import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  PanelLeft,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  FileText,
  Factory,
  Play,
  Upload,
  Braces,
  Plus,
  Search,
  PanelLeftClose,
  Network,
  Workflow,
  BriefcaseBusiness,
  Wrench,
  History,
  Ellipsis,
  X,
  PenLine,
  ChevronLeft,
  Check,
  ChevronsDownUp,
  UserRound,
  ArrowLeft,
  ListTree,
  Save,
  UnfoldVertical,
  Undo2,
  CircleHelp,
} from 'lucide-react'
import { flatten, initialProcedures, num, targetsFor } from './data'
import { Flow, Mapping, Spec } from './Graph'
import { Modal, BindForm, EditForm, Trial, Library, Overview } from './views'

const icons = { work: BriefcaseBusiness, log: History, list: Workflow, tools: Wrench }
const text = { work: '업무', log: '실행 기록', list: '업무 절차', tools: '도구' }
function Brand() {
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <rect width="32" height="32" fill="#2859dc" rx="8.5" />
      <path fill="white" d="M7 9.2A2.2 2.2 0 0 1 9.2 7H25l-3.6 4.1H7Z" />
      <path fill="white" d="M7 14h14.6l-3.5 4H7z" />
      <path fill="white" d="M7 20.8h14.6L25.2 25h-16A2.2 2.2 0 0 1 7 22.8Z" />
    </svg>
  )
}
function App() {
  const [procs, setProcs] = useState(initialProcedures)
  const [ix, setIx] = useState(0)
  const proc = procs[ix],
    stages = proc.stages,
    all = flatten(proc)
  const [id, setId] = useState(proc.initial)
  const job = all.find((j) => j.id === id) || all[0]
  const [opens, setOpens] = useState(proc.open)
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState('')
  const [outline, setOutline] = useState(true)
  const [moved, setMoved] = useState(0)
  const [mode, setMode] = useState('edit')
  const [toast, setToast] = useState('')
  const [modified, setModified] = useState(false)
  const [site, setSite] = useState(['전체 공장', 'EMS'])
  const [trail, setTrail] = useState([])
  const [saved, setSaved] = useState(procs)

  const timer = useRef(null)
  function message(s) {
    clearTimeout(timer.current)
    setToast(s)
    timer.current = setTimeout(() => setToast(''), 2950)
  }
  function show(key, data) {
    setDrawer('')
    setModal(key ? { key, data } : null)
  }
  function go(to, { replace = false, clear = true } = {}) {
    const dest = all.find((x) => x.id === to)
    if (!dest) return
    if (!replace && job.id !== to) setTrail((t) => [...t, job.id])
    setId(to)
    setOpens((o) => (o.includes(dest.stage) ? o : [...o, dest.stage]))
    if (clear) setQ('')
    setMode('edit')
    setMoved((v) => v + 1)
    show('')
  }
  function pick(k) {
    const p = procs[k]
    setIx(k)
    setId(p.initial)
    setOpens(p.open)
    setTrail([])
    setQ('')
    setDrawer('')
    setMode('edit')
    setModified(p !== saved[k])
    setMoved((v) => v + 1)
    show('')
  }
  function change(fn) {
    const updated = structuredClone(proc)
    fn(updated)
    setProcs(procs.map((p, i) => (i === ix ? updated : p)))
    setModified(true)
    show('')
  }
  function editJob(data, target = job.id) {
    change((p) => {
      for (const stage of p.stages) for (const j of stage.jobs) if (j.id === target) Object.assign(j, data)
    })
    message('변경 사항을 시안에 반영했습니다.')
  }
  function save() {
    setSaved(procs)
    setModified(false)
    message('이 화면에만 반영했습니다. 새로고침하면 초기화됩니다.')
  }
  function add(isStage, values) {
    const jid = 'new' + Date.now(),
      stage = isStage ? 's' + jid : modal.data
    change((p) => {
      const j = { id: jid, name: isStage ? values.first : values.name, desc: isStage ? '' : values.desc }
      if (isStage) p.stages.push({ id: stage, label: values.name, jobs: [j] })
      else p.stages.find((s) => s.id === stage).jobs.push(j)
    })
    setOpens((o) => [...new Set([...o, stage])])
    setId(jid)
    setQ('')
    setMoved((v) => v + 1)
    setMode('edit')
    message(isStage ? '단계를 추가했습니다.' : '작업을 추가했습니다.')
  }
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        setDrawer('')
        setModal(null)
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show('list')
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && !modal) {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    if (moved && mode === 'edit')
      requestAnimationFrame(() => {
        const el = document.querySelector('.job.active'),
          parent = document.querySelector('.treeScroll')
        if (el && parent) {
          const a = el.getBoundingClientRect(),
            b = parent.getBoundingClientRect()
          if (a.bottom > b.bottom || a.top < b.top)
            parent.scrollTop = el.offsetTop - parent.clientHeight / 2
        }
        const detail = document.querySelector('.detail')
        if (detail) detail.scrollTop = 0
      })
  }, [moved, mode, drawer])
  const toggle = (s) => setOpens((o) => (o.includes(s) ? o.filter((k) => k !== s) : [...o, s]))
  const key = modal?.key,
    data = modal?.data
  const filter = q.trim().toLowerCase()
  const groups = stages
    .map((s, i) => ({
      ...s,
      i,
      jobs: all.filter(
        (j) =>
          j.stage === s.id &&
          [j.name, j.num, j.api, j.path, s.label].join(' ').toLowerCase().includes(filter),
      ),
    }))
    .filter((s) => s.jobs.length)
  const navItem = (k) => {
    const Icon = icons[k]
    return (
      <button
        key={k}
        className={'navLink ' + (k === 'list' ? 'current' : '')}
        title={text[k]}
        aria-label={text[k]}
        onClick={() => show(k)}
      >
        <Icon />
        <span>{text[k]}</span>
      </button>
    )
  }
  const allOpen = opens.length === stages.length
  const navToggle = () =>
    matchMedia('(max-width: 1080px)').matches ? setDrawer('nav') : setCollapsed(!collapsed)
  return (
    <div className={'app ' + (collapsed ? 'compact ' : '') + (drawer ? 'show-' + drawer : '')}>
      {drawer && <button className="shade" aria-label="닫기" onClick={() => setDrawer('')} />}
      <aside className="rail">
        <div className="brand">
          <Brand />
          <span>EES Workflow</span>
          <button className="icon drawerX" onClick={() => setDrawer('')} aria-label="메뉴 닫기">
            <X />
          </button>
        </div>
        <button className="scope" onClick={() => show('scope')} aria-label="작업 위치 선택">
          <Factory />
          <span>{site[0]}</span>
          <i></i>
          <span>{site[1]}</span>
          <ChevronsUpDown size={14} />
        </button>
        <nav className="navMain" aria-label="기본 메뉴">
          {navItem('work')}
          {navItem('log')}
          <h5>워크스페이스</h5>
          {navItem('list')}
          {navItem('tools')}
        </nav>
        <div className="recent">
          <h5>최근 편집</h5>
          {procs.map((p, i) => (
            <button key={i} onClick={() => pick(i)} title={p.name}>
              <FileText />
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <div className="railBottom">
          <div className="mock">시안 51 · 저장·실행 안 됨</div>
          <div className="account">
            <span className="avatar">김</span>
            <div>
              <b>김지훈</b>
              <small>설비운영팀</small>
            </div>
            <button aria-label="시안 안내" title="시안 안내" className="icon" onClick={() => show('help')}>
              <CircleHelp />
            </button>
          </div>
        </div>
      </aside>
      <main>
        <header className="top">
          <button
            className="icon"
            onClick={navToggle}
            aria-label="메뉴 열기 및 접기"
            title="메뉴 열기 및 접기"
          >
            <PanelLeft />
          </button>
          <span className="vline" />
          <span className="crumb">워크스페이스</span>
          <ChevronRight className="crumb" size={15} />
          <button className="libButton" onClick={() => show('list')}>
            업무 절차
            <ChevronDown size={15} />
          </button>
          <small className="mockTop">시안 51 · 저장·실행 안 됨</small>
          <div className="actions">
            <button
              className={'save ' + (modified ? 'dirty' : '')}
              onClick={save}
              title="시안에 저장"
              aria-label="저장"
            >
              <Save />
              <span>저장</span>
            </button>
            <button className="btn" aria-label="시험해 보기" onClick={() => show('test')}>
              <Play />
              <span>시험해 보기</span>
            </button>
            <button className="btn primary" onClick={() => show('publish')}>
              <Upload />
              게시
            </button>
          </div>
        </header>
        <div className="heading">
          <div className="title">
            <div>
              <h1>{proc.name}</h1>
              <span className="badge">
                <i />
                {modified ? '수정 중' : '미게시'}
              </span>
              <button className="icon" aria-label="절차 정보 수정" onClick={() => show('procedure')}>
                <PenLine />
              </button>
            </div>
            <p>{proc.desc}</p>
          </div>
          <div className="modes">
            <div className="switch">
              <button
                className={mode === 'edit' ? 'active' : ''}
                onClick={() => setMode('edit')}
                aria-pressed={mode === 'edit'}
              >
                <ListTree />
                절차 편집
              </button>
              <button
                className={mode === 'map' ? 'active' : ''}
                onClick={() => setMode('map')}
                aria-pressed={mode === 'map'}
              >
                <Network />
                전체 흐름
              </button>
            </div>
            <button className="icon" aria-label="절차 메뉴" onClick={() => show('settings')}>
              <Ellipsis />
            </button>
          </div>
        </div>
        <div className={'workspace ' + (outline ? '' : 'hideTree')}>
          <aside className="tree">
            <div className="treeTitle">
              <strong>단계 및 작업</strong>
              <small>{stages.length}단계</small>
              <div className="treeTools">
                <button
                  className="icon"
                  aria-label={allOpen ? '모두 접기' : '모두 펼치기'}
                  title={allOpen ? '모두 접기' : '모두 펼치기'}
                  onClick={() => {
                    setQ('')
                    setOpens(allOpen ? [] : stages.map((s) => s.id))
                  }}
                >
                  {allOpen ? <ChevronsDownUp /> : <UnfoldVertical />}
                </button>
                <button
                  className="icon"
                  aria-label="단계 목록 닫기"
                  title="단계 목록 닫기"
                  onClick={() => (drawer ? setDrawer('') : setOutline(false))}
                >
                  <PanelLeftClose />
                </button>
              </div>
            </div>
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                aria-label="단계, 작업, API 검색"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="단계, 작업, API 검색"
              />
            </label>
            <div className="treeScroll">
              {groups.map((s) => {
                const open = !!filter || opens.includes(s.id)
                return (
                  <div key={s.id} className={'group ' + (open ? 'expanded' : '')}>
                    <div className="stage">
                      <button
                        aria-expanded={open}
                        onClick={() => {
                          if (filter) {
                            setQ('')
                            setOpens([s.id])
                          } else toggle(s.id)
                        }}
                      >
                        {open ? <ChevronDown /> : <ChevronRight />}
                        <span>{num(s.i + 1)}</span>
                        <b>{s.label}</b>
                      </button>
                      <button
                        className="icon plus"
                        aria-label={s.label + '에 작업 추가'}
                        title="작업 추가"
                        onClick={() => show('addJob', s.id)}
                      >
                        <Plus />
                      </button>
                    </div>
                    {open && (
                      <div className="branches">
                        {s.jobs.map((j) => (
                          <button
                            key={j.id}
                            className={'job ' + (j.id === job.id ? 'active' : '')}
                            onClick={() => go(j.id, { clear: false })}
                            aria-current={j.id === job.id ? 'step' : undefined}
                            title={j.num + ' ' + j.name}
                          >
                            {j.api ? <Braces /> : <UserRound />}
                            <span>{j.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              {!groups.length && (
                <div className="empty">
                  검색 결과가 없습니다.<button onClick={() => setQ('')}>검색 초기화</button>
                </div>
              )}
            </div>
            <button className="addStage" onClick={() => show('addStage')}>
              <Plus />
              단계 추가
            </button>
          </aside>
          <section className="detail">
            <div className="narrowtools">
              <button
                className="btn"
                onClick={() =>
                  matchMedia('(max-width: 930px)').matches ? setDrawer('tree') : setOutline(true)
                }
              >
                <ListTree />
                단계 목록
              </button>
              <small>
                {stages.length}단계 · 작업 {all.length}개
              </small>
            </div>
            {mode === 'map' ? (
              <Overview proc={proc} all={all} go={go} job={job} />
            ) : (
              <article key={job.id}>
                <div className="location">
                  {trail.length > 0 && (
                    <button
                      className="icon"
                      title="이전 작업"
                      aria-label="이전 작업"
                      onClick={() => {
                        go(trail.at(-1), { replace: true })
                        setTrail(trail.slice(0, -1))
                      }}
                    >
                      <ArrowLeft />
                    </button>
                  )}
                  <span>{num(+job.num.split('.')[0])}</span>
                  {job.stageName}
                  <ChevronRight size={13} /> 작업 {job.num}
                </div>
                <div className="jobTitle">
                  <h2>{job.name}</h2>
                  <span className={'jobType ' + (!job.api ? 'human' : '')}>
                    {job.api ? <Braces /> : <UserRound />}
                    {job.api ? 'API' : '사람이 확인'}
                  </span>
                  <button className="btn edit" aria-label="작업 수정" onClick={() => show('job')}>
                    <PenLine />
                    <span>작업 수정</span>
                  </button>
                </div>
                <p className="description">{job.desc}</p>
                {job.api ? (
                  <>
                    <Flow job={job} all={all} show={show} go={go} />
                    <Mapping job={job} all={all} go={go} show={show} />
                  </>
                ) : (
                  <div className="manual">
                    <h3>수행 안내</h3>
                    <p>{job.desc || '작업 수정에서 안내를 작성하세요.'}</p>
                    <h3>완료 기준</h3>
                    <p>담당자가 수행 결과를 확인하고 완료 처리합니다.</p>
                  </div>
                )}
                <div className="footlinks">
                  {['이전 작업', '다음 작업'].map((v, i) => {
                    const j = all[all.findIndex((j) => j.id === job.id) + (i ? 1 : -1)]
                    return j ? (
                      <button key={v} onClick={() => go(j.id)}>
                        {!i && <ChevronLeft />}
                        {v}
                        <span>{j.name}</span>
                        {i === 1 && <ChevronRight />}
                      </button>
                    ) : (
                      <div key={v} />
                    )
                  })}
                </div>
              </article>
            )}
          </section>
        </div>
      </main>

      {key && (
        <Modal
          key={key}
          close={() => show('')}
          wide={['graph', 'test'].includes(key)}
          title={
            {
              help: '시안 안내',
              list: '업무 절차',
              scope: '작업 위치',
              tools: '연결된 도구',
              log: '실행 기록',
              work: '업무',
              publish: '게시 전 확인',
              job: '작업 수정',
              procedure: '절차 정보 수정',
              addStage: '단계 추가',
              addJob: '작업 추가',
              settings: '절차 메뉴',
              test: '시험해 보기',
              graph: job.name + ' · 데이터 흐름',
              bind: '입력 설정',
              api: job.api,
              destinations: '결과 사용처',
              reset: '변경 사항 되돌리기',
              history: '게시 기록',
            }[key]
          }
        >
          {['list', 'tools', 'work', 'log', 'scope'].includes(key) && (
            <Library
              kind={key}
              procs={procs}
              ix={ix}
              pick={pick}
              go={go}
              all={all}
              site={site}
              setSite={(next) => {
                setSite(next)
                show('')
              }}
            />
          )}
          {key === 'graph' && <Flow job={job} all={all} go={go} show={show} large />}
          {key === 'api' && <Spec job={job} />}
          {key === 'destinations' && (
            <div className="optionList">
              {data.map(({ job: j, input }, idx) => (
                <button key={idx} onClick={() => go(j.id)}>
                  <Braces />
                  <span>
                    {j.num} {j.name}
                    <small>
                      {input[1]} · {input[0]}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
          {key === 'test' && <Trial all={all} id={id} go={go} />}
          {key === 'bind' && (
            <BindForm job={job} all={all} index={data} cancel={() => show('')} apply={editJob} />
          )}
          {['job', 'procedure', 'addStage', 'addJob'].includes(key) && (
            <EditForm
              kind={key}
              item={key === 'job' ? job : proc}
              cancel={() => show('')}
              submit={(v) => {
                if (key === 'job') editJob(v)
                else if (key === 'procedure') change((p) => Object.assign(p, v))
                else add(key === 'addStage', v)
              }}
            />
          )}
          {key === 'help' && (
            <>
              <p>51번 · React 기반 업무 절차 시안</p>
              <p>
                예시 데이터로 작업 간 연결을 확인할 수 있습니다. 저장, 게시, 실제 API 호출은 수행하지
                않습니다. 새로고침하면 처음 상태로 돌아갑니다.
              </p>
              <p>Ctrl / ⌘ + K로 다른 절차를 찾을 수 있습니다.</p>
            </>
          )}
          {key === 'settings' && (
            <div className="optionList">
              <button onClick={() => show('procedure')}>
                <PenLine />
                절차 정보 수정
              </button>
              <button onClick={() => show('history')}>
                <History />
                게시 기록
              </button>
              <button onClick={() => show('addJob', job.stage)}>
                <Plus />
                현재 단계에 작업 추가
              </button>
              <button onClick={() => show('reset')}>
                <Undo2 />
                시안 초기화
              </button>
            </div>
          )}
          {key === 'reset' && (
            <>
              <p>편집한 내용과 선택한 위치를 초기 상태로 돌립니다.</p>
              <div className="dialogActions">
                <button className="btn" onClick={() => show('')}>
                  취소
                </button>
                <button className="btn primary" onClick={() => window.location.reload()}>
                  초기화
                </button>
              </div>
            </>
          )}
          {key === 'history' && <p>이 절차의 게시 기록이 없습니다.</p>}
          {key === 'publish' && (
            <>
              <h3>{proc.name}</h3>
              <p>
                {stages.length}단계 · 작업 {all.length}개 · API 작업 {all.filter((j) => j.api).length}개
              </p>
              <div className="note">
                51번 시안에서는 게시 전 정보만 확인할 수 있습니다. 실제로 저장되거나 게시되지 않습니다.
              </div>
              <div className="dialogActions">
                <button className="btn" onClick={() => show('test')}>
                  시험해 보기
                </button>
                <button className="btn primary" onClick={() => show('')}>
                  편집으로 돌아가기
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
