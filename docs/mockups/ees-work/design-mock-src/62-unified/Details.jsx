import { Network, History, ScanSearch, FileClock, CheckCheck, SearchCheck } from 'lucide-react'
import { subjectEvidence, topicAt } from './semantics.js'
import { jobTitle, traceCalls } from './evidence.js'
import {
  ArrowRight,
  ChevronRight,
  BookOpenText,
  Braces,
  PanelRightClose,
  CornerDownRight,
  Waypoints,
  GitBranch,
  ClipboardList,
} from 'lucide-react'
import { knowledge as k } from './knowledge.js'
import { categories } from './model/plant.js'
import { SYSTEMS } from './model/model.js'
import { rules, related } from './model/business.js'
import { Icon, StarButton, pictures } from './model/common'
import { Purpose, Pick } from './model/Kits'
import { sections, areaRoute, inItem, topicRoute } from './context/context.js'
import { apiRoute } from './navigation.js'

const origin = (p) => p.system + ' · ' + sections[p.area].area.name
const gateText = (r) => k.procs[r.from].name + ' → ' + k.procs[r.to].name
const chooseGate = (id) => rules.find((r) => r.from === id) || rules.find((r) => r.to === id)
const spec = (p) =>
  p.stages.length +
  '단계 · 작업 ' +
  k.byProc[p.id].length +
  '개 · API ' +
  new Set(k.byProc[p.id].filter((t) => t.tid).map((t) => t.job.api)).size +
  '개'
const jobName = (p) => p.job.no + ' ' + p.job.name
export function describe(m) {
  const n = m.focus,
    p = n.proc
  const title = n.name
  if (n.kind === 'system')
    return {
      title: n.id,
      sub: SYSTEMS[n.id].full,
      note:
        '업무 영역 ' + n.sections.length + '개 · 절차 ' + n.sections.flatMap((s) => s.rows).length + '개',
    }
  if (n.kind === 'area') {
    const { area: a, rows } = n.section
    const rule = chooseGate(a.core)
    return {
      title,
      sub: a.system + ' · 절차 ' + rows.length + '개',
      note: rule ? gateText(rule) : n.section.items.map((i) => i.name).join(' · '),
    }
  }
  if (n.kind === 'scope')
    return {
      title,
      sub: m.section.area.name + ' · 절차 ' + n.item.rows.length + '개',
      note: n.item.groups.map((g) => g.name + ' ' + g.rows.length + '개').join(' · '),
    }
  if (n.kind === 'topic')
    return { title, sub: '관련 절차 ' + m.family.rows.length + '개', note: m.family.note }
  if (n.kind === 'purpose')
    return {
      title: n.group.name,
      sub: m.family.name + ' · 절차 ' + n.group.rows.length + '개',
      note: n.row.role + ' · ' + n.row.proc.name,
    }
  if (n.kind === 'api') {
    const used = m.transfers.filter((t) => t.from === n.place)
    return {
      title,
      sub: jobName(n.place),
      note: used.length ? used.map((t) => t.label + ' → ' + t.to.job.no).join(' · ') : n.api.description,
    }
  }
  if (p) {
    const r = chooseGate(p.id)
    return {
      title,
      sub: origin(p),
      note:
        m.kind === 'home' && r
          ? r.condition + ' · ' + gateText(r)
          : m.kind === 'subjects'
            ? m.family.name + ' · ' + n.role
            : spec(p),
    }
  }
  return { title, sub: '' }
}

export function primary({ m, nav, go }) {
  const n = m.focus
  const act = (label, run) => ({ label, run })
  if (n.kind === 'system')
    return m.id === n.id
      ? act('전체 업무', () => go(['atlas', 'all', n.id]))
      : act(n.id + '만 보기', () => nav.atlas(n.id))
  if (n.kind === 'area' && m.kind === 'all') return act('절차 보기', () => nav.atlas(n.id, m.anchor?.id))
  if (n.kind === 'area') return act('전체 절차', () => go(areaRoute(n.id, m.proc.id, 'grid')))
  if (n.kind === 'scope') return act('선택 절차 열기', () => nav.toGuide(m.proc.id))
  if (n.kind === 'topic' || n.kind === 'purpose')
    return act('역할별 절차', () => go(['subjects', m.family.id, m.proc.id, 'roles']))
  if (n.kind === 'api') return act('작업 열기', () => nav.toGuide(m.proc.id, n.place.job.id))
  return act('절차 열기', () => nav.toGuide(n.proc.id))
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
function Row({ title, hint, count, icon: Symbol, tone, onClick, active = false }) {
  return (
    <button
      className="wm-row"
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      data-tone={tone}
    >
      {Symbol && <Symbol size={16} strokeWidth={1.7} />}
      <span>
        <b>{title}</b>
        {hint && <small>{hint}</small>}
      </span>
      {count != null && <em>{count}</em>}
      <ChevronRight size={14} />
    </button>
  )
}
function Gating({ rules: items, go }) {
  if (!items.length) return null
  return (
    <Group title="업무 인계" number={items.length}>
      {items.map((r) => (
        <button className="wm-gate" key={r.id} onClick={() => go(['home', r.from])}>
          <span>{r.condition}</span>
          <span>
            {k.procs[r.from].name}
            <ArrowRight size={14} />
            {k.procs[r.to].name}
          </span>
        </button>
      ))}
    </Group>
  )
}
function Scopes({ section, go }) {
  return (
    <Group title={section.area.id === 'ems1' ? '점검 범위' : '업무 범위'} number={section.items.length}>
      {section.items.map((item) => (
        <Row
          key={item.id}
          title={item.name}
          count={item.rows.length}
          icon={item.number ? null : ClipboardList}
          onClick={() => go(['atlas', section.area.id, inItem(item, section.entry).id, 'branch'])}
        />
      ))}
    </Group>
  )
}
function OverviewInfo({ m, go, nav, filterByGoal }) {
  const { sections: items, section } = m.focus
  if (items)
    return (
      <>
        <p className="wm-copy">{SYSTEMS[m.focus.id].description}</p>
        <Group title="업무 영역" number={items.length}>
          {items.map((s) => (
            <Row
              key={s.area.id}
              icon={pictures[s.area.id]}
              title={s.area.name}
              count={s.rows.length}
              onClick={() => go(['atlas', s.area.id])}
            />
          ))}
        </Group>
      </>
    )
  const id = section.area.id
  const gates = rules.filter((t) => k.procs[t.from].area === id || k.procs[t.to].area === id)
  return (
    <>
      <div className="wm-purposes">
        {Object.entries(categories).map(([key, cat]) => {
          const group = section.rows.filter((p) => p.category === key)
          return (
            <button
              data-tone={key}
              key={key}
              onClick={() => filterByGoal(key, section.rows, section.area.name)}
            >
              <i />
              {cat.name} <b>{group.length}</b>
            </button>
          )
        })}
      </div>
      {m.anchor ? (
        <Group title="보고 있던 절차">
          <Row
            title={m.anchor.name}
            icon={ClipboardList}
            hint={m.anchored ? jobTitle(m.anchored) : spec(m.anchor)}
            onClick={() => nav.toGuide(m.anchor.id, m.anchored?.job.id)}
          />
        </Group>
      ) : (
        section.area.core && (
          <Group title="대표 절차">
            <Row
              icon={ClipboardList}
              title={k.procs[section.area.core].name}
              hint={spec(k.procs[section.area.core])}
              onClick={() => go(areaRoute(section.area.id, section.area.core))}
            />
          </Group>
        )
      )}
      <Gating rules={gates} go={go} />
      <Scopes section={section} go={go} />
    </>
  )
}
function ProcRows({ rows, select, current }) {
  return rows.map((proc) => (
    <button
      type="button"
      className="wm-procRow"
      key={proc.id}
      onClick={() => select(proc)}
      aria-current={current === proc.id ? 'true' : undefined}
    >
      <Purpose id={proc.category} compact />
      <span>{proc.name}</span>
      <ChevronRight size={14} />
    </button>
  ))
}
function AreaInfo({ m, go, nav }) {
  const n = m.focus
  if (n.kind === 'area') return <Scopes section={m.section} go={go} />
  if (n.kind === 'scope')
    return (
      <>
        <Group title={m.item.name + ' 절차'} number={m.item.rows.length}>
          <ProcRows
            rows={m.item.rows}
            select={(p) => go(areaRoute(p.area, p.id), true)}
            current={m.proc.id}
          />
        </Group>
        <div className="wm-choice">
          <span>선택한 절차</span>
          <strong>{m.proc.name}</strong>
          <p>{spec(m.proc)}</p>
        </div>
        <ProcedureActions {...{ proc: m.proc, go, nav }} />
      </>
    )
  return (
    <>
      <Group title="단계와 작업" number={n.proc.stages.length}>
        {n.proc.stages.map((stage, i) => (
          <details className="v-stage" key={stage.id} open={i === 0 && n.proc.stages.length < 8}>
            <summary>
              <ChevronRight size={14} />
              <b>
                {i + 1}. {stage.name}
              </b>
              <span>작업 {stage.jobs.length}개</span>
            </summary>
            {stage.jobs.map((job, j) => (
              <Row
                key={job.id}
                icon={job.api ? Braces : ClipboardList}
                title={i + 1 + '.' + (j + 1) + ' ' + job.name}
                onClick={() => nav.toGuide(n.proc.id, job.id)}
              />
            ))}
          </details>
        ))}
      </Group>
      <Group title="같은 범위의 절차">
        <ProcRows
          rows={m.item.rows}
          select={(p) => go(areaRoute(p.area, p.id), true)}
          current={m.proc.id}
        />
      </Group>
    </>
  )
}
function ProcedureActions({ proc, nav, go }) {
  return (
    <div className="wm-relatedBtns">
      <Row title="GSOP 읽기" icon={BookOpenText} onClick={() => nav.toGuide(proc.id, undefined, true)} />
      <Row title="API 관계" icon={Braces} onClick={() => go(apiRoute(proc.id))} />
      {related(proc.id).length > 0 && (
        <Row title="업무 연결" icon={Waypoints} onClick={() => go(['home', proc.id])} />
      )}
    </div>
  )
}
function HandoffInfo({ m, nav, go }) {
  const { proc: p, adjacent } = m
  if (!adjacent.length)
    return (
      <>
        <p className="wm-copy">
          이 절차에는 등록된 인계 조건이 없습니다. 선은 같은 범위에 속한 절차를 나타냅니다.
        </p>
        {m.others?.length > 0 && (
          <Group title={m.scope + '의 다른 절차'} number={m.others.length}>
            {m.others.map((other) => {
              const calls = new Set(k.byProc[p.id].map((x) => x.job.api).filter(Boolean))
              const common = new Set(
                k.byProc[other.id].map((x) => x.job.api).filter((id) => calls.has(id)),
              )
              return (
                <Row
                  key={other.id}
                  title={other.name}
                  tone={other.category}
                  hint={categories[other.category].name + ' · 같은 API ' + common.size + '개'}
                  onClick={() => go(['home', other.id])}
                />
              )
            })}
          </Group>
        )}
        <Row title="이 절차의 단계와 작업" icon={Network} onClick={() => nav.outline(p.id)} />
        <Group title="인계가 있는 절차">
          <Row title="교대 전 설비 점검" onClick={() => go(['home', 'shift'])} />
          <Row title="일일 생산 마감" onClick={() => go(['home', 'production'])} />
        </Group>
      </>
    )
  return [true, false].map((out) => {
    const rows = adjacent.filter((r) => (out ? r.from === p.id : r.to === p.id))
    if (!rows.length) return null
    return (
      <Group key={String(out)} title={out ? '다음 절차로 인계' : '이 절차로 인계'} number={rows.length}>
        {rows.map((t) => {
          const other = k.procs[out ? t.to : t.from]
          const trigger = k.byProc[t.from].find((pos) => pos.job.id === t.job)
          return (
            <div className="wm-handoff" key={t.id}>
              <button onClick={() => go(['home', other.id])}>
                {other.name}
                <ChevronRight size={14} />
              </button>
              <strong>{t.condition}</strong>
              <p>{t.meaning}</p>
              {trigger && (
                <button className="wm-link" onClick={() => nav.toGuide(t.from, t.job)}>
                  <CornerDownRight size={13} />
                  {jobName(trigger)}
                </button>
              )}
            </div>
          )
        })}
      </Group>
    )
  })
}
const isCandidate = (p, id) => subjectEvidence(p).some((r) => r.id === id && r.status === 'candidate')
function SubjectProof({ m, nav }) {
  const p = m.proc,
    role = subjectEvidence(p).find((t) => t.id === m.family.id)
  const positions = k.byProc[p.id].filter((x) => topicAt(x)?.id === m.family.id)
  const sample = positions.find((x) => x.job.id === 'alert') || positions[0]
  const candidate = role?.status === 'candidate'
  return (
    <div className="v-scopeProof">
      <div>
        <span className={candidate ? 'v-warn' : 'v-ok'}>
          {candidate ? <SearchCheck size={15} /> : <CheckCheck size={15} />}
          {candidate ? '검토 후보' : '지정된 역할'}
        </span>
        <small>{role?.role}</small>
      </div>
      <strong>{p.name}</strong>
      <p>
        {role?.basis}
        {candidate ? '한 역할입니다. 자동 인계나 값 전달에는 쓰이지 않습니다.' : '입니다.'}
      </p>
      {sample && (
        <button className="wm-link" onClick={() => nav.toGuide(p.id, sample.job.id)}>
          {jobTitle(sample)}
          <ChevronRight size={14} />
        </button>
      )}
      {m.family.id === 'equipment' && p.id === 'shift' && (
        <button className="wm-link" onClick={() => nav.record('observed')}>
          <History size={14} />
          개별 설비 · EQP-1042
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}
function SubjectInfo({ m, go, nav }) {
  const n = m.focus
  if (n.kind === 'topic')
    return (
      <>
        <p className="wm-copy">{m.family.note}</p>
        <SubjectProof {...{ m, nav }} />
        <Group title="업무 목적별 역할">
          {m.family.groups.map((g) => {
            const row = g.rows.find((r) => r.proc === m.proc) || g.rows[0]
            return (
              <Row
                key={g.id}
                title={g.name + ' · ' + g.rows.length + '개'}
                hint={row.role + ' · ' + row.proc.name}
                tone={g.id}
                onClick={() => go(['subjects', m.family.id, row.proc.id, 'purpose'], true)}
              />
            )
          })}
        </Group>
      </>
    )
  return (
    <>
      <p className="wm-copy">
        {m.family.name}의 역할 · {n.row?.role || n.role}
      </p>
      <SubjectProof {...{ m, nav }} />
      <Group title={n.group.name + ' 절차'} number={n.group.rows.length}>
        {n.group.rows.map((row) => (
          <Row
            key={row.proc.id}
            title={row.proc.name}
            hint={row.role + ' · ' + (isCandidate(row.proc, m.family.id) ? '검토 후보' : '지정됨')}
            active={row.proc.id === m.proc.id}
            onClick={() => go(topicRoute(m.family.id, row.proc.id), true)}
          />
        ))}
      </Group>
    </>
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
              {jobName(pos)}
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
                  ? jobName(node.place)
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
            items={n.positions.map((p) => ({ id: p.job.id, name: jobName(p) }))}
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
export function Details({ m, nav, go, pins, togglePin, action, summary, close, filterByGoal }) {
  const n = m.focus
  const Mark =
    n.kind === 'system'
      ? pictures[n.id]
      : n.kind === 'area'
        ? pictures[n.id]
        : n.kind === 'api'
          ? Braces
          : null
  const deck = n.proc || n.api
  const Info = {
    all: OverviewInfo,
    area: AreaInfo,
    home: HandoffInfo,
    subjects: SubjectInfo,
    apis: ApiInfo,
  }[m.kind]
  return (
    <div className="wm-content">
      <header className="wm-detailTop">
        <span data-tone={n.tone}>
          {Mark && <Mark size={17} />}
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
          {n.kind === 'system' && <p>{summary.note}</p>}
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
        {n.proc && m.kind !== 'apis' && (
          <button className="wm-link wm-apiLink" onClick={() => go(apiRoute(n.proc.id))}>
            <Braces size={15} />
            API 관계 보기
            <ChevronRight size={14} />
          </button>
        )}
        <Info {...{ m, go, nav, filterByGoal }} />
      </div>
    </div>
  )
}
