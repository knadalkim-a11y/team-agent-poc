import { useState } from 'react'
import { Handle, Position, EdgeLabelRenderer } from '@xyflow/react'
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronRight,
  GitBranch,
  GitMerge,
  GripVertical,
  Link2,
  Link2Off,
  Plus,
  Layers,
  Pencil,
  Flag,
  CircleAlert,
} from 'lucide-react'
import { transferState100 } from './delivery100.js'
import { makeKey } from '../../domain/connections/plan.js'
import { useFlow } from '../../shared/FlowContext.jsx'
import { JobCard } from '../graph/JobCard.jsx'
import { RunButton } from '../graph/Wires.jsx'
import { RunStageButton } from '../graph/RunButtons.jsx'
const drag = { from: '' }

function Ports100({ id, info, active }) {
  const { free: a, f } = useFlow()
  const can = !!a?.editable && !info.box.group
  const options = info.outgoing
  const many = options.length > 1 || options.some((x) => x.branch)
  const source = many
    ? options
    : [{ key: 'new', from: id, ids: [], to: '', sx: info.box.w / 2, side: options[0]?.side }]
  const here = f.byJob[id]
  const port = (e, i) => {
    const spec = { from: id, ids: e.ids, to: e.to }
    const tip = many ? e.label + ' · 도착지 변경' : '다음 작업 연결'
    const aria = (here?.no || '단계') + ' ' + tip
    const choosing = a?.pending?.from === id && a.pending.to === spec.to
    return (
      <Handle
        key={e.key}
        id={e.key}
        type="source"
        position={e.side ? Position.Right : Position.Bottom}
        isConnectable={can}
        isConnectableEnd={false}
        style={e.side ? undefined : { left: e.sx }}
        className={'out100 nodrag nopan ' + (many ? 'forkPort100 ' : '') + (choosing ? 'armed100 ' : '')}
        aria-label={can ? aria : undefined}
        aria-hidden={!can || undefined}
        title={
          can
            ? tip +
              (options.length
                ? ' · 다음 작업까지 끌거나 차례로 클릭'
                : ' · 카드에 놓아 연결하거나 빈 곳에 놓아 새 작업 추가')
            : undefined
        }
        tabIndex={can ? 0 : -1}
        role={can ? 'button' : undefined}
        data-port100={e.key}
        data-taskid100={id}
        onClick={(ev) => {
          ev.stopPropagation()
          if (can) a.begin(id, e.ids, e.to)
        }}
        onKeyDown={(ev) => {
          if (can && ['Enter', ' '].includes(ev.key)) {
            ev.preventDefault()
            ev.stopPropagation()
            a.open('line', { ...spec, keyboard: ev.currentTarget })
          }
        }}
      >
        {many ? <GitBranch size={11} /> : <ArrowDown size={12} />}
        {active && can && !many && !a.pending && !a.dragging && <span className="hintPort100">연결</span>}
      </Handle>
    )
  }
  return (
    <>
      {(info.incoming.length ? info.incoming : [{ key: 'new', tx: info.box.w / 2 }]).map((x) => (
        <Handle
          key={x.key}
          type="target"
          id={'in~' + x.key}
          className="in100 nodrag nopan"
          style={x.side ? undefined : { left: x.tx }}
          position={x.side ? Position.Left : Position.Top}
          isConnectable={can}
          isConnectableStart={false}
          data-in100={id}
          title={can ? '여기에 놓으면 연결됩니다' : undefined}
          onClick={(evt) => {
            if (a?.pending) {
              evt.stopPropagation()
              a.connect(a.pending, id)
            }
          }}
        />
      ))}
      {source.map(port)}
    </>
  )
}

export function Task100({ id, data, dragging }) {
  const ctx = useFlow()
  const { free: a, f, select, j, trial } = ctx
  const { info, expand, first, unlinked, taken, dim, can } = data
  const z = f.byJob[id]?.job
  if (!z) return null
  const multi = a?.multi,
    marked = multi
      ? a.selected.includes(id)
      : ctx.graph116
        ? ctx.graph116.selected === id
        : j?.job.id === id
  const source = a?.pending?.from || a?.dragging
  const target = source && source !== id
  const disabled = target && a.errorFor(source, id)
  const join = info.incoming.length > 1
  const reached = join && trial && info.incoming.find((e) => trial.jobs?.[e.from]?.to === id)
  const fromNo = reached && f.byJob[reached.from]?.no
  const stop = !info.outgoing.length
  const compact = info.box.w < 280
  const issues = ctx.issues.filter((v) => v.id === id)
  const error = unlinked || issues.length
  const click = (e, k) => {
    if (e.shiftKey && can) {
      a.toggle(id)
      return
    }
    if (ctx.graph116) ctx.graph116.details(z.step)
    else select(k, 'main', true, false)
  }
  function intercept(e) {
    if (!can || e.target.closest('.react-flow__handle')) return
    if (a.pending) {
      e.preventDefault()
      e.stopPropagation()
      a.connect(a.pending, id)
      return
    }
    if (a.multi || e.shiftKey) {
      e.preventDefault()
      e.stopPropagation()
      a.toggle(id)
    }
  }
  return (
    <>
      <div
        inert={!!data.zoomTask}
        className={
          'task100 unit98 nodeCell97 ' +
          (compact ? 'mini100 ' : '') +
          (marked ? 'on100 ' : '') +
          (can ? 'can100 ' : '') +
          (target ? (disabled ? 'denied100 ' : 'drop100 ') : '') +
          (taken ? 'taken100 ' : '') +
          (dim ? 'dim100 ' : '') +
          (dragging ? 'ghost100 ' : '')
        }
        data-key100={id}
        data-inbound100={info.incoming.length}
        data-outbound100={info.outgoing.length}
        onClickCapture={intercept}
      >
        <div className="caps100">
          {multi ? (
            <button
              type="button"
              className={'check100 nodrag ' + (marked ? 'checked100' : '')}
              role="checkbox"
              aria-checked={marked}
              aria-label={z.title + ' 선택'}
            >
              <Check size={12} />
            </button>
          ) : error ? (
            <button className="orphan100 nodrag" title={issues[0]?.message} onClick={() => select(id)}>
              <CircleAlert size={12} />
              {unlinked ? '미연결' : '입력 확인'}
            </button>
          ) : first ? (
            <span className="start100">
              <Flag size={11} />
              시작
            </span>
          ) : join ? (
            <button
              className={'join100 nodrag ' + (reached ? 'hot100' : '')}
              data-join100={id}
              onClick={() => select(id, 'join')}
              title="어느 경로에서 오는지 보기"
            >
              <GitMerge size={13} />
              {fromNo ? fromNo + '에서 도착' : info.incoming.length + '개 경로 합류'}
            </button>
          ) : null}
        </div>
        <div className="jobFace100">
          <JobCard z={z} drag={drag} expand={expand} chooseHere={click} split inLane joined />
          {can && !source && !a.multi && !ctx.rename && (
            <div className="dragDots100" title="카드를 끌어 이동 · Alt를 누르면 맞춤 해제 · Esc로 취소">
              <GripVertical size={14} />
            </div>
          )}
        </div>
        {can && !ctx.rename && marked && !source && !a.multi && (
          <button
            type="button"
            aria-label={z.title + ' 이름 수정'}
            className="editChip100 nodrag"
            onClick={() => ctx.nameHere(id)}
            title="이름 수정"
          >
            <Pencil size={13} />
          </button>
        )}
        {!source && stop && <span className="stopCap100">종료</span>}
        {target && <span className="targetBadge100">{disabled ? '연결 불가' : '여기로 연결'}</span>}
        <Ports100 id={id} info={info} active={marked} />
      </div>
      {data.zoomTask && (
        <button
          type="button"
          className="zoomTask100 nodrag"
          aria-label={f.byJob[id].no + ' ' + z.title + ' 확대'}
          onClick={(ev) => data.zoomTask(id, ev.detail === 0)}
        />
      )}
    </>
  )
}

export function Frame100({ id, data }) {
  const flow = useFlow()
  const { free: a, publishedView, trial, select, f } = flow
  const { group: g, fold, closed, info, edit } = data
  const k = g.keys[0]
  const entry = f.byJob[k]
  if (!entry) return null
  function access() {
    if (edit) a.open('group', { group: g, keys: g.keys })
    else select(k)
  }
  const running = publishedView?.unit
  return (
    <div
      className={'frameBox100 ' + (edit ? 'movable100 ' : '') + (closed ? 'closed100' : '')}
      data-uid100={g.id}
    >
      <div className="groupHead100" inert={!!data.overview && !closed}>
        <button
          className="fold100 nodrag nopan"
          aria-label={g.name + (closed ? ' 펼치기' : ' 접기')}
          aria-expanded={!closed}
          onClick={() => fold(g.id)}
        >
          {closed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
        </button>
        <button
          className="groupTitle100 nodrag"
          title={g.name + (edit ? ' · 단계 관리' : '')}
          onClick={access}
        >
          <Layers size={13} />
          <b>
            {flow.graph116 && String(entry.no).split('.')[0] + '단계 · '}
            {g.name}
          </b>
          <span>{g.keys.length}</span>
        </button>
        {edit && <GripVertical size={14} className="railGrip100" />}
        <span className="groupGap100" />
        {edit && (
          <button
            className="addWithin100 nodrag"
            title={flow.graph116 ? '단계에 작업 추가' : '단계 안에 작업 놓기'}
            aria-label={g.name + ' 안에 작업 추가'}
            onClick={() => {
              const last = g.keys.at(-1)
              if (!flow.graph116) return a.add(null, last, g.id)
              a.unfold(last)
              if (last === f.jobs.at(-1).job.id && f.byJob[last].job.route.mode !== 'branch')
                return flow.graph116.add()
              a.more(last)
            }}
          >
            <Plus size={15} />
          </button>
        )}
        {g.parts.length === 1 &&
          (publishedView ? (
            <RunStageButton k={k} unit={running} />
          ) : !trial || flow.live ? (
            <RunButton
              kind="stage"
              title={String(entry.i + 1).padStart(2, '0') + '단계 ' + entry.stage.title}
              job={k}
            />
          ) : null)}
      </div>
      {closed && <Ports100 id={id} info={info} />}
    </div>
  )
}
export function Wire100({ id, data }) {
  const { free: a, select, publishedView, design, f, editorPreview, trial } = useFlow()
  const { e, route, lit, dim, selected, active, can, tooltip, pos, showData, chosenExit, observed } = data
  const [peek, mark] = useState(false)
  const parts =
    f.byJob[e.from]?.job.exits.filter((x) => (chosenExit ? x.id === chosenExit : e.ids.includes(x.id))) ||
    []
  const unit = publishedView?.unit || (trial ? editorPreview : null)
  const transfer = showData && transferState100(unit, e, observed)
  const Icon = transfer?.skipped ? Link2Off : Link2
  const showCondition =
    e.branch || e.conditions || (!e.cardFlow && (selected || (can && !e.folded && showData)))
  const bundled = parts.length > 1
  const { d, end } = route
  const name = f.byJob[e.from]?.no + ' → ' + f.byJob[e.to]?.no
  const spec = { from: e.from, to: e.to, ids: e.ids }
  const edit = can && !e.folded
  const hasTag = e.branch || e.conditions || (!e.cardFlow && showData)
  const color =
    selected || peek
      ? 'var(--blue97)'
      : lit
        ? 'var(--green97)'
        : e.kind === 'exception'
          ? 'var(--track97)'
          : active
            ? 'var(--accent97)'
            : 'var(--track97)'
  const click = (ev) => {
    ev.stopPropagation()
    if (edit) a.open('line', spec)
    else select(e.from, 'path', { to: e.to, text: e.label })
  }
  const plus = (ev) => {
    ev.stopPropagation()
    if (e.ids.length > 1) return a.open('line', { ...spec, adding: true })
    a.more(e.from, spec)
  }
  const receipt = showData && (
    <button
      type="button"
      className="send100"
      aria-label={
        e.cardFlow ? transfer.text + (edit ? ' · 입력 연결 편집' : ' · 입출력 보기') : undefined
      }
      data-receipt100={transfer.skipped ? 'skipped' : transfer.delivered ? 'sent' : 'planned'}
      title={transfer.text + ' · ' + (can ? '입력 연결 편집' : '입출력 보기')}
      onClick={(ev) => {
        ev.stopPropagation()
        if (edit) return design.show('data', { from: e.to })
        if (unit && transfer.focus) {
          if (transfer.delivered || !unit.display)
            return unit.inspectLink(ev, e.from, e.to, transfer.focus)
          return unit.inspectData(ev, {
            job: e.to,
            id: makeKey(e.to, transfer.focus.receiverId),
          })
        }
        select(e.from, 'data', { to: e.to })
      }}
    >
      <Icon size={12} /> {!e.cardFlow && <span>{transfer.text}</span>}
    </button>
  )
  return (
    <g
      className={
        'line100 ' + (dim ? 'dim100 ' : '') + (lit ? 'lit100 ' : '') + (selected ? 'selected100 ' : '')
      }
      data-line100={e.key}
    >
      <path
        className="lineHalo100"
        d={d}
        strokeWidth="5"
        stroke="var(--wash97)"
        fill="none"
        opacity=".86"
      />
      <path
        d={d}
        className={
          'lineInk100 react-flow__edge-path pulse98' +
          (peek ? ' sight100' : '') +
          (lit ? ' taken100' : '')
        }
        data-line-from={e.from}
        data-line-to={e.to}
        fill="none"
        style={{
          stroke: color,
          strokeWidth: selected || lit ? 2.65 : 1.75,
          strokeDasharray: e.kind === 'exception' ? '5 4' : undefined,
        }}
      />
      <path
        onPointerEnter={() => mark(true)}
        onPointerLeave={() => mark(false)}
        className="react-flow__edge-interaction"
        d={d}
        stroke="transparent"
        strokeWidth="18"
        fill="none"
        onClick={click}
      >
        <title>{name + ' · ' + e.label}</title>
      </path>
      <path
        transform={e.side ? 'rotate(-90 ' + end.x + ' ' + end.y + ')' : undefined}
        d={
          'M' +
          (end.x - 4.7) +
          ' ' +
          (end.y - 9) +
          ' L' +
          end.x +
          ' ' +
          (end.y - 0.8) +
          ' L' +
          (end.x + 4.7) +
          ' ' +
          (end.y - 9) +
          ' Z'
        }
        fill={color}
      />
      <EdgeLabelRenderer>
        <div
          className={
            'edgeChip100 nodrag nopan ' +
            (peek ? 'hover114 ' : '') +
            (!e.cardFlow &&
            route.segments.length === 1 &&
            Math.abs(route.segments[0].a.y - route.segments[0].b.y) < 48
              ? 'tightOnly '
              : '') +
            e.kind +
            ' ' +
            (selected ? 'selected100 ' : '') +
            (dim ? 'dim100 ' : '') +
            (!hasTag ? 'noTag100 ' : '') +
            (lit ? 'lit100 ' : '') +
            (can ? 'can100 ' : '')
          }
          inert={!!data.overview}
          data-from100={e.from}
          data-to100={e.to}
          data-route-from={e.from}
          data-route-to={e.to}
          onPointerEnter={() => mark(true)}
          onPointerLeave={() => mark(false)}
          onFocus={() => mark(true)}
          onBlur={() => mark(false)}
          style={{
            transform: 'translate(-50%, -50%) translate(' + pos.x + 'px,' + pos.y + 'px)',
            maxWidth: pos.max || 204,
          }}
        >
          {(hasTag || (selected && !e.cardFlow)) && (
            <div className="label100" title={tooltip}>
              {showCondition && (
                <div className={'parts100' + (bundled ? ' bundled100' : '')}>
                  {parts.map((part, i) => (
                    <button
                      key={part.id}
                      type="button"
                      aria-label={name + ' ' + part.text + ' 연결'}
                      data-port={part.id}
                      title={edit && part.id.startsWith('match') ? '조건 편집 · ' + part.text : undefined}
                      data-from={e.from}
                      onClick={(ev) => {
                        ev.stopPropagation()
                        if (edit && /^match[0-9]+$/.test(part.id) && !f.byJob[e.from]?.job.route.judge)
                          select(e.from, 'route', true, false, Number(part.id.slice(5)))
                        else if (edit) a.open('line', { ...spec, ids: [part.id] })
                        else select(e.from, 'path', { to: e.to, text: part.text })
                      }}
                    >
                      {part.text}
                    </button>
                  ))}
                </div>
              )}
              {!e.cardFlow && receipt}
            </div>
          )}
          {e.cardFlow && receipt}
          {edit && !hasTag && (!selected || e.cardFlow) && (
            <button
              className="adjust100"
              type="button"
              title="연결 조건과 도착지 설정"
              aria-label={name + ' 연결 설정'}
              onClick={click}
            >
              <ArrowDown size={12} /> {!e.cardFlow && '연결'}
            </button>
          )}
          {edit && (
            <button
              className="plus100"
              title={bundled ? '어떤 조건에 작업을 추가할지 선택' : '사이에 작업 추가'}
              aria-label={name + ' 사이에 작업 추가'}
              onClick={plus}
            >
              <Plus size={13} />
            </button>
          )}
          {!hasTag && !can && (
            <button title={tooltip} onClick={click} className="bareLine100" aria-label={name + ' 연결'}>
              <ArrowDown size={13} />
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </g>
  )
}

export const nodes100 = { task100: Task100, frame100: Frame100, closed100: Frame100 }
export const edges100 = { line100: Wire100 }
