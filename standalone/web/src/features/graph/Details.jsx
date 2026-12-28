import { workSize100 } from '../../domain/graph/free100.js'
import { ArrowRightLeft, Link2, Link2Off, ArrowLeft, Layers3 } from 'lucide-react'
import { crossingWires, wireLabel } from '../../domain/dataflow/wires.js'
import { Btn, Pic } from '../../shared/GraphControls.jsx'
import { useFlow } from '../../shared/FlowContext.jsx'

function transferLabel(wires, link, field, amount) {
  const amountShown = Math.max(wires.length, amount)
  return (
    wireLabel(wires) ||
    (link?.label || field || '결과') + (amountShown > 1 ? ' 외 ' + (amountShown - 1) : '')
  )
}
export function DataTransfer({ from, to, styleName, field, amount = 0, onFallback }) {
  const { publishedView, f, editorPreview, trial } = useFlow()
  const unit = publishedView?.unit || (trial?.scenarioCheck ? editorPreview : null)
  if (!unit || (publishedView && !publishedView.links)) return null
  const wires = crossingWires(unit, from, to)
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
        if (link) return unit.inspectData(e, { job: to, id: JSON.stringify([to, link.receiverId]) })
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
export function ViewButtons() {
  const { publishedView } = useFlow()
  const { unit, reader } = publishedView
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
          onClick={(e) =>
            unit.io && !reader ? unit.hideInspection() : unit.inspectData(e, unit.io || undefined)
          }
        >
          API 입출력
        </Btn>
      )}
    </>
  )
}
export function GuideFooter() {
  const { publishedView, f, p } = useFlow()
  const { unit, links, showLinks, showAPIs } = publishedView
  return (
    <>
      <span className="count92">{workSize100(p.stages, f.jobs.length)}</span>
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
