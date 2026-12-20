import { Registered, Register, Shelf } from './edition.jsx'
import { Define } from './functions.jsx'
import { BusinessReport, BusinessTrial } from './trial71.jsx'
import { Connect } from './guided.jsx'
import { Flow } from './first.jsx'
import { Examples } from './examples.jsx'
import { ApiDialog, Attach } from './studio.jsx'
import { Braces, Layers } from 'lucide-react'
import React, { useState, useMemo } from 'react'
import { Modal } from '@app/shared.jsx'
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  RotateCcw,
  Plus,
  FolderOpen,
  FilePlus2,
  Play,
  BookOpen,
  ClipboardPaste,
  Trash2,
  Copy,
  History,
  FileText,
  Pencil,
  Save,
  Undo2,
  Redo2,
  Check,
  Info,
  MoreHorizontal,
  Clock,
  FlaskConical,
} from 'lucide-react'
import { kinds, pasteStages, compute, allJobs, defaults } from './engine.mjs'
import { IconBtn, Field, Select, Segment, Warning, Glyph, summaryText, name, unit } from './common.jsx'
import { TableDialog, Trial, RunResult } from './results.jsx'
function stamp(t) {
  return new Date(t).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
function Submit({ g, disabled, children, label = '적용' }) {
  return (
    <div className="g-dialogfoot">
      {children}
      <div className="grow" />
      <button type="button" className="btn" onClick={g.close}>
        취소
      </button>
      <button type="submit" className="btn primary" disabled={disabled}>
        {label}
      </button>
    </div>
  )
}
function Basic({ app }) {
  const g = app.gs
  const [title, change] = useState(g.doc.name),
    [category, pick] = useState(g.doc.category),
    [desc, write] = useState(g.doc.desc)
  function submit(e) {
    e.preventDefault()
    if (!title.trim()) return
    const fields = { name: title.trim(), category, desc }
    g.update((d) => Object.assign(d, fields))
    if (g.modal.save) g.saveDoc(app, { ...g.doc, ...fields })
    g.close()
  }
  return (
    <form onSubmit={submit} className="g-form">
      <Field title="절차 이름">
        <input
          className="g-input"
          autoFocus
          aria-label="절차 이름"
          placeholder="예) 검사 지그 예방 점검"
          value={title}
          onChange={(e) => change(e.target.value)}
        />
      </Field>
      <Field title="업무 목적">
        <Segment
          label="업무 목적"
          options={{ 셋업: '셋업', 운영: '운영', 장애대응: '장애대응' }}
          value={category}
          set={pick}
        />
      </Field>
      <Field title="업무 설명">
        <textarea
          rows="3"
          className="g-input"
          aria-label="업무 설명"
          placeholder="언제 시작하고 무엇을 확인하나요?"
          value={desc}
          onChange={(e) => write(e.target.value)}
        />
      </Field>
      <small>담당 시스템 · {g.doc.system}</small>
      <Submit g={g} disabled={!title.trim()} label={g.modal.save ? '초안 저장' : '적용'} />
    </form>
  )
}
function Menu({ app }) {
  const g = app.gs
  const commands = [
    [FilePlus2, '새 절차 작성', () => g.switchDoc(app, null, 'blank')],
    [BookOpen, '등록한 절차', () => g.show('shelf')],
    [FolderOpen, '저장한 초안', () => g.show('library')],
    [Layers, '업무 예시', () => g.show('examples')],
    [Layers, '흐름 보기', () => g.show('flow')],
    [Braces, 'API 등록', () => g.show('api', { fresh: true })],
    [Pencil, '절차 기본 정보', () => g.show('basic')],
    [ClipboardPaste, '여러 작업 붙여넣기', () => g.show('paste')],
    [BookOpen, 'GSOP 읽기', () => g.show('reader')],
    [History, '시험 실행 기록 (' + runsFor(app).length + ')', () => g.show('runs')],
  ]
  return (
    <div className="g-menulist">
      {commands
        .filter(
          ([, label]) =>
            !g.doc.entryForm ||
            !['흐름 보기', 'API 등록', '절차 기본 정보', '여러 작업 붙여넣기', 'GSOP 읽기'].includes(
              label,
            ),
        )
        .map(([Mark, label, click]) => (
          <button key={label} onClick={click}>
            <Mark size={17} />
            {label}
            <span className="grow" />
            <ChevronRight size={15} />
          </button>
        ))}
      <div className="g-flex">
        <button
          disabled={!g.canUndo}
          onClick={() => {
            g.undo()
            g.close()
          }}
        >
          <Undo2 size={16} />
          실행 취소
        </button>
        <button
          disabled={!g.canRedo}
          onClick={() => {
            g.redo()
            g.close()
          }}
        >
          <Redo2 size={16} />
          다시 실행
        </button>
      </div>
      <small>71번 통합 목업 · 모의 데이터로만 동작합니다.</small>
    </div>
  )
}
function Library({ app }) {
  const g = app.gs
  return (
    <>
      <p className="g-help">
        <Info size={15} />
        {g.sessionOnly
          ? '브라우저 저장이 차단되어 이 탭에서만 유지됩니다.'
          : '이 브라우저에 저장한 초안입니다. 실제 절차로 게시되지 않습니다.'}
      </p>
      <div className="g-library">
        {!g.library.length && <p className="g-empty">저장한 초안이 없습니다.</p>}
        {g.library.map((d) => (
          <div className="g-flex" key={d.doc.id}>
            <button onClick={() => g.restore(app, d.doc)}>
              <FileText size={20} />
              <span>
                <strong>{d.doc.name || '이름 없는 초안'}</strong>
                <small>
                  {d.doc.system} · {stamp(d.at)} ·{' '}
                  {d.doc.entryForm
                    ? '작성 중'
                    : d.doc.stages.length + '단계 · 작업 ' + allJobs(d.doc).length + '개'}
                </small>
              </span>
            </button>
            <IconBtn label={d.doc.name + ' 삭제'} icon={Trash2} onClick={() => g.erase(d)} />
          </div>
        ))}
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={() => g.show('examples')}>
          <RotateCcw size={15} />
          업무 예시
        </button>
        <div className="grow" />
        <button className="btn primary" onClick={() => g.switchDoc(app, null, 'blank')}>
          <Plus size={15} />새 절차 작성
        </button>
      </div>
    </>
  )
}
function Add({ g, stage }) {
  const [kind, choose] = useState('manual'),
    [title, write] = useState('')
  function submit(e) {
    e.preventDefault()
    g.append(stage, kind, title)
  }
  return (
    <form onSubmit={submit} className="g-form">
      <Field title="작업 이름" extra={<small>{stage.name}</small>}>
        <input
          className="g-input"
          autoFocus
          aria-label="추가할 작업 이름"
          placeholder={kind === 'manual' ? '예) 설비별 지그 확인' : defaults[kind]}
          value={title}
          onChange={(e) => write(e.target.value)}
        />
      </Field>
      <p className="g-help">작업 설정에서 API 연결과 담당자 확인을 추가할 수 있습니다.</p>
      <details className="w-tech">
        <summary>고급 설정</summary>
        <Field title="수행 방법" extra={<small>나중에 바꿀 수 있습니다.</small>}>
          <div className="g-palette">
            {Object.keys(kinds).map((k) => (
              <button type="button" key={k} aria-pressed={k === kind} onClick={() => choose(k)}>
                <Glyph kind={k} />
                <span>{kinds[k]}</span>
                <span className="grow" />
                {kind === k && <Check size={16} />}
              </button>
            ))}
          </div>
        </Field>
      </details>
      <Submit g={g} label="작업 추가" disabled={kind === 'manual' && !title.trim()} />
    </form>
  )
}
function Manage({ g, stage, item }) {
  const isJob = !!item,
    adding = !stage && !item
  const entity = item?.job || stage
  const [title, write] = useState(entity?.name || '')
  const items = isJob ? g.plan.steps : g.doc.stages,
    ix = items.indexOf(item || stage)
  const move = (delta) => (isJob ? g.move(item, delta) : g.moveStage(stage, delta))
  function submit(e) {
    e.preventDefault()
    if (!title.trim()) return
    if (adding) return g.addStage(title)
    if (item) g.patch(item.job.id, { name: title.trim() })
    else
      g.update((d) => {
        d.stages[ix].name = title.trim()
      })
    g.close()
  }
  async function remove() {
    const keys = new Set((item ? [item.job] : stage.jobs).map((j) => j.id))
    const count = g.plan.steps.filter(
      (s) =>
        !keys.has(s.job.id) &&
        (keys.has(s.job.source) || keys.has(s.job.evidence) || s.job.deps?.some((id) => keys.has(id))),
    ).length
    if (
      await g.ask(
        isJob ? '작업을 삭제할까요?' : '단계를 삭제할까요?',
        entity.name +
          (isJob ? '' : ' · 작업 ' + stage.jobs.length + '개') +
          (count
            ? ' 삭제 후 연결된 작업 ' + count + '개의 입력을 다시 지정해야 합니다.'
            : ' 삭제 후 실행 취소로 복구할 수 있습니다.'),
        '삭제',
        true,
      )
    )
      g.remove(stage, item)
  }
  const noun = isJob ? '작업' : '단계'
  return (
    <form className="g-form" onSubmit={submit}>
      <Field title={noun + ' 이름'}>
        <input
          className="g-input"
          aria-label={noun + ' 이름'}
          autoFocus
          placeholder={isJob ? '작업 이름' : '예) 점검 대상 확인'}
          value={title}
          onChange={(e) => write(e.target.value)}
        />
      </Field>
      {!adding && (
        <div className="g-flex g-actions">
          <button type="button" className="btn" disabled={!ix} onClick={() => move(-1)}>
            <ArrowUp size={15} />
            위로
          </button>
          <button
            type="button"
            className="btn"
            disabled={ix === items.length - 1}
            onClick={() => move(1)}
          >
            <ArrowDown size={15} />
            아래로
          </button>
          {item && (
            <button type="button" className="btn" onClick={() => g.duplicate(item)}>
              <Copy size={15} />
              복제
            </button>
          )}
        </div>
      )}
      <Submit g={g} label={adding ? '단계 추가' : '적용'} disabled={!title.trim()}>
        {!adding && (
          <button
            className="g-delete"
            type="button"
            disabled={!item && items.length === 1}
            onClick={remove}
          >
            <Trash2 size={15} />
            {noun} 삭제
          </button>
        )}
      </Submit>
    </form>
  )
}
function Paste({ g }) {
  const [text, type] = useState('')
  const stage = g.current?.stage || g.doc.stages[0]
  const groups = useMemo(() => pasteStages(text, stage.name), [text, stage])
  const replace =
    g.plan.steps.length === 1 &&
    g.plan.steps[0].job.kind === 'manual' &&
    g.plan.steps[0].job.name === defaults.manual &&
    !g.plan.steps[0].job.instructions &&
    !g.plan.steps[0].job.criteria
  function submit(e) {
    e.preventDefault()
    if (!groups.length) return
    g.update((d) => {
      if (replace) {
        d.stages = groups
        return
      }
      const target = d.stages.find((s) => s.id === stage.id)
      if (groups[0].name === stage.name) {
        target.jobs.push(...groups[0].jobs)
        d.stages.splice(d.stages.indexOf(target) + 1, 0, ...groups.slice(1))
      } else d.stages.splice(d.stages.indexOf(target) + 1, 0, ...groups)
    }, groups[0].jobs[0].id)
    g.detailSet(false)
    g.close()
  }
  return (
    <form onSubmit={submit} className="g-form">
      <p>
        작업 이름을 한 줄에 하나씩 입력하거나 엑셀에서 복사하세요. 여러 열은 단계, 작업, 수행 내용, 완료
        기준 순서로 읽습니다.
      </p>
      <Field
        title="작업 목록"
        extra={
          <button
            type="button"
            className="g-textlink"
            onClick={() =>
              type(
                '대상 확인\t지그 목록 조회\n대상 확인\t점검 대상 선별\n보전 이력 확인\t지그별 보전 이력 조회\n결과 정리\t보전 이력 취합',
              )
            }
          >
            예시 채우기
          </button>
        }
      >
        <textarea
          className="g-input"
          autoFocus
          aria-label="작업 목록"
          rows={6}
          value={text}
          onChange={(e) => type(e.target.value)}
          placeholder={'지그 장착 상태 확인\n마모 여부 기록\n보전 이력 확인'}
        />
      </Field>
      <small>
        {replace ? '기본 작업을 대체합니다.' : '현재 단계 뒤에 추가합니다.'} 절차를 만든 뒤 작업별로 API를
        연결할 수 있습니다.
      </small>
      <Submit
        g={g}
        disabled={!groups.length}
        label={'작업 ' + allJobs({ stages: groups }).length + '개 추가'}
      />
    </form>
  )
}
function Reader({ g }) {
  const d = g.doc
  return (
    <>
      <div className="g-reader">
        <small>
          {d.system} · {d.category} · GSOP
        </small>
        <h2>{d.name || '새 업무 절차'}</h2>
        <p>{d.desc}</p>
        {d.stages.map((s, i) => (
          <section key={s.id}>
            <h3>
              {i + 1}. {s.name}
            </h3>
            {g.plan.steps
              .filter((x) => x.stage === s)
              .map((x) => (
                <button
                  key={x.job.id}
                  onClick={() => {
                    g.pick(x.job.id)
                    g.close()
                  }}
                >
                  <Glyph kind={x.job.workIcon || x.job.kind} />
                  <span className="g-flexcol">
                    <strong>{name(x)}</strong>
                    <span>{summaryText(x)}</span>
                    {x.job.kind !== 'manual' && x.job.instructions && <span>{x.job.instructions}</span>}
                    {x.job.criteria && <small>완료 기준 · {x.job.criteria}</small>}
                    {x.problem ? (
                      <small className="g-bad">{x.problem}</small>
                    ) : (
                      x.input && (
                        <small>
                          {x.job.kind === 'manual' ? '판단 자료' : '입력'} · {name(x.input)} → {unit(x)}
                        </small>
                      )
                    )}
                  </span>
                  <span className="grow" />
                  <ChevronRight size={16} />
                </button>
              ))}
          </section>
        ))}
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          편집으로 돌아가기
        </button>
        <div className="grow" />
        <button className="btn primary" onClick={() => g.show('trial')}>
          <Play size={14} />
          시험 실행
        </button>
      </div>
    </>
  )
}
const runsFor = (app) => app.gs.runs.filter((r) => app.route.scope.includes(r.doc.system))
export function RunLink({ app }) {
  return (
    <button className="btn g-runlink" onClick={() => app.gs.show('runs')}>
      <FlaskConical size={15} />
      시험 기록 {runsFor(app).length}
    </button>
  )
}
function Runs({ app }) {
  const g = app.gs,
    runs = runsFor(app).filter((r) => !g.modal.docId || r.doc.id === g.modal.docId)
  return (
    <>
      <small>
        이 탭에서 실행한 최근 25건 중 선택한 시스템의 기록입니다. 새로고침하거나 탭을 닫으면 사라집니다.
      </small>
      <div className="g-library">
        {!runs.length && (
          <p className="g-empty">시험 실행 기록이 없습니다. 절차 등록에서 ‘시험 실행’을 눌러 보세요.</p>
        )}
        {runs.map((r) => (
          <div key={r.id} className="g-flex">
            <button onClick={() => g.show('report', { report: r })}>
              <History size={18} />
              <span>
                <strong>{r.doc.name}</strong>
                <small>
                  {r.doc.system} · {r.version ? r.version + '판' : '초안'} · {stamp(r.at)} ·{' '}
                  {r.guided ? r.status : r.fail ? '일부 실패' : '완료'} · 조회 {r.calls + r.retries}회
                </small>
              </span>
              <div className="grow" />
              <ChevronRight size={16} />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
export function Dialogs({ app }) {
  const g = app.gs,
    m = g.modal
  if (!m) return null
  const stage = g.doc.stages.find((s) => s.id === m.stage)
  const item = g.plan.steps.find((s) => s.job.id === m.id)
  if (m.kind === 'api') return <ApiDialog app={app} />
  const panels = {
    shelf: ['등록한 절차', <Shelf app={app} />],
    publish: ['절차 등록', <Register app={app} />],
    published: [
      m.just ? '절차 등록 완료' : '등록한 절차',
      <Registered app={app} edition={m.edition} session={m.session} just={m.just} />,
    ],
    define: ['업무 기능 등록', <Define app={app} />],
    connect: ['업무 기능 설정', <Connect g={g} item={item} app={app} />],
    flow: ['업무 흐름', <Flow app={app} />],
    examples: ['업무 예시', <Examples app={app} />],
    attach: ['GSOP에 연결', <Attach app={app} />],
    basic: ['절차 기본 정보', <Basic app={app} />],
    menu: ['절차 더보기', <Menu app={app} />],
    library: ['저장한 초안', <Library app={app} />],
    newStage: ['단계 추가', <Manage g={g} />],
    stage: ['단계 편집', <Manage g={g} stage={stage} />],
    add: ['작업 추가', <Add g={g} stage={stage} />],
    job: ['작업 편집', <Manage g={g} stage={item?.stage} item={item} />],
    reader: ['GSOP 읽기', <Reader g={g} />],
    paste: ['여러 작업 붙여넣기', <Paste g={g} />],
    trial: [
      '시험 실행',
      g.plan.steps.some((s) => ['linked', 'work', 'manual'].includes(s.job.kind)) ||
      g.plan.steps.every((s) => s.job.kind === 'manual') ? (
        <BusinessTrial g={g} />
      ) : (
        <Trial g={g} app={app} />
      ),
    ],
    runs: ['시험 실행 기록', <Runs app={app} />],
    report: [
      '시험 실행 결과',
      m.report?.guided ? (
        <BusinessReport g={g} report={m.report} />
      ) : (
        <RunResult g={g} report={m.report} />
      ),
    ],
    table: ['결과 미리보기', <TableDialog g={g} item={item} />],
    row: ['항목 상세', <TableDialog g={g} item={item} initial={m.key} />],
  }
  const [title, component] = panels[m.kind]
  return (
    <Modal
      key={m.kind}
      title={title}
      close={g.close}
      large={['define', 'connect', 'flow', 'trial', 'report', 'table', 'reader'].includes(m.kind)}
      className={'g-dialog g-d-' + m.kind}
    >
      {component}
    </Modal>
  )
}
