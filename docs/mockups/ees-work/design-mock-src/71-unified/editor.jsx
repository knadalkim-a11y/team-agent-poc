import { First } from './first.jsx'
import { ApiTrail } from '@app/connections/Panel.jsx'
import { Workflow } from 'lucide-react'
import { ExampleButton } from './examples.jsx'
import { Braces } from 'lucide-react'
import React, { useLayoutEffect, useEffect, useRef } from 'react'
import {
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Undo2,
  Redo2,
  Play,
  Save,
  Check,
  MoreHorizontal,
  Plus,
  ClipboardPaste,
  FilePlus2,
  BookOpen,
  FolderOpen,
  Pencil,
  ChevronDown,
  ListTree,
  ArrowRight,
  Eye,
  Database,
  AlertCircle,
  Layers,
  SlidersHorizontal,
  FileText,
} from 'lucide-react'
import { Glyph, IconBtn, summaryText, unit } from './common.jsx'
import { Inspector } from './inspector.jsx'

const num = (n) => String(n + 1).padStart(2, '0')
export function Outline({ app }) {
  const g = app.gs
  function select(stage) {
    app.setDrawer(false)
    g.collapse((ids) => ids.filter((id) => id !== stage.id))
    if (stage.jobs.length) g.pick(stage.jobs[0].id, false)
    g.setFly({ id: stage.id })
  }
  return (
    <>
      {!g.doc.entryForm && (
        <div className="k-group g-outline">
          <div className="k-grtitle">
            <ListTree size={15} />
            절차 구성
            <span className="grow" />
            <span>{g.doc.stages.length}단계</span>
          </div>
          {g.doc.stages.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-current={s.id === g.current?.stage.id ? 'step' : undefined}
              onClick={() => select(s)}
            >
              <span>{num(i)}</span>
              <span className="ell">{s.name}</span>
              <small>{s.jobs.length}</small>
            </button>
          ))}
        </div>
      )}
      <div className="k-group">
        {g.registry.some((r) => app.route.scope.includes(r.doc.system)) && (
          <button
            className="k-saved"
            onClick={() => {
              app.setDrawer(false)
              g.show('shelf')
            }}
          >
            <BookOpen size={16} />
            등록한 절차
            <span className="grow" />
            {g.registry.filter((r) => app.route.scope.includes(r.doc.system)).length}
          </button>
        )}
        <button
          className="k-saved"
          onClick={() => {
            app.setDrawer(false)
            g.show('library')
          }}
        >
          <FolderOpen size={16} />
          저장한 초안
          <span className="grow" />
          {g.library.length || ''}
        </button>
        <button
          className="k-saved"
          onClick={() => {
            app.setDrawer(false)
            g.switchDoc(app, null, 'blank')
          }}
        >
          <FilePlus2 size={16} />새 절차 작성
        </button>
      </div>
    </>
  )
}
function Top({ app, ScopeButton }) {
  const g = app.gs
  return (
    <header className="k-top bar g-top">
      {!app.showNav && !app.narrow && (
        <>
          <IconBtn label="메뉴 펼치기" icon={PanelLeft} onClick={app.toggleNav} />
          <ScopeButton app={app} mini />
          <span className="rule" />
        </>
      )}
      <IconBtn
        label="업무 절차 목록으로"
        icon={ChevronLeft}
        size={19}
        onClick={() => app.home('guide')}
      />
      <h1>{g.doc.entryForm ? '절차 등록' : '절차 편집'}</h1>
      <ExampleButton app={app} />
      {!app.showNav && !app.narrow && (
        <small className="g-caution">71번 시안 · 사내 저장·실행 안 됨</small>
      )}
      <div className="grow" />
      {!g.doc.entryForm && (
        <button
          className="btn n-new-api"
          aria-label="흐름 보기"
          title="이 절차의 연결 보기"
          onClick={() => g.show('flow')}
        >
          <Workflow size={16} />
          <span>흐름 보기</span>
        </button>
      )}
      {g.doc.entryForm && !app.showNav && (
        <button className="btn n-new-api" aria-label="저장한 초안" onClick={() => g.show('library')}>
          <FolderOpen size={15} />
          <span>저장한 초안</span>
        </button>
      )}
      <span className="g-kbd">
        <IconBtn label="실행 취소" icon={Undo2} disabled={!g.canUndo} onClick={g.undo} />
        <IconBtn label="다시 실행" icon={Redo2} disabled={!g.canRedo} onClick={g.redo} />
      </span>
      <button
        className="btn g-save"
        onClick={() => g.save(app)}
        aria-label={g.clean ? '초안 저장됨' : '초안 저장'}
        title={g.clean ? '저장한 초안' : '이 브라우저에 초안 저장'}
      >
        {g.clean ? <Check size={16} /> : <Save size={16} />}
        <span>{g.clean ? '저장됨' : '초안 저장'}</span>
      </button>
      {!g.doc.entryForm && (
        <>
          <button className="btn w-runbtn" onClick={() => g.show('trial')}>
            <Play size={15} fill="currentColor" />
            시험 실행
          </button>
          <button
            className="btn primary w-publishbtn"
            aria-label={g.currentEdition ? '등록본 보기' : '절차 등록'}
            onClick={() =>
              g.currentEdition ? g.show('published', { edition: g.registered }) : g.show('publish')
            }
          >
            {g.currentEdition ? (
              <>
                <Check size={15} />
                {g.registered.version}판 등록됨
              </>
            ) : (
              <>
                <span>절차 </span>등록
              </>
            )}
          </button>
        </>
      )}
      <IconBtn label="절차 더보기" size={19} icon={MoreHorizontal} onClick={() => g.show('menu')} />
    </header>
  )
}
function Job({ g, step }) {
  const { job: j, problem } = step,
    selected = g.current?.job.id === j.id
  return (
    <div className="g-jobline">
      <button
        className="g-card"
        aria-pressed={selected}
        onClick={() => g.pick(j.id, true, false)}
        data-jid={j.id}
        data-kind={j.kind}
      >
        <Glyph
          kind={j.workIcon ? j.workIcon : j.kind === 'api' && j.mode !== 'once' ? 'history' : j.kind}
          size={20}
        />
        <span className="g-cardtext">
          <span className="g-jobname">
            <span>{step.number}</span>
            <strong>{j.name || '작업 이름 입력'}</strong>
          </span>
          <span className="g-jobmeta">
            {j.kind === 'linked' ? <ApiTrail node={j} catalog={g.catalog} /> : summaryText(step)}
          </span>
        </span>
        <span className="g-indicator">
          {problem ? (
            <span className="g-flaw">
              <AlertCircle size={14} />
              설정 필요
            </span>
          ) : (
            <span className={['work', 'linked'].includes(j.kind) ? 'w-done' : ''}>
              {j.kind === 'work'
                ? step.issues
                  ? '확인 ' + step.issues + '건'
                  : '연결 · ' + unit(step)
                : j.kind === 'linked'
                  ? 'API ' +
                    j.api_connections.length +
                    '개' +
                    (j.human_confirmation !== false ? ' · 확인' : '')
                  : unit(step)}
            </span>
          )}
          <ChevronRight size={16} />
        </span>
      </button>
    </div>
  )
}
function Stage({ stage, i, g }) {
  const hidden = g.fold.includes(stage.id)
  const expand = () =>
    g.collapse((ids) => (hidden ? ids.filter((x) => x !== stage.id) : [...ids, stage.id]))
  const steps = g.plan.steps.filter((s) => s.stage === stage)
  return (
    <section className={'g-stage' + (hidden ? ' collapsed' : '')} data-jid={stage.id}>
      <div className="g-stagetop">
        <button
          onClick={expand}
          className="g-heading"
          aria-expanded={!hidden}
          title={num(i) + ' ' + stage.name + (hidden ? ' 펼치기' : ' 접기')}
        >
          <span className="g-number">{num(i)}</span>
          <strong>{stage.name}</strong>
          <ChevronDown size={16} />
        </button>
        {hidden && <small>{steps.length}개</small>}
        <div className="grow" />
        <button
          className="g-quiet"
          onClick={() => g.show('add', { stage: stage.id })}
          aria-label={stage.name + ' 작업 추가'}
        >
          <Plus size={15} />
          작업 추가
        </button>
        <IconBtn
          icon={MoreHorizontal}
          label={stage.name + ' 단계 편집'}
          onClick={() => g.show('stage', { stage: stage.id })}
        />
      </div>
      {!hidden && (
        <div className="g-rows">
          {steps.map((step) => (
            <Job g={g} key={step.job.id} step={step} />
          ))}
          {!steps.length && (
            <button className="g-newrow" onClick={() => g.show('add', { stage: stage.id })}>
              <Plus size={16} />첫 작업 추가
            </button>
          )}
        </div>
      )}
    </section>
  )
}
function Document({ app }) {
  const g = app.gs,
    { doc, plan } = g
  return (
    <section className="g-document" aria-label="절차 작성">
      <div className="g-page">
        <div className="g-docinfo">
          <div className="g-subline">
            <span>{doc.system}</span>
            <i />
            {doc.category}
            <i />
            {g.currentEdition
              ? '등록 ' + g.registered.version + '판'
              : g.clean
                ? '저장한 초안'
                : g.registered
                  ? '수정 중'
                  : '초안'}
            <span className="grow" />
            <span className="g-steps">
              {doc.stages.length}단계 · 작업 {plan.steps.length}개
            </span>
          </div>
          <div className="g-titlerow">
            <button
              className="g-title"
              onClick={() => g.show('basic')}
              aria-label={(doc.name || '새 업무 절차') + ' 절차 기본 정보 편집'}
            >
              <h2>{doc.name || '새 업무 절차'}</h2>
              <Pencil size={16} />
            </button>
            <div className="grow" />
            <button className="g-quiet g-read" onClick={() => g.show('reader')}>
              <BookOpen size={16} />
              GSOP 읽기
            </button>
          </div>
          {!doc.name && (
            <button className="g-textlink" onClick={() => g.show('basic')}>
              절차 이름과 업무 목적 입력
              <ArrowRight size={14} />
            </button>
          )}
        </div>
        <div className="g-flow">
          {doc.stages.map((s, i) => (
            <Stage g={g} key={s.id} stage={s} i={i} />
          ))}
        </div>
        <div className="g-addline">
          <button className="btn" onClick={() => g.show('newStage')}>
            <Plus size={16} />
            단계 추가
          </button>
          <button className="g-quiet" onClick={() => g.show('paste')}>
            <ClipboardPaste size={16} />
            여러 작업 붙여넣기
          </button>
        </div>
      </div>
    </section>
  )
}
function Bottom({ g }) {
  const { plan: p } = g
  return (
    <div className="g-bottom">
      {p.problem ? (
        <button className="g-fix" onClick={g.fix}>
          <AlertCircle size={16} />
          <span className="ell">{p.problem}</span>
          <ChevronRight size={15} />
        </button>
      ) : (
        <>
          <span aria-live="polite" className="g-callcount">
            <ListTree size={15} />
            <span>
              API·결과 처리 <strong>{p.steps.filter((s) => s.job.kind !== 'manual').length}개</strong> ·
              직접 수행 {p.steps.filter((s) => s.job.kind === 'manual').length}개
            </span>
          </span>
          <div className="grow" />
          {p.output && (
            <button className="g-textlink" onClick={() => g.show('table', { id: p.output.job.id })}>
              <Eye size={16} />
              결과 미리보기
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function Editor({ app, ScopeButton }) {
  const g = app.gs
  const root = useRef()
  useLayoutEffect(() => {
    if (!g.fly) return
    const node = [...root.current.querySelectorAll('[data-jid]')].find((x) => x.dataset.jid === g.fly.id)
    if (node && node.offsetWidth) {
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      g.setFly(null)
    }
  }, [g.fly, g.detail, g.mobile])
  useEffect(() => {
    function keys(e) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        !(e.metaKey || e.ctrlKey)
      )
        return
      const key = e.key.toLowerCase()
      if (key === 's') {
        e.preventDefault()
        g.save(app)
      }
      if (e.target.closest('input,textarea,select,[contenteditable]')) return
      if (key === 'z' || key === 'y') {
        e.preventDefault()
        ;(key === 'y' || e.shiftKey ? g.redo : g.undo)()
      }
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  })
  if (g.doc.entryForm)
    return (
      <div className="g-editor w-first" ref={root} data-detail="false">
        <Top app={app} ScopeButton={ScopeButton} />
        <First app={app} />
      </div>
    )
  const inspect = g.detail && !!g.current
  return (
    <div className="g-editor" ref={root} data-detail={inspect}>
      <Top app={app} ScopeButton={ScopeButton} />
      <div className="g-tabs">
        <button aria-pressed={!inspect} onClick={() => g.detailSet(false)}>
          <FileText size={16} />
          절차 작성
        </button>
        <button aria-pressed={inspect} disabled={!g.current} onClick={() => g.detailSet(true)}>
          <SlidersHorizontal size={16} />
          작업 설정 {g.current?.number}
        </button>
      </div>
      <div className="g-columns">
        <div className="g-paper">
          <Document app={app} />
          <Bottom g={g} />
        </div>
        <aside className="g-inspector" aria-label="작업 설정">
          {g.current ? (
            <Inspector key={g.current.job.id} g={g} />
          ) : (
            <p className="g-empty">단계에 작업을 추가하면 여기에서 설정할 수 있습니다.</p>
          )}
        </aside>
      </div>
    </div>
  )
}
