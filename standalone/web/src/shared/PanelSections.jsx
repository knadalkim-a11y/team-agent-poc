import { graphChecks } from '../domain/graph/actions.js'
import { callOrder } from '../domain/dataflow/ports.js'
import { useState, useId } from 'react'
import {
  Braces,
  Check,
  ChevronDown,
  ClipboardCheck,
  Layers,
  ListChecks,
  Pencil,
  Link2,
  X,
  GitBranch,
} from 'lucide-react'
import { labelOf } from '../domain/connections/plan.js'
import { workflowFiles } from '../domain/connections/workflowOperation.js'

const icons = {
  job: ListChecks,
  api: Braces,
  stage: Layers,
  review: ClipboardCheck,
  path: GitBranch,
  data: Link2,
}
export function PanelHeading({
  type = 'job',
  tag,
  meta,
  title,
  edit,
  headRef,
  actions,
  close,
  closeLabel,
  disabled,
  back,
}) {
  const Mark = icons[type] || ListChecks
  const nameId = useId()
  return (
    <div className="head85">
      {back}
      <span className={'glyph85 kind-' + type} aria-hidden="true">
        <Mark size={19} strokeWidth={1.9} />
      </span>
      <div className="who85">
        <div className="where85">
          <strong>{tag}</strong>
          {meta && <span title={typeof meta === 'string' ? meta : undefined}>{meta}</span>}
        </div>
        {edit ? (
          <label className="nameEdit85">
            <input
              id={nameId}
              type="text"
              value={title}
              aria-label={edit.label}
              title={edit.label + ' 수정'}
              placeholder={edit.placeholder}
              maxLength={160}
              onChange={(e) => edit.change(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
              }}
            />
            <Pencil size={14} aria-hidden="true" />
          </label>
        ) : (
          <h2 className="unitHeading84" tabIndex={-1} ref={headRef} title={title} aria-live="polite">
            {title}
          </h2>
        )}
      </div>
      <div className="headActions85">
        {actions}
        {close && (
          <button
            type="button"
            disabled={disabled}
            className="icon85"
            onClick={close}
            aria-label={closeLabel || '닫기'}
            title={closeLabel || '닫기'}
          >
            <X aria-hidden="true" size={18} />
          </button>
        )}
      </div>
    </div>
  )
}

export function GroupTitle({ children, meta, action }) {
  return (
    <div className="groupTitle85">
      <h3>{children}</h3>
      {meta && <span>{meta}</span>}
      {action && <div className="tail85">{action}</div>}
    </div>
  )
}

export function PanelFold({ label, value, children, initial = false, className = '', onOpen }) {
  return (
    <details
      className={'fold85 ' + className}
      open={initial || undefined}
      onToggle={(e) => {
        if (e.currentTarget === e.target && e.currentTarget.open) onOpen?.()
      }}
    >
      <summary>
        <b>{label}</b>
        {value && <span>{value}</span>}
        <ChevronDown aria-hidden="true" size={16} />
      </summary>
      <div className="foldBody85">{children}</div>
    </details>
  )
}

export function shortNames(names, limit = 1) {
  const a = [...new Set((names || []).filter(Boolean))]
  return a.slice(0, limit).join(' · ') + (a.length > limit ? ' 외 ' + (a.length - limit) + '개' : '')
}

function selectedOutputs(c) {
  if (!c) return []
  const files = workflowFiles(c.op).filter((f) => c.l.file_outputs?.includes(f.path))
  return [...files, ...c.fields.filter((f) => c.l.outputs?.includes(f.key || f.path))]
}

// Use the same port names and reading order on the published graph and editable draft.
function describeApiCall(job, c, order) {
  const args = Object.entries(c.l.inputs || {})
  const inputs = args.map(([name]) => {
    const param = c.op?.inputs?.find((f) => f.name === name)
    return param
      ? labelOf(param)
      : job.inputs?.find((a) => a.name === name && a.link.id === c.l.id)?.label || name
  })
  const selected = selectedOutputs(c)
  const names = selected.map(labelOf)
  const assigned = order.outgoing
    .map((l) => selected.find((a) => a.key === l.field || a.path === l.field)?.label || l.field)
    .filter(Boolean)
  const result = shortNames(assigned.length ? assigned : names, 2) || '이 작업에서 확인'
  return {
    source: order.incoming.length > 0,
    input: shortNames(inputs) || '입력 없음',
    result,
    connected: assigned.length > 0,
    outputs: names,
  }
}
export function ApiSequence({
  job,
  calls = job.calls,
  onChoose,
  issue,
  heading = 'API 실행 순서',
  action,
  showTitle = true,
}) {
  const [expanded, show] = useState(false)
  const limit = 4
  if (!calls?.length && !action) return null
  const order = callOrder(calls, job.key)
  return (
    <section className="sequence85">
      {showTitle && (
        <GroupTitle action={action} meta={calls.length ? calls.length + '개' : ''}>
          {heading}
        </GroupTitle>
      )}
      <ol className="stepList85">
        {calls.slice(0, expanded ? undefined : limit).map((c, i) => {
          const desc = describeApiCall(job, c, order[i])
          const warn = issue?.(c)
          const content = (
            <>
              <span className="seqNum85">{i + 1}</span>
              <span className="apiCopy85">
                <span className="apiTitle85">
                  <b>{c.title}</b>
                  {warn && <em>확인 필요</em>}
                </span>
                <span className="io85">
                  <span className={desc.source ? 'from85' : ''}>
                    {desc.source ? <Link2 size={13} aria-label="앞 API 결과" /> : null}
                    {order[i].from && order[i].from + '에서 '}
                    {desc.input}
                  </span>
                  <span className="pipe85" aria-label="조회 결과">
                    →
                  </span>
                  <span className={desc.connected ? 'from85' : ''} title={desc.outputs.join(' · ')}>
                    {desc.result}
                    {desc.connected ? (order[i].to ? ' · ' + order[i].to + '에 전달' : ' 전달') : ''}
                  </span>
                </span>
              </span>
              {onChoose && <Pencil className="pen85" size={15} aria-hidden="true" />}
            </>
          )
          return (
            <li key={c.l.id} className={desc.connected ? 'linked85' : ''}>
              {onChoose ? (
                <button
                  type="button"
                  onClick={() => onChoose(c)}
                  className="editCall85"
                  title={c.title + ' 설정'}
                >
                  {content}
                </button>
              ) : (
                <div className="editCall85">{content}</div>
              )}
            </li>
          )
        })}
      </ol>
      {calls.length > limit && (
        <button type="button" className="link85" aria-expanded={expanded} onClick={() => show(!expanded)}>
          {expanded ? '접기' : '나머지 API ' + (calls.length - limit) + '개 보기'}
        </button>
      )}
    </section>
  )
}

export function RunSteps({ plan }) {
  const { unit, job, list, calls } = plan
  const [all, setAll] = useState(false)
  if (unit.kind === 'api') {
    const c = calls[0] || job.calls.find((x) => x.l.id === unit.connectionId)
    const chosen = selectedOutputs(c)
    return (
      <section className="preview85">
        <GroupTitle>받을 결과</GroupTitle>
        {chosen.length ? (
          <ul className="fields85">
            {chosen.map((x) => (
              <li key={x.key || x.path}>{x.label}</li>
            ))}
          </ul>
        ) : (
          <p>응답 여부를 확인합니다.</p>
        )}
        <p className="hint85">선택한 API만 조회하고 여기서 멈춥니다.</p>
      </section>
    )
  }
  if (unit.kind === 'job' && calls.length) {
    const info = job.node.instructions?.trim() || job.node.completion?.rule?.trim()
    return (
      <>
        <ApiSequence job={job} calls={calls} />
        {info &&
          (info.length > 78 ? (
            <PanelFold label="수행 안내" className="readGuide85">
              <p>{info}</p>
            </PanelFold>
          ) : (
            <p className="hint85 readGuide85">{info}</p>
          ))}
        {(job.node.human_confirmation || job.node.route?.judge || graphChecks(job.node).length > 0) && (
          <div className="confirmHint85">
            <ClipboardCheck size={17} />
            조회 후 담당자가 확인합니다.
          </div>
        )}
      </>
    )
  }
  if (unit.kind === 'job')
    return (
      <section className="manual85">
        <GroupTitle>확인할 내용</GroupTitle>
        <p>
          {job.node.instructions || job.node.completion?.rule || '담당자가 직접 확인하는 작업입니다.'}
        </p>
        {!!graphChecks(job.node).length && (
          <ul>
            {graphChecks(job.node).map((x) => (
              <li key={x.id}>
                <span className="preBox86" aria-hidden="true" />
                {x.name}
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  return (
    <section className="pathPreview85">
      <GroupTitle meta={list.length + '개 작업'}>이 단계의 실행 범위</GroupTitle>
      <ul>
        {list.slice(0, all ? undefined : 4).map((j) => {
          const batch = calls.filter((c) => c.key === j.key)
          return (
            <li key={j.key}>
              <span className="jobNo85">{j.no}</span>
              <div>
                <b>{j.title}</b>
                {!!batch.length && <span>{batch.map((c) => c.title).join(' · ')}</span>}
                {(!batch.length || j.node.human_confirmation || j.node.route?.judge) && (
                  <span>{j.node.route?.judge ? '담당자 판정' : '담당자 확인'}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {list.length > 4 && (
        <button className="link85" type="button" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? '접기' : '나머지 작업 ' + (list.length - 4) + '개 보기'}
        </button>
      )}
      <p className="hint85">
        {list.length > 1 ? '조건에 맞는 작업만 수행하고 ' : ''}이 단계에서 멈춥니다.
      </p>
    </section>
  )
}
