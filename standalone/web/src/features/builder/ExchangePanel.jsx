import { useState, useMemo, useRef, useEffect } from 'react'
import {
  Cable,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  UserRoundCheck,
  Maximize2,
  Minimize2,
  CircleAlert,
  CircleCheck,
  Paperclip,
} from 'lucide-react'
import { JsonInspector } from './JsonInspector.jsx'
import { bodyArgument, responseColumn, has } from './exchange110.js'
import { Results } from '../../shared/PreviewTable.jsx'
import { definition101 } from '../tools/http101.js'
import { policy, targets, makeCondition, operators, multiRows } from '../../domain/graph/routing.js'

function Stepper({ index, total, move, done }) {
  return (
    <div className="stepper110">
      <button type="button" aria-label="이전 요청" disabled={!index} onClick={() => move(index - 1)}>
        <ChevronLeft size={15} />
      </button>
      <select aria-label="요청과 응답 선택" value={index} onChange={(e) => move(Number(e.target.value))}>
        {Array.from({ length: total }, (_, i) => (
          <option key={i} value={i}>
            {done ? '호출' : '요청'} {i + 1} / {total}
          </option>
        ))}
      </select>
      <button
        type="button"
        aria-label="다음 요청"
        disabled={index >= total - 1}
        onClick={() => move(index + 1)}
      >
        <ChevronRight size={15} />
      </button>
    </div>
  )
}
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
      {total > 1 && <Stepper {...{ index, total, move }} done={sent} />}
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
    const block = Array.from(
      host.current.closest('.lookup-inputs').querySelectorAll('[data-input110]'),
    ).find((el) => el.dataset.input110 === p.name)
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
}) {
  const [mode, setMode] = useState('json')
  const [field, selectField] = useState(null)
  const [branch, setBranch] = useState(false)
  const selection = useRef()
  useEffect(() => {
    if (field) selection.current?.scrollIntoView({ block: 'nearest' })
  }, [field])
  const observation = exchanges?.[index]
  const request = result?.requests?.[index]
  const subset = useMemo(() => {
    if (!request || exchanges?.length <= 1) return result
    const items = result.items.filter((item) => item.request_id === request.id)
    return { ...result, items, count: items.length, received: request.received, requests: [request] }
  }, [result, request, exchanges])
  if (!observation) return children
  const raw = has(observation, 'response')
  const showJson = raw && (mode === 'json' || !!observation.error)
  const error = observation.error
  const found = field && fields.find((f) => f.path === field.path)
  function select(f) {
    selectField(f)
    setBranch(false)
  }
  const state = error ? 'error' : 'ok'
  return (
    <section className="reply110" aria-label="호출 상세">
      <div className="http110" data-state={state} role="status">
        {error ? <CircleAlert size={15} /> : <CircleCheck size={15} />}
        <strong>
          {observation.builtin ? '내장 ' : ''}
          {observation.http_status ? 'HTTP ' + observation.http_status : '응답 없음'}
        </strong>
        {observation.elapsed_ms != null && <span>{observation.elapsed_ms} ms</span>}
        {exchanges.length > 1 && <Stepper {...{ index, move }} done total={exchanges.length} />}
        {raw && !error && (
          <div className="switch110" role="group" aria-label="응답 표시 형식">
            <button type="button" aria-pressed={showJson} onClick={() => setMode('json')}>
              JSON
            </button>
            <button
              type="button"
              aria-pressed={!showJson}
              onClick={() => {
                select(null)
                setMode('table')
              }}
            >
              표
            </button>
          </div>
        )}
      </div>
      {error && (
        <div role="alert" className="problem110">
          <b>{error.summary}</b>
          <p>{error.message}</p>
        </div>
      )}
      {observation.notice && <small>{observation.notice}</small>}
      {!raw && !error && !observation.notice && <small>응답 본문이 없습니다.</small>}
      {exchanges.length > 1 && !error && !showJson && (
        <details className="allRequests110">
          <summary>전체 호출 결과 · {result.count}건</summary>
          {children}
        </details>
      )}
      {exchanges.length > 1 && !error && (
        <div className="correlate110">
          <span>보낸 값</span>
          <code>
            {Object.entries(request?.values || {})
              .map(
                ([k, v]) =>
                  (op.inputs.find((p) => p.name === k)?.label || k) +
                  ' · ' +
                  (typeof v === 'object' ? '첨부 또는 목록' : String(v)),
              )
              .join(' / ')}
          </code>
          <strong>{request?.count || 0}건</strong>
        </div>
      )}
      {showJson ? (
        <>
          <JsonInspector
            data={observation.response}
            label="응답 JSON"
            resolve={(path) => !error && responseColumn(op, observation.response, path)}
            selected={field}
            onSelect={select}
            tools={
              <button
                type="button"
                className="wide110"
                aria-pressed={wide}
                aria-label={wide ? '응답 기본 너비' : '응답 넓게 보기'}
                title={wide ? '기본 너비' : '넓게 보기'}
                onClick={expand}
              >
                {wide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            }
          />
          {field ? (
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
                    {...{ procedure, node, link, field, create }}
                    close={() => setBranch(false)}
                  />
                ) : (
                  <div className="actions110">
                    <button type="button" onClick={() => forward(field, 'api')}>
                      <Cable size={14} />
                      다음 API
                    </button>
                    <button type="button" onClick={() => forward(field, 'human')}>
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
          ) : (
            !error &&
            !!fields.length && (
              <small className="hint110">
                {disabledReason || '밑줄 친 값을 선택해 다음 작업에 연결하세요.'}
              </small>
            )
          )}
        </>
      ) : (
        !error &&
        (exchanges.length > 1 ? (
          <Results {...{ op, fields }} result={subset} empty="이 요청의 결과가 없습니다." />
        ) : (
          children
        ))
      )}
    </section>
  )
}
