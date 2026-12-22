import { useState, useEffect, useRef, useMemo, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  ChevronLeft,
  Braces,
  Workflow,
  History,
  Check,
  Play,
  FileSpreadsheet,
  FileUp,
  CircleHelp,
  Undo2,
  Redo2,
  SlidersHorizontal,
} from 'lucide-react'
import { Btn, IconBtn, Editable, logo, cls, Modal, Guided, useNarrow } from './ui.jsx'
import { examples, base, demo, plan, rawPlan, resetRows, idOf, kindFrom } from './model.mjs'
import { Outline, makeFlow, Canvas } from './flow.jsx'
import { GridDialog } from './table.jsx'
import { Edges, TraceDialog } from './trace.jsx'
import { Inspector } from './inspector.jsx'
import { Catalog, ApiDialog, ApiHome, StartDialog } from './library.jsx'
import { RunWizard, Records } from './trial.jsx'
import { RouteCanvas } from './Routes.jsx'
import { RuleInspector } from './Rules.jsx'
import { RouteTrial } from './TestRun.jsx'
import { capabilities, routed, jobOf } from './logic78.mjs'
const initial = (k) => ({
  p: base(k),
  d: demo(k),
  current: k === 'proof' || k === 'status' ? 'input' : 'lookup',
})
function parseHash() {
  const id = location.hash.slice(1)
  const unit = id.match(/^(branch|logs|work|evidence)-(job|stage)-(input|lookup|result|review)$/)
  if (unit && jobOf(base(kindFrom(unit[1])), unit[3])) return { kind: kindFrom(unit[1]), mode: 'run', id }
  const mode =
    ['run', 'job', 'stage', 'normal', 'failure', 'empty'].includes(id) || id.endsWith('-run')
      ? 'run'
      : {
          start: 'new',
          guide: 'guide',
          history: 'history',
          file: 'grid',
          api: 'apiHome',
          register: 'api',
          trace: 'trace',
          units: 'trace',
          result: 'result',
          table: 'grid',
        }[id] || ''
  return { kind: kindFrom(id.replace('-run', '')), mode, id }
}
function initialPick(id) {
  const unit = id.match(/^(branch|logs|work|evidence)-(job|stage)-(input|lookup|result|review)$/)
  if (unit) return { kind: unit[2], key: unit[3] }
  const kind = id === 'job' ? 'job' : id === 'stage' ? 'stage' : 'all'
  const scenario = { normal: 'normal', failure: 'fail', empty: 'empty' }[id]
  return { kind, key: kind === 'all' ? 'input' : 'lookup', scenario }
}
const hashId = (k, m) => '#' + (m === 'run' ? (k === 'sheet' ? 'run' : idOf(k) + '-run') : idOf(k))
function App() {
  const [{ mode, kind: k, id }] = useState(parseHash)
  const [trialPick, pickTrial] = useState(() => initialPick(id))
  const [pane, setPane] = useState(k === 'status' ? 'path' : 'api')
  const [kind, setKind] = useState(k),
    [banks, write] = useState(() =>
      Object.fromEntries(
        examples.map((x) => [
          x.key,
          {
            ...initial(x.key),
            ...(x.key === k && initialPick(id).kind !== 'all' && jobOf(base(k), initialPick(id).key)
              ? { current: initialPick(id).key }
              : {}),
          },
        ]),
      ),
    )
  const [modal, show] = useState(mode),
    [focusLink, setLink] = useState(null),
    [items, record] = useState([])
  const [offLeft, setOffLeft] = useState(false),
    [noRight, setNoRight] = useState(false),
    [focus, zoom] = useState(false),
    [large, setLarge] = useState(false),
    [side, slide] = useState('')
  const [links, showLinks] = useState(true),
    [collapsed, compact] = useState(false),
    [message, toast] = useState('')
  const mid = useNarrow(1160),
    small = useNarrow(910)
  const { p, d, current } = banks[kind]
  const t = useMemo(() => plan(p, d), [p, d])
  const r = useMemo(() => rawPlan(p, d), [p, d])
  const flow = useMemo(() => makeFlow(p, d, t), [p, d, t])
  const left = !focus && (mid ? side === 'left' : !offLeft && !large),
    right = !focus && (small ? side === 'right' : !noRight)
  const overlay = (mid && side === 'left') || (small && side === 'right')
  const [hist, setHist] = useState({ prev: [], after: [] })
  const switchRef = useRef(null),
    container = useRef(null)
  function stamp(v) {
    toast(v)
  }
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => toast(''), 2900)
    return () => clearTimeout(t)
  }, [message])
  useEffect(() => {
    slide('')
    setLarge(false)
  }, [small, mid])
  useEffect(() => {
    const sync = () => {
      const { kind, mode, id } = parseHash()
      setPane(kind === 'status' ? 'path' : 'api')
      const pick = initialPick(id)
      if (pick.kind !== 'all' && jobOf(base(kind), pick.key))
        write((b) => ({ ...b, [kind]: { ...b[kind], current: pick.key } }))
      pickTrial(pick)
      setKind(kind)
      show(mode)
      slide('')
      zoom(false)
      setHist({ prev: [], after: [] })
    }
    window.addEventListener('hashchange', sync)
    const stop = (e) => {
      e.preventDefault()
    }
    window.addEventListener('drop', stop)
    window.addEventListener('dragover', stop)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('drop', stop)
      window.removeEventListener('dragover', stop)
    }
  }, [])
  useEffect(() => {
    function key(e) {
      if (modal || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (side) slide('')
        else if (focus) zoom(false)
        else if (large) setLarge(false)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [modal, side, focus, large])
  useLayoutEffect(() => {
    if (!overlay) return
    const entry = container.current?.querySelector(side === 'left' ? '.outline77' : '.pane77')
    const prev = document.activeElement
    if (!entry) return
    const btns = () =>
      [
        ...entry.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled])'),
      ].filter((a) => a.getClientRects().length)
    btns()[0]?.focus({ preventScroll: true })
    const handle = (e) => {
      if (e.key !== 'Tab' || document.querySelector('dialog[open]')) return
      const list = btns()
      if (!list.length) return
      if (e.shiftKey && document.activeElement === list[0]) {
        e.preventDefault()
        list.at(-1).focus()
      } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
        e.preventDefault()
        list[0].focus()
      }
    }
    document.addEventListener('keydown', handle)
    return () => {
      document.removeEventListener('keydown', handle)
      if (prev?.isConnected) prev.focus({ preventScroll: true })
    }
  }, [overlay, side])
  function route(k, what = '') {
    try {
      history.replaceState(null, '', hashId(k, what))
    } catch {}
  }
  function close() {
    show('')
    route(kind)
  }
  function select(key, tab = '') {
    setPane(tab || (kind === 'status' ? 'path' : routed(p) && capabilities(p, key) ? 'path' : 'api'))
    write((b) => ({ ...b, [kind]: { ...b[kind], current: key } }))
    zoom(false)
    setNoRight(false)
    slide(small ? 'right' : '')
  }
  function open(w) {
    if (w === 'editSource') {
      close()
      select('input')
      return
    }
    setLink(null)
    show(w)
  }
  function start() {
    startScope('all', current)
  }
  function syncPick({ kind: size, key, scenario }) {
    if (size !== 'all') {
      write((b) => ({ ...b, [kind]: { ...b[kind], current: key } }))
      const hash = kind === 'status' && key === 'lookup' ? size : [idOf(kind), size, key].join('-')
      try {
        history.replaceState(null, '', '#' + hash)
      } catch {}
    } else if (kind === 'status' && size === 'all' && ['normal', 'empty', 'fail'].includes(scenario)) {
      try {
        history.replaceState(null, '', '#' + (scenario === 'fail' ? 'failure' : scenario))
      } catch {}
    } else route(kind, 'run')
  }
  function startScope(size, key, scenario) {
    const pick = { kind: size, key: key || current, scenario }
    pickTrial(pick)
    syncPick(pick)
    show('run')
  }
  function go(k, m = '') {
    setPane(k === 'status' ? 'path' : 'api')
    pickTrial({ kind: 'all', key: 'input' })
    setKind(k)
    route(k, m)
    show(m)
    slide('')
    setLarge(false)
    setNoRight(false)
    zoom(false)
    setHist({ prev: [], after: [] })
  }
  function storeDraft(item) {
    setHist((h) => ({ prev: [...h.prev.slice(-11), banks[kind]], after: [] }))
    write((b) => ({ ...b, [kind]: { ...b[kind], ...item } }))
  }
  function remember(next) {
    const list = next ? hist.after : hist.prev,
      other = next ? hist.prev : hist.after
    if (!list.length) return
    const update = list[list.length - 1]
    write((b) => ({ ...b, [kind]: update }))
    setHist(
      next
        ? { prev: [...other, banks[kind]], after: list.slice(0, -1) }
        : { prev: list.slice(0, -1), after: [...other, banks[kind]] },
    )
  }
  function change(ch, clear = false) {
    const track =
      clear &&
      (ch.id !== undefined || ch.date !== undefined || ch.header !== undefined || ch.sheet !== undefined)
    storeDraft({ p: { ...p, ...ch }, d: track ? resetRows(d) : d })
  }
  function setD(val) {
    storeDraft({ d: val })
  }
  function update(p, d, key) {
    storeDraft({ p, d, current: key || current })
    close()
    stamp('이 탭에 설정을 적용했습니다.')
  }
  function create(a, b) {
    write((all) => ({ ...all, [a.kind]: { p: a, d: b, current: 'input' } }))
    go(a.kind, a.kind === 'sheet' ? 'grid' : '')
    if (small && a.kind !== 'sheet') slide('right')
  }
  function toggleRight() {
    if (focus) zoom(false)
    if (small) slide(right ? '' : 'right')
    else setNoRight(!noRight)
  }
  function toggleLeft() {
    if (focus) zoom(false)
    if (mid) slide(left ? '' : 'left')
    else {
      setLarge(false)
      setOffLeft(left)
    }
  }
  function chooseEdge(l) {
    setLink(l)
    show('edges')
  }
  const ctx = {
    p,
    d,
    t,
    r,
    current,
    flow,
    open,
    select,
    patch: change,
    setD,
    start,
    go,
    kind,
    changeUsage: () => open('usage'),
    pane,
    setPane,
    trialPick,
    syncPick,
    testOne: (key) => startScope('job', key),
    testStage: (key) => startScope('stage', key),
    startScope,
  }
  const code = { status: '78-01', sheet: '78-02', raw: '78-04', proof: '78-07' }[kind]
  const Graph = routed(p) ? RouteCanvas : Canvas
  const Editor = kind === 'status' || (capabilities(p, current) && pane !== 'api') ? RuleInspector : Inspector
  const Tester = kind === 'status' || trialPick.kind !== 'all' ? RouteTrial : RunWizard
  return (
    <div className="wb76 wb77" ref={container}>
      <div className="app76">
        <header className="top top77">
          <button
            className="brand brand77"
            type="button"
            aria-label="EES Workflow · 절차 목록"
            onClick={() => open('list')}
          >
            <img width="30" height="30" src={logo} alt="" />
            <b>
              EES <span>Workflow</span>
            </b>
          </button>
          <nav aria-label="업무 메뉴">
            <button className="on" aria-current="page" onClick={() => open('list')}>
              <Workflow size={18} />
              업무 절차
            </button>
            <button onClick={() => open('apiHome')}>
              <Braces size={18} />
              API 등록
            </button>
            <button aria-label="실행 기록" onClick={() => open('history')}>
              <History size={18} />
              실행 기록{items.length > 0 && <i aria-hidden="true">{items.length}</i>}
            </button>
          </nav>
          <div className="fill" />
          <div className="top-end">
            <button className="stamp stamp77" onClick={() => open('guide')}>
              <b>{code}</b>
              <span>시안 · 저장·실행 안 됨</span>
            </button>
            <Btn className="guide77" icon={CircleHelp} small onClick={() => open('guide')}>
              사용 안내
            </Btn>
            <IconBtn
              className="helpMobile77"
              label="사용 안내"
              icon={CircleHelp}
              onClick={() => open('guide')}
            />
          </div>
        </header>
        <main className="screen76 main77">
          <div className="workbar workbar77">
            <button className="back77" onClick={() => open('list')}>
              <ChevronLeft size={16} />
              절차 목록
            </button>
            <span className="divide77" />
            <button type="button" className="scope77" onClick={() => open('list')}>
              <span>EMS</span>
              <span>{p.category}</span>
            </button>
            <h1>
              <Editable
                value={p.title}
                maxLength={38}
                onChange={(v) => v.trim() && change({ title: v.trim() })}
                placeholder="업무 절차 이름"
                label="업무 절차 이름"
              />
            </h1>
            <IconBtn
              className="listMobile77"
              label="다른 업무 절차 열기"
              icon={ChevronDown}
              onClick={() => open('list')}
            />
            <div className="fill" />
            <div className="tools77">
              <IconBtn
                className="undo77"
                label="실행 취소"
                icon={Undo2}
                disabled={!hist.prev.length}
                onClick={() => remember(false)}
              />
              <IconBtn
                className="undo77"
                label="다시 실행"
                icon={Redo2}
                disabled={!hist.after.length}
                onClick={() => remember(true)}
              />
              {kind === 'status' ? (
                <Btn
                  className="inputAction77"
                  icon={SlidersHorizontal}
                  onClick={() => select('input', 'data')}
                >
                  입력값 설정
                </Btn>
              ) : (
                <Btn
                  className="inputAction77"
                  icon={kind === 'sheet' ? FileSpreadsheet : FileUp}
                  onClick={() => (kind === 'sheet' ? open('grid') : select('input'))}
                >
                  {kind === 'sheet' ? '점검표 설정' : '파일 설정'}
                </Btn>
              )}
              <Btn primary className="trialAction77" icon={Play} onClick={start}>
                시험 실행
              </Btn>
            </div>
          </div>
          <div
            className={cls(
              'desk desk77',
              left && 'has-left',
              right && 'has-right',
              large && 'big77',
              focus && 'focus77',
            )}
          >
            {overlay && <button className="screenShade77" aria-label="패널 닫기" onClick={() => slide('')} />}
            {left && <Outline {...ctx} close={() => slide('')} mobile={mid} create={() => open('new')} />}
            <Graph
              key={kind}
              {...ctx}
              left={left}
              right={right}
              toggleRight={toggleRight}
              toggleLeft={toggleLeft}
              focus={focus}
              toggleFocus={() => {
                zoom(!focus)
                slide('')
              }}
              links={links}
              showLinks={showLinks}
              collapsed={collapsed}
              compact={compact}
              selectLink={chooseEdge}
            />
            {right && (
              <Editor
                key={kind + current}
                {...ctx}
                big={large}
                setBig={setLarge}
                small={small}
                close={toggleRight}
              />
            )}
          </div>
        </main>
      </div>
      {modal === 'guide' && (
        <Guided kind={kind} close={close} go={go} create={() => open('new')} reset={() => open('reset')} />
      )}
      {modal === 'reset' && (
        <Modal
          size="sm"
          title="연습 절차 초기화"
          close={close}
          foot={
            <>
              <Btn className="flat" onClick={close}>
                취소
              </Btn>
              <div className="fill" />
              <Btn
                primary
                onClick={() => {
                  write((b) => ({ ...b, [kind]: initial(kind) }))
                  go(kind)
                  stamp('연습 절차를 처음 상태로 돌렸습니다.')
                }}
              >
                초기화
              </Btn>
            </>
          }
        >
          이 탭에서 해당 절차에 적용한 변경과 선택한 파일을 지웁니다. 실행 기록은 그대로 둡니다.
        </Modal>
      )}
      {modal === 'list' && <Catalog {...ctx} close={close} create={() => open('new')} />}
      {['new', 'usage'].includes(modal) && (
        <StartDialog kind={kind} replace={modal === 'usage'} create={create} close={close} />
      )}
      {modal === 'apiHome' && (
        <ApiHome
          kind={kind}
          select={(k) => {
            if (k === 'status') {
              go(k)
              write((b) => ({ ...b, status: { ...b.status, current: 'input' } }))
              setPane('data')
              if (small) slide('right')
            } else go(k, 'api')
          }}
          close={close}
        />
      )}
      {modal === 'api' && (
        <ApiDialog
          {...ctx}
          close={close}
          apply={(a) => {
            setPane('api')
            update(a, d, 'lookup')
            setNoRight(false)
            if (small) slide('right')
          }}
        />
      )}
      {['grid', 'file', 'issues'].includes(modal) && (
        <GridDialog
          {...ctx}
          close={close}
          focus={modal === 'issues' ? 'issue' : modal === 'file' ? 'file' : 'all'}
          apply={update}
        />
      )}
      {['trace', 'result'].includes(modal) && (
        <TraceDialog {...ctx} close={close} apply={update} results={modal === 'result'} />
      )}
      {modal === 'edges' && (
        <Edges
          {...ctx}
          focus={focusLink}
          close={close}
          choose={(k) => {
            close()
            select(k)
          }}
        />
      )}
      {modal === 'run' && (
        <Tester
          key={kind + trialPick.kind + trialPick.key}
          {...ctx}
          close={close}
          source={p}
          editTask={(key, tab) => {
            close()
            select(key, tab)
          }}
          record={(item) => record((a) => [item, ...a.slice(0, 19)])}
        />
      )}
      {modal === 'history' && <Records items={items} close={close} start={start} />}
      {!!message && !modal && (
        <div className="toast77" role="status">
          <Check size={16} />
          {message}
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
