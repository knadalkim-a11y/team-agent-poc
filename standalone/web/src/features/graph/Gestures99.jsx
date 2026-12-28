import { useLayoutEffect } from 'react'
import { X, GripVertical, PencilLine, Plus, Spline, CornerDownRight, CircleStop } from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { describe, slotKey, moveDescription, slotInfo } from '../../domain/graph/edit98.js'
import { Form, Button, Callout, Intro } from './PanelParts98.jsx'

// Click/tap and pointer drag are two ways to start a single, cancellable operation.
export function DesignHint99() {
  const { design: d, f, nameHere, j } = useFlow()
  if (!d?.enabled) return null
  const drag = d.drag
  if (!drag && f.jobs.length === 1)
    return (
      <div className="editHint99">
        <span>
          <Plus size={15} aria-hidden />
          작업 추가로 다음 작업을 넣으세요.
        </span>
        {j && (
          <button
            type="button"
            onClick={() => {
              if (!d.checkForm()) {
                d.close()
                nameHere(j.job.id)
              }
            }}
            title={j.job.title + ' 이름 수정'}
          >
            <PencilLine size={14} aria-hidden />
            <span>이름 수정</span>
          </button>
        )}
      </div>
    )
  if (!drag)
    return (
      <div className="editHint99">
        <span>
          <GripVertical size={15} aria-hidden />
          이동
          <span className="to99">
            은 <b>+</b> 위치로
          </span>
        </span>
        <span>
          <Spline size={15} aria-hidden />선 변경<span className="to99">은 다음 작업으로</span>
        </span>
        <span className="method99">클릭 또는 드래그</span>
        {j && (
          <button
            type="button"
            onClick={() => {
              if (!d.checkForm()) {
                d.close()
                nameHere(j.job.id)
              }
            }}
            title={j.job.title + ' 이름 수정'}
          >
            <PencilLine size={14} aria-hidden />
            <span>이름 수정</span>
          </button>
        )}
      </div>
    )
  const wire = drag.type === 'wire'
  const current = wire ? slotInfo(f, drag.slot) : null
  const count = d.choices99.filter((v) => v.valid && (!wire || v.key)).length
  const name = f.byJob[drag.from]?.no
  const text = wire
    ? name + ' ' + (current?.caption || '') + ' · ' + (count ? '도착 작업 선택' : '도착지 확인')
    : name + ' 이동 · ' + (count ? '강조된 위치 선택' : '위치 확인')
  const bad = drag.candidate?.error
  return (
    <div className={'editHint99 cue99 ' + (wire ? 'wire99' : 'move99')} role="status">
      {wire ? <Spline size={16} aria-hidden /> : <GripVertical size={16} aria-hidden />}
      <b title={bad || text}>{bad || text}</b>
      {wire && drag.slot.to && (
        <button type="button" data-stop98="">
          <CircleStop size={14} aria-hidden />
          여기서 종료
        </button>
      )}
      <button type="button" className="cancel99" onClick={d.cancel99}>
        <X size={15} aria-hidden />
        취소
      </button>
    </div>
  )
}
export function Port99({ slot, name, compact = false }) {
  const { design: d } = useFlow()
  const active = d.drag?.type === 'wire' && slotKey(d.drag.slot) === slotKey(slot)
  const label = slot.to ? '선 변경' : '선 연결'
  return (
    <button
      type="button"
      className={'port99' + (compact ? ' narrow99' : '')}
      data-slot98={slotKey(slot)}
      aria-pressed={active}
      title={name + ' · ' + label + ' (클릭 또는 드래그)'}
      aria-label={name + ' ' + label}
      {...d.gesture({ type: 'wire', slot })}
      onClick={() => d.arm99({ type: 'wire', slot })}
    >
      <Spline size={14} strokeWidth={2.25} aria-hidden />
      <span>{label}</span>
    </button>
  )
}
export function PickTarget99({ id }) {
  const { design: d, f } = useFlow()
  const { drag } = d
  const item = d.choices99.find((t) => t.key === id)
  const source = drag.from === id
  if (source) return <span className="source99">{drag.type === 'wire' ? '출발' : '이동 중'}</span>
  if (drag.type !== 'wire' || !item) return null
  const label = item.current ? '현재 연결' : item.valid ? '여기로 연결' : '연결 불가'
  const no = f.byJob[id]?.no
  const text = no + ' ' + f.byJob[id]?.job?.title + ' · ' + label
  return (
    <button
      className={'target99 ' + (item.valid ? 'yes99' : item.current ? 'current99' : 'no99')}
      type="button"
      data-choice99={id}
      aria-label={text}
      title={item.error || text}
      aria-disabled={!item.valid}
      tabIndex={item.valid ? 0 : -1}
    >
      <span>
        {item.valid ? <CornerDownRight size={14} aria-hidden /> : null}
        {label}
      </span>
    </button>
  )
}
export function PickPanel99({ block, rec }) {
  const { design: d, f } = useFlow()
  const { drag } = d
  const wire = drag.type === 'wire'
  const list = d.choices99.filter((t) => t.valid || t.current)
  const issue =
    block?.error ||
    (!list.some((t) => t.valid) &&
      (wire
        ? '연결할 수 있는 뒤 작업이 없어요. 먼저 작업을 추가하세요.'
        : '앞뒤 관계를 유지하면서 옮길 자리가 없어요. 같은 단계에 작업을 추가하거나 다른 작업을 선택하세요.'))
  return (
    <Form
      title={wire ? '도착 작업 선택' : '이동할 위치 선택'}
      back={d.cancel99}
      foot={<Button onClick={d.cancel99}>취소</Button>}
    >
      <Intro k={drag.from} kind={wire ? '출발 작업' : '이동할 작업'} />
      {wire && (
        <div className="routeFrom99">
          <b>{rec?.caption}</b>
          <span>현재 · {describe(f, drag.slot.to)}</span>
        </div>
      )}
      {block?.split && <Callout>{block.name}을 함께 이동해요.</Callout>}
      {issue ? (
        <Callout warn>{issue}</Callout>
      ) : (
        <>
          <p>그래프에서 강조된 {wire ? '작업을' : '위치를'} 누르거나 아래에서 고르세요.</p>
          <div className="choices99">
            {list.map((t) => (
              <button
                type="button"
                key={t.key}
                className={t.current ? 'chosen99' : ''}
                disabled={!t.valid}
                onClick={() => d.place99(t)}
                onFocus={(e) => {
                  if (e.target.matches(':focus-visible')) mark(t.key, wire, true)
                }}
                onBlur={() => mark()}
                onMouseEnter={() => mark(t.key, wire)}
                onMouseLeave={() => mark()}
              >
                {wire ? (
                  t.key ? (
                    <CornerDownRight size={15} />
                  ) : (
                    <CircleStop size={15} />
                  )
                ) : (
                  <Plus size={15} />
                )}
                <span>{wire ? describe(f, t.key) : moveDescription(f, t.slot)}</span>
                {t.current ? <small>현재</small> : t.review ? <small>변경 확인</small> : null}
              </button>
            ))}
          </div>
        </>
      )}
      <p className="small98">Esc로 취소 · 변경 후 실행 취소 가능</p>
    </Form>
  )
}
function mark(key, wire, scroll = false) {
  document.querySelectorAll('.marked99').forEach((e) => e.classList.remove('marked99'))
  if (key == null) return
  const el = Array.from(
    document.querySelectorAll('.mayEdit98 ' + (wire ? '[data-target]' : '[data-slot98]')),
  ).find((v) => (wire ? v.dataset.target : v.dataset.slot98) === key)
  if (!el) return
  el.classList.add('marked99')
  if (scroll) el.scrollIntoView({ block: 'nearest' })
}
export function Placement99() {
  const { design: d, f } = useFlow()
  // Annotate the measured slots. Keep dimensions fixed, even while the
  // pointer is held, so the target cannot slide away from a finger.
  useLayoutEffect(() => {
    if (!d?.drag) return
    const active = document.querySelector('.lanes98.mayEdit98')
    if (!active) return
    const isWire = d.drag.type === 'wire'
    const options = new Map(d.choices99.map((a) => [a.key, a]))
    const tagged = []
    const selector = isWire ? '[data-target]' : '[data-slot98]'
    for (const el of active.querySelectorAll(selector)) {
      const key = isWire ? el.dataset.target : el.dataset.slot98
      const item = options.get(key)
      const mode = item?.valid
        ? 'ready'
        : item?.current
          ? 'current'
          : d.drag.from === key
            ? 'from'
            : 'off'
      el.setAttribute('data-dest99', mode)
      tagged.push(el)
    }
    return () => {
      tagged.forEach((el) => el.removeAttribute('data-dest99'))
      mark()
    }
  }, [d?.choices99, d?.drag?.type])
  if (!d?.drag || d.drag.type !== 'task') return null
  const key = slotKey({ kind: 'before', to: f.jobs[0]?.job.id })
  if (!d.choices99.some((v) => v.valid && v.key === key)) return null
  return (
    <button type="button" className="firstSlot99" data-slot98={key} data-choice99={key}>
      맨 앞으로 이동
    </button>
  )
}
