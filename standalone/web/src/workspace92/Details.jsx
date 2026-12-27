import { ArrowRightLeft, Link2, Link2Off, ArrowLeft, Layers3 } from 'lucide-react'
import { crossing89, wireLabel89 } from '../graph89/wires.js'
import { Btn, Pic } from '../builder/parts.jsx'
import { useFlow } from '../builder/Context.jsx'

function transferLabel(wires, link, field, amount) {
  const amountShown = Math.max(wires.length, amount)
  return (
    wireLabel89(wires) ||
    (link?.label || field || '결과') + (amountShown > 1 ? ' 외 ' + (amountShown - 1) : '')
  )
}
export function Transfer92({ from, to, styleName, field, amount = 0, onFallback }) {
  const { view92, f, designer92, trial } = useFlow()
  const unit = view92?.unit || (trial?.check95 ? designer92 : null)
  if (!unit || (view92 && !view92.links)) return null
  const wires = crossing89(unit, from, to)
  const sent = wires.find((w) => w.sent)
  const link = sent || wires[0]
  const label = transferLabel(wires, link, field, amount)
  const origin = f.byJob[from],
    dest = f.byJob[to]
  if (!origin || !dest) return null
  const description = origin.no + ' ' + origin.job.title + ' → ' + dest.no + ' ' + dest.job.title
  return (
    <button
      className={styleName + ' cross92 field78'}
      type="button"
      data-delivered={!!sent || undefined}
      title={description}
      aria-label={label + ' · ' + description + ' 전달 보기'}
      disabled={unit.busy && !sent}
      onClick={(e) => {
        if (sent || (!unit.display && link)) return unit.inspectLink(e, from, to, link)
        if (link) return unit.inspect90(e, { job: to, id: JSON.stringify([to, link.receiverId]) })
        onFallback?.()
      }}
    >
      <Pic icon={Link2} size={13} />
      <span>
        {origin.m !== dest.m - 1 && !styleName.includes('Badge') ? origin.no + ' → ' : ''}
        {label}
      </span>
    </button>
  )
}
export function ViewButtons92() {
  const { view92 } = useFlow()
  const { unit, reader } = view92
  return (
    <>
      {unit.source89 && (
        <Btn icon={ArrowLeft} className="backTool89" tip="도구로 돌아가기" onClick={unit.back}>
          도구로 돌아가기
        </Btn>
      )}
      {!!unit.ioCalls.length && (
        <Btn
          className="ioOpen90"
          kind="outline"
          icon={ArrowRightLeft}
          aria-pressed={!!unit.io && !reader}
          disabled={unit.busy && !unit.completed.length && !unit.io}
          onClick={(e) => (unit.io && !reader ? unit.hide90() : unit.inspect90(e, unit.io || undefined))}
        >
          API 입출력
        </Btn>
      )}
    </>
  )
}
export function GuideFooter92() {
  const { view92, f } = useFlow()
  const { unit, links, showLinks, showAPIs } = view92
  return (
    <>
      <span className="count92">
        {f.stages.length}단계 <i /> 작업 {f.jobs.length}개
      </span>
      {f.apis.length > 0 && (
        <Btn
          icon={Layers3}
          className="viewApis92"
          onClick={showAPIs}
          disabled={unit.busy}
          tip="API 연결 전체 보기"
        >
          API 연결
        </Btn>
      )}
      {f.apis.length > 1 && (
        <Btn
          icon={links ? Link2 : Link2Off}
          className="toggleLinks92"
          role="switch"
          aria-checked={links}
          onClick={() => showLinks(!links)}
          tip={links ? '결과 연결 숨기기' : '결과 연결 보기'}
        >
          결과 연결
        </Btn>
      )}
    </>
  )
}
