import {
  ArrowRight,
  GitBranch,
  MapPin,
  AlertTriangle,
  Trash2,
  RotateCcw,
  Users,
  Info,
  Save,
} from 'lucide-react'
import { Modal } from '../115-unified/dialogs'
import { blocked, reasons } from './catalog'

function Note({ warn = false, children }) {
  const Icon = warn ? AlertTriangle : Info
  return (
    <div className="m6-note" data-warn={warn}>
      <Icon size={17} />
      <div>{children}</div>
    </div>
  )
}
function Item({ tool }) {
  return (
    <div className="m6-item">
      <b>{tool.name}</b>
      <span>
        {tool.service} · {tool.version}판
      </span>
      <div>
        <code>{tool.method}</code>
        {tool.url}
      </div>
    </div>
  )
}
function Locations({ list, draft = false }) {
  return (
    <section className="m6-places">
      <h3>
        <MapPin size={16} />
        {draft ? '저장한 초안' : '게시본 사용 위치'} <b>{list.length}곳</b>
      </h3>
      {list.length ? (
        list.slice(0, 3).map(({ flow, step, version, outputs }) => (
          <div className="m6-row" key={flow + step}>
            <div>
              <b>{flow}</b>
              <span>
                {step}
                {outputs && <small>사용 산출물 · {outputs}</small>}
              </span>
            </div>
            <strong>{version}판 연결</strong>
          </div>
        ))
      ) : (
        <p>볼 수 있는 게시본에 연결된 작업이 없습니다.</p>
      )}
      {list.length > 3 && <p>외 {list.length - 3}곳</p>}
    </section>
  )
}
export function Review({ dialog, close, base, diff, pending, commit, remove, reset, conflict, stale }) {
  const cancel = (
    <button className="btn" onClick={close}>
      취소
    </button>
  )
  const done = (
    <button className="btn primary" onClick={close}>
      닫기
    </button>
  )
  if (dialog?.demo)
    return (
      <Modal title="목업 설정" close={close} foot={done}>
        <div className="m6-body">
          <p>
            예시 데이터만 사용합니다. 시험 호출은 외부로 전송되지 않으며, 새로고침하면 처음 상태로
            돌아옵니다.
          </p>
          {base && !base.managed && !stale && (
            <button className="btn" data-conflict onClick={conflict}>
              <Users />
              다른 관리자가 새 판을 저장한 상황 보기
            </button>
          )}
          <button className="btn" data-reset onClick={reset}>
            <RotateCcw />
            목업 초기화
          </button>
        </div>
      </Modal>
    )
  if (dialog?.leave)
    return (
      <Modal
        title={dialog.title || '작성 중인 내용을 버릴까요?'}
        close={close}
        foot={
          <>
            {cancel}
            <button className="btn primary" data-confirm-leave onClick={dialog.leave}>
              {dialog.action || '버리고 이동'}
            </button>
          </>
        }
      >
        <div className="m6-body">
          <p>
            {dialog.message ||
              '저장하지 않은 변경 사항과 시험값, 시험 결과가 사라집니다. 취소하면 계속 편집할 수 있습니다.'}
          </p>
        </div>
      </Modal>
    )
  if (!base) return null
  if (dialog?.uses)
    return (
      <Modal title="사용 위치" close={close} foot={done}>
        <div className="m6-body">
          <Item tool={base} />
          <Locations list={base.links} />
          {base.links.length > 0 ? (
            <Note>
              이미 연결된 작업은 표시된 판을 계속 사용합니다. 새 판을 쓰려면 <b>작업 설정 → API 변경</b>
              에서 연결을 바꾸고 입력과 산출물을 확인하세요.
            </Note>
          ) : (
            <Note>
              게시본이 0곳이어도 초안이나 실행, 예약에 연결돼 있을 수 있습니다. 삭제할 때 모든 판의 연결을
              확인합니다.
            </Note>
          )}
        </div>
      </Modal>
    )
  if (dialog?.save)
    return (
      <Modal
        title={base.version + 1 + '판으로 저장할까요?'}
        close={close}
        foot={
          <>
            {cancel}
            <button className="btn primary" data-confirm-save onClick={commit}>
              <Save />새 판 저장
            </button>
          </>
        }
      >
        <div className="m6-body">
          <div className="m6-change-head">
            <b>{base.name}</b>
            <span>
              {base.version}판 <ArrowRight size={14} /> <strong>{base.version + 1}판</strong>
            </span>
          </div>
          <Note>
            새로 연결하는 작업은 <b>{base.version + 1}판</b>을 사용합니다.{' '}
            {base.links.length
              ? '게시본 ' + base.links.length + '곳은 연결된 판을 계속 사용합니다.'
              : '이미 연결된 작업은 기존 판을 계속 사용합니다.'}
          </Note>
          <section className="m6-changes">
            <h3>
              <GitBranch size={16} />
              변경 사항 <b>{diff.length}건</b>
            </h3>
            {diff.map(({ name, before, after }, i) => (
              <div className="m6-diff" key={i}>
                <b>{name}</b>
                <span>{before}</span>
                <ArrowRight size={15} />
                <strong>{after}</strong>
              </div>
            ))}
          </section>
          <p className="m6-caption">
            {diff.some((x) => x.trial)
              ? '시험값과 시험 파일은 저장하지 않습니다.'
              : '표시 설정만 바뀌어 다시 시험할 필요가 없습니다.'}
          </p>
        </div>
      </Modal>
    )
  if (!dialog?.remove) return null
  if (blocked(base))
    return (
      <Modal title="사용 중인 도구는 삭제할 수 없습니다" close={close} foot={done}>
        <div className="m6-body">
          <Item tool={base} />
          {base.links.length > 0 && (
            <>
              <Locations list={base.links} />
              <Note>작업에서 이 도구의 연결을 바꾸거나 해제한 뒤 절차를 다시 게시하세요.</Note>
            </>
          )}
          {base.drafts.length > 0 && (
            <>
              <Locations list={base.drafts} draft />
              <Note>
                게시본은 0곳이지만 이전 판을 쓰는 초안이 있습니다. 해당 작업의 연결을 바꾸거나 해제한 뒤
                초안을 저장하세요.
              </Note>
            </>
          )}
          {base.blockers.map((key) => (
            <div className="m6-reason" key={key}>
              <b>{reasons[key][0]}</b>
              <p>{reasons[key][1]}</p>
            </div>
          ))}
          <p className="m6-caption">이 도구의 모든 판에서 연결이 해제되어야 삭제할 수 있습니다.</p>
        </div>
      </Modal>
    )
  return (
    <Modal
      title="도구를 삭제할까요?"
      close={close}
      foot={
        <>
          {cancel}
          <button className="btn m6-danger" data-confirm-delete onClick={remove}>
            <Trash2 />
            도구 삭제
          </button>
        </>
      }
    >
      <div className="m6-body">
        <Item tool={base} />
        <p>
          연결된 업무 절차나 진행 중인 실행, 예약이 없습니다. 이 도구를 목록에서 삭제하면 새 작업에 연결할
          수 없습니다.
        </p>
        <Note warn={pending}>
          {pending && (
            <>
              <b>저장하지 않은 변경 사항과 시험 내용도 사라집니다.</b>
              <br />
            </>
          )}
          서비스 연결, 인증 정보와 과거 실행 기록은 유지됩니다.
        </Note>
      </div>
    </Modal>
  )
}
