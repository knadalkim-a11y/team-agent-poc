import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpLeft, ChevronDown } from 'lucide-react'
import { issueLabel } from '../../domain/dataflow/wires.js'
import { transferRows } from '../../domain/dataflow/describe.js'
import { connectionInView } from '../../domain/dataflow/view.js'

function Direction({ out = false }) {
  return <span className={'kind91 ' + (out ? 'out91' : 'in91')}>{out ? '출력' : '입력'}</span>
}
function Name({ field }) {
  return (
    <>
      {field.label}
      {field.key !== field.label && <code className="key91">{field.key}</code>}
    </>
  )
}
// Link only the field and rows verified by the current request, even when names repeat.
function destinations(ctx, call, f, out) {
  const refs = out ? f.targets || [] : f.origin ? [{ id: f.origin }] : []
  return refs.flatMap((r) => {
    const other = ctx.index.get(r.id)
    if (!other?.open) return []
    const source = out ? call : other
    const dest = out ? other : call
    const field = out ? f : other.outputs.find((x) => x.key === f.ref.field)
    const input = out ? other.inputs.find((x) => x.key === r.key) : f
    const choice = connectionInView(
      source,
      field,
      dest,
      input,
      other.id,
      out ? (f.row ? [f.row] : []) : f.rows,
      out ? r.requests : f.request ? [f.request] : [],
    )
    if (!choice) return []
    return [
      {
        key: r.id + input.key,
        link: choice.link,
        title: other.title,
        label: out ? input.label : field.label,
        no: other.no,
        description: out
          ? dest.title + '의 ' + input.label + ' 입력 보기'
          : source.title + '의 ' + field.label + ' 출력 보기',
        follow: (e) => ctx.follow(e, choice),
      },
    ]
  })
}
function glanceProps(ctx, choice) {
  if (!choice || ctx.link) return {}
  return {
    onMouseEnter: () => ctx.glance(choice.link),
    onMouseLeave: () => ctx.glance(null),
    onFocus: () => ctx.glance(choice.link),
    onBlur: () => ctx.glance(null),
  }
}
function matched(ctx, call, f, out, a = ctx.link) {
  if (!a) return false
  return out
    ? a.origin === call.id && a.field === f.key && (!a.rows.length || a.rows.includes(f.row))
    : a.dest === call.id && a.input === f.key && (!a.requests.length || a.requests.includes(f.request))
}
function directionTo(name) {
  const end = name.charCodeAt(name.length - 1) - 0xac00
  const consonant = end % 28
  return name + (end >= 0 && end <= 11171 && consonant !== 0 && consonant !== 8 ? '으로' : '로')
}
function Jump({ to, out }) {
  return (
    <button
      type="button"
      className="via91"
      aria-description={to.description}
      title={to.no + ' · ' + to.description}
      onClick={to.follow}
    >
      {!out && <ArrowUpLeft size={13} aria-hidden />}
      <span>{out ? directionTo(to.title) : to.title + '에서'}</span>
      {out && <ArrowDownRight size={13} aria-hidden />}
    </button>
  )
}
function Field({ ctx, call, field: f, out }) {
  const links = destinations(ctx, call, f, out)
  const single = links.length === 1 && links[0]
  const selected = matched(ctx, call, f, out)
  const planned = !call.actual
  const hint =
    !out && !links.length && planned && f.value === ''
      ? f.hint
      : !out && planned && f.mode
        ? f.mode
        : null
  const alias = !out && links.length === 1 && links[0].label !== f.label ? links[0].label : ''
  return (
    <div
      className="fieldRow91"
      {...glanceProps(ctx, single)}
      data-glance={matched(ctx, call, f, out, ctx.over) || undefined}
      data-field={f.key}
      data-point={selected || undefined}
      data-linked={!!links.length || undefined}
    >
      <span className="name91" title={f.key}>
        <Name field={f} />
      </span>
      <div className="fieldValue91">
        {f.value !== '' &&
          (single ? (
            <button
              className="value91"
              type="button"
              onClick={single.follow}
              aria-label={f.label + ' ' + f.value + ' · ' + single.description}
              title={single.description}
            >
              {f.value}
            </button>
          ) : (
            <strong>{f.value}</strong>
          ))}
        {hint && <span className="hint91">{hint}</span>}
        {alias && <span className="hint91">{alias}에서</span>}
        {f.missing && <span className="hint91">미입력</span>}
      </div>
      {links.length > 0 ? (
        <div className="destinations91">
          {links.map((t) => (
            <Jump to={t} out={out} key={t.key} />
          ))}
        </div>
      ) : !out && f.value && f.hint ? (
        <span className="hint91">{f.hint}</span>
      ) : null}
    </div>
  )
}
function Fields({ ctx, call, fields, out = false, empty }) {
  return (
    <div className="fieldGroup91" data-kind={out ? 'output' : 'input'}>
      <Direction out={out} />
      <div className="items91">
        {empty ? (
          <span className="empty91">{empty}</span>
        ) : (
          fields.map((f) => <Field key={f.key} ctx={ctx} call={call} field={f} out={out} />)
        )}
      </div>
    </div>
  )
}
function ResponseTable({ ctx, call, rows, shown, columns }) {
  const targets = new Map()
  for (const field of call.outputs)
    for (const t of field.targets)
      targets.set(field.key + t.id + t.key, { label: field.label, to: t.name })
  return (
    <div className="responseTable91" data-kind="output">
      <div className="tableHead91">
        <Direction out />
        {[...targets].map(([key, t]) => (
          <span className="tableLegend91" key={key}>
            {t.label}
            <ArrowRight size={12} aria-hidden />
            {t.to}
          </span>
        ))}
      </div>
      <table aria-label={call.title + ' 응답 결과'}>
        <thead>
          <tr>
            {columns.map((f) => (
              <th key={f.key} title={f.key} scope="col">
                <Name field={f} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr
              key={row[0].row || i}
              data-glance={row.some((f) => matched(ctx, call, f, true, ctx.over)) || undefined}
              data-point={row.some((f) => matched(ctx, call, f, true)) || undefined}
            >
              {row.map((f) => {
                const dest = destinations(ctx, call, f, true)[0]
                return (
                  <td key={f.key} data-field={f.key} data-cell={matched(ctx, call, f, true) || undefined}>
                    {dest ? (
                      <button
                        {...glanceProps(ctx, dest)}
                        className="value91"
                        type="button"
                        title={dest.description}
                        aria-label={f.label + ' ' + f.value + ' · ' + dest.description}
                        onClick={dest.follow}
                      >
                        {f.value}
                        <ArrowDownRight size={13} aria-hidden />
                      </button>
                    ) : (
                      f.value
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function Outputs({ ctx, call, group, error }) {
  const [limit, increase] = useState(5)
  const rows = group.rows
  if (!rows.length)
    return (
      <Fields
        ctx={ctx}
        call={call}
        fields={[]}
        out
        empty={
          error === '호출 실패'
            ? '호출 실패 · 응답 없음'
            : error || (group.received > 0 ? '선별 조건에 맞는 결과 없음' : '결과 없음 · 0건')
        }
      />
    )
  const columns = rows[0]
  const useTable =
    rows.length > 1 &&
    columns.length &&
    columns.length <= 3 &&
    rows.every((row) => row.every((f) => f.targets.length <= 1))
  const pos = rows.findIndex((row) => row.some((f) => matched(ctx, call, f, true)))
  const cap = Math.max(limit, pos + 1)
  const shown = rows.slice(0, cap)
  return (
    <>
      {useTable ? (
        <ResponseTable ctx={ctx} call={call} rows={rows} shown={shown} columns={columns} />
      ) : (
        shown.map((row, i) => (
          <div className={rows.length > 1 ? 'record91' : ''} key={row[0]?.row || i}>
            {rows.length > 1 && (
              <span className="recordIndex91">
                {i + 1} / {rows.length}
              </span>
            )}
            <Fields ctx={ctx} call={call} fields={row} out empty={!row.length ? '반환 항목 없음' : ''} />
          </div>
        ))
      )}
      {rows.length > cap && (
        <button type="button" className="more91" onClick={() => increase(cap + 10)}>
          결과 더 보기 · {rows.length - cap}건 남음
          <ChevronDown size={15} aria-hidden />
        </button>
      )}
    </>
  )
}
export function FieldPairs({ call, ctx }) {
  const groups = useMemo(() => transferRows(call), [call])
  const [limit, increase] = useState(4)
  const actual = call.actual
  if (!call.open) return <p className="empty91">조회 권한이 필요합니다.</p>
  if (!actual && ctx.seen)
    return (
      <p className="empty91">
        {call.pending ? '아직 호출 전입니다.' : '이번 실행에서 호출하지 않은 API입니다.'}
      </p>
    )
  if (!actual)
    return (
      <>
        <Fields
          ctx={ctx}
          call={call}
          fields={call.inputs}
          empty={!call.inputs.length ? '입력 없음' : ''}
        />
        <Fields
          ctx={ctx}
          call={call}
          fields={call.outputs}
          out
          empty={!call.outputs.length ? '반환 항목 없음' : ''}
        />
      </>
    )
  if (actual.status === 'skipped') return <p className="empty91">전달할 값이 없어 호출하지 않았습니다.</p>
  if (!groups.length)
    return <p className="empty91">{issueLabel(actual.status) || '보낸 값과 응답이 없습니다.'}</p>
  const multi = groups.length > 1
  const isDest = ctx.link?.dest === call.id
  const target = (g) =>
    g.inputs.some((f) => matched(ctx, call, f, false)) ||
    g.rows.some((row) => row.some((f) => matched(ctx, call, f, true)))
  const matching = multi && isDest ? groups.filter(target) : []
  const chosen = matching.length ? matching : groups
  const cap = Math.max(limit, chosen.findIndex(target) + 1)
  return (
    <>
      {actual.fixed89 && <p className="empty91">문서의 고정 예시 · 입력 조건 미반영</p>}
      {chosen.slice(0, cap).map((g) => (
        <div
          className={multi ? 'request91' : ''}
          key={g.key}
          data-hit={(multi && target(g)) || undefined}
        >
          {multi && (
            <div className="reqLabel91">
              <span>
                {g.unknown ? '요청 미확인' : '요청 ' + (groups.indexOf(g) + 1) + ' / ' + groups.length}
              </span>
              <span>
                {issueLabel(g.status) ||
                  (g.received > g.rows.length
                    ? g.received + '건 중 ' + g.rows.length + '건 선별'
                    : '결과 ' + g.rows.length + '건')}
              </span>
            </div>
          )}
          <Fields
            ctx={ctx}
            call={call}
            fields={g.inputs}
            empty={g.unknown ? '연결된 요청 없음' : !g.inputs.length ? '입력 없음' : ''}
          />
          <Outputs
            ctx={ctx}
            call={call}
            group={g}
            error={issueLabel(g.status) || (!multi && issueLabel(actual.status))}
          />
        </div>
      ))}
      {chosen.length > cap && (
        <button type="button" className="more91" onClick={() => increase(cap + 10)}>
          다음 요청 보기 · {chosen.length - cap}회 남음
          <ChevronDown size={14} aria-hidden />
        </button>
      )}
    </>
  )
}
