import {ImpactTab,LocationRule,DraftActions} from '../Insight.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Archive,
  ArrowDown,
  Braces,
  FlaskConical,
  ListFilter,
  Network,
  Play,
  RotateCcw,
  Star,
  PanelLeft,
  Maximize,
  Minimize,
} from 'lucide-react'
import { knowledge as k } from '../knowledge.js'
import { AREAS, SYSTEMS } from '../model/model'
import { topics } from '../model/business'
import { useK, Pick, Purpose } from '../model/Kits'
import { Icon, Modal, StarButton, SearchBox } from '../model/common'
import { RegisterButton } from '../model/Registration'
import { trace } from '../guide/guide.js'
import { Wires, Finder, Empty, useExploreKeys, usePeek } from '../context/Elements'
import { purposes, sampleUses, useRows } from '../context/context.js'
import { toolAt, toolTabs, services, findApis, allTools, exampleInputs, previewRequest } from './api59.js'

const systems = Object.keys(SYSTEMS).map((id) => ({ id, name: SYSTEMS[id].name }))
const sorts = [
  { id: 'default', name: '기본 순' },
  { id: 'name', name: '이름 순' },
  { id: 'count', name: '사용처 많은 순' },
]

function ApiLibrary({ entry, params, filter, pins, choose, input, mobile }) {
  const [limit, more] = useState(45)
  const [expand, show] = useState(false)
  const list = useRef(null)
  const { query, system, service, purpose, subject, pinned, sort } = params
  const restricted = !!(system || service || purpose || subject)
  const rows = useMemo(() => findApis(params, pins), [params, pins])
  const end = Math.max(limit, rows.findIndex((r) => r.entry === entry) + 1)
  const change = (patch) => filter({ ...params, ...patch })
  useEffect(() => {
    more(45)
    list.current?.scrollTo(0, 0)
  }, [params])
  useEffect(() => {
    list.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
  }, [entry])
  return (
    <div className="xTaskIndex uApiLibrary" aria-label="API 목록">
      <div className="xTaskLookup">
        <SearchBox
          placeholder="API, 경로, 작업명 검색"
          inputRef={input}
          data-first={mobile || undefined}
          shortcut="/"
          value={query}
          set={(query) => change({ query })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && rows[0]) choose(rows[0])
          }}
        />
        <div className="xFilterRow">
          <Pick
            label="서비스"
            chosen={service}
            items={services}
            onChange={(service) => change({ service })}
            empty="모든 서비스"
          />
          <Icon
            label="즐겨찾기만 보기"
            active={pinned}
            aria-pressed={pinned}
            onClick={() => change({ pinned: !pinned })}
          >
            <Star size={16} fill={pinned ? 'currentColor' : 'none'} />
          </Icon>
          <Icon
            label="API 목록 필터"
            active={expand || !!(system || purpose || subject)}
            aria-expanded={expand}
            onClick={() => show(!expand)}
          >
            <ListFilter size={17} />
          </Icon>
        </div>
        {expand && (
          <div className="uApiFilters">
            <Pick
              label="시스템"
              chosen={system}
              items={systems}
              onChange={(system) => change({ system })}
              empty="모든 시스템"
            />
            <Pick
              label="업무 목적"
              chosen={purpose}
              items={purposes}
              onChange={(purpose) => change({ purpose })}
              empty="모든 목적"
            />
            <Pick
              label="업무 대상"
              chosen={subject}
              items={Object.values(topics)}
              onChange={(subject) => change({ subject })}
              empty="모든 대상"
            />
            <Pick label="API 정렬" chosen={sort} items={sorts} onChange={(sort) => change({ sort })} />
          </div>
        )}
      </div>
      <div className="xIndexLabel">
        <span aria-live="polite">API {rows.length}개</span>
        {query || restricted || pinned || sort !== 'default' ? (
          <button onClick={() => filter(allTools)}>초기화</button>
        ) : (
          <span>전체 사용처</span>
        )}
      </div>
      <div className="xTaskRows" ref={list}>
        {rows.slice(0, end).map((r) => (
          <button
            key={r.entry.id}
            data-api={r.entry.id}
            className="xTaskRow uApiRow"
            aria-current={r.entry === entry}
            onClick={() => choose(r)}
          >
            <span className="uVerb">{r.entry.method}</span>
            <span>
              <strong>{r.entry.name}</strong>
              <small>{r.apiMatch ? r.entry.service : r.matches[0].job.name}</small>
            </span>
            <span>{r.entry.uses.length}곳</span>
          </button>
        ))}
        {!rows.length && <Empty clear={() => filter(allTools)} />}
        {rows.length > end && (
          <button className="btn xLoad" onClick={() => more(end + 50)}>
            API 더 보기 <ChevronDown size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

function Summary({ entry, pick, openTab }) {
  const counts = purposes
    .map((g) => ({ ...g, uses: entry.uses.filter((p) => p.proc.category === g.id) }))
    .filter((g) => g.uses.length)
  return (
    <section className="uOverview">
      <h3>API 정보</h3>
      <dl className="uAttributes">
        <div>
          <dt>서비스</dt>
          <dd>{entry.service}</dd>
        </div>
        <div>
          <dt>버전</dt>
          <dd>v{entry.version}</dd>
        </div>
        <div>
          <dt>요청 방식</dt>
          <dd>{entry.method}</dd>
        </div>
        <div>
          <dt>요청 경로</dt>
          <dd>
            <code>{entry.path}</code>
          </dd>
        </div>
        <div>
          <dt>입출력 명세</dt>
          <dd>
            <button onClick={() => openTab('fields')}>
              입력 {Object.keys(entry.inputs).length}개 · 결과 {Object.keys(entry.outputs).length}개
              <ChevronRight size={14} />
            </button>
          </dd>
        </div>
      </dl>
      <h3>
        업무 목적별 사용처{' '}
        <small>
          절차 {entry.pids.length}개 · 작업 {entry.uses.length}곳
        </small>
      </h3>
      <div className="uOverviewUses">
        {counts.map((g) => (
          <button key={g.id} className={'kp-' + g.id} onClick={() => pick(g.uses[0])}>
            <Purpose id={g.id} compact />
            <span>
              <strong>{g.uses[0].proc.name}</strong>
              <small>
                {g.uses[0].job.no} {g.uses[0].job.name}
              </small>
            </span>
            <span>{g.uses.length}곳</span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  )
}

function Fields({ title, fields }) {
  const entries = Object.entries(fields)
  return (
    <section className="uSchema">
      <h3>
        {title} <small>{entries.length}개</small>
      </h3>
      <table>
        <thead>
          <tr>
            <th>항목</th>
            <th>필드명</th>
            <th>자료형</th>
            <th>예시</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([key, f]) => (
            <tr key={key}>
              <th scope="row">{f.name}</th>
              <td>
                <code>{key}</code>
              </td>
              <td>
                <code>{f.type}</code>
              </td>
              <td>{f.example}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Sandbox({ entry }) {
  const [values, edit] = useState(() => exampleInputs(entry))
  const [outcome, set] = useState(null)
  const fields = Object.entries(entry.inputs)
  const form = useRef(null)
  const preview = (e) => {
    e.preventDefault()
    const r = previewRequest(entry, values)
    set(r)
    const invalid = Object.keys(r.errors)[0]
    if (invalid) form.current?.elements.namedItem(invalid)?.focus()
  }
  return (
    <section className="uTester">
      <p>
        <FlaskConical size={17} />
        입력 형식을 확인하고 고정된 예시 응답을 표시합니다. 실제 요청은 전송되지 않습니다.
      </p>
      <form onSubmit={preview} ref={form}>
        <h3>요청 값</h3>
        <div className="uArguments">
          {fields.map(([name, f]) => (
            <label key={name}>
              <span>
                {f.name} <code>{name}</code>
              </span>
              <input
                name={name}
                value={values[name]}
                inputMode={f.type === 'number' ? 'decimal' : 'text'}
                autoComplete="off"
                spellCheck="false"
                aria-invalid={!!outcome?.errors[name]}
                aria-describedby={outcome?.errors[name] ? 'field-' + name : undefined}
                onChange={(e) => {
                  edit({ ...values, [name]: e.target.value })
                  set(null)
                }}
              />
              {outcome?.errors[name] && (
                <small id={'field-' + name} role="alert">
                  {outcome.errors[name]}
                </small>
              )}
            </label>
          ))}
        </div>
        <div className="uTestActions">
          <button type="submit" className="btn primary">
            <Play size={15} />
            모의 테스트
          </button>
          <button
            type="button"
            className="btn outline"
            onClick={() => {
              edit(exampleInputs(entry))
              set(null)
            }}
          >
            <RotateCcw size={14} />
            예시 복원
          </button>
        </div>
      </form>
      {outcome?.response && (
        <div className="uResult" role="status">
          <h3>
            <CheckCircle2 size={16} />
            입력 형식 확인 완료
          </h3>
          <h4>요청 예시</h4>
          <pre>{JSON.stringify(outcome.request, null, 2)}</pre>
          <h4>응답 예시</h4>
          <pre>{JSON.stringify(outcome.response, null, 2)}</pre>
        </div>
      )}
    </section>
  )
}

// The #58 position diagram is independent of whether the page groups by task or by API.
function Choices({ entry, place, pick, find }) {
  const examples = sampleUses(entry, place)
  const rows = useRows(entry)
  const i = rows.indexOf(place)
  return (
    <div className="xChoices">
      <div className="xUseHead">
        <h3>
          <span>사용 위치</span>
          <small>{entry.pids.length + '개 절차 · ' + entry.uses.length + '곳'}</small>
        </h3>
        {rows.length > examples.length && (
          <div className="xUsePager">
            <Icon label="이전 사용처" onClick={() => pick(rows[i - 1])} disabled={i === 0}>
              <ChevronLeft size={15} />
            </Icon>
            <span>
              {i + 1} / {rows.length}
            </span>
            <Icon label="다음 사용처" onClick={() => pick(rows[i + 1])} disabled={i === rows.length - 1}>
              <ChevronRight size={15} />
            </Icon>
          </div>
        )}
        {rows.length > 1 && (
          <button aria-label="사용처 찾기" className="xBrowse" onClick={find}>
            <Search size={15} />
            사용처 찾기
          </button>
        )}
      </div>
      <div className={'xExamples xE' + examples.length}>
        {examples.map((x) => {
          const { proc, job } = x
          const level = entry.id === 'alarm' ? trace(x).sources.find((s) => s.consumer === 'level') : null
          return (
            <button
              className={'xExampleUse kp-' + proc.category}
              onClick={() => pick(x)}
              aria-pressed={x === place}
              key={x.key}
            >
              <span>
                <Purpose id={proc.category} compact />
                <small>{proc.system}</small>
              </span>
              <strong>{proc.name}</strong>
              <span className="xAlias">
                {job.no} {job.name}
              </span>
              {level && (
                <span className="xLevelNote">
                  등급 <b>{level.job ? level.job.name : level.producer}</b>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Point({ info, index, source = false, proc }) {
  const nav = useK()
  const port = (source ? 'i' : 'o') + index
  const { job, text, name, field, producer } = info
  const title = job ? job.no + ' ' + job.name : name
  const content = (
    <>
      <span className="xPointTitle">{title}</span>
      <span className="xPointValue">
        {job ? (
          <>
            {text}
            {text !== field && (
              <>
                <ArrowRight size={12} />
                {field}
              </>
            )}
          </>
        ) : (
          <>
            {field} <code>{producer}</code>
          </>
        )}
      </span>
      {job && <ArrowUpRight className="xPointMore" size={13} />}
    </>
  )
  return job ? (
    <button
      data-port={port}
      className="xPoint"
      title={title + ' 작업 열기'}
      onClick={() => nav.toGuide(proc.id, job.id)}
    >
      {content}
    </button>
  ) : (
    <div data-port={port} className="xPoint passive">
      {content}
    </div>
  )
}

function UseFlow({ place }) {
  const nav = useK()
  const { job, proc } = place
  const { sources, targets, retained } = trace(place)
  const edges = [
    ...sources.map((_, i) => ['i' + i, 'current', 'source']),
    ...targets.map((_, i) => ['current', 'o' + i, 'dest']),
  ]
  return (
    <section className="xUseFlow">
      <div className="xUseTitle">
        <button title="업무 지도에서 보기" onClick={() => nav.atlas(proc.area, proc.id)}>
          {proc.system}
          <ChevronRight size={13} />
          {AREAS[proc.area].name}
        </button>
        <ChevronRight size={13} />
        <strong>{proc.name}</strong>
        <button
          aria-label="GSOP 읽기"
          className="xUseRead"
          onClick={() => nav.toGuide(proc.id, job.id, true)}
        >
          <BookOpenText size={15} />
          GSOP 읽기
        </button>
      </div>
      <div className="xUseCanvas">
        <div className="xIOHead">
          <span>입력 출처</span>
          <ArrowRight size={15} />
          <span>이 절차에서의 작업</span>
          <ArrowRight size={15} />
          <span>결과 사용처</span>
        </div>
        <div className="xIO" role="group" aria-label={proc.name + ' 작업 간 데이터 연결'}>
          <Wires edges={edges} />
          <div className="xPoints xSources">
            <span className="xDataLabel">입력 출처</span>
            {sources.map((f, i) => (
              <Point source key={i} info={f} index={i} proc={proc} />
            ))}
          </div>
          <div className="xFocus">
            <ArrowDown size={17} className="xDataLabel" />
            <button data-port="current" className="xFocusJob" onClick={() => nav.toGuide(proc.id, job.id)}>
              <span>
                {job.stageNo}단계 · {job.stageName}
              </span>
              <strong>
                {job.no} {job.name}
              </strong>
              <span>
                작업 열기
                <ChevronRight size={14} />
              </span>
            </button>
            {targets.length > 0 && <ArrowDown size={17} className="xDataLabel" />}
          </div>
          <div className="xPoints xTargets">
            <span className="xDataLabel">결과 사용처</span>
            {targets.map((f, i) => (
              <Point key={i} info={f} index={i} proc={proc} />
            ))}
            {!targets.length && (
              <div className="xNoTarget">
                <Archive size={18} />
                <span>이 작업에 결과 보관</span>
                <small>후속 작업의 입력 연결 없음</small>
              </div>
            )}
          </div>
        </div>
        {retained.length > 0 && (
          <details className="xRetained">
            <summary>
              <Archive size={15} />
              <span>다른 작업에 전달하지 않고 보관하는 결과 {retained.length}개</span>
              <ChevronDown size={15} />
            </summary>
            <div>
              {retained.map((f) => (
                <span key={f.key}>
                  {f.name} <code>{f.key}</code>
                </span>
              ))}
            </div>
          </details>
        )}
      </div>
    </section>
  )
}

function ApiTabs({ entry, tab, openTab }) {
  const onKey = (e) => {
    const i = toolTabs.findIndex((t) => t.id === tab)
    const last = toolTabs.length - 1
    const next = {
      Home: 0,
      End: last,
      ArrowRight: i === last ? 0 : i + 1,
      ArrowLeft: i === 0 ? last : i - 1,
    }[e.key]
    if (next == null) return
    e.preventDefault()
    e.currentTarget.children[next].focus()
    openTab(toolTabs[next].id)
  }
  return (
    <div className="uToolTabs" role="tablist" aria-label="API 상세" onKeyDown={onKey}>
      {toolTabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={'api-' + t.id}
          data-tab={t.id}
          aria-label={t.name}
          aria-selected={tab === t.id}
          aria-controls="uApiDetail"
          tabIndex={tab === t.id ? 0 : -1}
          onClick={() => openTab(t.id)}
        >
          {t.name}
          {t.id === 'uses' && <small>{entry.uses.length}</small>}
        </button>
      ))}
    </div>
  )
}

function UsePanel({ entry, place, pick }) {
  const [finding, find] = useState(false)
  const task = k.tasks[place.tid]
  return (
    <>
      <Choices entry={entry} place={place} pick={pick} find={() => find(true)} />
      <UseFlow key={place.key} place={place} /><LocationRule place={place}/>
      <div className="xRules">
        <div className="xRuleLine">
          <CheckCircle2 size={16} />
          <span>완료 기준</span>
          <span>
            {!task.base && <strong className="uSpecial">{task.name} </strong>}
            {place.criterion}
          </span>
        </div>
      </div>
      {finding && (
        <Finder
          title={entry.name + ' 사용처 ' + entry.uses.length + '곳'}
          placeholder="절차, 단계, 작업명 또는 번호 검색"
          rows={entry}
          match={useRows}
          close={() => find(false)}
          selected={(x) => place.key === x.key}
          select={(x) => {
            find(false)
            pick(x)
          }}
          render={(x) => x.proc.system + ' / ' + x.job.stageName + ' · ' + x.job.no + ' ' + x.job.name}
        />
      )}
    </>
  )
}

export default function ToolSpace({
  api,
  tab,
  pid,
  jid,
  select,
  menu,
  full,
  setFull,
  pins,
  togglePin,
  draft,
  setDraft,
}) {
  const nav = useK()
  const { entry, place } = toolAt(api, pid, jid)
  const current = toolTabs.some((t) => t.id === tab) ? tab : 'uses'
  const [params, filter] = useState(()=>nav.memory.toolFilter||allTools)
 useEffect(()=>{nav.memory.toolFilter=params},[params])
  const layout = usePeek(940)
  const input = useRef(null)
  const page = useRef(null)
  useEffect(() => {
    page.current?.scrollTo(0, 0)
  }, [entry, current])
  const browse = () => (layout.compact ? layout.show(true) : input.current?.focus())
  useExploreKeys(browse, () => {
    if (full) setFull(false)
  })
  const jump = (which, next, at) => select(which.id, next, at.proc.id, at.job.id)
  const openTab = (next) => jump(entry, next, place)
  const pick = (x) => jump(entry, 'uses', x)
  const choose = ({ entry: next, matches, apiMatch }) => {
    const at = matches.includes(place)
      ? place
      : matches.find((p) => p.proc.id === place.proc.id) || matches[0]
    jump(next, apiMatch ? current : 'uses', at)
    layout.show(false)
  }
  const library = <ApiLibrary {...{ entry, params, filter, pins, choose, input }} mobile={layout.compact} />
  return (
    <div ref={layout.ref} className="view xContext uTools">
      <header className="bar xBar">
        <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
          <PanelLeft size={19} />
        </Icon>
        <span className="sep" />
        <h1>도구</h1>
        {layout.compact && (
          <button className="btn outline uBrowse" onClick={browse} aria-label="API 찾기" title="API 찾기">
            <Search size={16} />
            <span>API 찾기</span>
          </button>
        )}
        <div className="push" />
        <button
          className="btn outline uGraph"
          title="도구 관계도"
          aria-label="도구 관계도"
          onClick={() => nav.api(entry.id)}
        >
          <Network size={16} />
          <span>도구 관계도</span>
        </button>
        <RegisterButton fromTool {...{ draft, setDraft }} />
        <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
          {full ? <Minimize size={17} /> : <Maximize size={17} />}
        </Icon>
      </header>
      {draft && (
        <div className="kPending uDraft">
          <span>
            <b>등록 초안</b>
            {draft.form.apiName}
          </span>
          <DraftActions {...{draft}}/><button
            className="text"
            onClick={() => {
              setDraft(null)
              nav.notify('등록 초안을 지웠습니다.', () => setDraft(draft))
            }}
          >
            지우기
          </button>
        </div>
      )}
      <div className="xUsagePage">
        {layout.compact
          ? layout.visible && (
              <Modal className="xDialog xIndexDialog" title="API 찾기" close={() => layout.show(false)}>
                {library}
              </Modal>
            )
          : library}
        <div className="xTaskWork" ref={page}>
          <section className="xWorkContent">
            <div className="xTaskTop">
              <span className="xWidget">
                <Braces size={23} />
              </span>
              <div>
                <small>
                  {entry.service} · v{entry.version}
                </small>
                <h2>{entry.name}</h2>
              </div>
              <StarButton node={entry} {...{ pins, togglePin }} />
              <button
                className="kEndpoint uMethod"
                onClick={() => nav.api(entry.id)}
                title="API 관계에서 보기"
              >
                <b>{entry.method}</b>
                <code>{entry.path}</code>
                <ArrowUpRight size={14} />
              </button>
            </div>
            <p className="xWhat">{entry.description}</p>
            <ApiTabs tab={current} {...{ entry, openTab }} />
            <div
              id="uApiDetail"
              role="tabpanel"
              aria-labelledby={'api-' + current}
              tabIndex={0}
              key={entry.id}
            >
              {current === 'info' && <Summary {...{ entry, pick, openTab }} />}
              {current === 'fields' && (
                <>
                  <Fields title="입력 항목" fields={entry.inputs} />
                  <Fields title="응답 항목" fields={entry.outputs} />
                </>
              )}
              {current === 'uses' && <UsePanel {...{ entry, place, pick }} />}
              {current==='impact'&&<ImpactTab key={entry.id} {...{entry,place,openTab}}/>}{current === 'test' && <Sandbox entry={entry} />}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
