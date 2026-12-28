import { Placement99, Port99 } from './Gestures99.jsx'
import React, { Fragment, createContext, useContext, useState, useMemo } from 'react'
import {
  GitBranch,
  GitMerge,
  Plus,
  Check,
  GripVertical,
  ArrowDown,
  CircleStop,
  TriangleAlert,
  ChevronDown,
  Link2,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { lanePlan, trackStyle, mid } from '../../domain/graph/lanes98.js'
import { describe, slotFor, slotKey, beforeSlot } from '../../domain/graph/edit98.js'
import { Lines98 } from './Lines98.jsx'
const Scope = createContext({})
const useMap = () => useContext(Scope)
function short(n, e, compact) {
  if (!e) return '절차 종료'
  if (e.id === 'ok') return n.job.apis.length ? '조회 성공' : '확인 완료'
  if (e.kind === 'other' && !e.judge) return '그 외 결과'
  if (e.id === 'empty' && compact) return '0건'
  if (e.id === 'fail' && compact && e.to === '') return '실패'
  const caption = e.text
  if (n.common && caption.includes(' = ')) return caption.split(' = ').slice(1).join(' = ')
  return caption || '조건'
}
function addText(f, a) {
  return (
    f.byJob[a.job.id].no + ' ' + (a.edges.map((e) => e.text).join(' 또는 ') || '완료') + ' 뒤 작업 추가'
  )
}
function Pin({ n, a }) {
  const { tools, f, hover, show, trace, flow, compare, over } = useMap()
  const ending = !a.to,
    local = ending && n.lines.length > 0
  const isEnding = ending && a.edges.length === 0
  const multi = a.edges.length > 1
  const active = trace?.jobs[n.job.id]
  const focus = !!(
    (!a.edges.length && active?.key === 'end') ||
    a.edges.some((e) => e.id === active?.key)
  )
  const current =
    tools?.selectedSlot || (!Object.values(trace?.jobs || {}).some((v) => v?.key) ? over : null)
  const chosen = current?.from === n.job.id && a.slot.ids.some((key) => current.ids.includes(key))
  const picked = current?.kind === 'before' && current.to === a.to
  const type = ending
    ? local
      ? 'stop98'
      : 'end98'
    : a.edges.every((e) => e.kind === 'ok')
      ? 'pass98'
      : a.edges.every((e) => ['other', 'empty', 'fail'].includes(e.kind) && !e.judge)
        ? 'exception'
        : 'condition98'
  const dest = describe(f, a.to)
  const text = addText(f, a)
  const selectEdge = (e) => {
    if (compare) return show(n.job.id, e)
    if (tools?.enabled) tools.show('slot', e ? slotFor(n.job, [e]) : a.slot)
    else show(n.job.id, e)
  }
  const getName = (e) => describe(f, n.job.id) + ' · ' + (e?.text || '완료') + ' → ' + dest
  const onPointerEnter = () => hover(a.slot),
    leave = () => hover(null)
  const brief =
    !tools?.enabled && local && multi && a.edges.every((x) => x.id === 'empty' || x.id === 'fail')
  const tag = (
    <span
      className={
        'tag98 ' +
        type +
        (focus ? ' hot98' : '') +
        (chosen || picked ? ' select98' : '') +
        (multi ? ' bundled98' : '')
      }
      data-chip98={a.key}
      data-slot98={slotKey(a.slot)}
      data-route-from={n.job.id}
      data-route-to={a.to}
      onPointerEnter={onPointerEnter}
      onPointerLeave={leave}
      onFocus={onPointerEnter}
      onBlur={leave}
    >
      {ending && !brief && <CircleStop size={13} />}
      {brief ? (
        <button
          type="button"
          title="결과 없음 또는 호출 실패 시 종료"
          aria-label={f.byJob[n.job.id].no + ' 결과 없음 또는 호출 실패 시 종료'}
          onClick={() => selectEdge(a.edges.find((e) => e.id === active?.key) || null)}
        >
          {focus ? <Check size={13} /> : null}0건·실패 종료
        </button>
      ) : (
        (!a.edges.length ? [null] : a.edges).map((e, i) => {
          const label = short(n, e, multi),
            name = getName(e)
          const canWire = !!tools?.enabled && (!!e || f.byJob[n.job.id].m < f.jobs.length - 1)
          const isActive = e && e.id === active?.key
          return (
            <Fragment key={e?.id || 'last'}>
              {i > 0 && !tools?.enabled && (
                <i className="sep98" aria-hidden="true">
                  ·
                </i>
              )}
              <span className={tools?.enabled ? 'pinPair99' : 'ghostPair99'}>
                <button
                  type="button"
                  className={(canWire ? 'canGrab98 ' : '') + (isActive ? 'chosenRule98' : '')}
                  data-from={n.job.id}
                  data-port={e?.id}
                  data-slot98={e ? slotKey(slotFor(n.job, [e])) : slotKey(a.slot)}
                  title={name + (canWire ? ' · 눌러서 설정하거나 도착지로 끌기' : '')}
                  aria-label={name}
                  {...(canWire
                    ? tools.gesture({ type: 'wire', slot: e ? slotFor(n.job, [e]) : a.slot })
                    : {})}
                  onClick={() => selectEdge(e)}
                >
                  {isActive ? <Check size={12} /> : null}
                  <span>
                    {label}
                    {ending && !isEnding && (!multi || i === a.edges.length - 1) ? ' 종료' : ''}
                  </span>
                </button>
                {canWire && (
                  <Port99 slot={e ? slotFor(n.job, [e]) : a.slot} name={name} compact={multi} />
                )}
              </span>
            </Fragment>
          )
        })
      )}
      {tools?.enabled && !brief && !local && (
        <button
          type="button"
          className="insert98"
          title={text}
          aria-label={text}
          onClick={() => tools.show('slot', a.slot)}
        >
          <Plus size={13} strokeWidth={2.6} />
        </button>
      )}
    </span>
  )
  return tag
}
function JoinBand({ row }) {
  const { tools, f, trace, show, hover } = useMap()
  if (!row.joinBands) return null
  return (
    <div className="band98 joinBar98" style={{ paddingTop: 27 + 13 * (row.joinBands - 1) }}>
      {row.nodes.map((n) => {
        if (!n.join) return null
        const s = n.joinSlot,
          k = n.job.id
        const passed = n.parents.some((p) => trace?.jobs[p]?.to === k)
        const before = n.parents.map((id) => f.byJob[id].no).join(' · ')
        const title = before + ' 중 한 경로를 거쳐 ' + describe(f, k) + ' 한 번 실행'
        return (
          <div className="align98" key={k} style={trackStyle(n.span)}>
            <button
              type="button"
              className={
                'merge98' +
                (passed ? ' hot98' : '') +
                (slotKey(tools?.selectedSlot) === slotKey(s) ? ' select98' : '')
              }
              data-slot98={slotKey(s)}
              data-join98={k}
              data-meet={n.parents.length}
              title={title}
              aria-label={title + (tools?.enabled ? ' · 합류 뒤 작업 추가' : '')}
              onPointerEnter={() => hover(s)}
              onPointerLeave={() => hover(null)}
              onClick={() => (tools?.enabled ? tools.show('slot', s) : show(k, null, 'join'))}
            >
              <GitMerge size={14} />
              <b>{n.parents.length}개 경로 합류</b>
              {n.span === row.nodes[0].span && row.nodes.length === 1 && n.parents.length > 1 && (
                <span>한 번만 실행</span>
              )}
              {tools?.enabled && <Plus size={14} />}
            </button>
          </div>
        )
      })}
    </div>
  )
}
function ExitBand({ row }) {
  const { plan, flow, tools, compare } = useMap()
  if (!row.nodes.some((n) => n.lines.length)) return null
  return (
    <>
      {row.bridge && (
        <div className="bridgeRow98">
          {row.nodes
            .filter((n) => n.bridge)
            .map((n) => {
              const a = n.bridge,
                x = mid(n.span),
                y = mid(a.span)
              return (
                <div
                  key={n.job.id}
                  className="bridgeTag98"
                  style={{
                    left: ((x + y) * 50) / plan.count + '%',
                    width: (Math.abs(y - x) * 100) / plan.count + '%',
                  }}
                >
                  <Pin n={n} a={a} />
                </div>
              )
            })}
        </div>
      )}
      <div
        className={'band98 outBar98' + (row.fork ? ' split98' : '') + (row.bridge ? ' cross98' : '')}
        data-split98={row.index}
      >
        {row.nodes.flatMap((n) =>
          n.lines.map((a) => {
            const solo = !n.decision && !n.stop && a.edges.length === 1 && a.edges[0].id === 'ok'
            const refs = n.job.step.outgoing?.filter((x) => x.to === a.to) || []
            return (
              <div key={a.key} className="align98" style={trackStyle(a.span)}>
                {solo ? <Linear n={n} a={a} /> : <Pin n={n} a={a} />}
                {refs.length > 0 && flow && !compare && flow.publishedView?.links !== false && (
                  <button
                    className="link98"
                    type="button"
                    onClick={() =>
                      tools?.enabled
                        ? tools.show('data', { from: a.to, api: refs[0].link.id })
                        : flow.select(JSON.stringify([a.to, refs[0].link.id]))
                    }
                    title={refs.map((e) => e.field + ' → ' + e.label).join(' · ')}
                  >
                    <Link2 size={13} />
                    {refs[0].field}
                    {refs.length > 1 ? ' 외 ' + (refs.length - 1) + '개' : ''} 전달
                  </button>
                )}
              </div>
            )
          }),
        )}
      </div>
    </>
  )
}
function Linear({ a, n }) {
  const { tools, hover, f } = useMap()
  const text = addText(f, a)
  return (
    <div className="linear98" data-chip98={a.key} data-slot98={slotKey(a.slot)}>
      {tools?.enabled && (
        <button
          className="lineInsert98"
          title={text + ' · 도착지 변경은 다른 작업으로 끌기'}
          aria-label={text}
          {...tools.gesture({ type: 'wire', slot: a.slot })}
          onPointerEnter={() => hover(a.slot)}
          onPointerLeave={() => hover(null)}
          onClick={() => tools.show('slot', a.slot)}
        >
          <Plus size={15} />
        </button>
      )}
      {tools?.enabled && <Port99 slot={a.slot} name={describe(f, n.job.id) + ' 완료 후'} />}
    </div>
  )
}
function Label({ n }) {
  const { tools, show } = useMap()
  const t = n.job
  const first = t.exits.find((e) => e.rule && !e.judge)
  const by = first?.text?.split(' = ')[0] || ''
  n.common = !!by && t.exits.filter((e) => e.kind === 'match').every((e) => e.text.startsWith(by + ' = '))
  const title = t.exits.some((e) => e.judge)
    ? '담당자 판정'
    : n.common && by.length < 20
      ? by + '에 따라'
      : '결과에 따라'
  return (
    <button
      type="button"
      className="verdict98"
      onClick={() => (tools?.enabled ? tools.show('routes', { from: t.id }) : show(t.id, t.exits[0]))}
    >
      <GitBranch size={13} />
      {title}
    </button>
  )
}
function Bypass({ a }) {
  const { f, tools, show, trace, hover, compare, open } = useMap()
  const choice = trace?.jobs?.[a.job.id],
    active = choice?.to === a.to
  const title = describe(f, a.job.id) + ' → ' + describe(f, a.to) + ' 바로 이동'
  return (
    <div className="jumpBox98" style={trackStyle(a.span)}>
      <button
        title={title}
        type="button"
        className={'skip98' + (active ? ' hot98' : '')}
        aria-label={title}
        data-skip98={a.to}
        data-via98={a.job.id}
        data-slot98={slotKey(a.slot)}
        onFocus={() => hover(a.slot)}
        onBlur={() => hover(null)}
        onPointerEnter={() => hover(a.slot)}
        onPointerLeave={() => hover(null)}
        onClick={() =>
          tools?.enabled ? tools.show('slot', a.slot) : compare ? open(a.to) : show(a.job.id, a.edges[0])
        }
      >
        <ArrowDown size={13} />
        {f.byJob[a.to].no} 바로 이동
      </button>
    </div>
  )
}
function CardBand({ row, renderJob, closed, flip }) {
  const { plan, tools, trace, f, flow } = useMap()
  return (
    <div className="band98 cardBand98">
      {row.bypass?.map((a) => (
        <Bypass key={a.key} a={a} />
      ))}
      {row.nodes.map((n) => {
        const k = n.job.id,
          part = mid(n.span) !== plan.count / 2 || n.span.hi.at - n.span.lo.at < plan.count
        const num = tools?.caseTrace?.order?.indexOf(k) ?? -1
        const issue = tools?.caseTrace?.block === k
        const slice = !!tools?.caseTrace && num < 0
        return (
          <div
            key={k}
            data-unit98={k}
            className={
              'unit98' +
              (part ? ' branchBody81 nodeCell97' : '') +
              (num >= 0 ? ' visited98' : '') +
              (slice ? ' away98' : '') +
              (issue ? ' issue98' : '')
            }
            style={trackStyle(n.span)}
          >
            {closed ? (
              <button
                type="button"
                className="folded98"
                onClick={() => flip(row.entry.stage.id)}
                data-target={k}
              >
                <span>{f.byJob[k].no}</span>
                {n.job.title}
                <ChevronDown size={13} />
              </button>
            ) : (
              renderJob(n.job, part)
            )}
            {num >= 0 && <span className="ord98">{issue ? '!' : num + 1}</span>}
            {n.stop && n.lines.length > 0 && (
              <div className="short98">
                <Pin a={n.stop} n={n} />
              </div>
            )}
            {n.decision && n.lines.length > 0 && !closed && (
              <div className="align98 verdictBox98">
                <Label n={n} />
              </div>
            )}
            {n.stop && !n.lines.length && (
              <div className="align98 endSlot98">
                <Pin a={n.stop} n={n} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function RouteMap98({ flow, renderJob, heading, flip, trace, compare, open, tracker }) {
  const { f, fold, zoom, design: tools } = flow
  const plan = useMemo(() => lanePlan(f), [f])
  const [over, setOver] = useState(null)
  const show = (id, e, kind) =>
    compare
      ? open(id)
      : flow.select(
          id,
          flow.publishedView ? kind || 'path' : flow.trial ? 'main' : kind || 'route',
          flow.publishedView ? e : undefined,
        )
  const active = tools?.caseTrace || trace || flow.trial
  const n = plan.count
  const min = compare ? Math.max(0, n * 124) : n > 3 ? n * 150 : n === 3 ? 320 : n === 2 ? 278 : 0
  const wide = n > 3 ? n * 202 : n === 3 ? 882 : 826
  const hover = tools?.hoverSlot || setOver
  return (
    <Scope.Provider
      value={{ plan, tools, f, flow, trace: active, compare, show, hover, over: tools?.over || over }}
    >
      <div
        className={
          'mapInner79 hasRoutes97 lanes98' +
          (tools?.enabled ? ' mayEdit98' : '') +
          (tools?.drag
            ? ' dragging98 placing99 ' + (tools.drag.type === 'wire' ? 'wiring99' : 'shifting99')
            : '') +
          (tools?.caseTrace ? ' previewing98' : '') +
          (compare ? ' mini98' : '')
        }
        style={{ '--tracks': n, '--min98': min + 'px', '--max98': wide + 'px' }}
        data-columns={n}
      >
        {tools?.enabled && <Placement99 />}
        <Lines98
          plan={plan}
          trace={active}
          tools={tools && { ...tools, hoverSlot: hover }}
          over={tools?.over || over}
          watch={[zoom, flow.panel, flow.rail, flow.wide, fold?.size, tools?.mode].join('|')}
        />
        {plan.parties.map(({ entry, rows, islands, start, end }, i) => {
          const t = entry.stage,
            closed = fold?.has(t.id)
          return (
            <div
              className="cluster79 region98"
              key={t.id}
              data-stage92={t.id}
              data-visible92={i === tracker || undefined}
            >
              {heading(entry, closed)}
              {start && <ExitBand row={start} />}
              {rows.map((row) => (
                <Fragment key={row.index}>
                  {!row.early && <JoinBand row={row} />}
                  <CardBand row={row} renderJob={renderJob} closed={closed} flip={flip} />
                  {!row.defer && <ExitBand row={row} />}
                </Fragment>
              ))}
              {end && <JoinBand row={end} />}
              {!t.jobs.length && tools?.enabled && (
                <button type="button" className="blank80" onClick={() => flow.addJob(t.id)}>
                  첫 작업 추가
                </button>
              )}
            </div>
          )
        })}
        {!!plan.missing.length && (
          <div className="missing98">
            <strong>
              <TriangleAlert size={15} />
              연결되지 않은 작업 {plan.missing.length}개
            </strong>
            <span>들어오는 경로가 없어 실행에서 제외됩니다.</span>
            {plan.missing.map((j) => (
              <div key={j.id}>
                {renderJob(j, false)}
                {tools?.enabled && (
                  <button
                    type="button"
                    className="fixLost98"
                    onClick={() => tools.show('restore', { from: j.id })}
                  >
                    앞 작업과 연결
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {tools?.enabled && (
          <button type="button" onClick={() => flow.addStage()} className="append80">
            <Plus size={16} />
            {f.stages.length ? '마지막에 단계 추가' : '첫 단계 추가'}
          </button>
        )}
        {tools?.drag && !tools.drag.tap && (
          <svg aria-hidden className="dragWire98">
            <path d={tools.drag.path} />
          </svg>
        )}
      </div>
    </Scope.Provider>
  )
}
