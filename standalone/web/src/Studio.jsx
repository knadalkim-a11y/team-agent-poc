import { useConfirmation } from './Confirmation'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import {
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Trash2,
  Save,
  Plus,
  CheckCircle2,
  AlertCircle,
  UserRound,
  Braces,
  SlidersHorizontal,
  FlaskConical,
  Undo2,
  Pencil,
  FilePenLine,
  ChevronRight,
  Upload,
} from 'lucide-react'
import { categories } from './model.js'
import { useWork, Icon, Modal, Empty, SearchBox } from './shared.jsx'
import { useAction, useLoad, Wait, Message, Field, Banner, Road } from './ActionUI.jsx'
import {
  appendNode,
  blank,
  bind,
  outline,
  prepareDefinition,
  checkFlow,
  assertVersion,
  newId,
  sources,
} from './actions.js'
import Bindings from './Bindings.jsx'

function Drafts({ bridge, action, replaceAction }) {
  const { Header, data } = useWork()
  const [system, setSystem] = useState(action.systemId)
  const [query, setQuery] = useState('')
  const state = useLoad(
    async (signal) => {
      const response = await bridge.inspect('state', { system_id: system }, signal)
      return response.workflows.filter((w) => w.system_id === system && w.can_manage && w.draft)
    },
    [system],
  )
  const matches = state.value?.filter((w) =>
    w.draft.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <Header title="저장한 초안">
        <button className="btn primary" onClick={() => replaceAction({ kind: 'new', systemId: system })}>
          <Plus size={16} />
          절차 등록
        </button>
      </Header>
      <div className="aDrafts">
        <div className="row">
          <select aria-label="관리 시스템" value={system} onChange={(e) => setSystem(e.target.value)}>
            {data.managed_systems.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <SearchBox value={query} change={setQuery} placeholder="초안 검색" primary />
        </div>
        {!state.value ? (
          <Wait state={state} inline />
        ) : matches.length ? (
          matches.map((w) => (
            <button
              key={w.id}
              className="jump"
              onClick={() => replaceAction({ kind: 'edit', workflowId: w.id, systemId: system })}
            >
              <FilePenLine size={19} />
              <span>
                <strong>{w.draft.name}</strong>
                <small>
                  {categories[w.draft.category]} ·{' '}
                  {w.published_version
                    ? '게시 ' + w.published_version + '판' + (w.unpublished_changes ? ' · 변경 있음' : '')
                    : '미게시'}{' '}
                  · {new Date(w.updated_at).toLocaleString('ko-KR')}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))
        ) : (
          <Empty title={query ? '일치하는 초안이 없습니다' : '이 시스템에는 저장한 초안이 없습니다'} />
        )}
      </div>
    </>
  )
}

export default function Studio(props) {
  return props.action.kind === 'drafts' ? <Drafts {...props} /> : <OpenStudio {...props} />
}
function OpenStudio(props) {
  const { bridge, action } = props
  const state = useLoad(async (signal) => {
    const { workflowId = '', systemId } = action
    const [ws, cat] = await Promise.all([
      bridge.inspect('state', { system_id: systemId, workflow_id: workflowId }, signal),
      bridge.inspect('catalog', {}, signal).catch((e) => {
        if (e.status === 401 || e.status === 403 || action.addApi) throw e
        return { api_catalog: null }
      }),
    ])
    if (!ws.capabilities.managed_systems.includes(systemId)) throw Error('절차 작성 권한이 없습니다.')
    const procedure = workflowId ? ws.workflow : null
    if (workflowId) {
      assertVersion(procedure, action)
      if (!procedure.can_manage || !procedure.draft) throw Error('초안 편집 권한을 확인하세요.')
    }
    const draft = procedure?.draft || blank(systemId)
    if (!procedure && action.addApi) {
      const op = cat.api_catalog.apis.find(
        (op) => op.id === action.addApi && op.can_use && op.state === 'active',
      )
      if (!op) throw Error('선택한 도구를 사용할 수 없습니다.')
      const first = outline(draft).jobs[0].node
      first.name = op.name
      bind(first, op)
    }
    return { procedure, draft, catalog: cat.api_catalog }
  }, [])
  if (!state.value) return <Wait state={state} title="업무 절차" />
  return <Editor {...props} {...state.value} />
}
function Editor({ procedure, draft, catalog, action, bridge, locks, finish, replaceAction }) {
  const { Header, data } = useWork()
  const request = useAction(locks)
  const [saved, setSaved] = useState(procedure)
  const [def, setDef] = useState(draft)
  const [current, select] = useState(action.addApi ? outline(draft).jobs[0].node.id : '')
  const [past, remember] = useState([])
  const [publish, askPublish] = useState(null)
  const paper = useRef(),
    road = useRef()
  const flow = useMemo(() => outline(def), [def])
  const { root, stages, jobs } = flow
  const { errors, wires, deps } = useMemo(() => checkFlow(def), [def])
  const step = jobs.find((j) => j.node.id === current)
  const stage = step?.stage || stages.find((s) => s.node.id === current)?.node
  const node = def.nodes[current]
  const dirty = def !== (saved?.draft || draft)
  const title = saved ? '절차 편집' : '절차 등록'
  const allowSave = !errors.length && !request.pending
  useEffect(() => {
    paper.current?.scrollTo(0, 0)
    road.current?.querySelector('[aria-current=step]')?.scrollIntoView({ block: 'nearest' })
  }, [current])
  function change(modify, pick = false) {
    if (locks.pending) return
    const next = structuredClone(def)
    const id = modify(next)
    remember((list) => [...list.slice(-29), { def, current }])
    setDef(next)
    locks.dirty = true
    request.setNotice('')
    request.setError('')
    if (pick) select(id)
  }
  function undo() {
    const last = past.at(-1)
    if (!last) return
    setDef(last.def)
    select(last.current)
    remember(past.slice(0, -1))
    locks.dirty = last.def !== (saved?.draft || draft)
  }
  const patch = (changes) => change((d) => Object.assign(current ? d.nodes[current] : d, changes))
  const addStage = () => change((d) => appendNode(d, root.id), true)
  const addJob = () =>
    change((d) => appendNode(d, stage?.id || stages.at(-1)?.node.id || appendNode(d, root.id)), true)
  function shift(delta) {
    change((d) => {
      const keys = d.nodes[node.parent].children
      const idx = keys.indexOf(current)
      keys.splice(idx, 1)
      keys.splice(idx + delta, 0, current)
    })
  }
  const ask = useConfirmation()
  async function remove() {
    const ids = [current, ...node.children]
    const affected = Object.values(def.nodes).find(
      (n) =>
        !ids.includes(n.id) &&
        (n.deps?.some((d) => ids.includes(d)) || sources(n).some((s) => ids.includes(s.job_id))),
    )
    if (affected) {
      request.setError(affected.name + '에서 사용하는 연결을 먼저 해제하세요.')
      return
    }
    if (
      !(await ask(
        node.type === 't' ? '단계를 삭제할까요?' : '작업을 삭제할까요?',
        '초안에서 “' +
          node.name +
          '”' +
          (node.type === 't' ? ' 단계와 단계 안의 작업을' : ' 작업을') +
          ' 삭제합니다. 기존 게시본과 실행 기록은 유지됩니다.',
        '초안에서 삭제',
        true,
      ))
    )
      return
    change((d) => {
      const parent = d.nodes[node.parent]
      parent.children = parent.children.filter((k) => k !== node.id)
      for (const key of ids) delete d.nodes[key]
      return node.type === 't' ? '' : node.parent
    }, true)
  }
  async function save() {
    if (saved && !dirty) return saved
    if (errors.length) throw Error(errors[0].message)
    const definition = prepareDefinition(def)
    const response = await bridge.submit(
      saved
        ? { action: 'save_draft', workflow_id: saved.id, expected_revision: saved.revision, definition }
        : { action: 'create_workflow', system_id: def.system_id, definition, expected_revision: 0 },
    )
    const workflow = response.workflow || {
      ...saved,
      draft: definition,
      revision: response.revision,
      draft_hash: response.draft_hash,
    }
    setSaved(workflow)
    setDef(workflow.draft)
    remember([])
    locks.dirty = false
    request.setNotice('초안을 저장했습니다. 게시 전까지 이전 게시본이 유지됩니다.')
    return workflow
  }
  async function review() {
    const w = await save()
    const result = await bridge.submit({
      action: 'validate_workflow',
      workflow_id: w.id,
      expected_revision: w.revision,
    })
    askPublish(result.validation)
  }
  async function post() {
    try {
      const res = await bridge.submit({
        action: 'publish_workflow',
        workflow_id: saved.id,
        expected_revision: saved.revision,
      })
      finish(
        { space: 'guide', id: saved.id, version: res.published_version },
        '게시 ' + res.published_version + '판을 열었습니다.',
      )
    } finally {
      askPublish(null)
    }
  }
  async function trial() {
    const w = await save()
    replaceAction({
      kind: 'trial',
      systemId: w.system_id,
      workflowId: w.id,
      revision: w.revision,
      draftHash: w.draft_hash,
    })
  }
  const siblings = node ? def.nodes[node.parent].children : []
  const row = (n, label, IconType) => (
    <button
      className={'aLink ' + (n?.type === 't' ? 'major' : '')}
      key={n?.id || 'meta'}
      aria-current={(n?.id || '') === current ? 'step' : undefined}
      onClick={() => {
        select(n?.id || '')
        request.setError('')
      }}
    >
      {IconType && <IconType size={15} />}
      <span>{label}</span>
      {n?.type === 't' && <Pencil size={14} />}
    </button>
  )
  return (
    <>
      <Header title={title}>
        <Icon
          className="aWide"
          label="실행 취소"
          disabled={!past.length || request.pending}
          onClick={undo}
        >
          <Undo2 size={16} />
        </Icon>
        <button
          className="btn"
          disabled={!allowSave || (!!saved && !dirty)}
          onClick={() => request.run(save)}
        >
          <Save size={15} />
          <span className="aWide">초안 </span>저장
        </button>
        <button
          className="btn"
          disabled={!allowSave}
          onClick={() => request.run(trial)}
          title="초안으로 시험해 보기"
        >
          <FlaskConical size={15} />
          시험
        </button>
        <button
          className="btn primary"
          disabled={!allowSave}
          onClick={() => request.run(review)}
          title="초안 저장 후 게시 내용 확인"
        >
          <Upload size={15} />
          게시
        </button>
      </Header>
      <div className="aSurface" data-editor63="">
        <Banner
          labels={[
            def.system_id,
            categories[def.category],
            saved?.published_version ? '게시 ' + saved.published_version + '판' : '새 초안',
          ]}
          title={def.name || '새 업무 절차'}
        >
          <small>
            {dirty
              ? '편집 중 · 저장 전'
              : saved
                ? '저장한 초안'
                : '초안을 저장한 뒤 시험하거나 게시할 수 있습니다.'}
          </small>
        </Banner>
        <div className="aLayout" ref={road}>
          <Road
            title="절차 구성"
            count={stages.length + '단계 · 작업 ' + jobs.length + '개'}
            footer={
              <>
                <button className="btn" onClick={addStage}>
                  <Plus size={15} />
                  단계 추가
                </button>
                <button className="btn" onClick={addJob} disabled={!stages.length}>
                  <Plus size={15} />
                  작업 추가
                </button>
              </>
            }
          >
            {row(null, '기본 정보', SlidersHorizontal)}
            {stages.map((s) => (
              <section key={s.node.id}>
                {row(s.node, String(s.no).padStart(2, '0') + '　' + (s.node.name || '새 단계'))}
                {s.items.map((j) =>
                  row(
                    j.node,
                    j.no + ' ' + (j.node.name || '새 작업'),
                    j.node.api_binding ? Braces : UserRound,
                  ),
                )}
              </section>
            ))}
          </Road>
          <div className="aBody">
            <select
              className="aMobile"
              aria-label="편집 위치"
              value={current}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">기본 정보</option>
              {stages.flatMap((s) => [
                <option key={s.node.id} value={s.node.id}>
                  {s.no}단계 {s.node.name}
                </option>,
                ...s.items.map((j) => (
                  <option key={j.node.id} value={j.node.id}>
                    {j.no} {j.node.name}
                  </option>
                )),
              ])}
            </select>
            <div className="aScroll" ref={paper}>
              <fieldset className="aPaper" disabled={request.pending}>
                <div className="row">
                  <div>
                    <small>
                      {node
                        ? stage
                          ? stages.find((s) => s.node === stage)?.no +
                            '단계' +
                            (step ? ' · ' + stage.name : '')
                          : ''
                        : '업무 절차'}
                    </small>
                    <h2>{step ? step.no + ' 작업 편집' : node ? '단계 편집' : '기본 정보'}</h2>
                  </div>
                  <div className="grow" />
                  {node && (
                    <>
                      <Icon
                        label="위로 이동"
                        disabled={siblings[0] === current}
                        onClick={() => shift(-1)}
                      >
                        <ArrowUp size={16} />
                      </Icon>
                      <Icon
                        label="아래로 이동"
                        disabled={siblings.at(-1) === current}
                        onClick={() => shift(1)}
                      >
                        <ArrowDown size={16} />
                      </Icon>
                      <Icon label="삭제" onClick={remove}>
                        <Trash2 size={16} />
                      </Icon>
                    </>
                  )}
                </div>

                {!node ? (
                  <>
                    <Field
                      label="절차 이름"
                      value={def.name}
                      change={(name) => patch({ name })}
                      placeholder="예) 교대 전 설비 점검"
                    />
                    <div>
                      <span className="aLabel">업무 목적</span>
                      <div className="aChoices">
                        {Object.entries(categories).map(([id, name]) => (
                          <button
                            key={id}
                            aria-pressed={id === def.category}
                            onClick={() => patch({ category: id })}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="aPair">
                      <Field
                        label="시스템"
                        options={data.managed_systems}
                        disabled={!!saved}
                        value={def.system_id}
                        change={(system_id) => patch({ system_id })}
                      />
                      <Field
                        label="수행 범위"
                        options={[
                          ...(!def.execution_scope ? [['', '기존 설정 유지']] : []),
                          ['system', '시스템 단위'],
                          ['factory', '공장 단위'],
                        ]}
                        value={def.execution_scope}
                        change={(execution_scope) => patch({ execution_scope })}
                      />
                    </div>
                    <Field
                      label="업무 설명"
                      value={def.description}
                      rows={3}
                      placeholder="이 절차를 언제 시작하고 무엇을 확인하나요?"
                      change={(description) => patch({ description })}
                    />
                    {jobs.length > 0 && (
                      <button className="link aNext" onClick={() => select(jobs[0].node.id)}>
                        첫 작업 편집
                        <ArrowRight size={15} />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {step && (
                      <div className="row">
                        <span className="aMode">
                          {node.api_binding ? (
                            <>
                              <Braces size={16} />
                              API 사용
                            </>
                          ) : node.mode === 'human' || !node.mode ? (
                            <>
                              <UserRound size={16} />
                              직접 수행
                            </>
                          ) : node.mode === 'ai' ? (
                            'AI 작업'
                          ) : (
                            '연결된 도구'
                          )}
                        </span>
                        <div className="grow" />
                        <button className="link" onClick={() => select(stage.id)}>
                          단계 편집
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                    <Field
                      label={step ? '작업 이름' : '단계 이름'}
                      value={node.name}
                      change={(name) => patch({ name })}
                    />
                    <Field
                      label={step ? '수행 내용' : '단계 안내'}
                      rows={3}
                      value={node.instructions ?? node.description}
                      change={(instructions) =>
                        patch({
                          instructions,
                          ...(node.instructions == null && node.description
                            ? { description: instructions }
                            : {}),
                        })
                      }
                    />
                    {step && (
                      <>
                        <Field
                          label="완료 기준"
                          rows={2}
                          value={node.completion?.rule}
                          change={(rule) => patch({ completion: { ...node.completion, rule } })}
                        />
                        {(!node.mode || node.mode === 'human') && <Checklist node={node} patch={patch} />}
                        <Bindings
                          key={node.id}
                          def={def}
                          node={node}
                          catalog={catalog}
                          change={(fn) => change((d) => fn(d.nodes[current]))}
                        />
                      </>
                    )}
                    {!step && (
                      <div className="aList">
                        <strong>단계 안의 작업</strong>
                        {jobs
                          .filter((j) => j.stage.id === current)
                          .map((j) =>
                            row(
                              j.node,
                              j.no + ' ' + j.node.name,
                              j.node.api_binding ? Braces : UserRound,
                            ),
                          )}
                      </div>
                    )}
                    <details className="aDetails" key={current}>
                      <summary>선행 조건 · {node.deps?.length || 0}</summary>
                      {stages
                        .flatMap((s) =>
                          s.node.id !== node.id
                            ? [
                                ...(s.node.id !== node.parent ? [s.node] : []),
                                ...(s.node.id !== node.id ? s.items.map((j) => j.node) : []),
                              ]
                            : [],
                        )
                        .filter((n) => n.id !== current)
                        .map((n) => (
                          <label className="aTick" key={n.id}>
                            <input
                              type="checkbox"
                              checked={node.deps?.includes(n.id) || false}
                              disabled={sources(node).some((ref) => ref.job_id === n.id)}
                              onChange={(e) =>
                                patch({
                                  deps: e.target.checked
                                    ? [...(node.deps || []), n.id]
                                    : node.deps.filter((id) => id !== n.id),
                                })
                              }
                            />
                            {n.type === 't'
                              ? '단계 전체 · '
                              : jobs.find((j) => j.node.id === n.id)?.no + ' '}
                            {n.name}
                            {sources(node).some((ref) => ref.job_id === n.id) && ' · 결과 연결'}
                          </label>
                        ))}
                      <small>
                        선택한 단계나 작업이 끝나야 진행할 수 있습니다. 결과 연결은 API 입력에서
                        변경하세요.
                      </small>
                    </details>
                    <button className="link aNext" onClick={addJob}>
                      작업 추가
                      <Plus size={15} />
                    </button>
                  </>
                )}
              </fieldset>
            </div>
            <div className="aFoot">
              {request.pending || request.error || request.notice ? (
                <Message state={request} />
              ) : errors.length ? (
                <button className="aMessage err" onClick={() => select(errors[0].id)}>
                  <AlertCircle size={16} />
                  {errors[0].message}
                </button>
              ) : (
                <span className="aMessage">
                  <CheckCircle2 size={16} />
                  결과 연결 {wires}개 · 선행 조건 {deps}개
                </span>
              )}
              <button className="btn aMobile" onClick={addStage}>
                단계 추가
              </button>
              <button className="btn aMobile" onClick={addJob} disabled={!stages.length}>
                작업 추가
              </button>
            </div>
          </div>
        </div>
      </div>
      {publish && (
        <Modal
          title="게시 내용 확인"
          close={() => {
            if (!locks.pending) askPublish(null)
          }}
        >
          <div className="aStack">
            <h3>{def.name}</h3>
            <p>
              {def.system_id} · {categories[def.category]} · {stages.length}단계 · {jobs.length}작업
            </p>
            {publish.errors.map((e, i) => (
              <p className="aMessage err" key={i}>
                {e}
              </p>
            ))}
            {publish.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
            <p>새로 시작하는 업무부터 이 판을 사용합니다. 진행 중인 회차에는 기존 판이 유지됩니다.</p>
            <div className="row">
              <span className="grow" />
              <button className="btn" onClick={() => askPublish(null)} disabled={request.pending}>
                돌아가기
              </button>
              <button
                className="btn primary"
                disabled={request.pending || !!publish.errors.length}
                onClick={() => request.run(post)}
              >
                게시하기
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
function Checklist({ node, patch }) {
  const items = node.confirmation_items || []
  if (node.result_block && !['human_confirm', 'checklist'].includes(node.result_block)) return null
  function save(values) {
    patch({ confirmation_items: values, result_block: values.length ? 'checklist' : 'human_confirm' })
  }
  return (
    <details className="aDetails">
      <summary>확인 항목 · {items.length}</summary>
      {items.map((item, i) => (
        <div key={item.id} className="row">
          <Field
            label={'항목 ' + (i + 1)}
            value={item.name}
            change={(name) => save(items.map((v) => (v.id === item.id ? { ...v, name } : v)))}
          />
          <Icon label={'항목 ' + (i + 1) + ' 삭제'} onClick={() => save(items.filter((v) => v !== item))}>
            <Trash2 size={16} />
          </Icon>
        </div>
      ))}
      <button className="link" onClick={() => save([...items, { id: newId('c'), name: '' }])}>
        <Plus size={14} />
        확인 항목 추가
      </button>
    </details>
  )
}
