import { useState, useLayoutEffect, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  BookOpen,
  ChevronDown,
  ChevronRight,
  History,
  Info,
  PanelLeft,
  Split,
  RotateCw,
  CheckCircle2,
  X,
  ListOrdered,
} from 'lucide-react'
import { shiftRun, resolveRun } from './execution'
import { Icon } from './common'
import { bindings } from './model'
import { directory } from './directory'

import { RelationCrumb } from './Kits'
const { byKey, byJob, calls, procedure } = shiftRun
function Calls({ call, go, close }) {
  const list = useRef(null)
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' })
  }, [call])
  return (
    <aside className={'logPanel ' + (close ? 'logPopup' : '')} aria-label="호출 순서">
      <div className="logHeader">
        <h2>API 호출</h2>
        <span>{calls.length}건</span>
        {close && (
          <Icon label="호출 순서 닫기" onClick={close}>
            <X size={17} />
          </Icon>
        )}
      </div>
      <div className="chronology" ref={list}>
        {calls.map((c) => (
          <button
            key={c.key}
            className={'callEvent ' + (call === c ? 'current' : '')}
            aria-current={call === c ? 'step' : null}
            onClick={() => go(c)}
          >
            <span className="eventMark">
              <i />
            </span>
            <span className="eventText">
              <small>
                {c.time}
                {c.attempt > 1 && (
                  <span>
                    <RotateCw size={11} />
                    재시도
                  </span>
                )}
              </small>
              <b>
                <span>{c.job.no}</span> {c.job.name}
              </b>
            </span>
            <ChevronRight size={14} />
          </button>
        ))}
      </div>
      <div className="logFoot">
        <Info size={15} />
        합성 데이터로 만든 실행 예시입니다.
      </div>
    </aside>
  )
}
function Results({ call, go, openImpact }) {
  const attempts = byJob.get(call.id)
  const single = attempts.length === 1
  return (
    <section className={'logTable results ' + (single ? 'single' : 'multi')} aria-label="보관된 결과">
      <div className="logTitle">
        <h3>{single ? '보관된 결과' : '시도별 결과 비교'}</h3>
        {!single && <span>시간을 눌러 시도를 선택하세요.</span>}
      </div>
      <div className="ledger">
        <div className="ledgerRow heading">
          <span>결과 필드</span>
          {attempts.map((c) =>
            single ? (
              <span key={c.key}>결과값</span>
            ) : (
              <button
                key={c.key}
                className={c === call ? 'chosen' : ''}
                aria-pressed={call === c}
                onClick={() => go(c)}
              >
                {c.attempt}차 <small>{c.time}</small>
                {call === c && <Check size={14} />}
              </button>
            ),
          )}
          <span>입력으로 사용한 작업</span>
        </div>
        {Object.entries(call.api.outputs).map(([key, f]) => {
          const fieldId = call.job.api + '.' + key
          const users = attempts.flatMap((a) =>
            a.consumers
              .filter((r) => r.source === key)
              .map((row) => ({ ...row, producer: a, target: byKey.get(row.target) })),
          )
          return (
            <div className="ledgerRow" key={key}>
              <div className="keyCell">
                {directory.index[fieldId] ? (
                  <button title={f.name + ' 영향 범위'} onClick={() => openImpact(fieldId, 'shift')}>
                    {f.name}
                    <Split size={13} />
                  </button>
                ) : (
                  <b>{f.name}</b>
                )}
                <code>{key}</code>
              </div>
              {attempts.map((c) => {
                const used = users.some((r) => r.producer === c)
                return (
                  <div
                    key={c.key}
                    className={
                      'storedValue ' +
                      (!single && c === call ? 'chosen ' : '') +
                      (!single && !used ? 'unused' : '')
                    }
                  >
                    <code>{c.outputs[key]}</code>
                    {!single && used && (
                      <span className="usedMark">
                        <i />
                        사용
                      </span>
                    )}
                  </div>
                )
              })}
              <div className="snapshotLinks">
                {!users.length && <span>사용 내역 없음</span>}
                {users.map(({ producer, target, name }) => (
                  <button
                    key={target.key + name}
                    className={producer !== attempts.at(-1) ? 'old' : ''}
                    onClick={() => go(target)}
                  >
                    <span>
                      {!single && <strong>{producer.attempt}차</strong>}
                      <b>
                        {target.job.no} {target.job.name}
                      </b>
                      <ArrowUpRight size={13} />
                    </span>
                    <code>{name}</code>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
function Inputs({ call, go }) {
  return (
    <section className="logTable requestLog">
      <div className="logTitle">
        <h3>호출 당시 입력</h3>
        <span>
          {call.attempt}차 · {call.time}
        </span>
      </div>
      <div className="ledger">
        <div className="ledgerRow heading">
          <span>입력 항목</span>
          <span>입력값</span>
          <span>가져온 곳</span>
        </div>
        {call.inputs.map(({ name, value, producer, ref, latest }) => (
          <div className="ledgerRow" key={name}>
            <div className="keyCell">
              <b>{call.api.inputs[name].name}</b>
              <code>{name}</code>
            </div>
            <div className="storedValue">
              <code>{value}</code>
            </div>
            <div className="snapshotLinks">
              {producer ? (
                <button className={latest ? 'old' : ''} onClick={() => go(producer)}>
                  <span>
                    <strong>{producer.attempt}차</strong>
                    <b>
                      {producer.job.no} {producer.job.name}
                    </b>
                    <ArrowUpRight size={13} />
                  </span>
                  <code>
                    {ref.key} <small>· {producer.time}</small>
                  </code>
                </button>
              ) : (
                <span>{bindings[call.job.inputs[name].kind]}</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
function CheckEarlier({ call, go }) {
  const previous = call.inputs.find((v) => v.latest)
  const downstream = calls.find((c) => c.inputs.some((i) => i.producer?.id === call.id && i.latest))
  const input = previous || downstream?.inputs.find((i) => i.latest && i.producer.id === call.id)
  if (!input) return null
  const { producer, latest, value, ref } = input
  const target = downstream || call
  return (
    <div className="compareNotice">
      <History size={18} />
      <div>
        <b>
          {target.job.no} {target.job.name}에 {producer.attempt}차 결과가 사용됐습니다.
        </b>
        <p>
          {target.time}에 가져온 <code>{value}</code>은 {latest.time} 재시도 후에도 유지됩니다.{' '}
          {latest.attempt}차 결과는 <code>{latest.outputs[ref.key]}</code>입니다.
        </p>
      </div>
      <button onClick={() => go(previous ? latest : target)}>
        {previous ? '재시도 보기' : '입력 확인'}
        <ChevronRight size={14} />
      </button>
    </div>
  )
}
export default function RunEvidence({ job, attempt, menu, close, w, select, openImpact, openEditor }) {
  const call = resolveRun(job, attempt)
  const [list, show] = useState(false)
  const compact = w < 970
  const body = useRef(null)
  const go = (c) => {
    select(c.id, String(c.attempt))
    show(false)
  }
  useLayoutEffect(() => {
    body.current?.scrollTo(0, 0)
  }, [call.id])
  return (
    <div className="view runView">
      <header className="bar">
        <Icon className="menuSwitch" label="사이드바 열기 및 접기" onClick={menu}>
          <PanelLeft size={18} />
        </Icon>
        <span className="sep" />
        <Icon label="이전 화면" onClick={close}>
          <ArrowLeft size={18} />
        </Icon>
        <h1>실행 기록 예시</h1>
        <ChevronRight size={15} className="softArrow" />
        <span className="runName">{procedure.name}</span>
        <span className="vtag">v{procedure.version}</span>
        <div className="push" />
        <button
          className="btn outline jumpEdit"
          aria-label="작업 설정 열기"
          onClick={() => openEditor('shift', call.id)}
        >
          <BookOpen size={16} />
          <span>작업 설정 열기</span>
        </button>
      </header>
      <div className="runBody">
        {compact && list && (
          <button className="navShade" aria-label="호출 목록 닫기" onClick={() => show(false)} />
        )}
        {(!compact || list) && <Calls {...{ call, go }} close={compact ? () => show(false) : null} />}
        <div ref={body} className="logScroll">
          <div className="logContent">
            <div className="runMeta">
              {compact && (
                <button className="btn outline" onClick={() => show(true)}>
                  <ListOrdered size={15} />
                  호출 {calls.length}건 <ChevronDown size={13} />
                </button>
              )}
              <span>예시 실행 #041</span>
              <i />
              2026. 12. 15.
            </div>
            <RelationCrumb proc={procedure} job={call.job} />
            <div className="callTitle">
              <span>{call.job.no}</span>
              <h2>{call.job.name}</h2>
              <small>{call.attempt}차</small>
            </div>
            <div className="callEndpoint">
              <span className="request">
                <b>GET</b>
                <code>{call.api.path}</code>
              </span>
              <i />
              <span>
                <CheckCircle2 size={14} />
                성공
              </span>
              <span>{call.ms} ms</span>
              <time>{call.time}</time>
            </div>
            <CheckEarlier {...{ call, go }} />
            {call.id === 'alert' ? (
              <>
                <Results {...{ call, go, openImpact }} />
                <Inputs {...{ call, go }} />
              </>
            ) : (
              <>
                <Inputs {...{ call, go }} />
                <Results {...{ call, go, openImpact }} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
