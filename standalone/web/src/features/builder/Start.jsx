import { Fragment, useState, useRef } from 'react'
import { newId } from '../../domain/graph/actions.js'
import { parseWork } from '../../domain/graph/editConnections.js'
import { categories } from '../../domain/graph/model.js'
import { same, uniqueLabels } from '../../domain/connections/inputs.js'

import {
  Plus,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  X,
  FolderPlus,
  Workflow,
  ListChecks,
  UserRound,
  ClipboardList,
  ListPlus,
  UserRoundCheck,
  Link2,
  Check,
  ArrowRight,
} from 'lucide-react'
import { Btn, IconBtn, Select, cls } from '../../shared/Controls.jsx'

const clone = structuredClone
const blankTask = (name = '') => ({ id: newId('j'), name, confirm: false, wanted: [] })
const stage = (name, tasks) => ({ id: newId('t'), name, tasks })
const parseLines = (text) =>
  parseWork(text).map((s) =>
    stage(
      s.name === '업무 진행' ? '업무 수행' : s.name,
      s.jobs.map((t) => ({
        ...blankTask(t.name),
        note: t.instructions,
        criterion: t.rule,
        confirm: !!t.rule,
      })),
    ),
  )
export function EditWanted({ labels, setLabels, hints = [], close }) {
  const [value, write] = useState('')
  const add = (label) => {
    if (!label.trim()) return
    setLabels(uniqueLabels([...labels, ...label.split(/[,，\n]/)]))
    write('')
  }
  return (
    <div className="goals-form">
      <div className="goals-chips">
        {labels.map((label) => (
          <button
            type="button"
            key={label}
            onClick={() => setLabels(labels.filter((x) => x !== label))}
            aria-label={label + ' 필요 항목에서 제외'}
          >
            {label}
            <X size={13} />
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          add(value)
        }}
      >
        <input
          className="field-input"
          aria-label="필요한 결과 항목"
          value={value}
          onChange={(e) => write(e.target.value)}
          placeholder="필요한 항목 이름"
          maxLength={64}
        />
        <IconBtn
          icon={Plus}
          label="필요한 결과 추가"
          disabled={!value.trim()}
          onClick={() => add(value)}
        />
      </form>
      <div className="goals-picks">
        {uniqueLabels(hints)
          .filter((l) => !labels.some((x) => same(l, x)))
          .slice(0, 8)
          .map((l) => (
            <button type="button" key={l} onClick={() => add(l)}>
              <Plus size={13} />
              {l}
            </button>
          ))}
      </div>
      <Btn
        className="flat tinted"
        small
        icon={Check}
        onClick={() => {
          add(value)
          close()
        }}
      >
        완료
      </Btn>
    </div>
  )
}
function Intent({ task, no, change, hints, openApi }) {
  const [edit, setEdit] = useState(false)
  const wanted = task.wanted || []
  return (
    <div className="write-plan">
      <div className="write-options">
        <button type="button" aria-expanded={edit} onClick={() => setEdit(!edit)}>
          <ListPlus size={15} />
          {wanted.length ? '결과 ' + wanted.length + '개' : '필요한 결과'}
        </button>
        <button
          type="button"
          aria-pressed={task.confirm}
          onClick={() => change({ confirm: !task.confirm })}
        >
          {task.confirm ? <Check size={15} /> : <UserRoundCheck size={15} />}담당자 확인
        </button>
        <button
          type="button"
          onClick={openApi}
          className="write-link"
          title="절차를 만들고 이 작업에 연결할 API 찾기"
        >
          <Link2 size={15} />
          API 연결
          <ArrowRight size={14} />
        </button>
      </div>
      {edit ? (
        <div className="write-intent">
          <p>이 작업을 마치려면 어떤 정보가 필요한가요?</p>
          <EditWanted
            labels={wanted}
            setLabels={(wanted) => change({ wanted })}
            hints={hints}
            close={() => setEdit(false)}
          />
        </div>
      ) : (
        !!wanted.length && (
          <button type="button" className="write-tags" onClick={() => setEdit(true)}>
            {wanted.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </button>
        )
      )}
      {task.confirm && (
        <label className="write-criterion">
          완료 기준
          <input
            className="field-input"
            aria-label={no + ' 완료 기준'}
            placeholder="무엇을 확인하면 다음 작업으로 넘어가나요?"
            value={task.criterion || ''}
            maxLength={200}
            onChange={(e) => change({ criterion: e.target.value })}
          />
        </label>
      )}
    </div>
  )
}
export function TaskStart({ system, initial, systems, apis, onReady, locks, back, advanced }) {
  const [draft, setScratch] = useState(() => ({
    name: initial?.name || '',
    system,
    axis: initial?.category || 'ops',
    stages: [stage('', [blankTask()])],
  }))
  const [error, setError] = useState('')
  const [paste, setPaste] = useState(false)
  const [text, setText] = useState('')
  const [active, activate] = useState(draft.stages[0].tasks[0]?.id)
  const area = useRef()
  const tasks = draft.stages.flatMap((s) => s.tasks).filter((t) => t.name.trim())
  const parsed = paste ? parseLines(text) : []
  const bulk = parsed.flatMap((s) => s.tasks)
  const focus = (id) =>
    requestAnimationFrame(() => {
      const input = area.current?.querySelector('[data-write="' + id + '"]')
      input?.focus()
      input?.scrollIntoView({ block: 'nearest' })
    })
  function modify(recipe, id) {
    const copy = clone(draft)
    recipe(copy)
    locks.dirty = true
    setScratch(copy)
    setError('')
    if (id) focus(id)
  }
  function append(si, ti) {
    const task = blankTask()
    modify(
      (d) => d.stages[si].tasks.splice(ti == null ? d.stages[si].tasks.length : ti + 1, 0, task),
      task.id,
    )
  }
  function addStage() {
    const group = stage('', [blankTask()])
    modify((d) => d.stages.push(group), group.id)
  }
  function move(si, ti, by) {
    const all = draft.stages.flatMap((s, i) => s.tasks.map((_, j) => ({ i, j })))
    const dest = all[all.findIndex((e) => e.i === si && e.j === ti) + by]
    if (!dest) return
    modify((d) => {
      const row = d.stages[si].tasks.splice(ti, 1)[0]
      d.stages[dest.i].tasks.splice(dest.j + (by > 0 && dest.i !== si ? 1 : 0), 0, row)
    }, draft.stages[si].tasks[ti].id)
  }
  function finish(connectId = '') {
    const fail = (message, id) => {
      setError(message)
      focus(id)
    }
    if (!draft.name.trim()) return fail('절차 이름을 입력하세요.', 'title')
    if (!tasks.length)
      return fail(
        '먼저 하는 일을 한 가지 적어 주세요.',
        draft.stages[0].tasks[0]?.id || draft.stages[0].id,
      )
    if (draft.stages.length + tasks.length > 249)
      return fail('단계와 작업은 합쳐서 249개까지 등록할 수 있습니다.', 'title')
    const empty = draft.stages.find((s) => !s.tasks.some((t) => t.name.trim()))
    if (empty)
      return fail('이 단계에 작업을 적거나 빈 단계를 지워 주세요.', empty.tasks[0]?.id || empty.id)
    const next = clone(draft)
    next.name = next.name.trim()
    next.stages.forEach((s, i) => {
      s.name = s.name.trim() || (draft.stages.length === 1 ? '업무 수행' : '단계 ' + (i + 1))
      s.tasks = s.tasks.filter((t) => t.name.trim())
      s.tasks.forEach((t) => {
        t.name = t.name.trim()
      })
    })
    onReady(next, connectId, active)
  }
  function addBulk() {
    modify((d) => {
      const last = d.stages.at(-1)
      if (!last.tasks.some((t) => t.name.trim()) && !last.name.trim()) d.stages.pop()
      const concat = d.stages.length && parsed[0].name === '업무 수행' && parsed.length === 1
      if (concat) d.stages.at(-1).tasks.push(...parsed[0].tasks)
      else d.stages.push(...parsed)
    })
    setPaste(false)
    setText('')
  }
  return (
    <div className="screen76 author-page start-page">
      <div className="workbar">
        <Btn className="flat back" icon={ChevronLeft} onClick={back}>
          업무 절차
        </Btn>
        <span className="vline" />
        <h1>새 절차</h1>
        <div className="fill" />
        <Btn className="flat hide-narrow" onClick={() => advanced(draft.system)}>
          일괄 작성
        </Btn>
        <Btn primary icon={Workflow} onClick={() => finish()} disabled={paste}>
          편집기에서 열기
        </Btn>
      </div>
      <div className="author-scroll scroll" ref={area}>
        <div className="author-frame">
          <div className="author-main">
            <section className="author-heading">
              <h2>평소에 하는 순서대로 적어 보세요</h2>
              <p>
                작업만 적어도 돼요. 입력한 순서대로 연결되고, 캔버스에서 분기와 합류를 추가할 수 있어요.
              </p>
            </section>
            <div className="start-meta">
              <label>
                절차 이름
                <input
                  autoFocus
                  aria-label="절차 이름"
                  className="field-input"
                  data-write="title"
                  maxLength={85}
                  placeholder="어떤 업무인가요?"
                  value={draft.name}
                  onChange={(e) => modify((d) => (d.name = e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing)
                      focus(draft.stages[0].tasks[0]?.id || draft.stages[0].id)
                  }}
                />
              </label>
              <label>
                시스템
                <Select
                  label="시스템"
                  value={draft.system}
                  options={systems}
                  onChange={(v) => {
                    if (v !== draft.system) modify((d) => (d.system = v))
                  }}
                />
              </label>
              <label>
                업무 분류
                <Select
                  label="업무 분류"
                  value={draft.axis}
                  options={Object.entries(categories)}
                  onChange={(v) => modify((d) => (d.axis = v))}
                />
              </label>
            </div>
            <div className="spread start-sub">
              <h3>작업 목록 · 단계는 선택</h3>
              <Btn icon={ClipboardList} className="flat tinted" onClick={() => setPaste(!paste)}>
                {paste ? '직접 작성' : '여러 작업 붙여넣기'}
              </Btn>
            </div>
            {paste ? (
              <div className="quick-bulk">
                <label>
                  한 줄에 작업 하나씩 붙여넣으세요.
                  <textarea
                    autoFocus
                    rows="6"
                    value={text}
                    maxLength={16000}
                    onChange={(e) => {
                      locks.dirty = true
                      setText(e.target.value)
                    }}
                    aria-label="여러 작업 입력"
                  />
                </label>
                <p className="soft">
                  [단계 이름]이 있는 줄부터 새 단계로 묶습니다. 표에서 단계, 작업, 설명 열을 복사해도
                  됩니다.
                </p>
                <div className="end">
                  <Btn onClick={() => setPaste(false)}>취소</Btn>
                  <Btn
                    primary
                    disabled={!bulk.length || parsed.some((s) => !s.tasks.length)}
                    onClick={addBulk}
                  >
                    작업 {bulk.length}개 추가
                  </Btn>
                </div>
              </div>
            ) : (
              <>
                {draft.stages.map((s, si) => (
                  <div className="write-stage" key={s.id}>
                    <div className="write-section">
                      <b>{String(si + 1).padStart(2, '0')}</b>
                      <input
                        aria-label={si + 1 + '단계 이름'}
                        data-write={s.id}
                        maxLength={85}
                        value={s.name}
                        placeholder="단계 이름 (선택)"
                        onChange={(e) => modify((d) => (d.stages[si].name = e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            if (s.tasks.length) focus(s.tasks[0].id)
                            else append(si)
                          }
                        }}
                      />
                      {draft.stages.length > 1 && !s.tasks.some((t) => t.name.trim()) && (
                        <IconBtn
                          label={si + 1 + '단계 삭제'}
                          icon={X}
                          onClick={() => modify((d) => d.stages.splice(si, 1))}
                        />
                      )}
                    </div>
                    {s.tasks.map((t, ti) => {
                      const no = si + 1 + '.' + (ti + 1)
                      return (
                        <Fragment key={t.id}>
                          <div className={cls('write-row', active === t.id && 'intent-active')}>
                            <span>{no}</span>
                            <input
                              data-write={t.id}
                              value={t.name}
                              maxLength={85}
                              aria-label={no + ' 작업'}
                              onFocus={() => activate(t.id)}
                              placeholder={!si && !ti ? '가장 먼저 하는 일' : '다음에 하는 일'}
                              onChange={(e) =>
                                modify((d) => (d.stages[si].tasks[ti].name = e.target.value))
                              }
                              onKeyDown={(e) => {
                                if (e.nativeEvent.isComposing) return
                                if (e.key === 'Enter' && t.name.trim()) {
                                  e.preventDefault()
                                  if (s.tasks[ti + 1]) focus(s.tasks[ti + 1].id)
                                  else append(si, ti)
                                }
                                if (e.altKey && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
                                  e.preventDefault()
                                  move(si, ti, e.key === 'ArrowUp' ? -1 : 1)
                                }
                              }}
                            />
                            <div className="row-tools">
                              <IconBtn
                                label={no + ' 위로 이동'}
                                icon={ChevronUp}
                                disabled={!ti && !si}
                                onClick={() => move(si, ti, -1)}
                              />
                              <IconBtn
                                label={no + ' 아래로 이동'}
                                icon={ChevronDown}
                                disabled={si === draft.stages.length - 1 && ti === s.tasks.length - 1}
                                onClick={() => move(si, ti, 1)}
                              />
                              <IconBtn
                                label={no + ' 작업 삭제'}
                                icon={X}
                                disabled={s.tasks.length === 1 && !t.name}
                                onClick={() =>
                                  modify((d) => {
                                    const a = d.stages[si].tasks
                                    a.splice(ti, 1)
                                    if (!a.length) a.push(blankTask())
                                  })
                                }
                              />
                            </div>
                          </div>
                          {active === t.id && !!t.name.trim() && (
                            <Intent
                              task={t}
                              no={no}
                              change={(partial) =>
                                modify((d) => Object.assign(d.stages[si].tasks[ti], partial))
                              }
                              openApi={() => finish(t.id)}
                              hints={apis
                                .filter((a) => !a.privateView && a.service === draft.system)
                                .flatMap((a) => a.returnLabels || a.fields.map((f) => f.label))}
                            />
                          )}
                        </Fragment>
                      )
                    })}
                    <Btn icon={Plus} className="flat tinted" onClick={() => append(si)}>
                      작업 추가
                    </Btn>
                  </div>
                ))}
                <div className="spread below-stage">
                  <Btn icon={FolderPlus} onClick={addStage}>
                    단계 추가
                  </Btn>
                  <span className="context-copy">Enter로 다음 작업 추가</span>
                </div>
              </>
            )}
            {error && (
              <div className="entry-error" role="alert">
                {error}
              </div>
            )}
          </div>
          <aside className="author-live">
            <div className="preview-title">
              <Workflow size={18} />
              <h3>작업 흐름</h3>
              <span>{tasks.length + bulk.length}개 작업</span>
            </div>
            <div className="paper-diagram">
              <h3>{draft.name || '새 업무 절차'}</h3>
              {(paste && bulk.length ? parsed : draft.stages).map((s, si) => (
                <div className="mini-branch" key={s.id}>
                  <b>
                    {String(si + 1).padStart(2, '0')}　{s.name || '업무 수행'}
                  </b>
                  {s.tasks.map((t, ti) => (
                    <button
                      key={t.id}
                      className={cls('mini-node', active === t.id && 'picked')}
                      type="button"
                      onClick={() => focus(t.id)}
                      disabled={paste}
                    >
                      {t.confirm ? (
                        <UserRoundCheck size={16} />
                      ) : t.wanted?.length ? (
                        <ListChecks size={16} />
                      ) : (
                        <UserRound size={16} />
                      )}
                      <span className="write-preview-name">
                        {t.name || '작업 이름 입력'}
                        {(t.confirm || !!t.wanted?.length) && (
                          <small>
                            {[t.wanted?.join(' · '), t.confirm ? '담당자 확인' : '']
                              .filter(Boolean)
                              .join('  /  ')}
                          </small>
                        )}
                      </span>
                      <span>
                        {si + 1}.{ti + 1}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
            <p className="info-foot">
              <ListChecks size={17} />
              {tasks.length
                ? '작업에서 ‘API 연결’을 누르면 이 절차를 열고 조회할 정보를 찾습니다.'
                : '작업 이름만 적어도 됩니다. 조회가 필요 없는 일은 직접 수행합니다.'}
            </p>
          </aside>
        </div>
      </div>
    </div>
  )
}
