import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import {
  Braces,
  ChevronRight,
  Database,
  UserRound,
  Hash,
  MousePointer2,
  CornerDownRight,
  ArrowUpRight,
  FileText,
  ListPlus,
} from 'lucide-react'
import { apiOf, bindings, nextUses, source } from './model'
import { Shape, useBox, Modal } from './common'

const badgeIcon = { constant: Hash, user: UserRound, context: Database, result: Braces }
const portId = (group, key) => group + '-' + key
function linkPath(a, b, vertical) {
  const [x, y] = a,
    [u, v] = b
  const m = vertical ? (v - y) * 0.54 : (u - x) * 0.54
  return (
    'M' + x + ',' + y + ' C' + (vertical ? [x, y + m, u, v - m] : [x + m, y, u - m, v]) + ',' + u + ',' + v
  )
}
// Measure the actual field endpoints. The same connections remain accurate when
// the three columns stack, labels wrap, fonts load, or references change.
function useEndpoints(root, version) {
  const [points, store] = useState({})
  useLayoutEffect(() => {
    const el = root.current
    const update = () => {
      const r = el.getBoundingClientRect(),
        next = {}
      for (const port of el.querySelectorAll('[data-port]')) {
        const b = port.getBoundingClientRect()
        next[port.dataset.port] = [b.left - r.left + b.width / 2, b.top - r.top + b.height / 2]
      }
      store(next)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    for (const card of el.querySelectorAll('.wireNode, .outLane, .leftLane, .apiField'))
      observer.observe(card)
    return () => observer.disconnect()
  }, [version])
  return points
}
function Port({ name, side, interactive = false, handle = undefined }) {
  return (
    <span
      className={'port ' + side + (interactive ? ' interactive' : '')}
      data-port={name}
      onPointerDown={handle}
    />
  )
}
function Sources({ jobs, op, activate, open, hot, setHot, wire, pending, begin }) {
  return (
    <div className="leftLane">
      {Object.entries(op.inputs).map(([key, input]) => {
        const { origin, output, value } = source(jobs, op, key)
        const Glyph = badgeIcon[input.kind]
        const title = origin ? origin.no + ' ' + origin.name : bindings[input.kind]
        const name = output?.name || value
        const caption = output ? input.key : apiOf(op).inputs[key].name
        const selected = pending?.source === key
        return (
          <div
            key={key}
            className={
              'wireNode inCard ' +
              (hot === 'i' + key || selected ? 'accent' : '') +
              (selected ? ' armed' : '')
            }
            onPointerEnter={() => setHot('i' + key)}
            onPointerLeave={() => setHot('')}
          >
            <button
              className="wireBody"
              onClick={() => (wire ? activate(key) : origin ? open(origin.id) : activate(key))}
              title={wire ? '선택 후 연결할 입력을 누르세요' : origin ? '출처 작업 열기' : '입력 설정'}
              data-source={key}
            >
              <span className="nodeLead">
                <Glyph size={16} />
                {title}
                <ChevronRight size={14} />
              </span>
              <b>{name}</b>
              <code>{caption}</code>
            </button>
            <Port name={portId('a', key)} side="send" interactive={wire} handle={(e) => begin(e, key)} />
          </div>
        )
      })}
    </div>
  )
}
function Destinations({ op, uses, hot, setHot, open }) {
  const outputs = apiOf(op).outputs
  const [multi, expand] = useState(null)
  if (!uses.length)
    return (
      <div className="outLane">
        <div className="endOfLine">
          <FileText size={20} />
          <b>이 작업에서 보관</b>
          <span>이 결과를 입력으로 쓰는 후속 작업이 없습니다.</span>
        </div>
      </div>
    )
  return (
    <div className="outLane">
      {uses.map(({ to, input, key, all }, i) => (
        <div
          key={to.id + '-' + input}
          className={'wireNode outCard ' + (hot === 'o' + key ? 'accent' : '')}
          onPointerEnter={() => setHot('o' + key)}
          onPointerLeave={() => setHot('')}
        >
          <Port name={portId('d', i)} side="accept" />
          <button
            className="wireBody"
            onClick={() => (all.length > 1 ? expand({ key, all }) : open(to.id, input))}
            title="값을 받는 작업 열기"
          >
            <span className="nodeLead">
              <Braces size={16} />
              {all.length > 1 ? all.length + '개 입력에 연결' : to.no + ' ' + to.name}
              <ChevronRight size={14} />
            </span>
            <b>{all.length > 1 ? outputs[key].name : apiOf(to).inputs[input].name}</b>
            <code>{all.length > 1 ? key : input}</code>
          </button>
        </div>
      ))}
      {multi && (
        <Modal title={outputs[multi.key].name + ' 사용처'} close={() => expand(null)}>
          <p>
            {op.no} {op.name}의 <code>{multi.key}</code> 필드를 입력으로 쓰는 작업입니다.
          </p>
          {multi.all.map(({ to, input }) => (
            <button
              key={to.id + input}
              className="sampleJump"
              onClick={() => {
                expand(null)
                open(to.id, input)
              }}
            >
              <CornerDownRight size={15} />
              {to.no} {to.name}
              <code>{input}</code>
              <ChevronRight size={14} />
            </button>
          ))}
        </Modal>
      )}
    </div>
  )
}
function CallNode({ op, hot, setHot, connect, chooseOutput, pending, wire, onMap, uses }) {
  const a = apiOf(op)
  const [show, toggle] = useState(false)
  const linked = new Set(uses.map((row) => row.key))
  const all = Object.entries(a.outputs)
  const hide = all.length > 4 && linked.size < all.length
  return (
    <div className="callNode wireNode">
      <button className="apiLead" onClick={() => onMap(op.api)} title="지도에서 이 API 보기">
        <span>
          <Shape node={{ kind: 'api' }} size={18} />
          {a.name}
          <ArrowUpRight size={15} />
        </span>
        <span className="request">
          <b>{a.method}</b>
          <code>{a.path}</code>
        </span>
      </button>
      {hide && (
        <button className="allFields" onClick={() => toggle(true)}>
          <ListPlus size={15} />
          결과 필드 {all.length}개 · 연결 {linked.size}개<ChevronRight size={14} />
        </button>
      )}
      {show && (
        <Modal title="전체 결과 필드" close={() => toggle(false)}>
          <p className="allFieldsNote">
            {a.name} · {all.length}개 필드
          </p>
          {all.map(([key, f]) => (
            <button
              key={key}
              className="allFieldEntry"
              onClick={() => {
                toggle(false)
                chooseOutput(key)
              }}
            >
              <span>
                <strong>{f.name}</strong>
                <code>{key}</code>
              </span>
              <span>
                {linked.has(key)
                  ? '연결 ' + uses.find((row) => row.key === key).all.length + '개'
                  : '미연결'}
              </span>
              <code>{f.type}</code>
              <ChevronRight size={13} />
            </button>
          ))}
        </Modal>
      )}
      {['inputs', 'outputs'].map((name, i) => (
        <div key={name} className={'portGroup ' + (i ? 'outputBand' : 'inputBand')}>
          {Object.entries(a[name])
            .filter(([key]) => !i || !hide || linked.has(key))
            .map(([key, f]) => (
              <button
                key={key}
                className={
                  'apiField ' +
                  (hot === (i ? 'o' : 'i') + key ? 'hot' : '') +
                  (!i && pending ? ' targetable' : '')
                }
                onPointerEnter={() => setHot((i ? 'o' : 'i') + key)}
                onPointerLeave={() => setHot('')}
                onClick={() => (i ? chooseOutput(key) : connect(key))}
                data-input={i ? undefined : key}
                data-output={i ? key : undefined}
                aria-label={f.name + (i ? ' 결과 사용처' : ' 입력 설정')}
              >
                <Port
                  name={portId(i ? 'c' : 'b', key)}
                  side={i ? 'send' : 'accept'}
                  interactive={!i && wire}
                />
                <span>{f.name}</span>
                <code>{key}</code>
              </button>
            ))}
        </div>
      ))}
    </div>
  )
}
export function WireCanvas({ jobs, op, hot, setHot, chooseOutput, open, bind, onMap, wire, notify }) {
  const [root, box] = useBox()
  const [pending, arm] = useState(null)
  const [moving, track] = useState(null)
  const drag = useRef(null)
  const uses = Object.keys(apiOf(op).outputs).flatMap((key) => {
    const all = nextUses(jobs, op, key)
    return all.length ? [{ ...all[0], all }] : []
  })
  const rows = Object.keys(op.inputs)
  const tight = box.w < 670
  const dots = useEndpoints(
    root,
    [
      op.id,
      box.w,
      box.h,
      tight,
      JSON.stringify(op.inputs),
      ...jobs.map((j) => j.id + JSON.stringify(j.inputs) + j.name),
    ].join('|'),
  )
  const lines = [
    ...rows.map((k) => ({ a: 'a-' + k, b: 'b-' + k, token: 'i' + k, enter: true })),
    ...uses.map(({ key }, i) => ({ a: 'c-' + key, b: 'd-' + i, token: 'o' + key, enter: false })),
  ]
  function armSource(key) {
    arm(pending?.source === key ? null : { source: key })
  }
  useEffect(() => {
    arm(null)
    track(null)
    drag.current = null
  }, [op.id, wire])
  function connect(key, from = pending?.source) {
    bind(key, from ? op.inputs[from] : undefined)
    arm(null)
  }
  function begin(e, key) {
    if (!wire || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    root.current.setPointerCapture(e.pointerId)
    drag.current = { key, x: e.clientX, y: e.clientY }
  }
  function move(e) {
    if (!drag.current) return
    const d = drag.current
    if (!d.moved && Math.hypot(d.x - e.clientX, d.y - e.clientY) < 4) return
    d.moved = true
    const r = root.current.getBoundingClientRect()
    arm({ source: d.key })
    track([e.clientX - r.left, e.clientY - r.top])
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-input]')
    setHot(el ? 'i' + el.getAttribute('data-input') : '')
  }
  function release(e) {
    const d = drag.current
    if (!d) return
    drag.current = null
    track(null)
    if (root.current.hasPointerCapture(e.pointerId)) root.current.releasePointerCapture(e.pointerId)
    if (e.type === 'pointercancel') {
      arm(null)
      return
    }
    if (!d.moved) {
      armSource(d.key)
      return
    }
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-input]')
    if (target) connect(target.getAttribute('data-input'), d.key)
    else {
      arm(null)
      notify('가운데 API의 입력 항목에 놓아 주세요.')
    }
    setHot('')
  }
  return (
    <div
      className={
        'wireSurface ' + (wire ? 'rewire ' : '') + (tight ? 'stacked ' : '') + (moving ? 'moving ' : '')
      }
    >
      <div className="wireHead" aria-hidden="true">
        <span>입력 출처</span>
        <span>호출 API</span>
        <span>결과 사용처</span>
      </div>
      {wire && (
        <div className="rewireTip">
          <MousePointer2 size={15} />
          {pending
            ? '연결할 API 입력을 선택하세요.'
            : '왼쪽 단자를 입력까지 끌거나 두 항목을 차례로 누르세요.'}
        </div>
      )}
      <div
        ref={root}
        className="wireSpace"
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <svg className="wires" width="100%" height="100%" aria-hidden="true">
          {lines.map(
            ({ a, b, token, enter }) =>
              dots[a] &&
              dots[b] && (
                <path
                  key={a + b}
                  d={linkPath(dots[a], dots[b], tight)}
                  className={
                    (enter ? 'feed' : 'consume') +
                    (hot === token ? ' bright' : '') +
                    (hot && hot !== token ? ' mute' : '')
                  }
                />
              ),
          )}
          {moving && dots['a-' + pending?.source] && (
            <path d={linkPath(dots['a-' + pending.source], moving, tight)} className="proposed" />
          )}
        </svg>
        <Sources
          {...{ jobs, op, open, hot, setHot, wire, pending, begin }}
          activate={wire ? armSource : connect}
        />
        <CallNode key={op.id} {...{ op, hot, setHot, connect, chooseOutput, pending, wire, onMap, uses }} />
        <Destinations {...{ jobs, op, uses, hot, setHot, open }} />
      </div>
    </div>
  )
}
