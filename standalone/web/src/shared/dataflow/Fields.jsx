import { ArrowDownRight, ArrowUpLeft } from 'lucide-react'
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
export function destinations(ctx, call, f, out) {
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
      <span className="name91" title={f.label}>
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
export function FieldPairs({ call, ctx }) {
  if (!call.open) return <p className="empty91">조회 권한이 필요합니다.</p>
  return (
    <>
      <Fields ctx={ctx} call={call} fields={call.inputs} empty={!call.inputs.length ? '입력 없음' : ''} />
      <Fields
        ctx={ctx}
        call={call}
        fields={call.outputs}
        out
        empty={!call.outputs.length ? '반환 항목 없음' : ''}
      />
    </>
  )
}
