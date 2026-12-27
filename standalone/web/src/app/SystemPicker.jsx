import React, { useState } from 'react'
import { Check, ChevronDown, Monitor, Layers3 } from 'lucide-react'
import { Modal, useWork } from '../shared/WorkspaceUI.jsx'
const labels = { EMS: '설비·지그 유지보전', APC: '공정 조건 관리', COMMON: '공통 업무' }
const labelFor = (items, all) =>
  items.length === 1
    ? items[0]
    : all
      ? '전체 시스템'
      : items.length > 2
        ? items[0] + ' 외 ' + (items.length - 1) + '개'
        : items.join(' · ')
export function ScopeControl() {
  const { data, unfiltered, panel, action } = useWork()
  if (!data?.systems.length) return null
  const list = data.systems
  const all = list.length === unfiltered.systems.length
  const Mark = list.length === 1 ? Monitor : Layers3
  const title = labelFor(list, all)
  return (
    <button
      className="u71-scope"
      onClick={() => panel('systems')}
      disabled={!!action}
      aria-haspopup="dialog"
      aria-label={'시스템 선택 · ' + title + (list.length > 1 && !all ? ' · ' + list.length + '개' : '')}
      title={action ? '현재 목록의 조회 범위입니다. 편집을 마치면 바꿀 수 있습니다.' : list.join(', ')}
    >
      <span className="visuallyHidden">시스템 선택</span>
      <i>
        <Mark size={18} />
      </i>
      <span>
        <strong>{title}</strong>
        <span className="compactScope94" aria-hidden>
          {list.length === 1 ? title : all ? '전체' : list.length + '개'}
        </span>
        <small>
          {(list.length === 1 && (labels[list[0]] || '선택한 시스템')) ||
            list.length + '개 시스템 · ' + data.workflows.length + '개 절차'}
        </small>
      </span>
      {!action && <ChevronDown size={16} />}
    </button>
  )
}
export function ScopePicker({ close, apply }) {
  const { data, unfiltered: graph } = useWork()
  const [items, select] = useState(data.systems)
  const all = items.length === graph.systems.length
  const toggle = (s) =>
    select(
      items.includes(s)
        ? items.filter((x) => x !== s)
        : graph.systems.filter((x) => items.includes(x) || s === x),
    )
  return (
    <Modal title="시스템 선택" className="u71-scope-dialog" close={close}>
      <p className="u71-scope-copy">
        지도, 절차, 실행 기록과 API 사용처에 함께 적용됩니다. 아직 연결하지 않은 API는 모든 범위에서 찾을
        수 있습니다.
      </p>
      <div className="u71-scope-toolbar">
        <b>{items.length}개 선택</b>
        <button className="btn plain" onClick={() => select(all ? [] : graph.systems)}>
          {all ? '선택 해제' : '전체 선택'}
        </button>
      </div>
      <div className="u71-scope-choices" role="group" aria-label="표시할 시스템">
        {graph.systems.map((id) => (
          <div key={id}>
            <label>
              <input type="checkbox" checked={items.includes(id)} onChange={() => toggle(id)} />
              <span>
                <b>{id}</b>
                {labels[id] && <small>{labels[id]}</small>}
              </span>
              <small>절차 {graph.workflows.filter((p) => p.system_id === id).length}</small>
            </label>
            <button className="btn plain" onClick={() => select([id])} aria-label={id + ' 이것만 선택'}>
              이것만
            </button>
          </div>
        ))}
      </div>
      <div className="u71-scope-toolbar">
        <small>이 브라우저의 내 계정에 기억합니다.</small>
        <button className="btn primary" disabled={!items.length} onClick={() => apply(all ? [] : items)}>
          <Check size={15} />
          적용
        </button>
      </div>
    </Modal>
  )
}
