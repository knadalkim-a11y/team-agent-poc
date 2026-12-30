import { definition101 } from './http101.js'
import '../knowledge/atlas.css'
import './tools.css'
import React, { useMemo, useState } from 'react'
import { Braces, FilePenLine, Network as Tree, Plus, Search, Star } from 'lucide-react'
import { affectedJobs, endpoints, findText } from '../../domain/graph/model.js'
import {
  Empty,
  Favorite,
  Icon,
  Modal,
  ProcedureLink,
  SearchBox,
  Select,
  State,
  useMedia,
  useWork,
} from '../../shared/WorkspaceUI.jsx'
import { Endpoint } from '../knowledge/Flow.jsx'
import Network from '../knowledge/Network.jsx'
import { usage } from '../knowledge/layout.js'
import { useLoad, Wait } from '../../shared/ActionUI.jsx'
import { benchState, benchKey, rememberBench } from './benchState.js'
import Bench from './Bench.jsx'
import Locations from './Uses.jsx'
import ApiPlacement from './Placement.jsx'
import { meanings, previewOnly, operationPurpose, queryKind } from '../../domain/connections/methods.js'

function Catalog({ active, select }) {
  const { data, pins, bridge } = useWork()
  const toolFilters = (bridge.memory.toolFilter ??= {})
  const [query, search] = useState(toolFilters.query || ''),
    [service, filter] = useState(toolFilters.service || ''),
    [favorites, only] = useState(!!toolFilters.favorites)
  React.useLayoutEffect(() => {
    Object.assign(toolFilters, { query, service, favorites })
  }, [query, service, favorites])
  React.useLayoutEffect(() => {
    document.querySelector('.toolLibrary .jump[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [active?.id])
  const list = data.tools.filter(
    (tool) =>
      (!favorites || pins.includes('api:' + tool.id)) &&
      (!service || tool.service_id === service) &&
      findText(
        query,
        ...endpoints(tool),
        definition101(tool),
        ...(tool.inputs || []).map((p) => p.label || p.name),
        tool.service,
        tool.purpose,
        tool.method,
        queryKind(tool),
        ...tool.uses.flatMap(({ proc, job }) => [proc.name, job.name]),
      ),
  )
  return (
    <aside className="library toolLibrary">
      <SearchBox primary value={query} placeholder="API, 주소, 입력 항목 검색" change={search} />
      <div className="row">
        <Select
          label="서비스"
          value={service}
          change={filter}
          options={[['', '모든 서비스'], ...data.services.map((s) => [s.id, s.name])]}
        />
        <Icon
          label="즐겨찾기만 보기"
          className={'outline ' + (favorites ? 'favorite on' : '')}
          aria-pressed={favorites}
          onClick={() => only(!favorites)}
        >
          <Star size={15} />
        </Icon>
      </div>
      <div className="row libraryCount">
        <span>API {list.length}개</span>
        <span className="grow" />
        사용 위치
      </div>
      <div className="indexRows">
        {list.map((tool) => (
          <button
            key={tool.id}
            className="jump"
            aria-current={active === tool ? 'true' : undefined}
            onClick={() => select(tool)}
          >
            <b className="method" data-method={tool.method} title={meanings[tool.method]?.[1]}>
              {tool.method}
            </b>
            <span>
              <strong title={definition101(tool)}>{tool.name}</strong>
              <small>
                {(tool.inputs || []).length
                  ? '입력 ' +
                    tool.inputs.length +
                    '개 · 필수 ' +
                    tool.inputs.filter((p) => p.required).length +
                    '개'
                  : '입력 없음'}
              </small>
            </span>
            <small>{tool.uses.length}곳</small>
          </button>
        ))}
        {!list.length && (
          <Empty
            title="표시할 API가 없습니다"
            action={
              <button
                className="link"
                onClick={() => {
                  filter('')
                  only(false)
                  search('')
                }}
              >
                필터 초기화
              </button>
            }
          />
        )}
      </div>
    </aside>
  )
}

function Spec({ op }) {
  return (
    <div className="apiSpec">
      {[
        [op.inputs, '입력 명세'],
        [op.fields, '결과 명세'],
      ].map(([items, label]) => (
        <section key={label}>
          <h3>
            {label} <small>{items.length}개</small>
          </h3>
          {items.map((item) => (
            <div key={item.name || item.path} className="specRow">
              <b>{item.label}</b>
              <code>{item.name || item.path}</code>
              <span>
                {
                  {
                    string: '문자',
                    integer: '정수',
                    number: '숫자',
                    boolean: '예 · 아니요',
                    array: '목록',
                    object: '객체',
                  }[item.type]
                }{' '}
                <code>{item.type}</code>
              </span>
              <small>
                {item.in && (
                  <>
                    {
                      {
                        query: '주소 조건',
                        path: '주소 경로',
                        body: '요청 본문',
                        header: '요청 헤더',
                        file: '파일',
                      }[item.in]
                    }{' '}
                    <code>{item.in}</code>
                  </>
                )}
                {item.required ? ' · 필수' : ''}
              </small>
            </div>
          ))}
          {!items.length && <small>등록한 항목이 없습니다.</small>}
        </section>
      ))}
    </div>
  )
}

function Impact({ tool }) {
  const { guide } = useWork()
  return (
    <div>
      <h3>결과가 영향을 주는 작업</h3>
      <p>
        게시된 각 작업에서 결과 필드를 입력으로 받는 작업을 순서대로 표시합니다. 다른 판의 명세는 자동으로
        바뀌지 않습니다.
      </p>
      {tool.uses.map(({ proc, job }) => {
        const stages = affectedJobs(job)
        return (
          <section key={JSON.stringify([proc.id, job.id])} className="impact">
            <ProcedureLink
              proc={proc}
              job={job}
              sub={proc.name + ' · 게시 ' + proc.version + '판 · API ' + job.op.version + '판'}
              onClick={() => guide(proc, job)}
            />
            {stages.length ? (
              stages.map((items, i) => (
                <div className="chips" key={i}>
                  <small>{i + 1}단계 후</small>
                  {items.map((other) => (
                    <button className="link" key={other.id} onClick={() => guide(proc, other)}>
                      {other.no} {other.name}
                    </button>
                  ))}
                </div>
              ))
            ) : (
              <small>확인할 수 있는 후속 입력 없음</small>
            )}
          </section>
        )
      })}
      {!tool.uses.length && <Empty title="게시된 사용처가 없습니다" />}
    </div>
  )
}

export default function Tools() {
  const { Header, data, route, patch, launch } = useWork()
  const narrow = useMedia('(max-width: 800px)')
  const [picker, open] = useState(false)
  const tool = route.tool ? data.toolById.get(route.tool) : data.tools[0]
  const admin = data.is_admin
  const tab = route.tab || 'uses'
  const graph = useMemo(() => tool && usage(tool), [tool])
  const entry = route.id
    ? tool?.uses.find(
        ({ proc, job }) =>
          proc.id === route.id &&
          (!route.version || proc.version === route.version) &&
          job.id === route.job,
      )
    : tool?.uses[0]
  const stale = route.id && !entry
  const linked = entry?.job.op
  const [pin, setPin] = useState(false)
  const op = pin && linked ? linked : tool
  function select(item) {
    open(false)
    setPin(false)
    patch({ tool: item.id, tab: 'uses', id: '', version: null, job: '', diagram: false })
  }
  function choose({ job, proc }) {
    patch({ id: proc.id, version: proc.version, job: job.id, diagram: false })
    setPin(false)
  }
  const edit = () => launch({ kind: 'api', apiId: tool.id, version: tool.version })
  const library = <Catalog active={tool} select={select} />
  return (
    <>
      <Header>
        {narrow && (
          <Icon label="도구 검색" data-open-search onClick={() => open(true)}>
            <Search size={16} />
          </Icon>
        )}
        {!!tool?.uses.length && (
          <button
            className="btn"
            aria-label={route.diagram ? '도구 정보' : '도구 관계도'}
            onClick={() => patch({ diagram: !route.diagram })}
          >
            <Tree size={16} />
            <span className="wide">{route.diagram ? '도구 정보' : '도구 관계도'}</span>
          </button>
        )}
        {!admin && !!data.managed_systems.length && !narrow && (
          <span className="roleHint87">API 등록은 관리자에게 요청하세요.</span>
        )}
        {admin && (
          <button className="btn primary" onClick={() => launch({ kind: 'register' })}>
            <Plus size={16} />
            HTTP 도구 등록
          </button>
        )}
      </Header>
      <div className="guideBody">
        {!narrow && library}
        {!tool ? (
          <Empty
            title="열람할 수 있는 API가 없습니다"
            action={
              route.tool ? (
                <button className="link" onClick={() => patch({ tool: '' })}>
                  목록으로
                </button>
              ) : null
            }
          >
            권한이 있는 서비스의 명세만 표시됩니다.
          </Empty>
        ) : route.diagram && graph.nodes.length ? (
          <div className="drawing">
            <Network
              graph={graph}
              label="도구 사용처"
              select={(node) => (node.job ? choose(node) : patch({ diagram: false }))}
            />
            <footer className="legend">
              <span className="solid">API 사용</span>
              {tool.uses.length}곳 · 작업별 위치
            </footer>
          </div>
        ) : (
          <ToolDetail
            key={JSON.stringify([data.actor_id, admin, benchKey(tool)])}
            {...{
              tool,
              tab,
              stale,
              admin,
              edit,
              entry: route.id ? entry : null,
              linked,
              pin,
              setPin,
              op,
            }}
          />
        )}
      </div>
      {picker && (
        <Modal title="도구 찾기" large close={() => open(false)}>
          {library}
        </Modal>
      )}
    </>
  )
}

function ToolDetail({ tool, ...rest }) {
  // The graph refreshes in the background. Keep the same published tool mounted
  // while editing. A new actor, permission, version or withdrawal changes its key.
  const { bridge } = useWork()
  const catalog = useLoad(
    async (signal) => (await bridge.inspect('catalog', {}, signal)).api_catalog,
    [bridge, tool.id, tool.version],
  )
  if (!catalog.value) return <Wait state={catalog} inline title="도구" />
  const item = catalog.value.apis.find((op) => op.id === tool.id && op.version === tool.version)
  if (!item) return <Empty title="API 명세가 바뀌었습니다. 목록을 다시 열어 주세요." />
  return <ToolOverview key={benchKey(item)} {...rest} tool={{ ...tool, ...item }} />
}

function ToolOverview({ tool, tab, entry, linked, op, pin, setPin, admin, edit, stale }) {
  const { launch, bridge, data } = useWork()
  const [joining, connect] = useState(false)
  const usable = tool.can_use && tool.state === 'active'
  const allow = usable && admin
  const [trial, setTrial] = useState(() => (allow ? benchState(bridge, tool)?.trial || null : null))
  const plate = React.useRef(null)
  React.useLayoutEffect(() => {
    const stored = benchState(bridge, tool)
    if (!stored?.spot || !plate.current) return
    const previous = stored.spot
    rememberBench(bridge, tool, { spot: null })
    const id = requestAnimationFrame(() => {
      const row = Array.from(plate.current?.querySelectorAll('.whereRow88') || []).find(
        (e) => e.dataset.usage89 === previous.id,
      )
      if (!row) return
      plate.current.scrollTop = previous.scroll
      row.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(id)
  }, [])
  const info = operationPurpose(tool)
  const specRef = React.useRef(null)
  const historyRef = React.useRef(null)
  React.useEffect(() => {
    const part =
      tab === 'spec' || tab === 'info' ? specRef.current : tab === 'impact' ? historyRef.current : null
    if (part) {
      part.open = true
      part.scrollIntoView({ block: 'nearest' })
    }
  }, [tab])
  React.useEffect(() => {
    if (joining) requestAnimationFrame(() => document.querySelector('.placement88 select')?.focus())
  }, [joining])
  return (
    <section ref={plate} className="toolPanel tool88" aria-label={tool.name}>
      <div className="intro88">
        <div className="toolIntro">
          <span className="mark">
            <Braces size={22} />
          </span>
          <div>
            <small>
              {tool.service} · {tool.version}판
            </small>
            <div className="row">
              <h2>{tool.name}</h2>
              <Favorite item={tool} api />
            </div>
          </div>
          <span className="grow" />
          {admin && (!tool.local || tool.http101 || tool.customFile99) && (
            <button type="button" className="btn edit88" onClick={edit}>
              <FilePenLine size={15} />
              명세 관리
            </button>
          )}
        </div>
        {info && <p className="introText88">{info}</p>}
      </div>
      <Bench
        op={tool}
        {...{ trial, setTrial, allowed: allow }}
        testFile={admin && tool.request_settings ? edit : undefined}
      />
      {stale && <p>선택했던 사용 위치가 변경됐습니다. 아래에서 현재 연결을 확인하세요.</p>}
      <Locations
        tool={tool}
        entry={entry}
        allow={usable && !tool.fileMode99 && data.managed_systems.length > 0 && !previewOnly(tool)}
        onConnect={() => connect(!joining)}
        focus={joining}
        trial={trial}
      >
        {joining && (
          <div className="placement88">
            <ApiPlacement
              {...{
                bridge,
                testing: true,
                item: tool,
                inline88: true,
                args: trial?.args,
                close: () => connect(false),
                replaceAction: launch,
              }}
            />
          </div>
        )}
      </Locations>
      <div className="secondary88">
        <details ref={specRef}>
          <summary>입출력 명세</summary>
          <div className="row wrap">
            <strong>
              {tool.service} · {tool.version}판
            </strong>
            <State value={tool.state} />
            {linked && linked.version !== tool.version && (
              <div className="segments">
                <button aria-pressed={!pin} onClick={() => setPin(false)}>
                  현재 {tool.version}판
                </button>
                <button aria-pressed={pin} onClick={() => setPin(true)}>
                  선택 작업 {linked.version}판
                </button>
              </div>
            )}
          </div>
          <Endpoint op={op} />
          <Spec op={op} />
        </details>
        {tool.uses.length > 0 && (
          <details ref={historyRef}>
            <summary>영향 분석</summary>
            <Impact tool={tool} />
          </details>
        )}
      </div>
    </section>
  )
}
