import { recordTokens } from './search'
import { useState, useLayoutEffect, useRef } from 'react'
import {
  ArrowRight,
  BookOpenText,
  Braces,
  ChevronRight,
  FileClock,
  FlaskConical,
  History,
  List,
  Network,
  Waypoints,
  GitPullRequest,
  TriangleAlert,
} from 'lucide-react'
import { TitleBar, useK } from './model/Kits'
import { SearchBox } from './model/common'
import { bindings } from './model/model.js'
import { jobTitle, origins, examples, versionFor, oldPlan, actualPlan } from './evidence.js'
import { normalizeSearch, resource } from './model/business.js'
import { knowledge as k } from './knowledge.js'
import { categories } from './model/plant.js'
import { stamp } from './plans.js'
import { status, statusName, handoffsFor, handoffLabel } from './simulation.js'

// Requests and receipts belong to their own trial. They never increase the
// number of executed procedures or join the independent example timeline.
function TrialReceipts({ entries, jump }) {
  return (
    <section className="v-trialReceipts" aria-label="모의 인계 기록">
      <header>
        <h3>
          모의 인계 <span>{entries.length}건</span>
        </h3>
        <span>접수해도 다음 업무가 자동으로 시작되지는 않습니다.</span>
      </header>
      {entries.map(({ run, item, source, target }) => (
        <details key={item.id}>
          <summary>
            <span
              className={
                'v-state ' + (item.status === 'stale' ? 'warn' : item.status === 'received' ? 'ok' : '')
              }
            >
              {item.status === 'stale' && <TriangleAlert size={14} />}
              {handoffLabel[item.status]}
            </span>
            <span className="v-trialRoute">
              <b>
                {run.plan.proc.name} <small>{item.fromVersion}판</small>
              </b>
              <ArrowRight size={15} aria-label="에서" />
              <b>
                {target} <small>{item.toVersion}판</small>
              </b>
            </span>
            <span className="v-trialIDs">
              <span>요청 {item.id}</span>
              {item.receipt && (
                <span>
                  {item.status === 'stale' ? '이전 접수' : '접수'} {item.receipt.id}
                </span>
              )}
            </span>
            <ChevronRight size={16} />
          </summary>
          <div className="v-trialReceiptInfo">
            <div>
              <small>
                {item.caseId} · {run.id} · {categories[item.purpose]?.name} · 인계 규칙 {item.ruleVersion}판
              </small>
              <h4>{item.condition}</h4>
              <p>
                {item.outcome} · {item.note}
              </p>
              {item.reason && <p>인계 사유 · {item.reason}</p>}
              {item.status === 'stale' && (
                <p className="v-trialObsolete">
                  판정 또는 선행 근거가 변경되어 이전 인계 기록만 보존됩니다.
                </p>
              )}
              <button className="v-inline" onClick={() => jump(run, source)}>
                {jobTitle(source)} · {item.attempt}차 판정 <ChevronRight size={14} />
              </button>
            </div>
            <details>
              <summary>판정 근거 {item.proof.length}건</summary>
              {item.proof.map(({ job, attempt }) => {
                const place = run.plan.local.get(job)
                return (
                  <button className="v-inline" key={job + ':' + attempt} onClick={() => jump(run, place)}>
                    {jobTitle(place)} · {attempt}차 <ChevronRight size={14} />
                  </button>
                )
              })}
            </details>
          </div>
        </details>
      ))}
    </section>
  )
}

export function Ledger({ menu, trials }) {
  const nav = useK()
  const [filter, set] = useState(() => nav.memory.ledgerFilter || 'all')
  const [q, search] = useState(() => nav.memory.ledgerQuery || '')
  useLayoutEffect(() => {
    nav.memory.ledgerQuery = q
    nav.memory.ledgerFilter = filter
  }, [q, filter])
  const jump = (run, place) => {
    const pid = run.plan.proc.id
    if (!run.archived && run.type !== 'preview') nav.memory['guide-trial-' + pid] = run.type
    nav.reopen(pid, run.archived ? run.id : run.type, place.job.id)
  }
  const trialEntries = Object.values(trials)
    .filter(Boolean)
    .sort((a, b) => b.serial - a.serial)
    .map((run) => {
      const s = status(run)
      const active = s.states.get(run.current)
      const issue =
        s.review.find((x) => !x.hold.length) || s.all.find((x) => x.status === 'failure') || s.review[0]
      const target = issue?.place || active.place
      const flag =
        run.archived && !run.done
          ? '이전 회차'
          : issue
            ? statusName[issue.status]
            : run.done
              ? '완료'
              : s.canComplete
                ? '종료 대기'
                : '진행 중'
      return {
        id: run.id,
        run,
        handoffs: handoffsFor(run, s),
        proc: run.plan.proc,
        title: run.plan.proc.name,
        label: flag,
        sub: run.done ? '전체 작업 확정' : jobTitle(target),
        note: s.completed + ' / ' + s.all.length + '개 확정',
        warn: !!issue,
        open: () => jump(run, target),
        group: 'sim',
      }
    })
  const real = [
    {
      id: 'R041',
      proc: actualPlan.proc,
      title: '교대 전 설비 점검',
      label: '입력 확인',
      sub: resource.id + ' · ' + resource.name,
      note: '07:40 – 07:47',
      open: () => nav.history('R041', 'events', 1),
      group: 'run',
    },
    {
      id: 'R008',
      proc: { version: 5, id: 'incident' },
      title: '이상 알람 대응',
      label: '복구 확인',
      sub: 'INC-07 · 인계 요청 H-12',
      note: '07:55 – 08:27',
      open: () => nav.record('verified'),
      group: 'run',
    },
    {
      id: 'R040',
      proc: oldPlan.proc,
      title: '교대 전 설비 점검',
      label: '이전 게시본',
      sub: '조치 기준 조회 · 직접 입력',
      note: '전일 19:08',
      open: () => nav.history('R040', 'action', 1),
      group: 'run',
    },
  ]
  const receipts =
    filter === 'run'
      ? []
      : trialEntries
          .flatMap(({ run, handoffs }) =>
            handoffs
              .slice()
              .reverse()
              .map((item) => ({
                run,
                item,
                source: run.plan.local.get(item.job),
                target: k.procs[item.to].name,
              })),
          )
          .filter(({ run, item, source, target }) =>
            normalizeSearch(
              [
                '모의 인계',
                item.id,
                item.receipt?.id,
                item.caseId,
                run.id,
                run.plan.proc.name,
                target,
                jobTitle(source),
                categories[item.purpose]?.name,
                item.condition,
                item.outcome,
                item.note,
                item.reason,
                handoffLabel[item.status],
              ].join(' '),
            ).includes(normalizeSearch(q)),
          )
  const all = [...trialEntries, ...real]
  const move = all.filter(
    (t) =>
      (filter === 'all' || filter === t.group) &&
      normalizeSearch([t.id, t.title, t.label, t.sub, recordTokens(t.id)].join(' ')).includes(
        normalizeSearch(q),
      ),
  )
  return (
    <div className="view v-ledger v-page">
      <TitleBar menu={menu} title="실행 기록">
        <span className="v-exampleText">합성 기록</span>
        <button className="btn outline" onClick={() => nav.record('observed')}>
          <Waypoints size={16} />
          인계 경로
        </button>
      </TitleBar>
      <div className="v-scroll">
        <div className="v-ledgerBody">
          <header className="v-listTitle">
            <div>
              <h2>작업과 실행 이력</h2>
              <p>모의 수행을 이어가거나 지난 회차의 입력과 결과를 확인하세요.</p>
            </div>
            <SearchBox value={q} set={search} placeholder="절차, 설비, 회차, 실행값 검색" />
          </header>
          <div className="v-subtabs v-ledgerTabs" role="group" aria-label="기록 구분">
            {[
              ['all', '전체'],
              ['sim', '모의 수행'],
              ['run', '실행 예시'],
            ].map(([id, label]) => (
              <button key={id} aria-pressed={id === filter} onClick={() => set(id)}>
                {label}
                <small>{all.filter((t) => id === 'all' || t.group === id).length}</small>
              </button>
            ))}
          </div>
          {!!receipts.length && <TrialReceipts entries={receipts} jump={jump} />}
          {(!receipts.length || !!move.length) && (
            <div className="v-ledgerRows">
              <div className="v-ledgerGrid v-thead">
                <span>회차 · 업무 절차</span>
                <span>작업 또는 대상</span>
                <span>시각 · 진행</span>
                <span>상태</span>
                <span />
              </div>
              {move.map((t) => {
                const Mark = t.group === 'sim' ? FlaskConical : t.id === 'R008' ? Waypoints : FileClock
                return (
                  <button key={t.id} className="v-ledgerGrid" onClick={t.open}>
                    <div>
                      <span className={'v-file ' + t.group}>
                        <Mark size={19} />
                      </span>
                      <div>
                        <b>{t.title}</b>
                        <small>
                          {t.id} · {t.run?.type === 'preview' ? '초안' : '게시 ' + t.proc.version + '판'}
                          {t.run ? ' · 모의 수행' : ''}
                        </small>
                      </div>
                    </div>
                    <span>{t.sub}</span>
                    <span>{t.note}</span>
                    <div>
                      <span
                        className={
                          'v-state ' +
                          (t.warn
                            ? 'warn'
                            : t.id === 'R008' || t.run?.done
                              ? 'ok'
                              : t.id === 'R040'
                                ? 'quiet'
                                : '')
                        }
                      >
                        {t.warn && <TriangleAlert size={14} />}
                        {t.label}
                      </span>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                )
              })}
            </div>
          )}
          {!move.length && !receipts.length && (
            <div className="v-empty">
              조건에 맞는 기록이 없습니다.
              <button
                onClick={() => {
                  search('')
                  set('all')
                }}
              >
                초기화
              </button>
            </div>
          )}
          {filter !== 'sim' && !q && (
            <section className="v-case">
              <header>
                <h3>{resource.name} 알람 대응</h3>
                <span>{resource.id}</span>
              </header>
              <div className="v-caseTrack">
                {[
                  ['observed', '07:47', '알람 2건 관측', 'R041'],
                  ['requested', '07:52', '긴급 대응 요청', 'H-12'],
                  ['received', '07:55', '장애 접수', 'INC-07'],
                  ['reported', '08:18', '조치 보고', 'R008'],
                  ['verified', '08:27', '복구 확인', 'V-9'],
                ].map(([id, time, label, ref]) => (
                  <button key={id} onClick={() => nav.record(id)}>
                    <span>{time}</span>
                    <i />
                    <b>{label}</b>
                    <small>{ref}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          <p className="v-footnote">
            <FlaskConical size={15} />
            모의 수행은 이 탭에서만 유지되며 실행 예시와 구분됩니다.
          </p>
        </div>
      </div>
    </div>
  )
}
function CallIndex({ run, call }) {
  const nav = useK()
  const list = useRef(null)
  useLayoutEffect(() => {
    const node = list.current?.querySelector('[aria-current]')
    if (node && list.current.scrollWidth > list.current.clientWidth)
      list.current.scrollLeft = node.offsetLeft - list.current.clientWidth / 2 + node.offsetWidth / 2
  }, [call])
  return (
    <div className="v-chron">
      <h3>
        API 조회 순서 <span>{run.calls.length}건</span>
      </h3>
      <div className="v-callIndex" ref={list}>
        {run.calls.map((row) => (
          <button
            key={row.key}
            aria-current={call === row ? 'step' : undefined}
            onClick={() => nav.history(run.id, row.id, row.attempt)}
          >
            <span>{row.time}</span>
            <b>{row.job.name}</b>
            <small>{row.attempt}차</small>
          </button>
        ))}
      </div>
    </div>
  )
}
function ReceiptLine({ link: t }) {
  const nav = useK()
  return (
    <div className="v-receiptLine">
      <div className="v-transit">
        {t.origin ? (
          <button onClick={() => nav.history(t.run.id, t.origin.id, t.origin.attempt)}>
            <span>
              {jobTitle(t.source)} <ChevronRight size={14} />
            </span>
            <b>
              {t.origin.attempt}차 · {t.origin.time}
            </b>
            <code>{t.key}</code>
          </button>
        ) : (
          <div>
            <span>{bindings[t.kind]}</span>
            <b>{t.input.field.name}</b>
          </div>
        )}
        <div className="v-receiptValue">
          <strong>{String(t.value)}</strong>
          <i />
          <ArrowRight size={17} />
        </div>
        <div>
          <span>{jobTitle(t.target)}</span>
          <b>
            {t.receiver.attempt}차 · {t.receiver.time}
          </b>
          <code>{t.input.key}</code>
        </div>
      </div>
      {t.latest && (
        <div className="v-changed">
          <History size={16} />
          <p>
            <b>수신 당시 {t.value}</b> · 이후 {t.latest.attempt}차 조회에서 <b>{t.latest.outputs[t.key]}</b>
            로 바뀌었습니다. 이 기록에는 {t.origin.attempt}차 값이 남아 있습니다.
          </p>
          <button onClick={() => nav.history(t.run.id, t.latest.id, t.latest.attempt)}>
            {t.latest.attempt}차 보기
            <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  )
}

export function Receipt({ run, call, menu, back }) {
  const nav = useK(),
    plan = versionFor(run),
    p = plan.local.get(call.id)
  const values = origins(run, call)
  const old = run.id === 'R040'
  const transfer = values.filter((v) => v.origin)
  const other = old ? examples.R041 : examples.R040
  const jump = () => nav.history(other.id, 'action', 1)
  const use = call.consumers
  const inspect = () => nav.toGuide('shift', call.id)
  return (
    <div className="view v-receipt v-page">
      <TitleBar title="실행 기록" menu={menu} back={back}>
        <button className="btn outline" onClick={nav.ledger}>
          <List size={16} />
          기록 목록
        </button>
        {!old && (
          <button className="btn outline v-caseLink" onClick={() => nav.record('observed')}>
            <Waypoints size={16} />
            인계 경로
          </button>
        )}
      </TitleBar>
      <div className="v-scroll">
        <div className="v-boundary">
          <header className="v-recordTop">
            <div>
              <small>
                <FileClock size={16} />
                실행 예시 {run.id} <i /> {old ? '이전' : '현재'} 게시 {plan.proc.version}판
              </small>
              <h2>{plan.proc.name}</h2>
            </div>
            <div className="v-switch" role="group" aria-label="게시본별 입력 비교">
              {Object.values(examples)
                .reverse()
                .map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={r === run}
                    onClick={() => r !== run && nav.history(r.id, 'action', 1)}
                  >
                    {r.id} · {r.procedure.version}판
                  </button>
                ))}
            </div>
          </header>
          <div className="v-recordWork">
            <CallIndex {...{ run, call }} />
            <article className="v-callBody">
              <div className="v-kicker">
                <span>
                  {call.job.stageName} · {call.attempt}차
                </span>
                <i />
                {call.time} · {call.ms}ms
              </div>
              <h2>{jobTitle(p)}</h2>
              <p className="v-apiName">
                <Braces size={16} />
                {call.api.name} · API {call.api.version}판
                <button className="ct-source" onClick={() => nav.toGuide(plan.proc.id, call.id, true)}>
                  <BookOpenText size={14} />
                  {old ? '현재 GSOP에서 비교' : '이 작업 GSOP 읽기'}
                </button>
              </p>
              <section>
                <h3>
                  수신 당시 입력 <small>{values.length}개</small>
                </h3>
                {values.map((t) => (
                  <ReceiptLine key={t.input.key} link={t} />
                ))}
              </section>
              {call.id === 'action' && (
                <div className="v-compare">
                  <GitPullRequest size={17} />
                  <p>
                    <b>조치 기준 조회의 입력 변경</b>
                    <span>2판은 담당자가 코드를 입력했고 3판부터 발생 알람 조회의 결과를 사용합니다.</span>
                  </p>
                  <button onClick={jump}>
                    {other.id} 대조
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
              <section>
                <h3>
                  이 시도의 결과 <small>{Object.keys(call.outputs).length}개</small>
                </h3>
                <div className="v-results">
                  {Object.entries(call.outputs).map(([key, value]) => {
                    const consumers = use.filter((c) => c.source === key)
                    return (
                      <div className="v-result" key={key}>
                        <span>
                          {call.api.outputs[key].name}
                          <code>{key}</code>
                        </span>
                        <b>{String(value)}</b>
                        <div>
                          {consumers.length ? (
                            consumers.map((t) => {
                              const dest = run.byKey.get(t.target)
                              return (
                                <button
                                  key={t.name + t.target}
                                  onClick={() => nav.history(run.id, dest.id, dest.attempt)}
                                >
                                  {dest.job.name} · {dest.attempt}차 <ChevronRight size={14} />
                                </button>
                              )
                            })
                          ) : (
                            <span>수신 기록 없음</span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
              <details className="v-stamp">
                <summary>판본과 출처 확인</summary>
                <div>
                  <b>게시본</b>
                  <code>
                    {plan.proc.id}@{plan.proc.version} · {plan.hash}
                  </code>
                </div>
                <div>
                  <b>결과</b>
                  <code>
                    {run.id} / {call.key} · {stamp(call.outputs)}
                  </code>
                </div>
                {transfer.map((t) => (
                  <div key={t.input.key}>
                    <b>입력 {t.input.key}</b>
                    <code>
                      {run.id} / {t.origin.key} · {t.hash}
                    </code>
                  </div>
                ))}
                <p>
                  지문은 합성 자료 대조용입니다. 외부 시스템 처리와 사람의 최종 승인은 이 조회 기록만으로
                  확인할 수 없습니다.
                </p>
              </details>
              <footer>
                <button className="btn outline" onClick={inspect}>
                  <BookOpenText size={16} />
                  현재 절차 열기
                </button>
                {!old && (
                  <button
                    className="btn outline"
                    onClick={() => nav.go(['apis', 'shift', call.id, 'used'])}
                  >
                    <Network size={16} />
                    API 관계 보기
                  </button>
                )}
              </footer>
            </article>
          </div>
        </div>
      </div>
    </div>
  )
}
