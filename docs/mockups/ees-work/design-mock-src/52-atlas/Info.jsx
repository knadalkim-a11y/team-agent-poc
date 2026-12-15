import { useState } from 'react'
import {
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Layers3,
  ArrowLeftRight,
  ArrowLeft,
  ArrowRight,
  Braces,
  CornerDownRight,
  Workflow,
  BookOpen,
  X,
  LocateFixed,
} from 'lucide-react'
import { Shape, Icon, StarButton, nodeDetail } from './common'
import { kinds, relation, edgeBetween, versionName } from './model'
export function Item({ node, onClick, sub, accessory, label, className = '', title }) {
  return (
    <button className={'item ' + className} onClick={onClick} title={title} aria-label={label}>
      <Shape node={node} size={16} />
      <div className="rowName">
        <span>{node.name}</span>
        {sub && <small>{sub}</small>}
      </div>
      {accessory && <span className="accessory">{accessory}</span>}
      <ChevronRight size={14} className="rowGo" />
    </button>
  )
}
export function Group({ title, count, children, caption }) {
  const [expanded, setExpand] = useState(true)
  return (
    <section className="group">
      <button className="groupTitle" onClick={() => setExpand((v) => !v)} aria-expanded={expanded}>
        {title}
        {count !== undefined && <span>{count}</span>}
        {expanded ? <ChevronUp /> : <ChevronDown />}
      </button>
      {expanded && (
        <div>
          {caption && <p className="smallnote">{caption}</p>}
          {children}
        </div>
      )}
    </section>
  )
}
function Summary({ node: n, edit, select, graph: g, startPath }) {
  return (
    <div className={'summary ' + n.kind}>
      <div className="entityType">
        <i className="kindDot" />
        {kinds[n.kind]}
        {n.kind === 'proc' && (
          <>
            <span className="midDot">·</span>
            <button onClick={() => select(n.system)} className="systemLink">
              {n.system}
            </button>
          </>
        )}
        {n.kind === 'api' && (
          <>
            <span className="midDot">·</span>
            <span>{n.service}</span>
          </>
        )}
      </div>
      <h2>
        {n.name}
        {n.version && <small>{versionName(n)}</small>}
      </h2>
      {n.kind === 'field' ? (
        <code className="codeName">
          {n.key}　{n.type}
        </code>
      ) : (
        <p>{n.description}</p>
      )}
      {n.kind === 'proc' && (
        <>
          <div className="facts">
            <span>
              <Layers3 />
              {n.stages.length}단계
            </span>
            <i />
            <span>
              <ClipboardList />
              작업 {n.jobs.length}개
            </span>
          </div>
          <button className="btn primary full" onClick={() => edit(n.id)}>
            <BookOpen size={16} />
            절차 열기
          </button>
        </>
      )}
      {n.kind === 'api' && (
        <div className="request">
          <b>GET</b>
          <code>{n.path}</code>
        </div>
      )}
      {n.kind === 'field' && (
        <div className="sample">
          예시 값 <code>{n.example}</code>
        </div>
      )}
      {n.kind === 'system' && (
        <div className="facts">
          <span>
            <Workflow />
            업무 절차 {g.neighbors[n.id].length}개
          </span>
        </div>
      )}
    </div>
  )
}
function ProcedureConnections({ n, graph: g, edit, select, openPath }) {
  const linked = g.neighbors[n.id].filter((a) => a.kind === 'api')
  const related = g.nodes
    .filter((o) => o.kind === 'proc' && o !== n)
    .map((o) => [o, g.neighbors[o.id].filter((a) => linked.includes(a))])
    .filter(([, via]) => via.length)
    .sort((a, b) => b[1].length - a[1].length)
  return (
    <>
      <Group title="사용 API" count={linked.length}>
        {linked.map((a) => {
          const jobs = a.uses.find((e) => e.source === n.id).jobs
          return (
            <Item
              key={a.id}
              node={a}
              onClick={() => select(a.id)}
              accessory={jobs.length > 1 ? jobs.length + '곳' : jobs[0].no}
              label={a.name + ' 상세'}
            />
          )
        })}
      </Group>
      {related.length > 0 && (
        <Group title="API를 공유하는 절차" count={related.length}>
          {related.map(([o, via]) => (
            <Item
              key={o.id}
              node={o}
              onClick={() => openPath(n.id, o.id)}
              title="공유 경로 보기"
              sub={via[0].name + (via.length > 1 ? ' 외 ' + (via.length - 1) + '개' : '')}
            />
          ))}
        </Group>
      )}
    </>
  )
}
function ApiConnections({ n, graph: g, edit, select }) {
  const used = g.neighbors[n.id].filter((o) => o.kind === 'field')
  return (
    <>
      <Group title="사용하는 절차" count={n.uses.length}>
        {n.uses.map((e) => (
          <Item
            key={e.source}
            node={g.index[e.source]}
            sub={
              '작업 ' +
              e.jobs[0].no +
              ' ' +
              e.jobs[0].name +
              (e.jobs.length > 1 ? ' 외 ' + (e.jobs.length - 1) + '개' : '')
            }
            onClick={() => edit(e.source, e.jobs[0].id)}
            title="사용 작업 열기"
          />
        ))}
      </Group>
      <Group title="결과 필드" count={Object.keys(n.outputs).length}>
        {Object.entries(n.outputs).map(([key, o]) => {
          const f = used.find((v) => v.key === key)
          const props = { node: { name: o.name, kind: 'field' }, sub: key }
          return f ? (
            <Item
              key={key}
              {...props}
              accessory={f.connections.length + '곳'}
              onClick={() => select(f.id)}
            />
          ) : (
            <div className="item" key={key}>
              <Shape node={props.node} />
              <div className="rowName">
                {o.name}
                <small>{key}</small>
              </div>
              <span className="accessory">미연결</span>
            </div>
          )
        })}
      </Group>
      <Group title="요청 입력" count={Object.keys(n.inputs).length}>
        {Object.entries(n.inputs).map(([key, o]) => (
          <div key={key} className="param">
            <span>{o.name}</span>
            <code>{key}</code>
          </div>
        ))}
      </Group>
    </>
  )
}
function FieldConnections({ n, graph: g, edit, select, system = 'all' }) {
  const connections = n.connections.filter(
    (r) => system === 'all' || g.index[r.from.procedure].system === system,
  )
  const targets = new Set(connections.map((row) => row.to.api))
  return (
    <>
      <Group title="출력 API">
        <Item node={g.index[n.api]} sub={g.index[n.api].path} onClick={() => select(n.api)} />
      </Group>
      <Group title="값이 전달되는 작업" count={connections.length}>
        <div className="fieldNote">
          <i />
          입력으로 쓰는 API {targets.size}개{system !== 'all' ? ' · ' + system : ''}
        </div>
        {connections.map(({ from, to, input }, i) => (
          <button key={i} className="traceLink" onClick={() => edit(from.procedure, to.id, input)}>
            <strong>
              {g.index[from.procedure].name}
              <ChevronRight size={15} />
            </strong>
            <span>
              {from.no} {from.name}
            </span>
            <span className="traceArrow">
              <CornerDownRight size={15} />
              {to.no} {to.name}
            </span>
            <code>
              {n.key} → {input}
            </code>
          </button>
        ))}
      </Group>
    </>
  )
}
export function Evidence({ e, g, select, edit }) {
  const a = g.index[e.source],
    b = g.index[e.target]
  const [limit, setLimit] = useState(6)
  return (
    <>
      <div className="edgeDescription">
        <Item node={a} onClick={() => select(a.id)} />
        <div className="edgeFlag">
          <ArrowRight size={15} />
          {relation(e)}
        </div>
        <Item node={b} onClick={() => select(b.id)} />
      </div>
      {e.kind === 'api' ? (
        <Group title="호출하도록 설정한 작업" count={e.jobs.length}>
          {e.jobs.slice(0, limit).map((j) => (
            <button className="traceLink" key={j.id} onClick={() => edit(a.id, j.id)}>
              <strong>
                {j.no} {j.name}
                <ChevronRight size={15} />
              </strong>
              <span>
                {j.stageName} · {versionName(a)}
              </span>
              <code>
                {b.method} {b.path}
              </code>
            </button>
          ))}
          {e.jobs.length > limit && (
            <button className="btn secondary full" onClick={() => setLimit(limit + 10)}>
              더 보기
            </button>
          )}
        </Group>
      ) : e.kind === 'binding' ? (
        <FieldConnections n={{ ...a, connections: e.connections }} graph={g} edit={edit} select={select} />
      ) : e.kind === 'field' ? (
        <FieldConnections n={b} graph={g} edit={edit} select={select} />
      ) : (
        <Group title="관리 시스템">
          <p className="smallnote">
            {a.name} {versionName(a)}의 관리 시스템은 {b.full}({b.name})입니다.
          </p>
        </Group>
      )}
    </>
  )
}
export function InfoPanel({
  graph,
  system,
  count,
  selected,
  close,
  select,
  pins,
  togglePin,
  openPath,
  edit,
  focus,
  toggleFocus,
  edge,
  history,
  previous,
  mini,
  expanded,
  setExpanded,
  scope,
}) {
  const n = graph.index[selected]
  if (!n && !edge) return null
  return (
    <aside
      className={'info ' + (mini ? 'sheet ' : '') + (expanded ? 'expanded' : '')}
      aria-label="선택 정보"
    >
      {mini && !expanded ? (
        <div className="peek">
          <button className="previewNode" onClick={() => setExpanded(true)}>
            <Shape node={edge ? graph.index[edge.source] : n} size={19} />
            <span>
              <small>{edge ? '관계 정보' : kinds[n.kind] + ' · 연결 ' + count + '개'}</small>
              <b>
                {edge ? graph.index[edge.source].name + ' · ' + relation(edge) : n.name}
                <ChevronUp size={15} />
              </b>
            </span>
          </button>
          {!edge && n.kind === 'proc' ? (
            <button className="btn primary" onClick={() => edit(n.id)}>
              절차 열기
            </button>
          ) : (
            <button className="btn outline" onClick={() => setExpanded(true)}>
              상세 보기
            </button>
          )}
          <Icon label="상세 정보 닫기" onClick={close}>
            <X size={17} />
          </Icon>
        </div>
      ) : (
        <>
          {mini && (
            <button onClick={() => setExpanded(false)} className="grip" aria-label="상세 정보 축소">
              <i />
            </button>
          )}
          <div className="dockHeader">
            {history.length > 0 && !edge && (
              <Icon label="이전 항목" className="dockBack" onClick={previous}>
                <ArrowLeft size={17} />
              </Icon>
            )}
            <b>{edge ? '관계 정보' : '상세 정보'}</b>
            {!edge && n && <StarButton node={n} pins={pins} togglePin={togglePin} />}
            {!edge && n && (
              <Icon
                label={focus ? '전체 지도로 복귀' : '직접 연결만 보기'}
                active={!!focus}
                onClick={() => toggleFocus(n.id)}
              >
                <LocateFixed size={18} />
              </Icon>
            )}
            <Icon label="상세 정보 닫기" onClick={close}>
              <X size={18} />
            </Icon>
          </div>
          <div className="dockScroll" key={edge?.id || n.id}>
            {edge ? (
              <Evidence e={edge} g={graph} select={select} edit={edit} />
            ) : (
              <>
                <Summary node={n} edit={edit} select={select} graph={graph} />
                {n.kind === 'proc' && (
                  <ProcedureConnections
                    n={n}
                    graph={graph}
                    select={select}
                    openPath={openPath}
                    edit={edit}
                  />
                )}
                {n.kind === 'api' && <ApiConnections n={n} graph={graph} select={select} edit={edit} />}
                {n.kind === 'field' && (
                  <FieldConnections n={n} graph={graph} select={select} edit={edit} system={system} />
                )}
                {n.kind === 'system' && (
                  <Group title="관리하는 절차" count={graph.neighbors[n.id].length}>
                    {graph.neighbors[n.id].map((p) => (
                      <Item key={p.id} node={p} sub={nodeDetail(p, graph)} onClick={() => select(p.id)} />
                    ))}
                    <button className="btn outline full" onClick={() => scope(n.id)}>
                      {n.name}만 보기
                    </button>
                  </Group>
                )}
              </>
            )}
          </div>
        </>
      )}
    </aside>
  )
}
export function PathPanel({
  graph: g,
  start,
  end,
  route,
  choose,
  unset,
  swap,
  close,
  lookup,
  edit,
  switchTo,
  mini,
  expanded,
  setExpanded,
}) {
  const nodes = route?.map((id) => g.index[id])
  const mid = nodes?.[1]
  const shared =
    end && g.index[start]?.kind === 'proc' && g.index[end]?.kind === 'proc'
      ? g.neighbors[start].filter((n) => n.kind === 'api' && g.neighbors[end].includes(n))
      : []
  return (
    <aside
      className={'info paths ' + (mini ? 'sheet ' : '') + (expanded ? 'expanded' : '')}
      aria-label="경로 찾기"
    >
      {mini && !expanded ? (
        <div className="peek">
          <button className="previewNode" onClick={() => setExpanded(true)}>
            <Shape node={{ kind: 'proc' }} />
            <span>
              <small>경로 찾기</small>
              <b>
                {end && start
                  ? route?.length
                    ? route.length + '개 항목의 경로'
                    : '연결 경로 없음'
                  : start
                    ? '도착 항목 선택'
                    : '출발 항목 선택'}
                <ChevronUp size={15} />
              </b>
            </span>
          </button>
          <Icon label="경로 찾기 닫기" onClick={close}>
            <X />
          </Icon>
        </div>
      ) : (
        <>
          {mini && (
            <button onClick={() => setExpanded(false)} className="grip" aria-label="경로 창 축소">
              <i />
            </button>
          )}
          <div className="dockHeader">
            <b>경로 찾기</b>
            <Icon label="경로 찾기 닫기" onClick={close}>
              <X size={18} />
            </Icon>
          </div>
          <div className="dockScroll">
            <div className="pathEnds">
              {[start, end].map((id, i) => (
                <div key={i}>
                  <button className="pathSlot" onClick={() => lookup(i)}>
                    <i className={'kindDot ' + (g.index[id]?.kind || '')} />
                    <span>{i ? '도착' : '출발'}</span>
                    <b>{g.index[id]?.name || '항목 선택'}</b>
                  </button>
                  {id && (
                    <Icon label={(i ? '도착' : '출발') + ' 지우기'} onClick={() => unset(i)}>
                      <X size={15} />
                    </Icon>
                  )}
                </div>
              ))}
              <Icon label="출발과 도착 바꾸기" onClick={swap}>
                <ArrowLeftRight size={16} />
              </Icon>
            </div>
            {!nodes?.length ? (
              <p className="infoHint">
                {end && start
                  ? '연결된 경로가 없습니다.'
                  : '지도에서 원을 누르거나 위의 검색 칸에서 두 항목을 고르세요.'}
              </p>
            ) : (
              <>
                <Group title="최단 관계 경로" count={nodes.length - 1 + '단계'}>
                  <div className="pathList">
                    {nodes.map((n, i) => {
                      const next = nodes[i + 1]
                      const e = next && edgeBetween(g, n.id, next.id)
                      return (
                        <div className="pathItem" key={n.id}>
                          <Item node={n} onClick={() => choose(n.id)} sub={kinds[n.kind]} />
                          {e && (
                            <p>
                              {e.source === n.id ? '↓' : '↑'}{' '}
                              {e.kind === 'api'
                                ? e.source === n.id
                                  ? 'API 사용'
                                  : '이 API를 사용'
                                : e.kind === 'field'
                                  ? '필드 출력'
                                  : '시스템 소속'}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {nodes.length > 2 && (
                    <p className="smallnote">
                      등록된 관계를 양방향으로 탐색한 경로입니다. 실제 값 전달은 각 절차의 작업에서
                      확인하세요.
                    </p>
                  )}
                  {nodes.length === 2 && <p className="smallnote">두 항목이 직접 연결되어 있습니다.</p>}
                </Group>
                {!!shared.length && (
                  <Group title="함께 사용하는 API" count={shared.length}>
                    {shared.map((api) => (
                      <div className="sharedChoice" key={api.id}>
                        <button className={api.id === mid?.id ? 'on' : ''} onClick={() => switchTo(api.id)}>
                          <Braces size={16} />
                          {api.name}
                          {api.id === mid?.id && <i />}
                        </button>
                        {api.id === mid?.id &&
                          [start, end].map((id) => {
                            const j = api.uses.find((v) => v.source === id).jobs[0]
                            return (
                              <button key={id} onClick={() => edit(id, j.id)}>
                                <CornerDownRight size={14} />
                                {g.index[id].name} · {j.no}
                                <ChevronRight size={13} />
                              </button>
                            )
                          })}
                      </div>
                    ))}
                  </Group>
                )}
              </>
            )}
          </div>
        </>
      )}
    </aside>
  )
}
