import { useEffect, useLayoutEffect, useRef, useState, memo } from 'react'
import { Handle, Position, useUpdateNodeInternals } from '@xyflow/react'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CornerDownRight,
  FileSpreadsheet,
  Flag,
  GitBranch,
  GitMerge,
  GripVertical,
  Link2,
  Paperclip,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  UserRoundCheck,
  UserRound,
  LoaderCircle,
  Square,
  Milestone,
  Unlink,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { jobNote, jobState } from '../graph/jobStatus.js'
import { definition101 } from '../tools/http101.js'
import { RunButton } from '../graph/Wires.jsx'
import { RunStageButton, RunJobButton, RunMark } from '../graph/RunButtons.jsx'
import { arc101 } from '../../domain/graph/sheet101.js'

export function action101(ctx, k) {
  const { f, free: a, design } = ctx
  if (!k || !a?.editable || a.check()) return
  if (f.byJob[k]?.job.route.mode === 'branch') return design.show('routes', { from: k })
  a.open('fork101', { from: k })
}

export function linkTitle101(e, f) {
  return [e.full || e.label, e.to ? f.byJob[e.to]?.no + ' ' + f.byJob[e.to]?.job.title : '종료'].join(
    ' → ',
  )
}
function endLabel101(e) {
  if (!e.to && !e.parts.length) return '여기서 종료'
  return e.label
}
function wireColor101(e) {
  return e.kind === 'exception' ? 'exception101' : e.kind === 'condition' ? 'condition101' : 'ordinary101'
}
function useRowActions101() {
  const ctx = useFlow(),
    { free: a, select, publishedView: p } = ctx
  return (edge) => {
    if (a?.editable) {
      if (a.check()) return
      if (!edge.to && !edge.ids.length) return a.open('line', { from: edge.from, to: '', ids: [] })
      return a.open('line', { from: edge.from, to: edge.to, ids: edge.ids })
    }
    return select(edge.from, p ? 'path' : 'main', { to: edge.to, text: edge.full })
  }
}
function Edge101({ data }) {
  const { f } = useFlow()
  const click = useRowActions101()
  const { edge: e, taken, faint, active, can } = data
  const { x, sy, ty, rail } = e
  const d = arc101(x, sy, ty, rail)
  const desc = f.byJob[e.from]?.no + ' ' + linkTitle101(e, f)
  const label = desc + (can ? ' · 연결 수정' : ' · 경로 보기')
  const color = wireColor101(e)
  return (
    <g
      className={
        'inkLine101 ' +
        color +
        (taken ? ' flowing101' : '') +
        (active ? ' active101' : '') +
        (faint ? ' faint101' : '')
      }
      aria-hidden="true"
    >
      <path d={d} className="cutLine101" />
      <path d={d} className="visibleLine101" data-line-from={e.from} data-line-to={e.to} />
      <path
        d={
          'M ' +
          (x + 7) +
          ' ' +
          (ty - 3.7) +
          ' L ' +
          (x + 1) +
          ' ' +
          ty +
          ' L ' +
          (x + 7) +
          ' ' +
          (ty + 3.7)
        }
        className="tip101"
      />
      <path
        className="wireHit101"
        strokeDasharray="20000 40000"
        strokeDashoffset="-13"
        d={d}
        onClick={(ev) => {
          ev.stopPropagation()
          click(e)
        }}
      >
        <title>{label}</title>
      </path>
    </g>
  )
}
function Rename101({ entry, object }) {
  const { writing, rename, editName, free: a } = useFlow()
  const ref = useRef()
  const stage = !entry
  const id = object.id
  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true })
    ref.current?.select()
  }, [id])
  const apply = (v) => {
    const t = v.trim()
    if (!t || t !== v) editName(id, t || rename.before)
    writing(null)
  }
  return (
    <span className="rename101 nodrag nopan">
      <input
        ref={ref}
        maxLength={80}
        value={object.title}
        placeholder={stage ? '단계 이름' : '작업 이름'}
        aria-label={stage ? '흐름에서 단계 이름 입력' : '흐름에서 작업 이름 입력'}
        onBlur={(e) => apply(e.target.value)}
        onChange={(e) => editName(id, e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.stopPropagation()
            e.preventDefault()
            editName(id, rename.before)
            writing(null)
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            e.stopPropagation()
            apply(e.target.value)
            if (!stage && e.shiftKey) a.more(id)
          }
        }}
      />
      <button
        type="button"
        aria-label="이름 적용"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => apply(ref.current.value)}
      >
        <Check size={15} />
      </button>
    </span>
  )
}
function Scope101({ job, api, stage, title }) {
  const { publishedView, trial, locked, editorPreview, startScope, supported } = useFlow()
  const u = publishedView?.unit
  if (u) {
    if (stage) return <RunStageButton k={job} unit={u} />
    if (!api) return <RunJobButton k={job} unit={u} />
    const label = title + ' · API 실행'
    return (
      <button
        type="button"
        className="runAPI101"
        data-api84={api.link}
        title={label}
        aria-label={label}
        disabled={u.busy}
        onClick={(e) => u.open({ kind: 'api', key: job, connectionId: api.link }, e)}
      >
        <Play size={13} />
      </button>
    )
  }
  return (
    <RunButton kind={stage ? 'stage' : api ? 'api' : 'job'} job={job} api={api?.link} title={title} />
  )
}
function Section101({ data }) {
  const { f, free: a, publishedView, select, nameHere, rename } = useFlow()
  const { n, flip, can } = data
  const { stage, no, closed } = n
  const g = a?.groups.find((g) => g.parts.includes(stage.id)),
    start = stage.jobs[0]?.id
  return (
    <div className="section101 nodrag nopan" style={{ height: n.h }} data-group101={stage.id}>
      <button
        className="collapse101"
        type="button"
        title={closed ? '단계 펼치기' : '단계 접기'}
        aria-expanded={!closed}
        aria-label={Number(no) + '단계 ' + (closed ? '펼치기' : '접기')}
        onClick={() => flip(stage.id)}
      >
        {closed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
      </button>
      <span className="stageNo101">{Number(no)}단계</span>
      {can && rename?.key === stage.id ? (
        <Rename101 object={stage} />
      ) : (
        <button
          type="button"
          className="sectionTitle101"
          data-heading={stage.id}
          title={stage.title}
          onClick={() =>
            can && g ? a.open('group', { group: g, keys: g.keys }) : start && select(start)
          }
          onDoubleClick={() => can && nameHere(stage.id)}
        >
          {stage.title}
        </button>
      )}
      <small>작업 {stage.jobs.length}개</small>
      <i />
      {can && (
        <button
          type="button"
          className="addSection101"
          aria-label={no + '단계 작업 추가'}
          title="단계 마지막에 작업 추가"
          onClick={() => {
            if (closed) flip(stage.id)
            if (stage.jobs.length) a.more(stage.jobs.at(-1).id)
            else a.add(null, '', stage.id)
          }}
        >
          <Plus size={14} /> 작업
        </button>
      )}
      {start && (
        <span className="playCell101 stageGo101">
          <Scope101 job={start} title={no + '단계 ' + stage.title} stage />
        </span>
      )}
    </div>
  )
}
function ioLabel101(api, f) {
  const srcs = api.call.l.inputs || {}
  const fields = api.call.op?.inputs || []
  const input = Object.entries(srcs).map(([name, v]) => {
    const p = fields.find((x) => x.name === name)
    const label = p?.label || p?.name || name
    const transfer = api.inputs[name]
    if (transfer) {
      const src = f.byApi[transfer.ref]
      return (
        (src?.no ? src.no + ' ' : '') +
        (transfer.column || label) +
        (transfer.column === label ? ' 전달' : ' → ' + label)
      )
    }
    return (
      label +
      (p?.in === 'file'
        ? ' 첨부'
        : v.input
          ? ' 입력'
          : v.shared
            ? ' 공유'
            : v.table
              ? ' 목록'
              : v.constant !== undefined || v.fixed !== undefined || v.value !== undefined
                ? ' 고정'
                : '')
    )
  })
  const keys = api.call.fields.map((f) => f.label)
  if (!input.length) return keys.length ? '결과 · ' + keys.join(', ') : '입력 없음'
  if (Object.keys(api.inputs).length) return input.join(' · ')
  return input.join(', ') + (keys.length ? ' → ' + keys.join(', ') : '')
}
function ApiCell101({ job: z, api, can, showInfo }) {
  const flow = useFlow()
  const { f, select, trial, publishedView, editorPreview, id, issues = [] } = flow
  const unit = publishedView?.unit || editorPreview
  const op = api.call.op
  const subject = unit?.ioCalls?.find((c) => c.jobKey === z.id && c.api === api.link)
  const selected =
    id === api.id || unit?.io?.id === api.id || (unit?.io?.id === subject?.id && !!unit?.io?.id)
  const sent = subject?.actual
  const warn = issues.some((x) => x.id === api.id)
  const title = api.title
  const examples = ioLabel101(api, f)
  const file = op?.inputs.some((p) => p.in === 'file')
  const label = (op?.method || 'API') + ' ' + title
  const full = op ? op.method + ' ' + definition101(op) : title
  const value = trial?.answers?.[api.id]
  const result =
    sent?.status === 'failed' || value?.failed
      ? '호출 실패'
      : sent?.status === 'skipped'
        ? '생략'
        : value?.rows || sent
          ? '결과 ' + (value?.rows?.length ?? sent?.count ?? sent?.items?.length ?? 0) + '건'
          : ''
  return (
    <div className={'apiCell101 ' + (selected ? 'inspected101 ' : '') + (showInfo ? 'showInfo101' : '')}>
      <button
        type="button"
        className="apiPick101"
        data-anchor={selected}
        data-io-call={api.link}
        title={full + (examples ? '\n' + examples : '')}
        aria-label={label + (can ? ' · 연결 설정' : ' · 입출력 보기')}
        aria-pressed={!!selected}
        onClick={() => select(api.id)}
      >
        <span className="apiTitle101">
          {file ? <Paperclip size={14} /> : <b data-method={op?.method}>{op?.method || 'API'}</b>}
          <span>{title}</span>
        </span>
        {showInfo && (
          <small
            className={
              (result ? 'received101 ' : '') + (Object.keys(api.inputs).length ? 'given101' : '')
            }
          >
            {warn ? '입력 확인 필요' : result || examples}
          </small>
        )}
      </button>
      <span className="playCell101">
        <Scope101 job={z.id} api={api} title={title} />
      </span>
    </div>
  )
}
function Job101({ data }) {
  const ctx = useFlow()
  const {
    f,
    trial,
    publishedView: pub,
    j,
    free: a,
    issues = [],
    select,
    nameHere,
    rename,
    openPicker,
    design,
  } = ctx
  const {
    n,
    can,
    expand,
    showInfo,
    unlinked,
    dim,
    markedPath,
    drag,
    onDrop,
    beginDrag,
    stopDrag,
    previewMove,
    drop,
    tryDrop,
    preview,
  } = data
  const { job: z, no, m } = n.entry,
    k = z.id
  const unit = pub?.unit
  const selected = a?.multi ? a.selected.includes(k) : j?.job?.id === k
  const reachable = !!a?.pending || !!a?.dragging
  const source = a?.pending?.from || a?.dragging
  const denied = source && a.errorFor(source, k)
  const join = n.incoming.length > 1
  const state = trial && !pub ? jobState(trial, k) : unit?.marks.get(k)?.label
  const status = trial?.active === k || unit?.activeKey === k
  const added = issues.filter((v) => v.id === k || z.apis.some((b) => b.id === v.id))
  const editing = can && rename?.key === k
  const user = jobNote(z, true)
  const walk = useRowActions101()
  const qu = useUpdateNodeInternals()
  const signature = [n.h, ...n.out.map((p) => p.sy0), ...n.in.map((p) => p.ty0)].join('-')
  useLayoutEffect(() => {
    qu(k)
  }, [qu, k, signature])
  const handleClick = (e) => {
    if (e.target.closest('button,input,select,textarea,.react-flow__handle')) return
    select(k, 'main', true, false)
  }
  const intercept = (e) => {
    if (!can || e.target.closest('.react-flow__handle')) return
    if (a.pending || a.multi || e.shiftKey) {
      e.preventDefault()
      e.stopPropagation()
      if (a.pending) a.connect(a.pending, k)
      else a.toggle(k)
    }
  }
  const editPath = (e) => {
    if (can && z.route.mode === 'branch' && !e.to && e.ids.length === 0)
      return design.show('routes', { from: k })
    walk(e)
  }
  const hookAPI = () => {
    if (a?.check()) return
    a.clear()
    openPicker(k)
  }
  const showGo = can && !a.multi && !reachable
  const title = z.title || '이름 없는 작업'
  const branchKeys = [
    ...new Set(z.exits.filter((x) => x.kind === 'match').map((x) => x.text.split(' = ')[0])),
  ]
  const prefix =
    branchKeys.length === 1 &&
    z.exits.some((x) => x.kind === 'match' && x.text.startsWith(branchKeys[0] + ' = '))
      ? branchKeys[0] + ' = '
      : ''

  const incoming = n.incoming.map((id) => f.byJob[id]?.no + ' ' + f.byJob[id]?.job.title).join(' / ')
  return (
    <div
      className={
        'sheetRow101 nodrag nopan ' +
        (can ? 'can101 ' : '') +
        (selected ? 'selected101 ' : '') +
        (status ? 'current101 ' : '') +
        (markedPath ? 'traced101 ' : '') +
        (dim ? 'muted101 ' : '') +
        (drop === k ? 'drop101 ' : '') +
        (drag === k ? 'source101 ' : '') +
        (reachable && k !== source ? (denied ? 'denied101 ' : 'destination101 ') : '') +
        (editing ? 'renaming101 ' : '')
      }
      data-key100={k}
      data-job={no}
      data-target={k}
      data-task={k}
      data-anchor={selected}
      data-inbound100={n.incoming.length}
      data-outbound100={n.out.length}
      data-state93={unit?.marks.get(k)?.state}
      onClickCapture={intercept}
      onClick={handleClick}
      onDragOver={(e) => tryDrop(e, k)}
      onDrop={(e) => onDrop(e, k)}
      style={{ height: n.h, '--step101': n.step + 'px', '--py101': n.pathY + 'px' }}
    >
      <div className="who101">
        <div className="order101">
          {a?.multi ? (
            <button
              className="batch101"
              type="button"
              aria-label={title + ' 선택'}
              role="checkbox"
              aria-checked={selected}
            >
              {selected && <Check size={13} />}
            </button>
          ) : can ? (
            <button
              type="button"
              className="grip101"
              draggable={!reachable && !editing}
              aria-label={title + ' 순서 이동'}
              title="다른 행으로 끌거나 눌러서 순서 이동"
              onDragStart={(e) => beginDrag(e, k)}
              onDragEnd={stopDrag}
              onClick={() => previewMove(k)}
              onKeyDown={(e) => {
                if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
                  e.preventDefault()
                  e.stopPropagation()
                  previewMove(k, f.jobs[m + (e.key === 'ArrowUp' ? -1 : 1)]?.job.id)
                }
              }}
            >
              <GripVertical size={15} />
            </button>
          ) : null}
          <span>{no}</span>
        </div>
        <div className="titleStack101">
          {editing ? (
            <Rename101 entry={n.entry} object={z} />
          ) : (
            <div className="inlineTitle101">
              <button
                type="button"
                className="jobTitle101"
                data-heading={k}
                title={title}
                aria-label={no + ' ' + title}
                aria-pressed={!!selected}
                onClick={() => select(k, 'main', true, false)}
                onDoubleClick={() => can && nameHere(k)}
              >
                {title}
              </button>
              {showGo && (
                <button
                  type="button"
                  className="pencil101"
                  title="이름 수정"
                  aria-label={title + ' 이름 수정'}
                  onClick={() => nameHere(k)}
                >
                  <Pencil size={12} />
                </button>
              )}
            </div>
          )}
          <div className="subline101">
            {unlinked || !!added.length ? (
              <button
                className="warn101"
                title={added[0]?.message || '앞 작업과 연결하세요'}
                onClick={() => select(k)}
              >
                <CircleAlert size={13} />
                {unlinked ? '미연결' : '설정 확인'}
              </button>
            ) : null}
            {join && (
              <button
                type="button"
                className="joinTag101"
                aria-label={title + ' · ' + n.incoming.length + '개 경로 합류'}
                title={incoming + ' 에서 합류'}
                onClick={() => select(k, 'join')}
              >
                <GitMerge size={13} />
                {n.incoming.length}개 경로 합류
              </button>
            )}
            {z.route.mode === 'branch' && (
              <button
                type="button"
                className="forkBadge101"
                aria-label={title + ' 분기 조건'}
                onClick={() => (can ? action101(ctx, k) : select(k, pub ? 'path' : 'main'))}
              >
                <GitBranch size={13} />
                {z.route.judge ? '담당자 판정' : prefix ? branchKeys[0] + ' 분기' : '결과 분기'}
              </button>
            )}
            {z.apis.length > 0 && z.confirm && !z.route.judge && (
              <span className="human101">
                <UserRoundCheck size={13} />
                조회 후 확인
              </span>
            )}
            {state && (
              <span className="runState101">
                {status && <LoaderCircle className="spin84" size={12} />}
                {state}
              </span>
            )}
          </div>
        </div>
        <span className="playCell101 playTask101">
          <Scope101 job={k} title={no + ' ' + title} />
        </span>
      </div>
      <div className="how101">
        {z.apis.length ? (
          expand ? (
            z.apis.map((api) => (
              <ApiCell101 key={api.id} job={z} api={api} can={can} showInfo={showInfo} />
            ))
          ) : (
            <button className="collapsedApi101" onClick={() => select(z.apis[0].id)}>
              <Braces size={14} />
              API {z.apis.length}개
            </button>
          )
        ) : (
          <button
            type="button"
            className="withPerson101"
            onClick={() => select(k)}
            title={z.step.node?.instructions || user}
          >
            <UserRound size={15} />
            {user}
          </button>
        )}
        {showGo && z.apis.length < 16 && (
          <button
            type="button"
            className="addApi101"
            aria-label={title + ' · API 연결'}
            onClick={hookAPI}
          >
            <Plus size={13} /> API {z.apis.length ? '추가' : '연결'}
          </button>
        )}
      </div>
      <div className="next101" style={{ top: n.pathY }}>
        {n.paths.map((edge) => {
          const to = f.byJob[edge.to],
            hit =
              (trial?.jobs?.[k]?.to === edge.to && !!edge.to) ||
              (preview?.includes(k) && preview[preview.indexOf(k) + 1] === edge.to)
          const tip = linkTitle101(edge, f)
          return (
            <div className="pathPart101" key={edge.key}>
              <button
                className={
                  'pathPick101 ' +
                  wireColor101(edge) +
                  (hit ? ' pathOn101' : '') +
                  (!edge.to ? ' ending101' : '')
                }
                type="button"
                title={tip + (can ? ' · 도착지 또는 조건 변경' : '')}
                aria-label={no + ' ' + tip + (can ? ' 연결 설정' : ' 경로 보기')}
                onClick={() => editPath(edge)}
              >
                {!edge.to && !edge.ids.length ? <Square size={10} /> : <i />}
                <span>
                  {prefix && edge.label.startsWith(prefix)
                    ? edge.label.slice(prefix.length)
                    : endLabel101(edge)}
                </span>
                {to ? (
                  <b>
                    {to.no}
                    <ChevronRight size={12} />
                  </b>
                ) : edge.ids.length ? (
                  <b>종료</b>
                ) : null}
              </button>
            </div>
          )
        })}
      </div>
      {n.in.map((edge) => (
        <Handle
          key={'t' + edge.key}
          type="target"
          id={'t' + edge.key}
          position={Position.Right}
          isConnectable={false}
          className="land101"
          style={{ top: edge.ty0 }}
        />
      ))}
      {n.paths.map((e, i) => (
        <Handle
          key={'s' + e.key}
          type="source"
          id={'s' + e.key}
          position={Position.Right}
          isConnectable={!!can && !a?.multi && !a?.pending}
          isConnectableEnd={false}
          className={
            'outDot101 ' + (!e.to ? 'stopDot101 ' : '') + (e.kind === 'exception' ? 'exception101' : '')
          }
          style={{ top: n.pathY + (i + 0.5) * n.step }}
          title={can ? '끌어서 도착 작업 변경 · 누른 뒤 도착할 행 선택' : ''}
          onClick={(ev) => {
            ev.stopPropagation()
            if (showGo) a.begin(k, e.ids, e.to)
          }}
        />
      ))}
      {can && (
        <Handle
          type="target"
          position={Position.Left}
          id="target101"
          className="entryDot101"
          isConnectableStart={false}
          isConnectableEnd={!denied && k !== source}
          title="여기로 연결"
        />
      )}
      {reachable && source !== k && (
        <span className="targetLabel101">{denied ? '연결 불가' : '여기로 연결'}</span>
      )}
    </div>
  )
}
export const nodes101 = { job101: Job101, section101: Section101 }
export const edges101 = { sheet101: Edge101 }
