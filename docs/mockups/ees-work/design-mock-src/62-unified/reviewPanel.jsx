import { useState } from 'react'
import { ArrowRight, Check, CircleCheckBig, LockKeyhole, RefreshCw, ChevronRight } from 'lucide-react'
import { Modal } from './model/common'
import { jobTitle } from './evidence.js'
import { compareSelection } from './simulation.js'

function valueChange(field, row) {
  const input = field.to.inputs.find(
    (i) => i.from === field.from && i.ref && !Object.is(row.inputs[i.key], field.now.outputs[i.ref.key]),
  )
  if (!input) return '요청에 사용한 입력이 변경됩니다.'
  return input.field.name + ' · ' + row.inputs[input.key] + ' → ' + field.now.outputs[input.ref.key]
}

function explanation(reason, projected) {
  const field = projected.moved.find((m) => m.reason === reason)
  const name = field?.from.job.name
  if (reason === 'waiting')
    return projected.hold.map((q) => q.from.job.name).join(', ') + ' 결과를 먼저 확인합니다.'
  if (reason === 'model') return '같은 모델에 적용하는 점검 기준입니다.'
  if (reason === 'sameRow') return '같은 목록에서 같은 설비를 선택했습니다.'
  if (reason === 'confirmed') return '사용한 결과가 그대로 유효합니다.'
  if (reason === 'manual') return '판정 근거를 직접 확인해야 합니다.'
  if (reason === 'condition') return '선행 조건을 다시 확인해야 합니다.'
  if (reason === 'source') return name + '의 확정 근거가 바뀝니다.'
  return valueChange(field, projected.row)
}

function ComparisonItem({ item }) {
  const { projected, previous, reason, place } = item
  const keep = projected.status === 'confirmed'
  const Mark = keep ? CircleCheckBig : projected.hold.length ? LockKeyhole : RefreshCw
  return (
    <li data-keep={keep}>
      <Mark size={16} />
      <div>
        <strong>{jobTitle(place)}</strong>
        <small>{explanation(reason, projected)}</small>
      </div>
      <b>{keep ? '확정 유지' : previous.stale ? '기존 재검토' : '재검토'}</b>
    </li>
  )
}

export function CompareEquipment({ run, source, close, apply }) {
  const { row, place } = source
  const [index, select] = useState(row.selected)
  const preview = compareSelection(run, row.jid, index)
  const other = index !== row.selected
  return (
    <Modal title="설비 선택 비교" className="rv-choice" close={close}>
      <div className="rv-scroll">
        <p>
          {jobTitle(place)} · {row.listAttempt}차 목록
        </p>
        <fieldset className="rv-options">
          <legend>설비를 선택해 후속 작업에 미칠 영향을 비교하세요.</legend>
          <div>
            {row.options.map((option, i) => (
              <label key={i} data-picked={i === index}>
                <input
                  name="compareEquipment"
                  type="radio"
                  checked={i === index}
                  onChange={() => select(i)}
                  data-first={i === row.selected ? '' : undefined}
                />
                <b>{option.equipmentId}</b>
                <span>{option.model}</span>
                <small>
                  {i === row.selected
                    ? '현재 설비'
                    : option.model === row.outputs.model
                      ? '같은 모델'
                      : '다른 모델'}
                </small>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="rv-count" aria-live="polite">
          <h3>확정 유지 {preview.kept.length}건</h3>
          <h3>재검토 {preview.review.length}건</h3>
          {preview.added.length > 0 && <span>새로 {preview.added.length}건</span>}
        </div>
        <ul className="rv-diff">
          {preview.items.map((item) => (
            <ComparisonItem key={item.place.id} item={item} />
          ))}
        </ul>
        <p className="rv-note">
          이 절차에서는 같은 목록에서 모델이 같으면 점검 기준을 그대로 씁니다. 설비별 상태와 알람은 설비
          ID로 구분합니다.
        </p>
      </div>
      <div className="rv-actions">
        <button className="btn outline" type="button" onClick={close}>
          취소
        </button>
        <button className="btn primary" type="button" onClick={() => apply(preview.after)}>
          <Check size={16} />
          {other ? '이 설비로 확정' : '같은 설비로 재확정'}
        </button>
      </div>
    </Modal>
  )
}

export function ChangeNotice({ step, select }) {
  const { place, row, moved, retained, stale } = step
  if (!stale && step.status !== 'confirmed') return null
  const changes = stale ? moved : retained
  if (!changes.length) return null
  const Mark = stale ? RefreshCw : CircleCheckBig
  const manual = !place.job.api
  const value = changes.find((c) => c.reason === 'value')
  return (
    <div className={'v-notice rv-notice ' + (stale ? 'warn' : 'good')} role="status">
      <Mark size={17} />
      <div>
        <strong>
          {stale
            ? value
              ? valueChange(value, row)
              : '선행 작업을 다시 확인해야 합니다.'
            : '기존 결과를 유지합니다.'}
        </strong>
        {changes.map(({ from, before, now, reason }) => (
          <div key={from.id}>
            <button type="button" onClick={() => select(from.job.id)}>
              {jobTitle(from)} · {row.predecessors[from.job.id]}차
              <ArrowRight size={13} /> {now?.attempt}차 <ChevronRight size={13} />
            </button>
            {reason === 'model' && (
              <p>
                두 설비 모두 {before.outputs.model} 모델입니다. 이 절차의 모델별 기준은 {before.attempt}
                차에서 확인한 결과를 그대로 씁니다.
              </p>
            )}
            {reason === 'sameRow' && (
              <p>
                같은 목록의 {before.selected + 1}행을 다시 선택했습니다. 기존 입력 출처를 보존합니다.
              </p>
            )}
            {reason === 'source' && <p>같은 값이라도 조회한 시점이나 출처가 달라 다시 확인합니다.</p>}
            {reason === 'manual' && !manual && <p>담당자의 새 판정을 기준으로 확인합니다.</p>}
            {reason === 'condition' && <p>작업 순서에 지정된 선행 조건을 확인하세요.</p>}
          </div>
        ))}
        {stale &&
          (manual
            ? '변경된 근거를 확인하고 판정을 새로 남겨 주세요.'
            : value
              ? '바뀐 입력으로 다시 조회해 결과를 확인하세요.'
              : '다시 조회해 결과를 확인하세요.')}
      </div>
    </div>
  )
}
