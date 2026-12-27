import {
  LoaderCircle,
  ChevronRight,
  CircleAlert,
  Check,
  ClipboardCheck,
  LocateFixed,
  CornerDownLeft,
} from 'lucide-react'
import { currentProgress } from './progress.js'
import { transferSummary } from '../../domain/dataflow/view.js'

export function RunProgress({ unit }) {
  const current = currentProgress(unit)
  const job = current?.job
  if (!job || !unit.motion) return null
  const { apiCount, trial } = unit.motion
  const before = unit.completed
  const previous = unit.motion.run.path.receipts.at(-1)
  const conditional = previous?.to === job.key && previous.via !== 'next' && previous.caption
  return (
    <div className="liveBody93">
      <div className="now93" role="status" aria-atomic="true">
        <div className="badge93">
          <LoaderCircle size={16} className="spin84" aria-hidden />
          <strong>{trial ? '시험 실행 중' : '실제 수행 중'}</strong>
          <span>
            {job.stage}단계 · {unit.p.stages[job.stage - 1]?.name}
          </span>
        </div>
        <h3 className="nowTitle93" tabIndex={-1}>
          {job.no} {job.title}
        </h3>
        {conditional && (
          <div className="why93">
            <span>선택 조건</span>
            <b>{previous.caption}</b>
          </div>
        )}
        <div className="runHint93">
          {apiCount > 1
            ? '연결된 API ' + apiCount + '개의 결과를 기다리고 있습니다.'
            : 'API 응답을 기다리고 있습니다.'}
        </div>
      </div>
      {before.length > 0 && (
        <section className="previous93" aria-label="이전 API 입출력">
          <h3>
            이전 API 입출력 <span>{before.length}</span>
          </h3>
          {before
            .slice()
            .reverse()
            .map((call) => {
              const mark = unit.marks.get(call.jobKey)
              const failed = call.actual.status === 'failed'
              const ResultIcon = failed ? CircleAlert : Check
              const summary = transferSummary(
                unit.p.byId.get(call.jobKey),
                [call],
                unit.display,
                mark?.receipt,
              )
              return (
                <button
                  type="button"
                  className="recent93"
                  key={call.id}
                  data-api-result93={call.api}
                  data-failed={failed || undefined}
                  title="입출력 보기"
                  onClick={(e) => unit.inspectData(e, { job: call.jobKey, id: call.id })}
                >
                  <ResultIcon size={16} strokeWidth={2.1} aria-hidden />
                  <span>
                    <b>
                      {call.no} {call.title}
                    </b>
                    {summary && (
                      <small>
                        {summary.label} <strong>{summary.value}</strong>
                      </small>
                    )}
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </button>
              )
            })}
        </section>
      )}
    </div>
  )
}

// Keep one return action in the existing inspector, even if a response arrives
// while a request or one of its field-level links is being examined.
export function FollowCurrent({ unit }) {
  const current = currentProgress(unit)
  const { job, status } = current || {}
  const busy = !!unit.motion
  const waiting = !busy && (unit.packet?.waiting || unit.packet?.inputKey)
  const text = busy
    ? '현재 작업 보기'
    : unit.packet?.waiting
      ? '담당자 확인으로 돌아가기'
      : '실행 패널로 돌아가기'
  const Icon = busy ? LoaderCircle : waiting ? ClipboardCheck : Check
  return (
    <div className="footer91" data-follow93={busy ? 'running' : waiting ? 'waiting' : 'result'}>
      {current && (
        <div className="status93" role="status" aria-atomic="true">
          <Icon className={busy ? 'spin84' : ''} size={15} aria-hidden />
          <strong>{status}</strong>
          {job && (
            <span title={job.title}>
              {job.no} {job.title}
            </span>
          )}
        </div>
      )}
      <button
        className="return91"
        type="button"
        onClick={unit.watchRun ? unit.returnToRun : unit.hideInspection}
      >
        {current ? <LocateFixed size={15} aria-hidden /> : <CornerDownLeft size={15} aria-hidden />}
        {text}
      </button>
    </div>
  )
}
