import { focusEvidence, zeroReason } from '../review103/result.js'
import { simulatePath } from '../../domain/graph/sim98.js'
import { screened } from '../../domain/connections/plan.js'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckSquare2,
  ChevronDown,
  ClipboardCheck,
  Eye,
  FlaskConical,
  MousePointer2,
  Plus,
  PencilLine,
  X,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { makeKey } from '../../domain/connections/plan.js'
import { rowsFromExample } from '../../domain/connections/preview.js'
import { newId } from '../../domain/graph/actions.js'
import { deliveryCoverage, writePolicy } from '../../domain/graph/routing.js'
import {
  reviewSources,
  packSources,
  apiRef,
  valueRef,
  pointsTo,
  refFrom,
  sameApi,
  checkRefs,
  withBasis,
} from '../../domain/reviewRefs.js'
import { asReview, usableFields, chosenFields, columnId, rowText } from '../review103/result.js'
import { planned, fieldList, summarize } from '../review103/brief.js'
import { BriefResults, ReviewActions } from '../review103/Brief.jsx'

function samples(call) {
  try {
    return rowsFromExample(call.op) || []
  } catch {
    return []
  }
}
function infoFor(a, p, to) {
  const base = asReview(a.job.step, a.call)
  if (!base) return null
  const path = deliveryCoverage(p, a.job.id, to)
  if (!path.possible) return null
  return { id: apiRef(base), a, path, base, fields: usableFields(a.call), rows: samples(a.call) }
}
const visibleSource = (r, f) => r && pointsTo(r, refFrom(r, columnId(f)))
export function sourceWithColumns(base, fields, policy) {
  if (!fields.length) return null
  const [f] = fields
  const label = f.label || columnId(f)
  const root = { job_id: base.job_id, connection_id: base.connection_id, whenMissing: policy || 'skip' }
  return fields.length === 1
    ? { ...root, field: columnId(f), label }
    : { ...root, columns: fields.map(columnId), label: label + ' 외 ' + (fields.length - 1) + '개' }
}

export function ReviewSetup({ p, to, patch, node, reviews, contexts, assigned, missing, apiButton }) {
  const { setReviewPicker, cardMode, phone, startScope, locked, supported } = useFlow()
  const [pick, setPick] = useState(false),
    [preview, see] = useState(false)
  const [expanded, expand] = useState({}),
    [query, search] = useState(''),
    [notice, tell] = useState('')
  const panel = useRef(null),
    handle = useRef()
  const onCanvas = cardMode && !phone && !!setReviewPicker
  useLayoutEffect(() => {
    if (!pick || !onCanvas || preview) return
    setReviewPicker({ to, choose: (a) => handle.current?.(a) })
    return () => setReviewPicker(null)
  }, [pick, onCanvas, preview, to, setReviewPicker])
  const groups = planned(p, to)
  const options = fieldList(groups)
  const available = reviews.map((a) => infoFor(a, p, to)).filter(Boolean)
  const showOptions = available.length > 0
  const explicit = reviewSources(node)
  const current = explicit.length ? explicit : groups.map((g) => g.source)
  const unreachable = explicit.filter((r) => !available.some((x) => sameApi(x.base, r)))
  const checks = node.confirmation_items || []
  const linked = !!node.api_connections?.length
  const selectedItems = options.length
  const searchable = available.length > 3 || available.some((x) => x.fields.length > 10)
  const short = available.length <= 2 && available.reduce((v, x) => v + x.fields.length, 0) <= 8
  const filter = query.trim().toLowerCase()
  function openFromGraph(a) {
    const id = apiRef({ job_id: a.job.id, connection_id: a.link })
    if (!available.some((i) => i.id === id)) return
    search('')
    expand((prev) => ({ ...prev, [id]: true }))
    setPick(false)
    requestAnimationFrame(() => {
      const el = [...(panel.current?.querySelectorAll('[data-from]') || [])].find(
        (e) => e.dataset.from === id,
      )
      el?.scrollIntoView({ block: 'nearest' })
      el?.querySelector('input')?.focus()
    })
  }
  handle.current = openFromGraph
  function updateSources(refs) {
    const valid = refs
      .filter(Boolean)
      .map((r) =>
        r.auto103
          ? sourceWithColumns(
              r,
              options.filter((x) => sameApi(x.ref, r)).map((x) => x.field),
            )
          : r,
      )
      .filter(Boolean)
    const items = checks.map((c) =>
      withBasis(
        c,
        checkRefs(c).filter((r) => valid.some((v) => pointsTo(v, r))),
      ),
    )
    const change = checks.some((c, i) => checkRefs(c).length !== checkRefs(items[i]).length)
    patch({
      review_source: packSources(valid),
      review_hidden: valid.length ? undefined : true,
      ...(valid.length ? { human_confirmation: true } : { review_draft: undefined }),
      ...(change && { confirmation_items: items }),
    })
    tell(change ? '값 연결을 해제했어요. 확인할 일의 문구는 남겨 뒀어요.' : '')
  }
  function toggle(item, key) {
    const before = current.find((r) => sameApi(item.base, r))
    const now = item.fields.filter((f) => visibleSource(before, f))
    const next =
      key == null
        ? now.length === item.fields.length
          ? []
          : item.fields
        : item.fields.filter((f) => (columnId(f) === key ? !now.includes(f) : now.includes(f)))
    const result = sourceWithColumns(item.base, next, before?.whenMissing)
    updateSources(before ? current.map((r) => (r === before ? result : r)) : [...current, result])
  }
  function setPolicy(r, method) {
    const exact = sourceWithColumns(
      r,
      options.filter((x) => sameApi(x.ref, r)).map((x) => x.field),
      method,
    )
    updateSources(current.map((x) => (sameApi(x, r) ? exact : x)))
  }
  function setChecks(items) {
    let selected =
      items.some((x) => x.basis) && !explicit.length
        ? groups.map((g) => sourceWithColumns(g.source, chosenFields(g.call, g.source)))
        : null
    patch({
      confirmation_items: items,
      ...(items.length ? { human_confirmation: true } : {}),
      ...(!linked ? { result_block: items.length ? 'checklist' : 'human_confirm' } : {}),
      ...(selected ? { review_source: packSources(selected) } : {}),
    })
    tell('')
  }
  function add(basis) {
    const last = checks.findIndex((c) => !c.name.trim() && !c.basis)
    const i = last >= 0 ? last : checks.length
    if (i >= 100) return
    const items = checks.slice()
    items[i] = { id: items[i]?.id || newId('c'), name: '', ...(basis ? { basis: [basis] } : {}) }
    setChecks(items)
    requestAnimationFrame(() => panel.current?.querySelectorAll('.checkTitle104')[i]?.focus())
  }
  function writeCheck(i, parts) {
    const next = checks.slice()
    next[i] = { ...(next[i] || { id: newId('c'), name: '' }), ...parts }
    if (!next[i].basis) delete next[i].basis
    setChecks(next)
  }
  const filterBy = (item) =>
    [item.a.job.title, item.a.title, item.a.no, ...item.fields.flatMap((f) => [f.label, columnId(f)])]
      .join(' ')
      .toLowerCase()
      .includes(filter)
  const visible = filter ? available.filter(filterBy) : available
  const now =
    options.length > 0 ||
    checks.some((c) => c.name.trim()) ||
    node.confirmation_notes ||
    node.instructions ||
    node.confirmation_note_required
  function flip() {
    see(!preview)
    setPick(false)
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
  }
  return (
    <section ref={panel} className="setup103 author104" aria-label="담당자 확인 설정">
      <div className="authorHead104">
        <strong>
          <ClipboardCheck size={17} />
          {showOptions || linked ? '담당자 확인' : '직접 수행'}
        </strong>
        {apiButton && !preview && apiButton}
        {now && (
          <button
            type="button"
            className="inline104"
            onClick={flip}
            aria-pressed={preview}
            aria-label={preview ? '확인 설정으로 돌아가기' : '담당자 화면 미리보기'}
          >
            {preview ? (
              <>
                <PencilLine size={15} />
                설정으로
              </>
            ) : (
              <>
                <Eye size={15} />
                미리보기
              </>
            )}
          </button>
        )}
      </div>
      {preview ? (
        <Preview to={to} node={node} groups={groups} assigned={assigned} checks={checks} />
      ) : (
        <>
          {(showOptions || unreachable.length > 0) && (
            <div className="chooseFields104">
              <div className="subHead104">
                <b>보여줄 값{selectedItems > 0 && <em> {selectedItems}개</em>}</b>
                {showOptions && onCanvas && available.length > 1 && (
                  <button
                    type="button"
                    className="inline104"
                    aria-pressed={pick}
                    onClick={() => setPick(!pick)}
                  >
                    <MousePointer2 size={14} />
                    {pick ? '선택 취소' : '그래프에서 찾기'}
                  </button>
                )}
              </div>
              {pick ? (
                <p role="status">그래프에서 초록색으로 표시된 API를 누르고 아래에서 항목을 선택하세요.</p>
              ) : (
                <p>
                  {selectedItems
                    ? '수행할 때는 이번 절차에서 받은 값을 보여줘요.'
                    : '담당자가 볼 항목을 고르세요. 오른쪽은 시험값이에요.'}
                </p>
              )}
              {searchable && (
                <input
                  type="search"
                  placeholder="작업, API, 결과 항목 찾기"
                  aria-label="이전 결과 검색"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              )}
              {unreachable.map((r) => (
                <div className="lost104" role="alert" key={apiRef(r)}>
                  도달할 수 없는 결과 · {r.label || '이전 조회'}
                  <button onClick={() => updateSources(current.filter((x) => !sameApi(r, x)))}>
                    연결 해제
                  </button>
                </div>
              ))}
              {visible.map((item, i) => {
                const { a, fields, rows, id, path, base } = item
                const chosen = current.find((r) => sameApi(base, r))
                const used = chosen ? fields.filter((f) => visibleSource(chosen, f)) : []
                const opened =
                  expanded[id] ??
                  (short || !!filter || !!chosen || (i === available.length - 1 && fields.length <= 8))
                const many = rows.length > 1
                return (
                  <div className="source104" key={id} data-from={id} data-picked={!!used.length}>
                    <button
                      type="button"
                      className="sourceHead104"
                      aria-expanded={opened}
                      onClick={() => expand({ ...expanded, [id]: !opened })}
                    >
                      <span>
                        <strong>
                          {a.no} {a.job.title}
                        </strong>
                        {a.title !== a.job.title && (
                          <small>
                            {a.job.apis.length > 1 ? 'API ' + a.slot + ' · ' : ''}
                            {a.title}
                          </small>
                        )}
                      </span>
                      <em>
                        {path.partial ? '일부 경로 · ' : ''}
                        {used.length}/{fields.length}
                      </em>
                      <ChevronDown size={15} />
                    </button>
                    {opened && (
                      <>
                        {fields.length > 4 && (
                          <button
                            type="button"
                            className="inline104 allFields104"
                            onClick={() => toggle(item)}
                          >
                            {fields.length === used.length ? '전체 해제' : '모두 선택'}
                          </button>
                        )}
                        <div className="valueChoices104">
                          {fields.map((f) => {
                            const key = columnId(f),
                              selected = used.includes(f)
                            const example = rows.length ? rowText(rows[0], f) : ''
                            return (
                              <div data-active={selected} className="option104" key={key}>
                                <label>
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    aria-label={a.no + ' ' + a.title + ' · ' + f.label + ' 표시'}
                                    onChange={() => toggle(item, key)}
                                  />
                                  <span title={key}>{f.label}</span>
                                  <small title={example}>
                                    {many ? rows.length + '건' : example || '시험값 없음'}
                                  </small>
                                </label>
                                {selected && (
                                  <button
                                    type="button"
                                    className="basisBtn104"
                                    title={f.label + '에 확인할 일 추가'}
                                    aria-label={a.no + ' ' + f.label + '에 확인할 일 추가'}
                                    disabled={checks.length >= 100}
                                    onClick={() => add(refFrom(base, key))}
                                  >
                                    <CheckSquare2 size={16} />
                                  </button>
                                )}
                              </div>
                            )
                          })}
                        </div>
                        {chosen && path.partial && (
                          <small className="partial104">
                            이 경로를 거치지 않으면 해당 값이 없을 수 있어요.
                          </small>
                        )}
                      </>
                    )}
                  </div>
                )
              })}
              {!visible.length && !!filter && <p role="status">일치하는 이전 API가 없어요.</p>}
            </div>
          )}
          <div className="checkComposer104">
            <div className="subHead104">
              <b>확인할 일</b>
              <button
                type="button"
                className="inline104"
                disabled={checks.length >= 100}
                onClick={() => add()}
              >
                <Plus size={15} />
                항목 추가
              </button>
            </div>
            <p>
              {options.length
                ? '체크할 내용을 적고 함께 볼 값을 연결하세요.'
                : '담당자가 직접 확인한 뒤 체크할 내용을 적어요.'}
            </p>
            {(checks.length ? checks : [{ name: '' }]).map((c, i) => (
              <div key={i} className="writeCheck104">
                <div>
                  <span>{i + 1}</span>
                  <input
                    className="checkTitle104"
                    aria-label={'확인 항목 ' + (i + 1)}
                    maxLength={160}
                    value={c.name}
                    placeholder="예) 수량이 발주서와 일치하는지 확인"
                    onChange={(e) => writeCheck(i, { name: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && c.name.trim()) {
                        e.preventDefault()
                        e.stopPropagation()
                        add()
                      }
                    }}
                  />
                  {checks.length > 0 && (
                    <button
                      type="button"
                      aria-label={'확인 항목 ' + (i + 1) + ' 삭제'}
                      title="항목 삭제"
                      onClick={() => setChecks(checks.filter((_, j) => j !== i))}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
                {!!(options.length || c.basis) && !!checks.length && (
                  <Related
                    key={c.id}
                    {...{ options, c, i }}
                    change={(refs) => writeCheck(i, { basis: refs.length ? refs : undefined })}
                  />
                )}
              </div>
            ))}
            {notice && <p role="status">{notice}</p>}
            <label className="text104">
              <span>
                담당자 안내 <small>선택</small>
              </span>
              <textarea
                value={node.confirmation_notes || ''}
                rows={2}
                maxLength={360}
                placeholder="무엇과 비교하고 다르면 어떻게 하나요?"
                aria-label="확인 안내"
                onChange={(e) => patch({ confirmation_notes: e.target.value || undefined })}
              />
            </label>
          </div>
          <div className="memoSettings104">
            <label>
              <input
                type="checkbox"
                checked={!!node.confirmation_note_required}
                onChange={(e) =>
                  patch({
                    confirmation_note_required: e.target.checked,
                    ...(e.target.checked ? { human_confirmation: true } : {}),
                  })
                }
              />
              확인 메모 필수
            </label>
            {options.length > 0 && (
              <label>
                <input
                  type="checkbox"
                  checked={!!node.review_draft}
                  onChange={(e) =>
                    patch({
                      review_draft: e.target.checked || undefined,
                      ...(!explicit.length
                        ? {
                            review_source: packSources(
                              groups.map((g) =>
                                sourceWithColumns(g.source, chosenFields(g.call, g.source)),
                              ),
                            ),
                          }
                        : {}),
                    })
                  }
                />
                조회값으로 메모 초안 만들기
              </label>
            )}
          </div>
          {(options.length > 0 || contexts.length > 0 || missing || node.review_caption) && (
            <details className="missing104" open={missing || undefined}>
              <summary>
                <span>{options.length ? '값이 없을 때 · 입력 표시' : '함께 볼 처음 입력값'}</span>
                <small>
                  {missing
                    ? '다시 선택'
                    : options.length
                      ? current.some((r) => r.whenMissing === 'note')
                        ? '메모로 대체'
                        : '있는 값만 표시'
                      : assigned?.label}
                </small>
                <ChevronDown size={15} />
              </summary>
              {groups.length > 0 && (
                <p className="policyIntro104">이 작업에 도착했을 때 값이 비어 있다면 어떻게 할까요?</p>
              )}
              {groups.map((g) => (
                <div key={apiRef(g.source)} className="emptyRule104">
                  <label>
                    {g.step.no} {g.call.title}
                    <select
                      aria-label={g.step.no + ' ' + g.call.title + ' 결과가 없을 때'}
                      value={g.source.whenMissing || 'skip'}
                      onChange={(e) => setPolicy(g.source, e.target.value)}
                    >
                      <option value="skip">값 없음 표시 · 추가 조치 없음</option>
                      <option value="note">직접 확인한 근거 메모 필수</option>
                    </select>
                  </label>
                  <EmptyRoute p={p} to={to} group={g} manual={!linked} />
                </div>
              ))}
              {(contexts.length > 0 || missing) && (
                <label>
                  함께 볼 처음 입력값
                  <select
                    aria-label="함께 볼 처음 입력값"
                    value={
                      missing ? '' : assigned ? JSON.stringify([assigned.job_id, assigned.input]) : 'none'
                    }
                    onChange={(e) => {
                      const c = contexts.find(
                        (v) => JSON.stringify([v.job_id, v.input]) === e.target.value,
                      )
                      patch({ context_input: c ? { job_id: c.job_id, input: c.input } : undefined })
                    }}
                  >
                    {missing && (
                      <option value="" disabled>
                        입력값 다시 선택
                      </option>
                    )}
                    <option value="none">표시하지 않음</option>
                    {contexts.map((c) => (
                      <option key={c.job_id + '-' + c.input} value={JSON.stringify([c.job_id, c.input])}>
                        {c.label + ' · ' + c.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {node.review_caption && (
                <label>
                  메모 이름
                  <input
                    value={node.review_caption}
                    aria-label="메모 이름"
                    maxLength={40}
                    onChange={(e) => patch({ review_caption: e.target.value })}
                  />
                </label>
              )}
            </details>
          )}
          {options.length > 0 && !explicit.length && supported && startScope && (
            <button
              type="button"
              className="testSource103"
              disabled={locked}
              onClick={() => startScope('all', to)}
            >
              <FlaskConical size={15} />
              이전 결과까지 전체 절차로 시험
            </button>
          )}
        </>
      )}
    </section>
  )
}
// Do not turn missing-value handling into an implicit routing change.
// A direct linear predecessor is the one safe shortcut for a manual check.
function EmptyRoute({ p, to, group, manual }) {
  const { change, locked, supported } = useFlow()
  const { step, call } = group
  const route = step.node.route
  if (!route || route.connection_id !== call.l.id || route.mode === 'end' || route.judge) return null
  const direct = route.mode === 'next' && route.next === to
  const dest = route.empty && p.byId.get(route.empty)
  const where = dest
    ? dest.key === to
      ? '이 작업으로 이동'
      : dest.no + ' ' + dest.node.name + ' 작업으로 이동'
    : '조회 작업에서 종료'
  return (
    <div className="path104">
      <small>{'조회 결과가 0건이면 ' + where}</small>
      {manual && direct && supported && (!route.empty || route.empty === to) && (
        <label>
          <input
            type="checkbox"
            aria-label={step.no + ' ' + call.title + ' 0건이어도 이 작업에서 확인'}
            checked={route.empty === to}
            disabled={locked}
            onChange={(e) => {
              const empty = e.target.checked ? to : ''
              change((d) => writePolicy(d, p, step.key, { empty }))
            }}
          />
          0건이어도 이 작업에서 확인
        </label>
      )}
    </div>
  )
}
function routeAdvice(p, to, trace) {
  const startInput = trace.order.find((id) =>
    p.byId.get(id)?.node.route?.rules?.some((r) => r.rhs?.kind === 'input'),
  )
  if (startInput && p.byId.get(startInput).index < p.byId.get(to)?.index)
    return '시작 입력에 따라 경로가 달라져요. ‘조회부터 시험’에서 기준값을 넣어 보세요.'
  if (trace.order.includes(to) || trace.block || trace.wait) return ''
  const bypass = trace.order.findLast((id) => {
    const j = p.byId.get(id),
      e = trace.jobs[id]?.edge
    return (
      j?.node.route?.mode === 'branch' &&
      !j.node.route.judge &&
      j.index < p.byId.get(to)?.index &&
      e &&
      (!e.to || p.byId.get(e.to)?.index > p.byId.get(to)?.index)
    )
  })
  if (!bypass) return ''
  const chosen = trace.jobs[bypass].edge
  const next = p.byId.get(chosen.to)
  const why = next ? '‘' + next.title + '’으로 이동해요.' : '절차가 종료돼요.'
  return '등록한 시험값으로는 이 작업을 건너뛰고 ' + why + ' ‘조회부터 시험’에서 응답을 바꿔 보세요.'
}
function Preview({ node, groups, assigned, checks, to }) {
  const { p } = useFlow()
  const trace = useMemo(() => simulatePath(p), [p])
  const advice = routeAdvice(p, to, trace)
  const items = groups.map((g) => {
    const raw = samples(g.call)
    const rows = raw.filter((row) => screened(g.call.l, row))
    const route = g.step.node.route
    const choice =
      rows.length &&
      route?.mode === 'branch' &&
      !route.judge &&
      route.connection_id === g.call.l.id &&
      trace.order.includes(to) &&
      !route.rules?.some((r) => r.rhs?.kind === 'input')
        ? trace.jobs[g.step.key]?.edge
        : null
    return focusEvidence(
      {
        ...g,
        rows,
        fields: chosenFields(g.call, g.source),
        api: makeKey(g.step.key, g.call.l.id),
        reason: raw.length && !rows.length ? zeroReason(raw.length) : '',
      },
      choice?.matched_rows,
      raw.length,
      choice?.text,
    )
  })
  const brief = summarize(node, items) || {
    node,
    groups: [],
    caption: node.review_caption || '',
    draft: false,
    note: '',
    lines: [],
  }
  const [ids, check] = useState([]),
    [note, write] = useState(brief.note || '')
  return (
    <div className="preview104">
      <p role="status" className={advice ? 'advice105' : undefined}>
        {advice || '등록한 시험값입니다. 실제 호출이나 저장은 하지 않아요.'}
      </p>
      {assigned && <small>함께 볼 입력 · {assigned.label}</small>}
      {items.length > 0 && <BriefResults brief={brief} preview />}
      <ReviewActions
        preview
        brief={brief}
        checks={checks}
        ids={ids}
        check={check}
        note={note}
        write={(v) => {
          write(v)
          check([])
        }}
        required={node.confirmation_note_required}
      />
      {checks.length > 0 && (
        <span className="progress104">
          <Check size={14} />
          직접 확인 {ids.length} / {checks.length}
        </span>
      )}
    </div>
  )
}

// One verification can compare several values from separate responses. Selecting
// a second field is explicit and never implies a join between two lists.
function Related({ options, c, i, change }) {
  const [adding, setAdding] = useState(false)
  const label = '확인 항목 ' + (i + 1) + ' 관련 값'
  const root = useRef()
  const refs = checkRefs(c)
  const keys = refs.map(valueRef)
  const canAdd = refs.length > 0 && options.length > refs.length
  const rows = !refs.length || (adding && canAdd) ? [...keys, ''] : keys
  return (
    <div className="links104" ref={root}>
      {rows.map((key, j) => (
        <div className="bind104" key={j}>
          <span>{j ? '추가 값' : '관련 값'}</span>
          <select
            aria-label={label + (j ? ' ' + (j + 1) : '')}
            value={key}
            onChange={(e) => {
              const next = refs.slice()
              if (!e.target.value) next.splice(j, 1)
              else next[j] = options.find((x) => x.key === e.target.value).ref
              change(next)
              setAdding(false)
            }}
          >
            <option value="">
              {j && !key ? '추가할 값 선택' : refs.length >= 2 ? '이 값 연결 해제' : '전체를 보고 확인'}
            </option>
            {options
              .filter((x) => x.key === key || !keys.includes(x.key))
              .map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label + ' · ' + x.no + ' ' + x.name}
                </option>
              ))}
          </select>
          {j === rows.length - 1 && canAdd && (
            <button
              type="button"
              className="inline104"
              title={adding ? '추가 취소' : '다른 값도 함께 확인'}
              aria-label={label + (adding ? ' 추가 취소' : ' 추가')}
              onClick={() => {
                setAdding(!adding)
                if (!adding)
                  requestAnimationFrame(() =>
                    root.current?.querySelector('.bind104:last-child select')?.focus(),
                  )
              }}
            >
              {adding ? (
                <X size={15} />
              ) : (
                <>
                  <Plus size={14} />값 추가
                </>
              )}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
