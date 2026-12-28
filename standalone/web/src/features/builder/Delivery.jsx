import { fromCall, describes, reviewSources, apiRef } from '../../domain/reviewRefs.js'
import { useState, useRef, useEffect } from 'react'
import { Link2, UserRoundCheck, ChevronDown, Check } from 'lucide-react'
import { deliveryCoverage } from '../../domain/graph/routing.js'
import { Select } from '../../shared/Widgets.jsx'
import { optionalSource } from '../../domain/fields.js'

export function DeliveryCoverage({ p, source, to, detail = false, go }) {
  const { rows, possible, partial } = deliveryCoverage(p, source.job_id, to)
  const count = rows.filter((r) => r.mask & 2).length
  if (!possible)
    return (
      <p className="noWay86" role="alert">
        이 작업까지 결과가 도착하는 경로가 없습니다. 출처나 다음 작업을 바꾸세요.
      </p>
    )
  if (!partial && !go)
    return (
      <div className="all86">
        <Check size={14} />
        모든 경로가 이 조회를 거칩니다.
      </div>
    )
  const sample = rows.find((r) => r.mask === 1)
  const title = !partial
    ? '모든 경로가 이 조회를 거칩니다.'
    : rows.some((r) => r.mask === 3)
      ? '일부 경로에서만 값이 옵니다.'
      : rows.length + '개 경로 중 ' + count + '개에서만 값이 옵니다.'
  if (go)
    return (
      <section className="joinList86">
        <div>
          <strong>{source.label || '조회 결과'}</strong>
          <span>담당자에게 표시</span>
        </div>
        <p>{title}</p>
        {rows.map((r, i) => (
          <button type="button" key={i} onClick={() => go(r.key)}>
            <span>
              <strong>
                {r.from} {r.title}
              </strong>
              <small>{r.variant}</small>
            </span>
            <b data-state={r.mask}>
              {r.mask === 2 ? '전달' : r.mask === 3 ? '경로에 따라 다름' : '없음'}
            </b>
            <ChevronDown size={15} />
          </button>
        ))}
        <small>
          {source.whenMissing === 'note'
            ? '결과가 없으면 담당자가 메모로 대체합니다.'
            : source.whenMissing === 'skip'
              ? '결과가 없으면 표시를 생략합니다.'
              : '값이 없는 경로의 처리 방법을 선택하세요.'}
        </small>
      </section>
    )
  return (
    <div className="coverage86">
      <details open={detail || undefined}>
        <summary>
          {title}
          <ChevronDown size={15} />
        </summary>
        <ul>
          {rows.map((r, i) => (
            <li key={i}>
              <span>
                {r.from} {r.title} · {r.variant}
              </span>
              <b data-state={r.mask}>
                {r.mask === 2 ? '전달' : r.mask === 3 ? '경로에 따라 다름' : '없음'}
              </b>
            </li>
          ))}
        </ul>
      </details>
      {sample && !detail && (
        <small>
          {sample.title}에서 ‘{sample.variant}’ 경로로 오면 이 값이 없습니다.
        </small>
      )}
    </div>
  )
}
export function FallbackInput({ p, source, to, choose, detail = false }) {
  const { partial, possible } = deliveryCoverage(p, source.job_id, to)
  return (
    <div className="fallback86">
      <DeliveryCoverage {...{ p, source, to, detail }} />
      {possible && (
        <Select
          label="결과가 없을 때"
          value={source.whenMissing || ''}
          empty={partial ? '처리 방법 선택' : '기존 설정 유지'}
          options={[
            ['skip', '결과가 있을 때만 표시'],
            ['note', '담당자가 메모로 대체'],
          ]}
          change={(v) => choose({ ...source, whenMissing: v })}
        />
      )}
      {possible && source.whenMissing === 'note' && (
        <small>값이 없으면 확인 메모를 남겨야 진행할 수 있습니다.</small>
      )}
    </div>
  )
}
export function ManualDelivery({ p, to, field, from, deliver, link }) {
  const d = p.byId.get(to)
  const current = fromCall(d?.node, from.node.id, link.id)
  const same = current && describes(current, field.path)
  const { partial, possible } = deliveryCoverage(p, from.node.id, to)
  const [mode, setMode] = useState(
    same && current?.whenMissing ? current.whenMissing : partial ? '' : 'skip',
  )
  const source = {
    job_id: from.node.id,
    connection_id: link.id,
    field: field.path,
    label: field.label,
    whenMissing: mode,
  }
  const active = possible && optionalSource(source)
  const button = useRef(null)
  const changed = useRef(false)
  useEffect(() => {
    if (!changed.current || !active) return
    const t = requestAnimationFrame(() => button.current?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(t)
  }, [mode, active])
  return (
    <div className="handover86">
      <div className="person86">
        <UserRoundCheck size={16} />
        담당자가 확인할 값
      </div>
      <FallbackInput
        p={p}
        source={source}
        to={to}
        choose={(v) => {
          changed.current = true
          setMode(v.whenMissing)
        }}
      />
      {current && !same && <p className="caution86">이미 선택한 결과에 이 항목도 추가합니다.</p>}
      <button
        type="button"
        ref={button}
        className="give86"
        disabled={!active}
        onClick={() => deliver(to, source)}
      >
        <Check size={16} />
        {same ? '표시 설정 적용' : current ? '보여줄 값 추가' : '담당자에게 표시'}
      </button>
    </div>
  )
}
export function HumanSource({ p, to, api, source, patch }) {
  if (!source || !api) return null
  const fields = api.call.fields
  const change = (next) => patch({ review_source: next })
  return (
    <div className="sourcePicker86">
      <Select
        label="표시할 항목"
        value={source.field || '*'}
        options={[['*', '조회 결과 전체'], ...fields.map((f) => [f.path, f.label])]}
        change={(key) => {
          const f = fields.find((x) => x.path === key)
          change({ ...source, field: f?.path, label: f?.label })
        }}
      />
      <FallbackInput {...{ p, to, source }} choose={change} />
    </div>
  )
}
export function DeliveryTargets({ p, from, select }) {
  const destinations = p.steps.flatMap((s) =>
    reviewSources(s.node)
      .filter((r) => r.job_id === from)
      .map((r) => ({ s, r })),
  )
  if (!destinations.length) return null
  return (
    <div className="sent86">
      {destinations.map(({ s, r }) => (
        <button type="button" key={s.key + apiRef(r)} onClick={() => select(s.key)}>
          <Link2 size={15} />
          <b>{r.label || '조회 결과'}</b>
          <span>
            {s.no} {s.title} · 담당자 확인
          </span>
        </button>
      ))}
    </div>
  )
}
