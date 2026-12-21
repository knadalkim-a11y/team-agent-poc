import React, { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  BookOpenText,
  Braces,
  ChevronRight,
  FilePenLine,
  FlaskConical,
  Network as Tree,
  Plus,
  Search,
  Star,
} from 'lucide-react'
import { affectedJobs, endpoints, findText } from './model.js'
import {
  CheckLine,
  Empty,
  Favorite,
  Icon,
  Modal,
  ProcedureLink,
  Purpose,
  SearchBox,
  Select,
  State,
  Tabs,
  useMedia,
  useWork,
} from './shared.jsx'
import Flow, { Endpoint } from './Flow.jsx'
import Network from './Network.jsx'
import { usage } from './layout.js'

function Catalog({ active, select }) {
  const { data, pins } = useWork()
  const [query, search] = useState(''),
    [service, filter] = useState(''),
    [favorites, only] = useState(false)
  const list = data.tools.filter(
    (tool) =>
      (!favorites || pins.includes('api:' + tool.id)) &&
      (!service || tool.service_id === service) &&
      findText(
        query,
        ...endpoints(tool),
        tool.service,
        tool.purpose,
        ...tool.uses.flatMap(({ proc, job }) => [proc.name, job.name]),
      ),
  )
  return (
    <aside className="library toolLibrary">
      <SearchBox primary value={query} placeholder="API, 경로, 작업명 검색" change={search} />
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
        게시 사용처
      </div>
      <div className="indexRows">
        {list.map((tool) => (
          <button
            key={tool.id}
            className="jump"
            aria-current={active === tool ? 'true' : undefined}
            onClick={() => select(tool)}
          >
            <b className="method">{tool.method}</b>
            <span>
              <strong>{tool.name}</strong>
              <small>
                {tool.service} · {tool.version}판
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

function Uses({ tool, entry, choose }) {
  const { guide, map } = useWork()
  const [filter, set] = useState('')
  const [lookup, open] = useState(false)
  const rows = tool.uses.filter(({ proc, job }) =>
    findText(filter, proc.name, job.stage, job.name, proc.system_id),
  )
  if (!tool.uses.length)
    return (
      <Empty title="게시된 사용처가 없습니다">
        이 API를 연결한 절차를 게시하면 작업별 입력과 결과를 볼 수 있습니다.
      </Empty>
    )
  const { proc, job } = rows.includes(entry) ? entry : rows[0] || {}
  return (
    <div className="usage">
      <div className="row">
        <h4>사용 위치</h4>
        <small>
          {new Set(rows.map((item) => item.proc.id)).size}개 절차 · {rows.length}곳
        </small>
        <span className="grow" />
        <button
          className="link"
          onClick={() => {
            open(!lookup)
            set('')
          }}
        >
          <Search size={14} />
          사용처 찾기
        </button>
      </div>
      {lookup && (
        <SearchBox autoFocus value={filter} change={set} placeholder="사용 절차, 단계, 작업 검색" />
      )}
      {!rows.length ? (
        <Empty title="사용처를 찾을 수 없습니다" />
      ) : (
        <>
          <div className="useCards">
            {rows.map((row) => (
              <button
                key={JSON.stringify([row.proc.id, row.job.id])}
                className={row.proc.category}
                aria-pressed={row.job === job}
                onClick={() => choose(row)}
              >
                <span className="row">
                  <Purpose category={row.proc.category} />
                  <small>{row.proc.system_id}</small>
                </span>
                <strong className="ell">{row.proc.name}</strong>
                <span className="ell">
                  {row.job.no} {row.job.name}
                </span>
                <small className="ell">
                  게시 {row.proc.version}판 · API {row.job.op.version}판
                </small>
              </button>
            ))}
          </div>
          <div className="row crumb">
            {proc.system_id}
            <ChevronRight size={13} />
            <span className="ell">{job.stage}</span>
            <ChevronRight size={13} />
            <b className="ell">{proc.name}</b>
            <span className="grow" />
            <button className="link" onClick={() => guide(proc, job, true)}>
              <BookOpenText size={15} />
              GSOP 읽기
            </button>
          </div>
          <Flow key={proc.id + job.id} proc={proc} job={job} horizontal />
          <div className="row wrap">
            <small>
              게시 {proc.version}판 · API {job.op.version}판
            </small>
            <span className="grow" />
            <button className="link" onClick={() => map('apis', proc, job)}>
              <Tree size={15} />
              관계 지도
            </button>
            <button className="link" onClick={() => guide(proc, job)}>
              연결 근거
              <ArrowUpRight size={14} />
            </button>
          </div>
          <CheckLine job={job} />
        </>
      )}
    </div>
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
              <span>{item.type}</span>
              <small>
                {item.in}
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
  const catalog = <Catalog active={tool} select={select} />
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
        {admin && (
          <button className="btn primary" onClick={() => launch({ kind: 'register' })}>
            <Plus size={16} />
            API 등록
          </button>
        )}
      </Header>
      <div className="guideBody">
        {!narrow && catalog}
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
          <section className="toolPanel" key={tool.id}>
            <div className="toolIntro">
              <span className="mark">
                <Braces size={21} />
              </span>
              <div>
                <small>
                  {tool.service} · v{tool.version}
                </small>
                <div className="row">
                  <h2>{tool.name}</h2>
                  <Favorite item={tool} api />
                </div>
              </div>
              <span className="grow" />
              <div className="endpointBox">
                <Endpoint op={tool} />
              </div>
            </div>
            <p>{tool.purpose}</p>
            <Tabs
              items={[
                ['info', '기본 정보'],
                ['spec', '입출력 명세'],
                ['uses', '사용처', tool.uses.length],
                ['impact', '영향 분석'],
                ...(admin ? [['test', '테스트']] : []),
              ]}
              label="도구 정보"
              value={tab}
              change={(tab) => patch({ tab })}
            />
            {stale && (
              <Empty
                title="선택했던 판의 API 사용처를 더 이상 열 수 없습니다"
                action={
                  <button className="btn" onClick={() => select(tool)}>
                    현재 사용처 보기
                  </button>
                }
              />
            )}
            {tab === 'uses' && !stale && <Uses tool={tool} entry={entry} choose={choose} />}
            {tab === 'info' && (
              <div>
                <h3>서비스와 사용 상태</h3>
                <div className="row wrap">
                  <strong>{tool.service}</strong>
                  <State value={tool.state} />
                  {admin && (
                    <button className="btn" onClick={edit}>
                      <FilePenLine size={15} />
                      명세 관리
                    </button>
                  )}
                </div>
                <p>
                  명세는 현재 {tool.version}판입니다. 사용 중인 작업마다 연결한 판을 따로 확인할 수
                  있습니다.
                </p>
                <h3>호출 경로</h3>
                <Endpoint op={tool} />
              </div>
            )}
            {tab === 'spec' && (
              <div>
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
                <h3>
                  {op.name} · {op.version}판
                </h3>
                <Endpoint op={op} />
                <Spec op={op} />
              </div>
            )}
            {tab === 'impact' && <Impact tool={tool} />}
            {tab === 'test' && admin && (
              <div>
                <h3>API 시험</h3>
                {tool.state === 'active' ? (
                  <>
                    <p>
                      {tool.local
                        ? '제품에 내장된 고정 데이터를 조회합니다.'
                        : '조회는 직접 요청하고 변경 요청은 미리 봅니다.'}{' '}
                      업무 실행 기록에는 남지 않습니다.
                    </p>
                    <button
                      className="btn primary"
                      onClick={() => launch({ kind: 'test', apiId: tool.id, version: tool.version })}
                    >
                      <FlaskConical size={15} />
                      시험 입력 열기
                    </button>
                  </>
                ) : (
                  <p>사용 중인 API만 시험할 수 있습니다.</p>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      {picker && (
        <Modal title="도구 찾기" large close={() => open(false)}>
          {catalog}
        </Modal>
      )}
    </>
  )
}
