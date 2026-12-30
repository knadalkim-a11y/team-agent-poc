import React, { useState, useId } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Check,
  Braces,
  Search,
  Plus,
  Trash2,
  ListFilter,
  TriangleAlert,
  Link2,
} from 'lucide-react'
import { Modal, Icon } from '../../shared/WorkspaceUI.jsx'
import { newId } from '../../domain/graph/actions.js'
import {
  readMethod,
  pin,
  newLink,
  linksOf,
  join,
  filterOps,
  needsValue,
  compatibleFields,
  validateLink,
  sourceFor,
  sourcesFor,
  usedBy,
  typed,
  labelOf,
  suggested,
  connName,
  connectionSummary,
} from '../../domain/connections/plan.js'
const list = (entries) =>
  entries.map(([id, t]) => (
    <option key={id} value={id}>
      {t}
    </option>
  ))
const Field = ({ title, value, choices, onChange }) => (
  <select
    className="c71-input"
    aria-label={title}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {list(choices)}
  </select>
)
export function Typed({ label, type, value, set, examples = [], options }) {
  const id = useId()
  if (type === 'string' && options?.length)
    return (
      <Field
        title={label}
        value={value || ''}
        choices={[['', '선택'], ...options.map((o) => [o.id, o.name])]}
        onChange={set}
      />
    )
  if (type === 'boolean')
    return (
      <Field
        title={label}
        value={value == null ? '' : String(value)}
        choices={[
          ['', '선택'],
          ['true', '예'],
          ['false', '아니요'],
        ]}
        onChange={(v) => set(typed(v, type))}
      />
    )
  const structured = type === 'array' || type === 'object'
  return (
    <>
      <input
        className="c71-input"
        aria-label={label}
        value={typeof value === 'object' && value != null ? JSON.stringify(value) : (value ?? '')}
        list={examples.length ? id : undefined}
        type={['integer', 'number'].includes(type) ? 'number' : type === 'date' ? 'date' : 'text'}
        step={type === 'number' ? 'any' : undefined}
        placeholder={structured ? (type === 'array' ? '예) ["A","B"]' : '객체 입력') : label + ' 입력'}
        onChange={(e) => set(typed(e.target.value, type))}
      />
      {!!examples.length && (
        <datalist id={id}>
          {examples.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </>
  )
}
function Input({ p, src, edit, previous, index }) {
  const available = previous.filter((s) => compatibleFields(s, p).length)
  const proposal = suggested(previous, p)
  const ref = src?.result,
    source = ref && sourceFor(previous, ref)
  const fields = compatibleFields(source, p)
  const label = labelOf(p)
  const awaiting = p.prior && !src
  const kind = ref || awaiting ? 'result' : src?.input ? 'input' : src ? 'constant' : 'omit'
  function pick(s) {
    if (!s) return
    const preferred = s === proposal?.source ? proposal.field : compatibleFields(s, p)[0]
    edit(join(s, preferred, p))
  }
  const options = [
    ...(p.required ? [] : [['omit', '사용 안 함']]),
    ...(p.in === 'file' ? [] : [['constant', '직접 지정']]),
    ['input', '실행 시 입력'],
    ...(available.length || ref || awaiting ? [['result', '앞선 API 결과']] : []),
  ]
  function choose(k) {
    if (k === 'result') return pick(proposal?.source || available.at(-1))
    edit(
      k === 'input'
        ? { input: newId('v') }
        : k === 'constant'
          ? { constant: typed(p.value, p.type) }
          : null,
    )
  }
  const from = fields.find((f) => f.path === ref?.field)
  return (
    <div className="c71-param">
      <div className="c71-param-name">
        {label}
        {p.required && <span>필수</span>}
      </div>
      <div className="c71-param-body">
        <div className="c71-pair">
          <Field title={label + ' 입력 방식'} value={kind} choices={options} onChange={choose} />
          {kind === 'constant' ? (
            <Typed
              label={label}
              type={p.type}
              value={src.constant}
              set={(v) => edit({ constant: v })}
              examples={p.examples}
              options={p.options}
            />
          ) : ref || awaiting ? (
            <Field
              title={label + ' 출처'}
              value={source?.key || ''}
              choices={[
                ...(!source ? [['', awaiting ? '이전 작업 결과 선택' : '결과 다시 선택']] : []),
                ...available.map((s) => [s.key, s.title]),
              ]}
              onChange={(v) => pick(available.find((s) => s.key === v))}
            />
          ) : (
            <small>
              {kind === 'input' ? '실행할 때 담당자가 입력합니다.' : '이 항목은 보내지 않습니다.'}
            </small>
          )}
        </div>
        {ref && (
          <div className="c71-pair">
            <Field
              title={label + ' 결과 항목'}
              value={ref.field}
              choices={[
                ...(!from ? [['', '항목 선택']] : []),
                ...fields.map((f) => [f.path, labelOf(f)]),
              ]}
              onChange={(v) =>
                edit(
                  join(
                    source,
                    fields.find((f) => f.path === v),
                    p,
                  ),
                )
              }
            />
            <Field
              title={label + ' 전달 방식'}
              value={ref.mode}
              choices={
                p.in === 'file'
                  ? [['one', '결과 파일 하나']]
                  : p.type === 'array' && from?.type !== 'array'
                    ? [['batch', '목록 한 번에 전달']]
                    : [
                        ['each', '한 건씩 반복 조회'],
                        ['one', '결과가 한 건일 때만'],
                      ]
              }
              onChange={(mode) => edit({ result: { ...ref, mode } })}
            />
          </div>
        )}
        {!ref && proposal && (
          <button className="c71-link" onClick={() => pick(proposal.source)}>
            <Link2 size={14} />
            {proposal.source.local
              ? proposal.source.position + '번 API'
              : proposal.source.no + ' 작업'}의 {labelOf(proposal.field)} 사용
          </button>
        )}
        {!ref && !available.length && index > 0 && p.required && (
          <small>앞선 결과에 연결할 수 있는 항목이 없습니다.</small>
        )}
      </div>
    </div>
  )
}
function Filters({ op, link, patch }) {
  const fields = op.fields.filter(
      (f) => link.outputs.includes(f.path) && !['array', 'object'].includes(f.type),
    ),
    rules = link.filters || []
  function update(index, rule) {
    patch({ filters: rules.map((r, i) => (i === index ? rule : r)) })
  }
  const fresh = (f) => ({ field: f.path, op: Object.keys(filterOps(f.type))[0], value: '' })
  return (
    <div className="c71-filters">
      <div className="c71-head">
        <strong>
          <ListFilter size={16} />
          결과 선별
        </strong>
        {rules.length > 1 && (
          <Field
            title="조건 조합"
            value={link.match}
            choices={[
              ['all', '모두 충족'],
              ['any', '하나 이상 충족'],
            ]}
            onChange={(match) => patch({ match })}
          />
        )}
        <button
          className="c71-link"
          disabled={!fields.length || rules.length >= 12}
          onClick={() => patch({ filters: [...rules, fresh(fields[0])] })}
        >
          <Plus size={15} />
          조건 추가
        </button>
      </div>
      {!rules.length && (
        <small>조회 결과를 모두 사용합니다. 필요한 항목만 남기려면 조건을 추가하세요.</small>
      )}
      {rules.map((r, i) => {
        const f = fields.find((t) => t.path === r.field),
          base = i + 1 + '번 조건 ',
          others = fields.filter((t) => t.type === f?.type && t !== f)
        return (
          <div className="c71-filter" key={i}>
            <Field
              title={base + '항목'}
              value={r.field}
              choices={fields.map((t) => [t.path, labelOf(t)])}
              onChange={(v) => update(i, fresh(fields.find((t) => t.path === v)))}
            />
            <Field
              title={base + '비교'}
              value={r.op}
              choices={Object.entries(filterOps(f?.type))}
              onChange={(op) => update(i, needsValue(op) ? { ...r, op } : { field: r.field, op })}
            />
            {needsValue(r.op) ? (
              <div className="c71-filter-value">
                {r.other ? (
                  <Field
                    title={base + '비교 대상'}
                    value={r.other}
                    choices={others.map((t) => [t.path, labelOf(t)])}
                    onChange={(other) => update(i, { field: r.field, op: r.op, other })}
                  />
                ) : (
                  <Typed
                    type={f?.type}
                    label={base + '값'}
                    value={r.value}
                    set={(value) => update(i, { ...r, value })}
                    examples={f?.examples}
                  />
                )}
                {!!others.length && (
                  <button
                    className="c71-link"
                    onClick={() =>
                      update(
                        i,
                        r.other
                          ? { field: r.field, op: r.op, value: '' }
                          : { field: r.field, op: r.op, other: others[0].path },
                      )
                    }
                  >
                    {r.other ? '직접 입력' : '다른 항목과 비교'}
                  </button>
                )}
              </div>
            ) : (
              <span />
            )}
            <Icon
              label={base + '삭제'}
              onClick={() => patch({ filters: rules.filter((_, j) => j !== i) })}
            >
              <Trash2 size={15} />
            </Icon>
          </div>
        )
      })}
    </div>
  )
}
export default function Configure({
  catalog,
  node,
  steps,
  number,
  index,
  initial,
  close,
  apply,
  register,
  preview,
}) {
  const links = linksOf(node),
    isNew = index === links.length
  const [link, set] = useState(initial || links[index]),
    [query, search] = useState(''),
    [removing, remove] = useState(false)
  const op = link ? pin(catalog, link) : null
  const all = steps.slice(
    0,
    steps.findIndex((s) => s.node.id === node.id),
  )
  const previous = sourcesFor(all, node, index, catalog)
  const dependencies = link ? usedBy(node, link.id, steps) : []
  const q = query.toLowerCase().trim()
  const available = catalog.filter(
    (a) =>
      readMethod(a) &&
      a.selectable !== false &&
      (!q ||
        [a.name, a.purpose, a.service, ...a.fields.map(labelOf)].join(' ').toLowerCase().includes(q)),
  )
  function patch(change) {
    set({ ...link, ...change })
  }
  const input = (p, src) => {
    const inputs = { ...link.inputs }
    if (src) inputs[p.name] = src
    else delete inputs[p.name]
    patch({ inputs })
  }
  const issue = link && validateLink(link, op, previous)
  const next = link ? [...links.slice(0, index), link, ...links.slice(index + 1)] : links
  const test = !issue && link && preview ? preview(next, index) : null
  function move(delta) {
    const i = index + delta
    const adjacent = next[i]
    if (!adjacent || issue) return false
    const later = delta > 0 ? adjacent : link,
      earlier = delta > 0 ? link : adjacent
    return !Object.values(later.inputs).some(
      (s) => s.result?.job_id === node.id && s.result.connection_id === earlier.id,
    )
  }
  function reposition(delta) {
    const ordered = [...next]
    ordered.splice(index, 1)
    ordered.splice(index + delta, 0, link)
    apply(ordered)
  }
  if (removing)
    return (
      <Modal title="API 연결 해제" close={close} className="c71-dialog">
        {dependencies.length ? (
          <p>{dependencies.join(', ')}에서 이 결과를 사용합니다. 해당 입력을 먼저 변경하세요.</p>
        ) : (
          <p>
            {index + 1}번 {connName(link, op)} 연결을 해제합니다. 등록한 API는 도구에 남습니다.
          </p>
        )}
        <div className="c71-actions">
          <button className="btn" onClick={() => remove(false)}>
            돌아가기
          </button>
          {!dependencies.length && (
            <button className="btn primary" onClick={() => apply(links.filter((c) => c.id !== link.id))}>
              연결 해제
            </button>
          )}
        </div>
      </Modal>
    )
  return (
    <Modal title={link ? 'API 연결 설정' : 'API 연결'} close={close} className="c71-dialog" large>
      <div className="c71-breadcrumb">
        {number} {node.name}
        <ChevronRight size={14} />
        {index + 1}번째 API
      </div>
      {!link ? (
        <>
          <div className="c71-search">
            <Search size={17} />
            <input
              autoFocus
              placeholder="API 이름, 용도, 결과 항목 검색"
              aria-label="API 검색"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="c71-head">
            <strong>
              조회 API <span>{available.length}</span>
            </strong>
            {register && (
              <button
                className="c71-link"
                onClick={() => {
                  close()
                  register()
                }}
              >
                <Plus size={15} />새 API 등록
              </button>
            )}
          </div>
          <div className="c71-options">
            {available.map((a) => {
              const inUse = links.filter((x) => x.operation_id === a.id).length
              const matches = a.inputs.filter((p) => suggested(previous, p)).map(labelOf)
              return (
                <button key={a.id + '@' + a.version} onClick={() => set(newLink(a, newId('c')))}>
                  <span className="c71-square">
                    <Braces size={18} />
                  </span>
                  <span>
                    <b>{a.name}</b>
                    {!!inUse && <small> · 연결 {inUse}개</small>}
                    <small className="c71-block">
                      {[a.service, a.purpose || a.fields.map(labelOf).slice(0, 4).join(' · ')]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    {!!matches.length && (
                      <span className="c71-match">앞선 결과 사용 가능 · {matches.join(', ')}</span>
                    )}
                  </span>
                  <ChevronRight size={16} />
                </button>
              )
            })}
          </div>
          {!available.length && (
            <p>
              {q
                ? '일치하는 API가 없습니다. 다른 이름으로 검색해 보세요.'
                : '사용할 수 있는 조회 API가 없습니다. 도구에서 API를 등록하세요.'}
            </p>
          )}
          <div className="c71-footnote">변경 요청은 별도 작업에서 전송 내용을 확인한 뒤 실행합니다.</div>
        </>
      ) : (
        <>
          <div className="c71-op">
            <span className="c71-square">
              <Braces size={20} />
            </span>
            <span>
              <b>{op?.name || 'API를 찾을 수 없습니다'}</b>
              <small className="c71-block">
                {[op?.service, op?.method, link.version + '판'].filter(Boolean).join(' · ')}
              </small>
            </span>
            {isNew && (
              <button className="c71-link" onClick={() => set(null)}>
                <ArrowLeft size={14} />
                다시 선택
              </button>
            )}
          </div>
          {op && (
            <>
              <div className="c71-section">
                <strong>조회에 사용할 값</strong>
                {op.inputs.map((p) => (
                  <Input
                    key={p.name}
                    p={p}
                    src={link.inputs[p.name]}
                    edit={(v) => input(p, v)}
                    previous={p.in === 'file' && !op.fileMode99 ? [] : previous}
                    index={index}
                  />
                ))}
                {!op.inputs.length && <small>입력 없이 한 번 조회합니다.</small>}
              </div>
              {!!op.fields.length && <Filters op={op} link={link} patch={patch} />}
              <details className="c71-details">
                <summary>연결 이름과 사용할 결과 항목</summary>
                <label className="c71-label">
                  연결 이름
                  <input
                    className="c71-input"
                    maxLength={80}
                    value={link.label || ''}
                    placeholder={op.name}
                    onChange={(e) => patch({ label: e.target.value })}
                  />
                </label>
                <div className="c71-cols">
                  {op.fields.map((f) => (
                    <label key={f.path}>
                      <input
                        type="checkbox"
                        checked={link.outputs.includes(f.path)}
                        onChange={(e) =>
                          patch({
                            outputs: e.target.checked
                              ? [...link.outputs, f.path]
                              : link.outputs.filter((x) => x !== f.path),
                          })
                        }
                      />
                      {labelOf(f)}
                    </label>
                  ))}
                </div>
              </details>
            </>
          )}
          {!issue && op && (
            <div className="c71-recap">
              <b>
                {index + 1}번 · {connName(link, op)}
              </b>
              <span>{connectionSummary(link, op, previous)}</span>
              {test && <strong>{test}</strong>}
            </div>
          )}
          {!isNew && (
            <div className="c71-utils">
              <button className="c71-link" disabled={!move(-1)} onClick={() => reposition(-1)}>
                <ArrowUp size={14} />
                순서 올리기
              </button>
              <button className="c71-link" disabled={!move(1)} onClick={() => reposition(1)}>
                <ArrowDown size={14} />
                순서 내리기
              </button>
              <button className="c71-link c71-danger" onClick={() => remove(true)}>
                <Trash2 size={14} />
                연결 해제
              </button>
            </div>
          )}
          {issue && (
            <div role="status" className="c71-issue">
              <TriangleAlert size={15} />
              {issue}
            </div>
          )}
          <div className="c71-actions">
            <button className="btn" onClick={close}>
              취소
            </button>
            <button className="btn primary" disabled={!!issue} onClick={() => apply(next)}>
              {isNew ? (
                <>
                  <ArrowRight size={15} />
                  API 연결하기
                </>
              ) : (
                <>
                  <Check size={15} />
                  변경 적용
                </>
              )}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
