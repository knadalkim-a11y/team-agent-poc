import { useMemo, useState } from 'react'
import { ChevronDown, Maximize2, Minimize2 } from 'lucide-react'
import { recordedObject, transferRows } from '../../domain/dataflow/describe.js'
import { issueLabel } from '../../domain/dataflow/wires.js'
import { describes, fromCall, matchedIndices } from '../../domain/reviewRefs.js'
import { ApiExchange, CallHeading, RequestPicker, inputViews } from '../exchange/ApiExchange.jsx'
import { Usage, ValueLink, ValueTable } from '../exchange/ValueTable.jsx'
import { Transfer99 } from '../Inputs99.jsx'
import { destinations } from './Fields.jsx'
import { ReceivedFiles114 } from './ReceivedFiles114.jsx'
import './recorded.css'

// Do not infer a transfer, a branch match or a human review from identical values.
function usesOf(call, unit) {
  const rows = call.actual?.items || []
  const indices = new Map(rows.map((row, i) => [row.id, i]))
  const task = unit.p.byId.get(call.jobKey)
  const receipt = unit.marks.get(call.jobKey)?.receipt
  const route = task?.node.route
  const condition =
    route?.connection_id === call.api &&
    receipt?.via === 'match' &&
    !receipt.incomplete &&
    !receipt.outside84 &&
    route.rules?.[receipt.rule - 1]
  const matched = condition && matchedIndices(call.api, rows, receipt.matched_rows)
  const reviews = []
  for (const step of unit.p.steps) {
    const ref = fromCall(step.node, call.jobKey, call.api)
    if (!ref && (step.calls.length || step.node.review_hidden || step.node.review_source)) continue
    const actual = unit.reviewFor(step.key, ref)
    const shown = actual?.api === call.id && !actual.reason && actual.rows.length
    if (!ref && !shown) continue
    reviews.push({ step, ref, actual, shown })
  }
  return (f) => {
    if (!f || f.hidden || !indices.has(f.row)) return {}
    const index = indices.get(f.row)
    const branch =
      condition &&
      condition.field === f.key &&
      (matched ? matched.includes(index) : rows.length === 1) &&
      unit.p.byId.get(receipt.to)
    const people = reviews.flatMap(({ step, ref, actual, shown }) => {
      if (ref && !describes(ref, f.key)) return []
      const visible =
        shown &&
        actual.rows[index] === rows[index]?.row &&
        (!actual.indices || actual.indices.includes(index)) &&
        actual.fields.some((x) => (x.path || x.key) === f.key)
      return visible || (ref && !actual) ? [{ step, visible }] : []
    })
    return { branch, people }
  }
}

function UsageDetails({ f, links, reply, uses, unit }) {
  const [review, openReview] = useState(null)
  if (!f) return null
  const { branch, people } = reply ? uses(f) : {}
  return (
    <>
      {!!links.length && (
        <Usage kind={reply ? 'api' : 'origin'} heading={reply ? '다음 API에 전달됨' : '입력값 출처'}>
          {links.map((t) => (
            <ValueLink
              key={t.key}
              onClick={t.follow}
              description={t.description}
              back={!reply}
              value={f.value}
              hint={t.no + ' 작업 · ' + (reply ? t.label + ' 입력' : t.title)}
              name={reply ? t.title : t.label}
            />
          ))}
        </Usage>
      )}
      {!reply && !links.length && (
        <Usage kind="origin" heading="입력값 출처">
          <ValueLink back hint={f.label} name={f.hint} value={f.value} />
        </Usage>
      )}
      {branch && (
        <Usage kind="branch" heading="선택된 경로">
          <ValueLink
            onClick={
              branch.calls.length && !unit.busy
                ? (e) => unit.inspectData(e, { job: branch.key })
                : undefined
            }
            value={f.value}
            hint={branch.no + ' 작업 · ' + f.label}
            name={branch.title}
          />
        </Usage>
      )}
      {people?.map(({ step, visible }) => (
        <Usage
          key={step.key}
          kind="human"
          heading={visible ? '담당자 확인에 사용' : '담당자 확인에 표시하도록 설정됨'}
        >
          <ValueLink
            value={f.value}
            hint={step.no + ' 작업 · ' + f.label}
            name={step.title}
            onClick={visible ? () => openReview(review === step.key ? null : step.key) : undefined}
          />
          {visible && review === step.key && unit.reviewDetails(step)}
        </Usage>
      ))}
      {reply && !links.length && !branch && !people?.length && (
        <Usage
          kind="end"
          heading={
            f.label +
            ' · ' +
            (unit.display.run.status === 'open' ? '아직 전달되지 않음' : '이 수행에서 전달된 기록 없음')
          }
        />
      )}
    </>
  )
}

function RecordedPair({ ctx, call, group: g, keys, view, back, inline }) {
  const { link, unit } = ctx
  const source = link?.origin === call.id
  const dest = link?.dest === call.id
  const [side, setSide] = useState(view.side || (dest ? 'request' : 'response'))
  const [modes, setModes] = useState({
    request: view.json && side === 'request' ? 'json' : 'fields',
    response: view.json && side === 'response' ? 'json' : 'table',
  })
  const [choice, pick] = useState({})
  const uses = useMemo(() => usesOf(call, unit), [call, unit])
  const reply = side === 'response'
  const rows = reply ? g.rows : [g.inputs]
  const fields = rows.flat()
  const returned =
    (view.side || 'response') === side &&
    fields.find((f) => f.key === view.field && (view.row === undefined || f.row === view.row))
  const focused =
    reply && source
      ? fields.find((f) => f.key === link.field && link.rows.includes(f.row))
      : !reply && dest
        ? fields.find((f) => f.key === link.input)
        : null
  const selected = choice[side]
  const field =
    selected === null
      ? null
      : fields.find((f) => f.key === selected?.key && f.row === selected?.row) ||
        returned ||
        focused ||
        fields.find((f) => (reply ? f.targets?.length : f.origin)) ||
        fields[0]
  function choose(f) {
    pick({ ...choice, [side]: f ? { key: f.key, row: f.row } : null })
  }
  const links = field
    ? destinations(
        {
          ...ctx,
          follow: (e, target) =>
            ctx.follow(e, target, {
              ...back,
              side,
              field: field.key,
              row: field.row,
              request: g.key,
              focus: call.id,
            }),
        },
        call,
        field,
        reply,
      )
    : []
  const data = rows.length === 1 ? recordedObject(rows[0]) : rows.map(recordedObject)
  const error =
    issueLabel(g.status) || (call.actual.requests?.length <= 1 && issueLabel(call.actual.status))
  const filtered = reply && g.received > g.rows.length
  const failed = !!error || g.http >= 400
  const noResult =
    error === '호출 실패'
      ? '호출 실패 · 응답 없음'
      : error || (filtered ? '선별 조건에 맞는 결과 없음' : '결과 없음 · 0건')
  const status = {
    failed,
    text: g.http
      ? 'HTTP ' + g.http
      : error || (g.unknown ? '요청 미확인' : g.status === 'succeeded' ? '호출 완료' : ''),
    count: failed && !g.rows.length ? null : g.rows.length,
  }
  const title = reply ? '저장값 JSON' : '입력값 JSON'
  const asJson = modes[side] === 'json' && !!fields.length
  function resolve(path) {
    const i = rows.length === 1 ? 0 : path[0]
    return rows[i]?.find((f) => f.key === path[rows.length === 1 ? 0 : 1])
  }
  return (
    <>
      {!inline && (
        <Transfer99
          calls={[{ ...call.actual, requests: call.actual.requests?.filter((q) => q.id === g.key) }]}
          single
        />
      )}
      <ApiExchange
        side={side}
        onSide={setSide}
        status={status}
        requestLabel={g.unknown ? '요청 미확인' : '전송한 요청'}
        formats={
          fields.length
            ? reply
              ? [
                  ['table', '표로 보기'],
                  ['json', title],
                ]
              : inputViews
            : []
        }
        format={modes[side]}
        onFormat={(format) => setModes({ ...modes, [side]: format })}
        json={asJson ? { label: title, data, resolve, selected: field, onSelect: choose } : null}
        copy={fields.length ? { label: title, value: () => JSON.stringify(data, null, 2) } : null}
        notice={
          <>
            {g.unknown && <p className="note111">연결된 요청을 확인할 수 없는 저장 결과입니다.</p>}
            {filtered && (
              <p className="note111">
                {g.received}건 중 {g.rows.length}건 선별
              </p>
            )}
            {asJson && (
              <p className="note111">이 수행에 저장된 {reply ? '결과 항목' : '입력값'}만 표시합니다.</p>
            )}
          </>
        }
      >
        {reply && <ReceivedFiles114 unit={unit} call={call} />}
        {!asJson && (!reply || fields.length > 0 || !call.actual.files) && (
          <ValueTable
            rows={rows}
            label={call.title + (reply ? ' 응답 결과' : ' 요청 입력')}
            input={!reply}
            keys={keys}
            selected={field}
            choose={choose}
            kinds={(f) => {
              if (!reply) return f.origin ? ['origin'] : []
              const { branch, people } = uses(f)
              return [f.targets?.length && 'api', people?.length && 'human', branch && 'branch'].filter(
                Boolean,
              )
            }}
            empty={
              reply
                ? g.rows.length
                  ? '반환 항목 없음'
                  : noResult
                : g.unknown
                  ? '연결된 요청 없음'
                  : '입력 없음'
            }
          />
        )}
        <UsageDetails
          key={field?.row + ':' + field?.key}
          unit={unit}
          f={field}
          links={links}
          reply={reply}
          uses={uses}
        />
      </ApiExchange>
    </>
  )
}

function RecordedCall({ ctx, call, view, keys, inline }) {
  const { link } = ctx
  const all = useMemo(() => transferRows(call), [call])
  const [request, setRequest] = useState(view.request)
  if (!call.open) return <p className="empty91">조회 권한이 필요합니다.</p>
  if (!call.actual)
    return (
      <p className="empty91">
        {call.pending ? '아직 호출 전입니다.' : '이번 실행에서 호출하지 않은 API입니다.'}
      </p>
    )
  if (call.actual.status === 'skipped')
    return <p className="empty91">전달할 값이 없어 호출하지 않았습니다.</p>
  if (!all.length)
    return <p className="empty91">{issueLabel(call.actual.status) || '보낸 값과 응답이 없습니다.'}</p>
  const dest = link?.dest === call.id
  const groups =
    dest && link.requests.length
      ? all.filter((g) => link.requests.includes(g.key))
      : link?.origin === call.id && link.rows.length
        ? all.filter((g) => g.rows.some((row) => link.rows.includes(row[0]?.row)))
        : all
  const index = Math.max(
    0,
    groups.findIndex((g) => g.key === request),
  )
  const group = groups[index]
  if (!group) return <p className="empty91">전달 기록이 없습니다.</p>
  return (
    <>
      {call.actual.fixed89 && <p className="empty91">문서의 고정 예시 · 입력 조건 미반영</p>}
      <RequestPicker
        total={groups.length}
        index={index}
        move={(i) => setRequest(groups[i].key)}
        labels={groups.map((g) =>
          g.unknown
            ? '요청 미확인'
            : '요청 ' +
              (all.indexOf(g) + 1) +
              ' / ' +
              all.length +
              ' · ' +
              (issueLabel(g.status) || g.rows.length + '건'),
        )}
      />
      <RecordedPair
        key={group.key}
        {...{ ctx, call, keys, inline }}
        group={group}
        back={link ? view.back : view}
        view={view.request === request ? view : {}}
      />
    </>
  )
}

export function RecordedCalls({ ctx, list, keys = false, view = {}, inline = false, latest = false }) {
  const { unit, link, seen } = ctx
  const [id, pick] = useState(null)
  const options = link ? list.filter((c) => c.id === view.id) : list
  const call = options.find((c) => c.id === (id || view.focus)) || (latest ? options.at(-1) : options[0])
  if (!call) return null
  const caption = seen.history91 ? '최근 수행 결과' : seen.trial ? '초안 실행 결과' : '이번 수행 결과'
  const wide = !inline && unit.panelWidth > 500
  const title = call.open ? call.title : '권한이 필요한 API'
  const zoom = inline ? '입출력 상세 보기' : wide ? '기본 너비' : '넓게 보기'
  return (
    <section
      className="call111 ioStep91"
      data-call-id={call.id}
      data-step-io={call.api}
      aria-label={title}
    >
      <CallHeading
        caption={call.no + ' 작업 · ' + caption}
        method={call.open ? call.method : null}
        action={
          <button
            type="button"
            className="wide111"
            title={zoom}
            aria-label={zoom}
            aria-pressed={inline ? undefined : wide}
            onClick={(e) =>
              inline
                ? unit.inspectData(e, { job: call.jobKey, id: call.id })
                : unit.resizePanel(wide ? null : 620)
            }
          >
            {wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        }
      >
        {options.length > 1 ? (
          <label>
            <b>{title}</b>
            <ChevronDown aria-hidden size={15} />
            <select
              aria-label="API 선택"
              value={call.id}
              onChange={(e) => {
                const next = e.target.value
                if (inline) pick(next)
                else unit.inspectData(e, { job: view.job, focus: next })
              }}
            >
              {options.map((c, i) => (
                <option value={c.id} key={c.id}>
                  {i + 1}. {c.no} · {c.open ? c.title : '권한이 필요한 API'}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <h3>{title}</h3>
        )}
      </CallHeading>
      <RecordedCall
        key={JSON.stringify([
          seen.run.id,
          call.id,
          call.actual?.attempt,
          link,
          view.request,
          view.field,
          view.side,
          view.json,
        ])}
        {...{ ctx, call, view, keys, inline }}
      />
    </section>
  )
}

// The immediate receipt and a reopened run use exactly the same evidence projection.
export function RecordedResults({ unit, rows, latest = false }) {
  const seen = unit.display
  if (!seen || seen.run.version !== unit.version)
    return <p className="empty91">이 수행의 절차 버전을 확인할 수 없습니다.</p>
  const index = new Map(unit.ioCalls.map((c) => [c.id, c]))
  const list = rows.flatMap((row) => {
    const call = index.get(JSON.stringify([row.key, row.id]))
    return call?.actual && call.actual.attempt === row.attempt ? [call] : []
  })
  if (!list.length) return <p className="empty91">현재 확인할 수 있는 API 결과가 없습니다.</p>
  const ctx = {
    unit,
    seen,
    index,
    follow: (e, target, back) =>
      unit.inspectData(e, {
        ...target,
        back: { ...back, job: index.get(back.focus)?.jobKey, id: back.focus },
      }),
  }
  return <RecordedCalls key={seen.run.id} ctx={ctx} list={list} inline latest={latest} />
}
