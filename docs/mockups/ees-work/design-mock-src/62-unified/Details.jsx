import {
  Network,
  History,
  ScanSearch,
  FileClock,
  ArrowRight,
  ChevronRight,
  Braces,
  PanelRightClose,
  GitBranch,
} from 'lucide-react'
import { jobTitle, traceCalls } from './evidence.js'
import { knowledge as k } from './knowledge.js'
import { Icon, StarButton } from './model/common'
import { Purpose, Pick } from './model/Kits'
import { sections } from './context/context.js'
import { apiRoute } from './navigation.js'

const origin = (p) => p.system + ' · ' + sections[p.area].area.name
const spec = (p) =>
  p.stages.length +
  '단계 · 작업 ' +
  k.byProc[p.id].length +
  '개 · API ' +
  new Set(k.byProc[p.id].filter((t) => t.tid).map((t) => t.job.api)).size +
  '개'
export function describe(m) {
  const n = m.focus
  const title = n.name
  if (n.proc) return { title, sub: origin(n.proc), note: spec(n.proc) }
  const used = m.transfers.filter((t) => t.from === n.place)
  return {
    title,
    sub: jobTitle(n.place),
    note: used.length ? used.map((t) => t.label + ' → ' + t.to.job.no).join(' · ') : n.api.description,
  }
}

export function primary({ m, nav }) {
  const place = m.focus.place
  return {
    label: place ? '작업 열기' : '절차 열기',
    run: () => nav.toGuide(m.proc.id, place?.job.id),
  }
}
function Group({ title, number, children }) {
  return (
    <section className="wm-group">
      <h3>
        {title}
        {number != null && <span>{number}</span>}
      </h3>
      {children}
    </section>
  )
}
function Row({ title, hint, icon: Symbol, tone, onClick }) {
  return (
    <button className="wm-row" type="button" onClick={onClick} data-tone={tone}>
      {Symbol && <Symbol size={16} strokeWidth={1.7} />}
      <span>
        <b>{title}</b>
        {hint && <small>{hint}</small>}
      </span>
      <ChevronRight size={14} />
    </button>
  )
}
function TransferRows({ links, out, go, nav }) {
  if (!links.length) return null
  return (
    <Group
      title={
        links[0]?.proof
          ? out
            ? '이 결과를 쓴 입력'
            : '수신한 입력 기록'
          : out
            ? '결과를 받는 작업'
            : '입력을 제공한 작업'
      }
      number={links[0]?.proof ? links.length + '건' : links.length}
    >
      {links.map((t) => {
        const pos = out ? t.to : t.from
        return (
          <button
            type="button"
            className="wm-bind"
            key={t.from.key + '/' + t.to.key + '/' + t.input + (t.proof?.receiver.key || '')}
            onClick={() =>
              t.proof
                ? nav.history(t.proof.run.id, t.to.job.id, t.proof.receiver.attempt)
                : go(apiRoute(pos.proc.id, pos.job.id))
            }
          >
            <strong>
              {jobTitle(pos)}
              <ChevronRight size={14} />
            </strong>
            <span>
              {t.label}
              <ArrowRight size={13} />
              {t.target}
            </span>
            {t.proof && (
              <strong className="v-used">
                {t.proof.value} · 수신 {t.proof.receiver.attempt}차
              </strong>
            )}
            <code>
              {t.from.job.no} · {t.key} → {t.to.job.no} · {t.input}
            </code>
          </button>
        )
      })}
    </Group>
  )
}
function ApiInfo({ m, go, nav }) {
  const n = m.focus
  if (n.kind === 'proc') {
    return (
      <>
        <Group title="호출 API" number={m.allNodes.length}>
          {m.allNodes.map((node) => (
            <Row
              key={node.id}
              icon={Braces}
              tone="ops"
              title={node.name}
              hint={
                node.positions.length === 1
                  ? jobTitle(node.place)
                  : '작업 ' + node.positions.length + '곳에서 호출'
              }
              onClick={() => go(m.choose(node), true)}
            />
          ))}
        </Group>
        <Group title="값 전달">
          <Row
            title="작업 간 데이터 흐름"
            hint={'입력 연결 ' + m.transfers.length + '개'}
            icon={GitBranch}
            onClick={() => nav.flow(m.proc.id, m.sample?.job.id)}
          />
        </Group>
      </>
    )
  }
  const from = m.transfers.filter((t) => t.to === n.place),
    to = m.transfers.filter((t) => t.from === n.place)
  return (
    <>
      {n.positions.length > 1 && (
        <div className="wm-pickJob">
          <span>이 절차의 API 호출 위치 {n.positions.length}곳</span>
          <Pick
            items={n.positions.map((p) => ({ id: p.job.id, name: jobTitle(p) }))}
            label="API 호출 위치"
            chosen={n.place.job.id}
            onChange={(jid) => go(apiRoute(m.proc.id, jid), true)}
          />
        </div>
      )}
      <div className="v-toolJump">
        <button onClick={() => nav.tool(n.api.id, 'impact', m.proc.id, n.place.job.id)}>
          <Network size={15} />
          필드별 영향 분석
        </button>
        <button onClick={() => nav.explain(n.place)}>
          <ScanSearch size={15} />
          연결 근거
        </button>
      </div>
      {m.proc.id === 'shift' && (
        <div className="v-mapProof">
          {m.used ? (
            <>
              <b>R041 · 게시 {m.proc.version}판</b>
              <p>{traceCalls(n.place).length + '회 조회 · 수신 시도에 기록된 입력을 표시합니다.'}</p>
              {traceCalls(n.place).map(({ run, call }) => (
                <button key={call.key} onClick={() => nav.history(run.id, call.id, call.attempt)}>
                  <FileClock size={15} />
                  {call.attempt}차 · {call.time}
                  <ChevronRight size={14} />
                </button>
              ))}
            </>
          ) : (
            <button onClick={() => go(['apis', 'shift', n.place.job.id, 'used'])}>
              <History size={15} />
              실제로 쓴 입력 보기
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      )}
      {m.used && <TransferRows nav={nav} links={to} out={true} go={go} />}
      <TransferRows nav={nav} links={from} out={false} go={go} />
      {!m.used && <TransferRows nav={nav} links={to} out={true} go={go} />}
      {!from.length && !to.length && (
        <p className="wm-copy">이 작업과 다른 API 사이에 연결된 결과 필드가 없습니다.</p>
      )}
      <Group title="도구">
        <Row
          title="입출력 명세"
          hint={n.api.method + ' ' + n.api.path}
          onClick={() => nav.tool(n.api.id, 'fields', m.proc.id, n.place.job.id)}
        />
        <Row title="이 절차의 API 전체 보기" onClick={() => go(apiRoute(m.proc.id), true)} />
      </Group>
    </>
  )
}
export function Details({ m, nav, go, pins, togglePin, action, summary, close }) {
  const n = m.focus
  const deck = n.proc || n.api
  return (
    <div className="wm-content">
      <header className="wm-detailTop">
        <span data-tone={n.tone}>
          {n.api && <Braces size={17} />}
          {n.proc ? <Purpose id={n.proc.category} compact /> : null}
          {summary.sub}
        </span>
        {deck && <StarButton node={deck} pins={pins} togglePin={togglePin} />}
        {close && (
          <Icon label="상세 접기" onClick={close}>
            <PanelRightClose size={16} />
          </Icon>
        )}
      </header>
      <div className="wm-scroll">
        <div className="wm-intro" aria-live="polite">
          <h2>{summary.title}</h2>
          {n.proc && <p>{spec(n.proc)}</p>}
          {n.api && (
            <p>
              {m.proc.name} · {n.place.job.stageName}
            </p>
          )}
        </div>
        <div className="wm-actionRow">
          <button type="button" className="btn primary wm-primary" onClick={action.run}>
            {action.label}
          </button>
          {n.api && (
            <button
              className="btn outline"
              onClick={() => nav.tool(n.api.id, 'uses', m.proc.id, n.place.job.id)}
            >
              사용처 {n.api.uses.length}곳
            </button>
          )}
          {n.proc && (
            <button className="btn outline" onClick={() => nav.toGuide(n.proc.id, undefined, true)}>
              GSOP 읽기
            </button>
          )}
        </div>
        <ApiInfo {...{ m, go, nav }} />
      </div>
    </div>
  )
}
