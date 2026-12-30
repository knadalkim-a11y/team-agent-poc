import { useState, useMemo, useRef, useEffect } from 'react'
import { Cable, GitBranch, UserRoundCheck, Maximize2, Minimize2, Paperclip } from 'lucide-react'
import {
  ApiExchange,
  RequestPicker,
  CallHeading,
  responseViews,
  inputViews,
} from '../../shared/exchange/ApiExchange.jsx'
import { Usage, ValueLink, ValueTable } from '../../shared/exchange/ValueTable.jsx'
import { recordedObject, recordedValue, tableRow, copyTable } from '../../domain/dataflow/describe.js'
import { apiRef } from '../../domain/reviewRefs.js'
import { editorLinks, reviewChoice } from './exchangeLinks.js'
import { FallbackInput } from './Delivery.jsx'
import { JsonInspector } from '../../shared/exchange/JsonInspector.jsx'
import './exchange110.css'
import { bodyArgument, responseColumn, has } from './exchange110.js'
import { Transfer99 } from '../../shared/Inputs99.jsx'
import { Results } from '../../shared/PreviewTable.jsx'
import { definition101 } from '../tools/http101.js'
import { policy, targets, makeCondition, operators, multiRows } from '../../domain/graph/routing.js'

export function ExchangeHeader({ op, sent, pending, exchange, index, total, move, wide, expand }) {
  const view = exchange?.request || pending
  return (
    <div className="operationUrl101 endpoint110">
      <div>
        <b data-method={op.method}>{op.method}</b>
        <code>{view?.url || definition101(op)}</code>
        <button
          type="button"
          className="wide110"
          onClick={expand}
          aria-pressed={wide}
          title={wide ? '기본 너비' : '넓게 보기'}
          aria-label={wide ? '기본 너비' : '넓게 보기'}
        >
          {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>
      {view?.headers && Object.keys(view.headers).length > 0 && (
        <details className="headers110">
          <summary>요청 헤더 · {view.headers['Content-Type'] || '상세'}</summary>
          {Object.entries(view.headers).map(([k, v]) => (
            <div key={k}>
              <code>{k + ': ' + v}</code>
            </div>
          ))}
        </details>
      )}
      {!sent && <RequestPicker {...{ index, total, move }} done={false} />}
    </div>
  )
}

export function RequestJson({ op, pending, exchange, ready, index }) {
  const request = exchange?.request || pending
  const [picked, setPicked] = useState()
  const host = useRef()
  const body = has(request, 'body')
  const format = op.request_settings?.body_type === 'text' ? '텍스트' : 'JSON'
  const fixed = !op.inputs.some((f) => f.in === 'body')
  function jump(p) {
    setPicked(p)
    if (!p) return
    const block = Array.from(host.current.closest('.lookup110').querySelectorAll('[data-input110]')).find(
      (el) => el.dataset.input110 === p.name,
    )
    if (!block) return
    block.scrollIntoView({ block: 'nearest' })
    const target =
      block.querySelector(
        '.sample-only input:not([disabled]),.sample-only select:not([disabled]),.field-input:not([disabled])',
      ) ||
      block.querySelector(
        'input:not([disabled]),textarea:not([disabled]),select:not([disabled]),button:not([disabled])',
      )
    target?.focus({ preventScroll: true })
  }
  return (
    <div ref={host} className="request110">
      {request?.form && <JsonInspector compact label="폼 항목" data={request.form} />}
      {request?.json_part && <small>JSON 항목 · {request.json_part}</small>}
      {request?.notice && <small>{request.notice}</small>}
      {request?.files?.map((f) => (
        <p key={f.key + f.name} className="file110">
          <Paperclip size={14} />
          {f.key} · {f.name}
          {f.size ? ' · ' + f.size.toLocaleString() + ' B' : ''}
        </p>
      ))}
      {body && (
        <JsonInspector
          key={JSON.stringify([index, request.body])}
          compact
          label={
            exchange?.request && exchange.http_status
              ? '보낸 ' + format
              : '요청 ' + format + (ready ? '' : ' · 입력 전')
          }
          data={request.body}
          resolve={(path) => bodyArgument(op, path)}
          onSelect={jump}
          selected={picked}
        />
      )}
      {body && fixed && !exchange && <small>도구에 등록된 본문을 그대로 보냅니다.</small>}
      {!op.inputs.length && !body && !request?.form && !request?.notice && (
        <small>주소만 사용합니다. 추가 입력은 없습니다.</small>
      )}
      {body && !fixed && !exchange && <small>위에서 입력을 바꾸면 요청 본문도 바뀝니다.</small>}
    </div>
  )
}

// Choosing a field is reversible. Only an explicit save creates a rule. Never copy
// a server value into a saved condition merely because its row was clicked.
function BranchForm({ procedure: p, node, link, field, create, close }) {
  const s = policy(p, node.id)
  const options = targets(p, node.id)
  const warn = s.judge || (s.mode === 'branch' && s.connection_id !== link.id)
  const existing = s.mode === 'branch' ? s.rules : []
  const rule = makeCondition(p, node.id, field.path, existing.length, { ...s, connection_id: link.id })
  const [test, setTest] = useState('eq')
  const [value, setValue] = useState('')
  const [dest, setDest] = useState(options[0]?.[0] ?? '')
  const [match, setMatch] = useState('any')
  const numeric = ['number', 'integer'].includes(field.type)
  const result = field.type === 'boolean' ? value === 'true' : numeric ? Number(value) : value
  const valid =
    value.trim() !== '' &&
    (!numeric || (Number.isFinite(result) && (field.type !== 'integer' || Number.isSafeInteger(result))))
  const host = useRef(null)
  useEffect(() => {
    host.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const blocked = warn
    ? '이미 다른 기준으로 분기합니다. 작업의 분기 설정에서 기준을 확인하세요.'
    : existing.length >= 6
      ? '분기 조건은 6개까지 설정할 수 있습니다.'
      : !['string', 'boolean', 'integer', 'number'].includes(field.type) || rule.field !== field.path
        ? '이 항목은 조건으로 비교할 수 없습니다.'
        : options.length <= 1
          ? '분기로 이동할 다음 작업을 먼저 추가하세요.'
          : ''
  const normal = s.mode === 'branch' ? s.otherwise : s.mode === 'end' ? '' : s.next
  const [other, setOther] = useState(
    s.mode !== 'branch' && normal === dest ? (options[1]?.[0] ?? normal) : normal,
  )
  const collision = dest === other
  return (
    <section className="branch110" ref={host} aria-label="결과로 분기 설정">
      {blocked ? (
        <p>{blocked}</p>
      ) : (
        <>
          <b>{field.label || field.path} 조건</b>
          {multiRows(p, node.id, { ...s, connection_id: link.id }) && (
            <label>
              여러 행일 때
              <select
                aria-label="조건에 맞는 행"
                value={match}
                onChange={(e) => setMatch(e.target.value)}
              >
                <option value="any">하나라도 해당</option>
                <option value="all">모두 해당</option>
              </select>
            </label>
          )}
          <div className="two110">
            <select aria-label="비교 방식" value={test} onChange={(e) => setTest(e.target.value)}>
              {operators(field).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
            {field.type === 'boolean' ? (
              <select aria-label="비교할 값" value={value} onChange={(e) => setValue(e.target.value)}>
                <option value="">값 선택</option>
                <option value="true">참</option>
                <option value="false">거짓</option>
              </select>
            ) : (
              <input
                type={numeric ? 'number' : 'text'}
                aria-label="비교할 값"
                value={value}
                placeholder="비교할 값"
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </div>
          <label>
            조건에 맞으면
            <select aria-label="조건에 맞으면" value={dest} onChange={(e) => setDest(e.target.value)}>
              {options.map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            그 외 결과
            <select
              aria-label="그 외 결과"
              disabled={!!existing.length}
              value={other}
              onChange={(e) => setOther(e.target.value)}
            >
              {options.map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {collision && <small>서로 다른 경로를 선택하세요.</small>}
          {!!existing.length && <small>현재 조건 {existing.length}개 다음에 추가합니다.</small>}
        </>
      )}
      <div className="actions110">
        <button type="button" onClick={close}>
          취소
        </button>
        {!blocked && (
          <button
            type="button"
            className="solid110"
            disabled={!valid || collision}
            onClick={() =>
              create({
                mode: 'branch',
                connection_id: link.id,
                empty: s.empty,
                fail: s.fail,
                ...(s.emptyMode === 'valid' ? { emptyMode: s.emptyMode } : {}),
                otherwise: other,
                rules: [...existing, { ...rule, match, op: test, value: result, to: dest }],
              })
            }
          >
            조건 추가
          </button>
        )}
      </div>
    </section>
  )
}

// Inputs are the typed arguments used by this particular request. Static JSON
// and filenames come only from the masked inspection, never a rebuilt payload.
function requestFields(op, request, model, link, isolated) {
  return op.inputs.flatMap((f) => {
    if (!has(request?.values, f.name)) return []
    const field = { ...f, key: f.name, label: f.label || f.name }
    const ref = !isolated && link.inputs[f.name]?.result
    const candidate = ref && model.calls.get(apiRef(ref))
    const origin =
      candidate?.op &&
      !candidate.l.restricted &&
      !candidate.op.restricted &&
      candidate.op.can_use !== false
        ? candidate
        : null
    return [{ ...field, ...recordedValue(field, request.values[f.name]), ref, origin }]
  })
}

function EditorRequest({ op, observation, inputs, choose, link, isolated, index, arrival }) {
  const [selected, pick] = useState(arrival?.field)
  const sent = observation.request
  const field = inputs.find((i) => i.key === selected) || inputs.find((i) => i.origin) || inputs[0]
  const source = field?.origin
  const origin = source?.op?.fields.find((f) => f.path === field.ref?.field)
  return (
    <>
      {!!inputs.length && (
        <ValueTable
          label="전송한 입력값"
          rows={[inputs]}
          input
          selected={field}
          choose={(f) => pick(f.key)}
          kinds={(f) => (f.origin ? ['origin'] : [])}
        />
      )}
      {source && origin && (
        <Usage heading="입력값 출처" kind="origin">
          <ValueLink
            back
            value={field.value}
            hint={source.step.no + ' 작업 · ' + (source.l.label || source.op.name)}
            name={origin.label || origin.path}
            onClick={() =>
              choose(source.step.node.id, source.l.id, { side: 'response', field: field.ref.field })
            }
          />
        </Usage>
      )}
      {field && !source && (
        <p className="note111">
          {field.label} ·{' '}
          {has(link.inputs[field.key], 'constant') && !isolated
            ? '고정값'
            : field.in === 'file'
              ? '파일 첨부'
              : field.ref
                ? '이전 작업 결과'
                : '직접 입력'}
        </p>
      )}
      {sent ? (
        <RequestJson op={op} exchange={observation} index={index} ready />
      ) : (
        !inputs.length && (
          <p className="note111">
            {observation.builtin ? '입력 없음' : '요청 상세가 남아 있지 않습니다.'}
          </p>
        )
      )}
    </>
  )
}

function ShowToPerson({ option, change, p }) {
  const [open, setOpen] = useState(false)
  if (!option || !change) return null
  const { source, checked, needsFallback, to, title } = option
  const apply = (mode) => {
    setOpen(false)
    change(to, option.update(mode))
  }
  return (
    <div className="show111">
      <label>
        <input
          type="checkbox"
          checked={checked || open}
          onChange={() => {
            if (needsFallback) setOpen(!open)
            else apply()
          }}
        />
        <span>
          {source.label} 항목을 담당자에게 표시<small>{title}</small>
        </span>
      </label>
      {open && <FallbackInput p={p} source={source} to={to} choose={(r) => apply(r.whenMissing)} />}
    </div>
  )
}

function Selection({
  p,
  node,
  link,
  field,
  found,
  value,
  links,
  disabledReason,
  choose,
  forward,
  setReviewFields,
  create,
  explicit,
}) {
  const [branch, setBranch] = useState(false)
  const selection = useRef()
  useEffect(() => {
    if (explicit) selection.current?.scrollIntoView({ block: 'nearest' })
  }, [explicit])
  const destinations = links?.outputs.get(field.path) || []
  const option = found && !disabledReason && reviewChoice(links?.recipient, found)
  return (
    <>
      {!disabledReason &&
        destinations.map(({ kind, step, api, input, title, label }, i) => (
          <Usage
            kind={kind}
            key={i}
            heading={
              { api: '다음 API 입력에 연결', human: '담당자에게 표시할 값', branch: '분기 조건' }[kind]
            }
          >
            <ValueLink
              value={value}
              hint={step.no + ' 작업 · ' + label}
              name={title}
              onClick={() =>
                choose(step.node.id, api, input ? { side: 'request', field: input } : undefined)
              }
            />
          </Usage>
        ))}
      {!disabledReason && found && !destinations.length && (
        <Usage kind="end" heading={(found.label || found.path) + ' · 이 작업에서 끝'} />
      )}
      <ShowToPerson option={option} p={p} change={setReviewFields} />
      {explicit && (
        <div className="selection110" ref={selection}>
          <b>{field.label || field.path}</b>
          <small>
            {!found
              ? '열 선택에서 이 항목을 포함하면 연결할 수 있습니다.'
              : disabledReason || '실행할 때마다 이 항목의 새 값을 가져옵니다.'}
          </small>
          {found &&
            !disabledReason &&
            (branch ? (
              <BranchForm
                procedure={p}
                {...{ node, link, field, create }}
                close={() => setBranch(false)}
              />
            ) : (
              <div className="actions110">
                <button type="button" onClick={() => forward(found, 'api')}>
                  <Cable size={14} />
                  다음 API
                </button>
                <button type="button" onClick={() => forward(found, 'human')}>
                  <UserRoundCheck size={14} />
                  담당자 확인
                </button>
                <button type="button" onClick={() => setBranch(true)}>
                  <GitBranch size={14} />
                  분기 조건
                </button>
              </div>
            ))}
        </div>
      )}
    </>
  )
}

const columnsOnly = { notice: '이 호출에 남은 결과 항목만 표시합니다.' }

export function ExchangeReply({
  op,
  result,
  exchanges,
  index,
  move,
  fields,
  disabledReason,
  forward,
  create,
  procedure,
  node,
  link,
  wide,
  expand,
  children,
  model,
  choose,
  step,
  setReviewFields,
  isolated,
  arrival,
}) {
  const [mode, setMode] = useState('json')
  const [side, setSide] = useState(arrival?.side || 'response')
  const [selection, select] = useState()
  const [requestFormat, setRequestFormat] = useState('fields')
  const request = result?.requests?.[index]
  const total = exchanges?.length || result?.requests?.length || 0
  // File transfers and older calls may only supply selected columns.
  const observation = exchanges?.[index] || (request ? columnsOnly : null)
  const links = useMemo(
    () =>
      !disabledReason && observation && !observation.error
        ? editorLinks(procedure, model, node.id, link)
        : null,
    [procedure, model.calls, node.id, link, disabledReason, observation],
  )
  const subset = useMemo(() => {
    if (!request || total <= 1) return result
    const items = result.items.filter((item) => item.request_id === request.id)
    return { ...result, items, count: items.length, received: request.received, requests: [request] }
  }, [result, request, total])
  if (!observation) return children
  const reply = side === 'response'
  const raw = has(observation, 'response')
  const error = observation.error
  const direct = !!request || !!observation.http_status || !!observation.request || !!observation.builtin
  const showJson = raw && (mode === 'json' || !!error)
  const items = subset?.items || []
  const one = items.length === 1 && items[0]
  const all = one ? tableRow(fields, one.row) : []
  const initial =
    one &&
    subset.received === 1 &&
    (all.find((f) => f.path === arrival?.field) || all.find((f) => links?.outputs.has(f.path)))
  const picked = selection === undefined ? initial : selection
  const field = picked && op.fields.find((f) => f.path === picked.path)
  const found = field && fields.find((f) => f.path === field.path)
  const inputs = requestFields(op, request, model, link, isolated)
  const response = raw ? observation.response : undefined
  const inputJSON = requestFormat === 'json' && !!inputs.length
  const status = {
    failed: !!error,
    ms: observation.elapsed_ms,
    count: error ? null : subset?.count,
    text:
      (observation.builtin ? '내장 ' : '') +
      (observation.http_status ? 'HTTP ' + observation.http_status : request ? '호출 완료' : '응답 없음'),
  }
  const formats = reply
    ? error
      ? raw
        ? [['json', '오류 JSON']]
        : []
      : raw
        ? responseViews
        : [responseViews[0]]
    : inputs.length
      ? inputViews
      : []
  const json = reply
    ? showJson && {
        data: response,
        label: '응답 JSON',
        resolve: (path) => !error && responseColumn(op, response, path),
        selected: field,
        onSelect: (f, v) =>
          select(f ? { path: f.path, value: recordedValue({ ...f, key: f.path }, v).value } : null),
      }
    : inputJSON && { data: recordedObject(inputs), label: '입력값 JSON' }
  const copy = reply
    ? copyTable(
        fields,
        items.map((item) => item.row),
      )
    : inputs.length
      ? { label: '입력값 JSON', value: () => JSON.stringify(recordedObject(inputs), null, 2) }
      : null
  const restricted = disabledReason || (!items.length ? '이 요청에서 선별된 결과가 없습니다.' : '')
  return (
    <section className="reply110 call111" aria-label="호출 상세">
      <CallHeading
        caption={
          step.no +
          ' 작업 · ' +
          (result?.fromRegistration
            ? '도구 등록 시 호출'
            : isolated
              ? '편집 중 단독 조회'
              : '편집 중 직접 호출')
        }
        method={op.method}
      >
        <h3>{link.label || op.name}</h3>
      </CallHeading>
      <RequestPicker {...{ index, move, total }} />
      {request?.transfer99 && <Transfer99 calls={[subset]} single />}
      <ApiExchange
        {...{ side, status, formats, json, copy }}
        onSide={setSide}
        requestLabel={direct ? '전송한 요청' : '요청 정보'}
        format={reply ? (showJson ? 'json' : 'table') : requestFormat}
        onFormat={reply ? setMode : setRequestFormat}
        zoom={{
          label: (reply ? '응답' : '요청') + (wide ? ' 기본 너비' : ' 넓게 보기'),
          wide,
          toggle: expand,
        }}
        before={
          total > 1 &&
          !error && (
            <div className="correlate110">
              <span>보낸 값</span>
              <code>{inputs.map((f) => f.label + ' · ' + f.value).join(' / ')}</code>
            </div>
          )
        }
        notice={
          reply && (
            <>
              {error && (
                <div role="alert" className="problem110">
                  <b>{error.summary}</b>
                  <p>{error.message}</p>
                </div>
              )}
              {observation.notice && <p className="note111">{observation.notice}</p>}
              {!raw && !error && !observation.notice && <p className="note111">응답 본문이 없습니다.</p>}
              {showJson && subset?.received > subset?.count && (
                <p className="note111">선별 전 응답입니다. 표에는 {subset.count}건이 남습니다.</p>
              )}
            </>
          )
        }
      >
        {!reply && !inputJSON && (
          <EditorRequest {...{ op, observation, inputs, choose, link, isolated, index, arrival }} />
        )}
        {reply && !error && (
          <>
            {!showJson && (
              <>
                {total > 1 && (
                  <details className="allRequests110">
                    <summary>전체 호출 결과 · {result.count}건</summary>
                    {children}
                  </details>
                )}
                {one ? (
                  <ValueTable
                    label={op.name + ' 응답'}
                    rows={[all]}
                    selected={all.find((f) => f.path === field?.path)}
                    choose={(f) => select({ path: f.path, value: f.value })}
                    kinds={(f) => [...new Set(links?.outputs.get(f.path)?.map((t) => t.kind))]}
                  />
                ) : (
                  <Results
                    {...{ op, fields }}
                    result={subset}
                    mode="table"
                    empty="이 요청의 결과가 없습니다."
                    onValue={(f, v) =>
                      select({ path: f.path, value: recordedValue({ ...f, key: f.path }, v).value })
                    }
                  />
                )}
              </>
            )}
            {field ? (
              <Selection
                key={field.path}
                p={procedure}
                field={found || field}
                value={picked.value}
                explicit={!!selection}
                {...{ node, link, found, links, choose, forward, setReviewFields, create }}
                disabledReason={restricted}
              />
            ) : (
              !!fields.length && (
                <p className="hint110">
                  {restricted ||
                    (showJson
                      ? '밑줄 친 값을 선택해 다음 작업에 연결하세요.'
                      : '값을 선택해 다음 작업에 연결하세요.')}
                </p>
              )
            )}
          </>
        )}
      </ApiExchange>
    </section>
  )
}
