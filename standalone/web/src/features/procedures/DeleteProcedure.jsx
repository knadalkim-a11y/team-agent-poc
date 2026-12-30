import { Trash2, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useAction } from '../../shared/ActionUI.jsx'
import { useConfirmation } from '../../shared/Confirmation'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import './deleteProcedure.css'

export function useProcedureDeletion({ onRemoved, reload }) {
  const { bridge, locks, pins, togglePin, refresh } = useWork()
  const state = useAction(locks)
  const confirm = useConfirmation()
  async function request(item, draft, busy) {
    const { id, revision } = item
    const name = draft ? item.draft.name : item.name
    const version = draft ? null : item.version
    if (busy) {
      await confirm('진행 중인 절차입니다', '‘' + name + '’의 실행을 마치거나 중단한 뒤 삭제하세요.', '')
      return
    }
    const accepted = await confirm(
      draft ? '저장한 초안을 삭제할까요?' : '업무 절차를 삭제할까요?',
      '‘' +
        name +
        (draft
          ? '’ 초안을 저장한 초안 목록에서 삭제합니다. 연결된 도구와 이전 실행 기록은 유지됩니다.'
          : '’의 게시본과 저장한 초안을 함께 삭제합니다. 업무 절차 목록과 지도에서 사라지며, 실행 기록과 연결된 도구는 유지됩니다.'),
      '삭제',
      true,
    )
    if (!accepted) return
    // Confirm exactly what was on screen before the dialog opened. A refresh
    // must never substitute a new revision, publication or selection.
    await state.run(async () => {
      let removed = false
      try {
        const result = await bridge.submit({
          action: 'delete_workflow',
          workflow_id: id,
          expected_revision: revision,
          version,
        })
        if (!result.ok || result.workflow_id !== id || result.revision !== revision + 1) throw Error()
        removed = true
        state.setNotice(
          '‘' +
            name +
            (draft ? '’ 초안을' : '’ 절차를') +
            ' 삭제했습니다. 실행 기록과 도구는 유지됩니다.',
        )
      } catch (error) {
        state.setError(
          error.status >= 400 && error.status < 500
            ? error.message
            : '삭제 결과를 확인하지 못했습니다. 최신 목록에서 절차가 남아 있는지 확인하세요.',
        )
      }
      if (removed) {
        if (pins.includes('proc:' + id)) togglePin('proc:' + id)
        onRemoved?.()
      }
      if (reload) reload()
      else await refresh(true)
    })
  }
  return { state, request }
}

export function DeleteProcedure({ item, removal, draft = false, busy = false }) {
  return (
    <button
      type="button"
      className="btn plain deleteProcedure"
      title={draft ? '초안 삭제' : '절차 삭제'}
      aria-label={draft ? item.draft.name + ' 초안 삭제' : '절차 삭제'}
      disabled={removal.state.pending}
      onClick={() => removal.request(item, draft, busy)}
    >
      <Trash2 size={15} aria-hidden="true" />
      <span>{!draft && <span className="qualifier">절차 </span>}삭제</span>
    </button>
  )
}

export function DeletionNotice({ removal }) {
  const { pending, error, notice, setError, setNotice } = removal.state
  const feedback = useRef(null)
  useEffect(() => {
    if (pending) return
    if (error) feedback.current?.focus({ preventScroll: true })
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 7000)
    return () => clearTimeout(timeout)
  }, [pending, error, notice, setNotice])
  if (pending || (!error && !notice)) return null
  return (
    <div
      className="procedureDeletionNotice"
      ref={feedback}
      tabIndex={-1}
      role={error ? 'alert' : 'status'}
    >
      <span>{error || notice}</span>
      <button
        type="button"
        aria-label="삭제 안내 닫기"
        onClick={() => {
          setError('')
          setNotice('')
        }}
      >
        <X size={16} />
      </button>
    </div>
  )
}
