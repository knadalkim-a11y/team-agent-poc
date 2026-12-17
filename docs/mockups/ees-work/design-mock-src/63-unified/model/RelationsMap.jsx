import {MapHeader} from '../Workspace.jsx'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  Network,
  PanelsTopLeft,
  Layers,
  SearchX,
  PanelLeft,
  Maximize2,
  Minimize2,
  ChevronRight,
  ChevronLeft,
  PanelRightClose,
  PanelRightOpen,
  ListTree,
  List,
  SlidersHorizontal,
  Workflow,
  Star,
  X,
  GitFork,
} from 'lucide-react'
import { Icon, useBox, SearchBox, Modal } from './common'
import { useK, Pick, Purpose } from './Kits'
import { RegisterButton } from './Registration'
import { GraphTabs, ProcIcon, stats, useSearch } from './Journey'
import { knowledge as k, lenses } from '../knowledge.js'
import { categories } from './plant'
import { topics, browse, normalizeSearch } from './business'
import { context, scenes, resolveScene, stageChoice, linkedTo } from './perspective'
import GraphCanvas from './GraphCanvas'
import MapPanels from './MapPanels'

function Picker({ group, subject, select, close, pins, query = '', proc }) {
  const [key, search] = useState(query),
    [system, scope] = useState(''),
    [saved, fav] = useState(false)
  const [purpose, category] = useState(group),
    [limit, more] = useState(35)
  const rows = useMemo(
    () => browse(k, { subject, purpose, query: key, system, saved }, pins),
    [subject, purpose, key, system, saved, pins],
  )
  useEffect(() => more(35), [subject, purpose, key, system, saved])
  return (
    <Modal
      title={subject ? topics[subject].name + ' 관련 절차' : '절차 찾아보기'}
      close={close}
      className="rPicker"
    >
      <div className="rOptions">
        <SearchBox
          value={key}
          set={search}
          placeholder="절차, 단계, 작업, API 검색"
          data-first
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && rows.length) select(rows[0])
          }}
        />
        <div>
          <Pick
            label="업무 목적"
            empty="모든 목적"
            items={Object.values(categories)}
            chosen={purpose}
            onChange={category}
          />
          <Pick
            label="시스템"
            empty="모든 시스템"
            items={lenses.system.groups}
            chosen={system}
            onChange={scope}
          />
          <Icon active={saved} aria-pressed={saved} label="즐겨찾기만 보기" onClick={() => fav((v) => !v)}>
            <Star size={17} fill={saved ? 'currentColor' : 'none'} />
          </Icon>
        </div>
        <span aria-live="polite">절차 {rows.length}개</span>
      </div>
      <div className="rOptionsList">
        {rows.slice(0, limit).map(({ proc: p, hit }) => (
          <button
            key={p.id}
            className="rMatch"
            aria-current={p.id === proc.id ? 'true' : undefined}
            onClick={() => select({ proc: p, hit })}
          >
            <ProcIcon proc={p} />
            <span>
              <b>{p.name}</b>
              <small>
                {p.system} · {hit ? hit.no + ' ' + hit.name : stats(p)}
              </small>
            </span>
            <Purpose id={p.category} compact />
            <ChevronRight size={15} />
          </button>
        ))}
        {rows.length > limit && (
          <button className="btn outline rWide" onClick={() => more(limit + 35)}>
            더 보기 · {limit} / {rows.length}
          </button>
        )}
        {!rows.length && (
          <div className="jNone">
            <SearchX size={21} />
            일치하는 절차가 없습니다.
            <button
              className="jLink"
              onClick={() => {
                search('')
                scope('')
                category('')
                fav(false)
              }}
            >
              초기화
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function Find({ proc, subject, scope, select, more }) {
  const [q, find] = useState(''),
    [index, mark] = useState(0)
  const el = useRef(null)
  const field = useSearch()
  const matches = useMemo(() => {
    if (!normalizeSearch(q)) return []
    if (!scope) return browse(k, { subject, query: q })
    const key = normalizeSearch(q)
    return k.byProc[proc.id]
      .filter(({ job, tid }) => {
        const api = k.tasks[tid]?.operation
        if (/^\d+(단계)?$/.test(key)) return job.stageNo === Number.parseInt(key, 10)
        if (/^\d+\.\d+$/.test(key)) return job.no === key
        return [job.name, job.stageName, api?.path, api?.name].some((v) => normalizeSearch(v).includes(key))
      })
      .map(({ job }) => ({ proc, hit: job }))
  }, [q, subject, scope, proc])
  const open = Boolean(normalizeSearch(q))
  function reset() {
    find('')
    mark(0)
  }
  function choose(row) {
    reset()
    select(row)
  }
  useEffect(() => {
    function outside(e) {
      if (!el.current?.contains(e.target)) reset()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [])
  useEffect(() => {
    if (open) el.current.querySelector('.rMatch.on')?.scrollIntoView({ block: 'nearest' })
  }, [index, open])
  function keydown(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      reset()
      e.stopPropagation()
      e.preventDefault()
    }
    if (e.key === 'Enter' && matches[index]) choose(matches[index])
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      mark(Math.max(0, Math.min(matches.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))))
    }
  }
  return (
    <div className="rFind" ref={el}>
      <SearchBox
        inputRef={field}
        value={q}
        set={(s) => {
          find(s)
          mark(0)
        }}
        shortcut="/"
        aria-expanded={open}
        aria-controls={open ? 'relation-matches' : undefined}
        placeholder={scope ? '단계 번호, 작업, API 검색' : '절차, 단계, 작업, API 검색'}
        onKeyDown={keydown}
      />
      {open && (
        <div className="rHits" id="relation-matches">
          <strong aria-live="polite">
            {scope ? '작업' : '절차'} {matches.length}개
          </strong>
          <div>
            {matches.map((r, i) => (
              <button
                className={'rMatch ' + (i === index ? 'on' : '')}
                key={r.proc.id + ':' + i}
                onClick={() => choose(r)}
              >
                <ProcIcon proc={r.proc} />
                <span>
                  <b>{scope ? r.hit.no + ' ' + r.hit.name : r.proc.name}</b>
                  <small>
                    {scope
                      ? r.hit.stageNo + '단계 · ' + r.hit.stageName
                      : r.hit
                        ? r.hit.no + ' ' + r.hit.name
                        : categories[r.proc.category].name + ' · ' + r.proc.system + ' · ' + stats(r.proc)}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
          {!matches.length && <p>일치하는 {scope ? '작업이' : '절차가'} 없습니다.</p>}
          {!scope && (
            <button
              className="jLink"
              onClick={() => {
                more({ group: '', query: q })
                reset()
              }}
            >
              <SlidersHorizontal size={16} />
              검색 결과 필터
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function RelationsMap({
  mode,
  pid,
  option = '',
  subject = '',
  pins,
  togglePin,
  menu,
  draft,
  setDraft,
  full,
  setFull,
  route,
}) {
  const nav = useK(),
    proc = k.procs[pid],
    scope = mode === 'outline'
  const scene = resolveScene(pid, option)
  const model = context(),
    { place, stage, stages } = stageChoice(proc, option)
  const gate = mode === 'home' ? model.events.find((g) => g.id === option) : null
  const [ref, { w, h }] = useBox()
  const [sheet, open] = useState(false)
  const [picker, more] = useState(null)
  const [folded, fold] = useState(false)
  const [showData, toggle] = useState(true)
  const [technical, display] = useState(false)
  const [port, point] = useState('')
  useEffect(() => {
    point('')
  }, [pid, mode, option])
  const dock = w >= 1010,
    aside = dock && !folded
  const gateKey = gate ? 'handoff-' + gate.from + '-' + gate.to : null
  const activeKey = gateKey || (scope ? (place ? 'job.' + place.job.id : 'step.' + stage.order) : pid)
  const count = subject ? browse(k, { subject }).length : k.procedures.length
  const center = k.procs[pid]
  const openItem = (id) => nav.outline(pid, id, true)
  const selectStage = (n) => openItem('step.' + n)
  const inspect = () => {
    fold(false)
    open(!dock)
  }
  const chooseProc = (id) => {
    if (subject) nav.byTopic(subject, id, true)
    else {
      const known = scenes.some((t) => t.steps.includes(id))
      const keep = scene.steps.includes(id) || !known
      route(['home', id, keep && scene !== scenes[0] ? 'path.' + scene.id : undefined], true)
    }
  }
  function select({ proc: p, hit }) {
    more(null)
    if (hit) nav.outline(p.id, hit.id, scope)
    else if (scope) nav.outline(p.id)
    else chooseProc(p.id)
    if (hit || !dock) inspect()
  }
  function act(node) {
    if (node.kind === 'purpose' || node.kind === 'subject')
      return more({ group: node.kind === 'subject' ? '' : node.category })
    if (node.kind === 'root') return nav.home(proc.id)
    if (node.kind === 'stage') {
      selectStage(node.stage.order)
      if (!dock && node.stage.id === stage.id) inspect()
      return
    }
    if (node.kind === 'job') openItem(node.position.jobId)
    if (node.kind === 'gate') route(['home', node.gate.from, node.gate.id], true)
    if (node.kind === 'role' || node.kind === 'procedure') chooseProc(node.proc.id)
    inspect()
  }
  useEffect(() => {
    open(false)
    more(null)
  }, [mode, dock])
  useEffect(() => {
    function key(e) {
      if (
        e.key !== 'Escape' ||
        document.querySelector('dialog[open]') ||
        e.defaultPrevented ||
        e.target.closest('input,textarea,select')
      )
        return
      if (gate) chooseProc(pid)
      else if (scope && place) selectStage(stage.order)
      else if (scope || subject) nav.home(pid)
      else if (full) setFull(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const details = (
    <MapPanels
      key={[mode, pid, subject, option].join(':')}
      {...{ proc, mode, subject, option, gate, pins, togglePin, openItem, point }}
      select={chooseProc}
    />
  )
  const extra = scope ? (
    <button className="rReturn" onClick={() => nav.home(proc.id)}>
      <ChevronLeft size={16} />
      업무 관계
    </button>
  ) : (
    <button className="rReturn" onClick={() => more({ group: '' })}>
      <List size={16} />
      전체 절차 {count}개
    </button>
  )
  return (
    <div
      className={'view jView jMap rMap ' + (scope ? 'rScope ' : '') + (h < 490 ? 'rShort' : '')}
      ref={ref}
    >
      <MapHeader {...{menu,full,setFull}} />
<div className="jBody">
        <div className="jScene rScene">
          <div className="rControls">
            {scope && (
              <button className="rCrumb" onClick={() => more({ group: '' })}>
                <ProcIcon proc={center} size={16} />
                <b>{proc.name}</b>
                <ChevronRight size={14} />
              </button>
            )}
            <Find key={mode + subject} {...{ proc, subject, scope, select, more }} />
            {!scope && (
              <Icon label="절차 필터" className="rFilter" onClick={() => more({ group: '' })}>
                <SlidersHorizontal size={17} />
              </Icon>
            )}
            <div className="push" />
            {mode === 'home' ? (
              <Pick
                className="rScenario"
                label="대표 인계 경로"
                chosen={scene.id}
                items={scenes}
                onChange={(v) => {
                  const sc = scenes.find((t) => t.id === v)
                  route(['home', sc.steps[sc.steps.length === 3 ? 1 : 0], 'path.' + v])
                }}
              />
            ) : subject ? (
              <Pick
                className="rSubject"
                label="그래프의 업무 대상"
                chosen={subject}
                items={Object.values(topics)}
                onChange={(v) => nav.byTopic(v, pid, true)}
              />
            ) : (
              <>
                <Pick
                  label="단계 선택"
                  className="rStageJump"
                  chosen={String(stage.order)}
                  items={stages.map((s) => ({ id: String(s.order), name: s.order + '단계 · ' + s.name }))}
                  onChange={(v) => selectStage(Number(v))}
                />
                <button
                  className="rTechnicalButton"
                  aria-label="API 이름 표시"
                  title="작업명과 호출 API 이름 전환"
                  aria-pressed={technical}
                  onClick={() => display((t) => !t)}
                >
                  API
                </button>
                {place && linkedTo(place).length > 0 && (
                  <Icon
                    className="rFilter"
                    active={showData}
                    aria-pressed={showData}
                    label="입출력 연결선"
                    onClick={() => toggle((v) => !v)}
                  >
                    <Workflow size={17} />
                  </Icon>
                )}
              </>
            )}
            {!scope && (
              <div className="rModes">
                <Icon
                  label="관계 그래프"
                  active
                  aria-pressed
                  onClick={() =>
                    scope ? nav.outline(pid) : subject ? nav.byTopic(subject, pid) : nav.home(pid)
                  }
                >
                  <Network size={17} />
                </Icon>
                <Icon label="분류 트리" onClick={() => nav.tree(pid, subject)}>
                  <ListTree size={18} />
                </Icon>
                <Icon label="절차 목록" onClick={() => nav.tree(pid, subject, true)}>
                  <List size={18} />
                </Icon>
              </div>
            )}
            {dock && folded && (
              <Icon label="상세 열기" className="rExpand rFilter" onClick={inspect}>
                <PanelRightOpen size={17} />
              </Icon>
            )}
          </div>
          <GraphCanvas
            key={mode}
            {...{
              mode,
              proc,
              subject,
              option,
              act,
              showData,
              activeKey,
              selectStage,
              extra,
              technical,
              port,
            }}
          />
          {!dock && (
            <button className="rUnder" onClick={inspect}>
              {gate ? <GitFork size={16} /> : <ProcIcon proc={proc} size={14} />}
              <b>
                {gate ? gate.condition : place && scope ? place.job.no + ' ' + place.job.name : proc.name}
              </b>
              <span>{gate ? '조건 보기' : scope ? '상세 보기' : stats(proc)}</span>
              <ChevronRight size={16} />
            </button>
          )}
        </div>
        {aside && (
          <aside className="jPane rPane" aria-label="선택 정보">
            <div className="rHeading">
              {gate ? <GitFork size={16} /> : scope ? <Layers size={16} /> : <PanelsTopLeft size={16} />}
              <b>{gate ? '관계 상세' : scope ? (place ? '작업 상세' : '단계 상세') : '업무 절차'}</b>
              <div className="push" />
              {(gate || scope || subject) && (
                <Icon
                  label="상위 보기"
                  onClick={() => (scope && place ? selectStage(stage.order) : nav.home(pid))}
                >
                  <X size={17} />
                </Icon>
              )}
              <Icon label="상세 접기" onClick={() => fold(true)}>
                <PanelRightClose size={17} />
              </Icon>
            </div>
            <div className="rScroll" key={[pid, option, subject].join('/')}>
              {details}
            </div>
          </aside>
        )}
        {!dock && sheet && (
          <Modal
            className="jSlide rMobile"
            title={gate ? '인계 조건' : scope ? (place ? '작업 상세' : '단계 상세') : '절차 미리보기'}
            close={() => open(false)}
          >
            {details}
          </Modal>
        )}
        {picker && <Picker {...{ ...picker, subject, proc, pins, select }} close={() => more(null)} />}
      </div>
    </div>
  )
}
