import React, { useState } from 'react'
import {
  Braces,
  Check,
  ChevronRight,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  Hand,
  Pencil,
  Plus,
  ClipboardPaste,
  ListTree,
  Sparkles,
  UserRound,
  TriangleAlert,
  FileText,
  SlidersHorizontal,
  Workflow,
} from 'lucide-react'
import { Field } from '../ActionUI.jsx'
import { Icon, Modal } from '../shared.jsx'
import { categories } from '../model.js'
import { appendNode } from '../actions.js'
import { parseWork, canConvert, convert, updateConnections } from './author.js'
import { ApiTrail, Panel, countText } from './Panel.jsx'
import { previewTask } from './preview.js'
import { linksOf, external, pin, connName, sourcesFor, connectionSummary } from './plan.js'

function OutlinePreview({ stages }) {
  return (
    <ol className="u71-preview">
      {stages.map((s, i) => (
        <li key={i}>
          <strong>
            <span className="u71-count">{String(i + 1).padStart(2, '0')}</span>
            {s.name}
          </strong>
          <ol>
            {s.jobs.map((j, k) => (
              <li key={k}>
                <span>
                  {i + 1}.{k + 1}
                </span>
                {j.name}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  )
}
function Paste({ text, set, wide = false }) {
  return (
    <Field
      label="작업 목록"
      value={text}
      change={set}
      rows={wide ? 7 : 5}
      placeholder={'[예방 점검]\n점검 대상 선정\n최근 보전 이력 확인\n[후속 조치]\n보전 계획 기록'}
    />
  )
}
export function FirstEntry({ def, patch, systems, text, setText, begin, stageCount, request }) {
  const stages = parseWork(text)
  const jobs = stages.reduce((s, t) => s + t.jobs.length, 0)
  return (
    <div className="u71-entry" data-editor71="">
      <div className="u71-scroll">
        <div className="u71-entryform">
          <h2>새 업무 절차</h2>
          <p>평소 하던 일을 순서대로 적어 주세요. API는 나중에 연결할 수 있습니다.</p>
          <Field
            label="절차 이름"
            value={def.name}
            change={(name) => patch({ name })}
            placeholder="예) 교대 전 설비 점검"
          />
          <div className="u71-pair">
            <Field
              label="담당 시스템"
              value={def.system_id}
              options={systems}
              change={(system_id) => patch({ system_id })}
            />
            <Field
              label="수행 범위"
              value={def.execution_scope}
              options={[
                ['system', '시스템 단위'],
                ['factory', '공장 단위'],
              ]}
              change={(execution_scope) => patch({ execution_scope })}
            />
          </div>
          <div>
            <span className="aLabel">업무 분류</span>
            <div className="aChoices">
              {Object.entries(categories).map(([id, n]) => (
                <button
                  key={id}
                  aria-pressed={def.category === id}
                  onClick={() => patch({ category: id })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <Paste text={text} set={setText} wide />
          <small>
            한 줄에 작업 하나씩, 단계 이름은 [ ]로 묶어 주세요. 엑셀의 단계·작업·수행 내용·완료 기준 열도
            붙여 넣을 수 있습니다.
          </small>
          <Field
            label="업무 설명"
            value={def.description}
            change={(description) => patch({ description })}
            rows={2}
            placeholder="이 절차는 언제 수행하나요?"
          />
          {request.error && (
            <p role="alert" className="aMessage err">
              {request.error}
            </p>
          )}
          <div className="u71-apply">
            <button className="btn primary" onClick={begin}>
              {text.trim() ? '절차 만들기' : '첫 작업 편집'} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
      <aside className="u71-entryaside">
        <h3>
          <ListTree size={18} />
          절차 구성{' '}
          {jobs > 0 && (
            <small>
              {stages.length}단계 · 작업 {jobs}개
            </small>
          )}
        </h3>
        {jobs ? (
          <OutlinePreview stages={stages} />
        ) : (
          <div className="u71-empty">
            <FileText size={24} />
            <b>작업을 적으면 구성이 보입니다.</b>
            <small>단계 안에서 작업을 추가하거나 순서를 바꿀 수 있습니다.</small>
          </div>
        )}
        <p className="u71-advice">
          <Braces size={18} />
          작업마다 API를 여러 개 연결하고 담당자가 확인할 시점을 정할 수 있습니다.
        </p>
      </aside>
    </div>
  )
}
export function Paper({
  def,
  saved,
  dirty,
  flow,
  select,
  current,
  ops,
  change,
  errors,
  openFlow,
  addStage,
  addJob,
  paste,
}) {
  const [closed, fold] = useState([])
  return (
    <div className="u71-left">
      <div className="u71-document aRoadBody">
        <div className="u71-meta aBanner">
          <small>{dirty ? '저장 전' : saved ? '저장한 초안' : '새 초안'}</small>
          <span>
            {def.system_id}　|　{categories[def.category]}
          </span>
          <span className="grow" />
          <span>
            {flow.stages.length}단계 · 작업 {flow.jobs.length}개
          </span>
        </div>
        <div className="u71-title">
          <button onClick={() => select('')} title="기본 정보 수정">
            {def.name || '새 업무 절차'}
            <Pencil size={16} />
          </button>
          <button className="c71-link" onClick={openFlow}>
            <Workflow size={16} />
            흐름 보기
          </button>
        </div>
        {flow.stages.map(({ node: s, no, items }) => {
          const collapsed = closed.includes(s.id)
          return (
            <section key={s.id} className="u71-stage">
              <div className="u71-stagehead">
                <button
                  aria-expanded={!collapsed}
                  onClick={() => fold(collapsed ? closed.filter((id) => id !== s.id) : [...closed, s.id])}
                >
                  <span className="u71-count">{String(no).padStart(2, '0')}</span>
                  <b>{s.name || '단계 이름'}</b>
                  <ChevronDown size={15} />
                </button>
                <span className="grow" />
                <Icon label={no + '단계 편집'} onClick={() => select(s.id)}>
                  <Pencil size={15} />
                </Icon>
                <button
                  className="u71-quiet"
                  onClick={() => {
                    fold(closed.filter((id) => id !== s.id))
                    change((d) => appendNode(d, s.id), true)
                  }}
                >
                  <Plus size={15} />
                  작업 추가
                </button>
              </div>
              {!collapsed &&
                items.map(({ node: n, no }) => {
                  const linked = linksOf(n).length
                  const op = n.api_binding && pin(ops, n.api_binding)
                  const Geom = linked || op ? Braces : n.mode === 'ai' ? Sparkles : Hand
                  const badge = linked
                    ? 'API ' + linked + '개' + (n.human_confirmation !== false ? ' · 확인' : '')
                    : n.mode === 'ai'
                      ? 'AI 검토'
                      : n.api_binding
                        ? n.result_block === 'change_request'
                          ? '변경 요청'
                          : 'API 1개'
                        : '직접 수행'
                  const issue = errors.find((x) => x.id === n.id)
                  return (
                    <button
                      className="u71-card"
                      key={n.id}
                      data-jid={n.id}
                      aria-current={n.id === current ? 'step' : undefined}
                      aria-pressed={n.id === current}
                      onClick={() => select(n.id)}
                    >
                      <span className={'u71-glyph ' + (linked || op ? 'has-link' : '')}>
                        <Geom size={19} />
                      </span>
                      <span className="u71-info">
                        <span>
                          <em>{no}</em>
                          <b>{n.name || '작업 이름 입력'}</b>
                        </span>
                        <small>
                          {issue ? (
                            issue.message
                          ) : linked ? (
                            <ApiTrail node={n} catalog={ops} />
                          ) : (
                            op?.name ||
                            n.instructions ||
                            n.completion?.rule ||
                            '작업 설정에서 수행 내용을 적어 주세요.'
                          )}
                        </small>
                      </span>
                      <span className={'u71-tag ' + (issue ? 'wrong' : linked ? 'ready' : '')}>
                        {issue ? '설정 필요' : badge}
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )
                })}
            </section>
          )
        })}
        <div className="aInserts u71-inserts">
          <button className="btn" onClick={addStage}>
            <Plus size={15} />
            단계 추가
          </button>
          <button className="btn" onClick={paste}>
            <ClipboardPaste size={15} />
            여러 작업 붙여넣기
          </button>
          <button className="u71-quiet" onClick={addJob} disabled={!flow.stages.length}>
            <Plus size={15} />
            작업 추가
          </button>
        </div>
      </div>
    </div>
  )
}
export function PasteDialog({ close, apply, remaining }) {
  const [text, set] = useState('')
  const stages = parseWork(text)
  const count = stages.reduce((n, s) => n + s.jobs.length, 0)
  return (
    <Modal title="여러 작업 붙여넣기" close={close} className="c71-dialog" large>
      <Paste text={text} set={set} />
      <p>기존 작업을 유지하고 아래 단계를 맨 뒤에 추가합니다.</p>
      <OutlinePreview stages={stages} />
      {count + stages.length > remaining && (
        <p role="alert">한 절차의 단계와 작업은 모두 합해 249개까지 등록할 수 있습니다.</p>
      )}
      <div className="c71-actions">
        <button className="btn" onClick={close}>
          취소
        </button>
        <button
          className="btn primary"
          disabled={!count || count + stages.length > remaining}
          onClick={() => apply(stages)}
        >
          작업 {count}개 추가
        </button>
      </div>
    </Modal>
  )
}
export function ConnectionsView({ steps, ops, select, close }) {
  return (
    <Modal title="업무 흐름" close={close} className="c71-dialog" large>
      <div className="u71-flow">
        {steps.map(({ node, no }, i) => (
          <section key={node.id}>
            <button
              className="u71-flowhead"
              onClick={() => {
                close()
                select(node.id)
              }}
            >
              <span>{no}</span>
              <strong>{node.name}</strong>
              <ChevronRight size={16} />
            </button>
            {linksOf(node).length ? (
              <ol className="c71-chain-list">
                {linksOf(node).map((l, k) => {
                  const op = pin(ops, l)
                  return (
                    <li key={l.id}>
                      <span>{k + 1}</span>
                      <div>
                        <b>{connName(l, op)}</b>
                        <small>
                          {connectionSummary(l, op, sourcesFor(steps.slice(0, i), node, k, ops))}
                        </small>
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : (
              <p>
                {node.api_binding ? pin(ops, node.api_binding)?.name : node.instructions || '직접 수행'}
              </p>
            )}
            {node.human_confirmation !== false && (
              <small>
                <UserRound size={14} />
                담당자 확인{node.confirmation_notes ? ' · ' + node.confirmation_notes : ''}
              </small>
            )}
          </section>
        ))}
      </div>
    </Modal>
  )
}
export function JobSettings({
  node,
  ops,
  steps,
  step,
  change,
  patch,
  ask,
  children,
  register,
  initial,
  onClose,
}) {
  const grouped = linksOf(node).length > 0
  const simple =
    grouped ||
    ((!node.mode || node.mode === 'human') &&
      !node.confirmation_items?.length &&
      !node.skills?.length &&
      !node.tool_reference &&
      (!node.result_block || node.result_block === 'human_confirm'))
  const upgrade = canConvert(node, steps, ops)
  const preview = React.useMemo(
    () => (grouped ? previewTask(steps, node, ops) : []),
    [steps, node, ops, grouped],
  )
  const instructions = (
    <Field
      label="수행 내용"
      rows={3}
      value={node.instructions ?? node.description}
      change={(instructions) => patch({ instructions })}
    />
  )
  const complete = (
    <Field
      label="완료 기준"
      rows={2}
      value={node.completion?.rule}
      change={(rule) => patch({ completion: { ...node.completion, rule } })}
    />
  )
  return (
    <>
      {simple ? (
        <Panel
          key={node.id}
          node={node}
          catalog={ops}
          steps={steps}
          number={step.no}
          register={register}
          initial={initial}
          onClose={onClose}
          results={preview}
          sampleLabel="등록한 응답 예시 · 실제 호출 없음"
          preview={(links, i) => {
            const sample = previewTask(steps, node, ops, links).find((r) => r.id === links[i]?.id)
            return sample ? '예시 · ' + countText(sample) : null
          }}
          patch={(values) => change((d) => updateConnections(d.nodes[node.id], values, ops))}
        />
      ) : (
        <>
          {instructions}
          {upgrade && (
            <button
              className="btn"
              onClick={async () => {
                if (
                  await ask(
                    '여러 API를 연결할까요?',
                    '단일 API의 입력을 유지하고 전체 결과를 작업 단위로 확인하게 됩니다. 기존 게시본은 유지됩니다.',
                    '연결 방식 전환',
                  )
                )
                  change((d) => convert(d.nodes[node.id], ops))
              }}
            >
              <Plus size={15} />
              여러 API 연결로 전환
            </button>
          )}
        </>
      )}
      {grouped ? (
        <details className="u71-other">
          <summary>GSOP 수행 내용과 완료 기준</summary>
          {instructions}
          {complete}
        </details>
      ) : (
        <>
          {complete}
          {simple ? (
            <details className="u71-other">
              <summary>확인 목록 · 변경 요청 · AI 검토</summary>
              {children}
            </details>
          ) : (
            children
          )}
        </>
      )}
    </>
  )
}
