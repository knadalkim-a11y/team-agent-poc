import React, { useMemo, useState } from 'react'
import {
  Plus,
  Search,
  ArrowRight,
  Link2,
  Check,
  ChevronRight,
  BookOpen,
  Settings2,
  Braces,
} from 'lucide-react'
import { useMedia } from '@app/shared.jsx'
import { Glyph, Field, Select, Table, Warning, name } from './common.jsx'
import { columns, uid, project } from './schema.mjs'
import { businessList, opRef } from './work.mjs'
import { latest } from './examples.mjs'
import { simpleTask } from './gsop.mjs'
import { compute } from './engine.mjs'
import { Settings, WorkPreview, Details } from './guided.jsx'
function DefinitionForm({ app, a }) {
  const g = app.gs
  const fields = columns(a)
  const [title, rename] = useState(a.name),
    [text, describe] = useState(a.purpose || '')
  const [identity, identify] = useState(fields.find((f) => f.role === 'id')?.key || fields[0].key)
  const [checked, show] = useState(fields.map((f) => f.key))
  const [what, subject] = useState('대상')
  const items = fields.filter((f) => checked.includes(f.key) || f.key === identity)
  const sample = useMemo(() => project(a), [a])
  const dupes =
    sample.some((r) => r.vals[identity] == null || r.vals[identity] === '') ||
    new Set(sample.map((r) => r.vals[identity])).size < sample.length
  const taken = businessList(a.system, g.catalog, g.definitions).some((d) => d.name === title.trim())
  const valid = title.trim() && !taken && what.trim() && !!items.length
  function submit() {
    if (!valid) return
    const d = {
      id: uid(),
      name: title.trim(),
      short: text.trim() || what.trim() + ' 정보를 조회합니다.',
      system: a.system,
      what: what.trim(),
      ref: opRef(a),
      identity,
      visible: items.map((f) => f.key),
    }
    const persisted = g.saveDefinition(d)
    g.setToolTab('work')
    g.selectApi(d.id)
    g.close()
    app.notify(
      persisted
        ? '업무 기능을 등록했습니다. 작업의 API 연결에서 선택할 수 있습니다.'
        : '저장이 차단되어 이 탭에서만 사용할 수 있습니다.',
    )
  }
  return (
    <>
      <div className="w-define">
        <div className="g-form">
          <Field title="업무 기능 이름">
            <input
              className="g-input"
              aria-label="업무 기능 이름"
              value={title}
              placeholder="예시 · 창고별 센서 상태 확인"
              onChange={(e) => rename(e.target.value)}
              maxLength={90}
            />
            {taken && <Warning>같은 시스템에 이미 사용하는 이름입니다.</Warning>}
          </Field>
          <Field title="무엇을 확인할 수 있나요?">
            <textarea
              className="g-input"
              aria-label="업무 기능 설명"
              value={text}
              placeholder="사용자가 결과를 알아볼 수 있게 적어 주세요."
              onChange={(e) => describe(e.target.value)}
              rows={2}
            />
          </Field>
          <div className="w-defrow">
            <Field title="대상 이름">
              <input
                className="g-input"
                value={what}
                aria-label="대상 이름"
                placeholder="예시 · 센서"
                onChange={(e) => subject(e.target.value)}
                maxLength={32}
              />
            </Field>
            <Field title="대상을 구분하는 값">
              <Select
                label="대상을 구분하는 값"
                value={identity}
                options={fields.map((f) => [f.key, f.label])}
                onChange={identify}
              />
            </Field>
          </div>
          <Field title="결과에 표시할 항목">
            <div className="w-columns">
              {fields.map((f) => (
                <label key={f.key}>
                  <input
                    type="checkbox"
                    checked={checked.includes(f.key) || identity === f.key}
                    disabled={identity === f.key}
                    onChange={(e) =>
                      show((old) => (e.target.checked ? [...old, f.key] : old.filter((i) => i !== f.key)))
                    }
                  />
                  {f.label}
                </label>
              ))}
            </div>
          </Field>
        </div>
        <div className="w-defpreview">
          <div className="w-defcaption">
            <strong>현업 담당자가 볼 결과</strong>
            <small>
              {sample.length}건 중 {Math.min(8, sample.length)}건
            </small>
          </div>
          <Table fields={items} rows={sample.slice(0, 8)} label="업무 기능 예시 결과" />
          {dupes && (
            <Warning>
              대상을 구분하는 값이 비어 있거나 중복됩니다. 실행 시 확인이 필요한 항목으로 표시합니다.
            </Warning>
          )}
          <p className="g-help">
            등록할 때 선택한 API 버전과 표시 항목을 유지합니다. 실제 실행은 예시 데이터로만 진행됩니다.
          </p>
        </div>
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          취소
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={submit} disabled={!valid}>
          <Check size={16} />
          업무 기능 등록
        </button>
      </div>
    </>
  )
}
export function Define({ app }) {
  const g = app.gs
  const available = latest(g.catalog).filter(
    (a) => app.data.managed_systems.includes(a.system) && a.method === 'GET',
  )
  const [id, select] = useState(g.modal.api?.id || available[0]?.id)
  const api = available.find((a) => a.id === id)
  return (
    <>
      <div className="w-defselect">
        <Field title="연결할 조회 API" extra={<small>등록한 GET 버전만 표시</small>}>
          <Select
            label="연결할 조회 API"
            value={id}
            onChange={select}
            options={available.map((a) => [a.id, a.system + ' · ' + a.name + ' v' + a.version])}
          />
        </Field>
      </div>
      {api ? (
        <DefinitionForm key={id} a={api} app={app} />
      ) : (
        <Warning>먼저 조회 API를 등록하세요.</Warning>
      )}
    </>
  )
}
function TryFunction({ app, def }) {
  const g = app.gs
  const initial = useMemo(() => simpleTask(def.system, def), [def.id])
  const [doc, update] = useState(() => {
    if (['targets', 'care'].includes(def.id)) initial.stages[0].jobs[0].settings.threshold = '500'
    return initial
  })
  const step = compute(doc, g.catalog).steps[0]
  const first = doc.stages[0]
  const patch = (values) =>
    update({ ...doc, stages: [{ ...first, jobs: [{ ...first.jobs[0], ...values }] }] })
  const possible =
    !g.doc.entryForm && g.doc.system === def.system
      ? g.plan.steps.filter((s) => s.job.kind === 'manual')
      : []
  const [task, pick] = useState(
    possible.find((s) => s === g.current)?.job.id || possible[0]?.job.id || '',
  )
  function connect() {
    app.openEditor(def.system)
    g.pick(task)
    g.show('connect', { id: task, skill: def.id })
  }
  async function start() {
    if (!(await g.leaveDraft(app))) return
    g.load(app, doc)
  }
  return (
    <div className="w-try">
      <div className="w-functionbar">
        <Glyph kind={def.icon} />
        <div>
          <small>
            {def.system} · {def.ref ? '직접 등록한 기능' : '기본 제공 기능'}
          </small>
          <h2>{def.name}</h2>
        </div>
      </div>
      <p className="w-describe">{def.short}</p>
      {possible.length > 0 && (
        <div className="w-bind">
          <Field title={'작성 중인 절차 · ' + g.doc.name}>
            <div className="g-flex">
              <Select
                label="업무 기능을 연결할 작업"
                options={possible.map((s) => [s.job.id, name(s)])}
                value={task}
                onChange={pick}
              />
              <button className="btn" onClick={connect}>
                <Link2 size={15} />
                작업에 연결
              </button>
            </div>
          </Field>
          <small>작업에서 조건을 확인하고 적용하세요.</small>
        </div>
      )}
      <div className="w-practice">
        <h3>기능 미리보기</h3>
        <span>예시 데이터</span>
      </div>
      <div className="w-fungrid">
        <Settings item={step} patch={patch} g={g} previous={[]} />
        <div className="w-scope">
          <WorkPreview item={step} patch={patch} large />
          <Details item={step} patch={patch} />
        </div>
      </div>
      <div className="w-tryfoot">
        <small>선택한 조건을 새 절차의 첫 작업에 적용합니다.</small>
        <button className="btn primary" disabled={!!step.problem} onClick={start}>
          이 기능으로 시작
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}
export function Functions({ app }) {
  const g = app.gs,
    scope = app.data.managed_systems
  const [q, filter] = useState('')
  const mobile = useMedia('(max-width:900px)')
  const list = scope.flatMap((id) => businessList(id, g.catalog, g.definitions))
  const visible = list.filter((d) =>
    [d.name, d.short, d.system].join(' ').toLowerCase().includes(q.toLowerCase().trim()),
  )
  const active = visible.find((d) => d.id === g.catalogId) || visible[0]
  return (
    <div className="n-hubbody">
      {mobile ? (
        <div className="n-pickapi">
          <Select
            label="업무 기능 목록"
            value={active?.id || ''}
            options={list.map((d) => [d.id, d.system + ' · ' + d.name])}
            onChange={g.selectApi}
          />
        </div>
      ) : (
        <div className="n-catalog w-funlist">
          <div className="n-section">
            <strong>업무 기능</strong>
            <small>{visible.length}개</small>
          </div>
          <div className="g-search">
            <Search size={15} />
            <input
              data-search="primary"
              type="search"
              placeholder="기능 이름 또는 설명 검색"
              aria-label="업무 기능 검색"
              value={q}
              onChange={(e) => filter(e.target.value)}
            />
          </div>
          <div className="n-catrows">
            {scope.map((id) => (
              <React.Fragment key={id}>
                {visible.some((d) => d.system === id) && <h3>{id}</h3>}
                {visible
                  .filter((d) => d.system === id)
                  .map((d) => (
                    <button
                      className="n-tool"
                      key={d.id}
                      aria-pressed={d.id === active?.id}
                      onClick={() => g.selectApi(d.id)}
                    >
                      <span>{d.name}</span>
                      <small>{d.short}</small>
                    </button>
                  ))}
              </React.Fragment>
            ))}
          </div>
          <small className="n-localnote">작업의 API 연결에서 선택할 수 있습니다.</small>
        </div>
      )}
      {active ? (
        <TryFunction key={active.id} def={active} app={app} />
      ) : (
        <p className="g-empty">일치하는 기능이 없습니다. 다른 검색어를 입력하세요.</p>
      )}
    </div>
  )
}
