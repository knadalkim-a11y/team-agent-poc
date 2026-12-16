import { useState, useEffect } from 'react'
import { ChevronRight, CornerDownRight, ChevronDown, ArrowUpRight } from 'lucide-react'
import { Shape, SearchBox } from './common'

export function PageSlice({ items, render, filter, placeholder = '업무 검색', limit = 9 }) {
  const [q, find] = useState('')
  const [count, more] = useState(limit)
  const visible =
    q && filter ? items.filter((x) => filter(x).toLowerCase().includes(q.toLowerCase().trim())) : items
  return (
    <>
      {items.length > limit && filter && (
        <div className="listFind">
          <SearchBox
            placeholder={placeholder}
            value={q}
            set={(s) => {
              find(s)
              more(limit)
            }}
          />
        </div>
      )}
      {visible.slice(0, count).map(render)}
      {!visible.length && <p className="emptyline">일치하는 항목이 없습니다.</p>}
      {visible.length > count && (
        <button className="btn secondary full moreRows" onClick={() => more(count + limit)}>
          더 보기{' '}
          <small>
            {count} / {visible.length}
          </small>
          <ChevronDown size={15} />
        </button>
      )}
    </>
  )
}

function LinkRow({
  node,
  heading = '',
  sub = '',
  action = undefined,
  accessory = '',
  trace,
  label = undefined,
  title = undefined,
  dim = false,
}) {
  const Target = action ? 'button' : 'div'
  return (
    <Target
      onClick={action}
      aria-label={label}
      title={title}
      className={'relationRow ' + (dim ? 'isDim' : '')}
      data-rel={node.id}
      onPointerEnter={() => trace(node.id || '')}
      onPointerLeave={() => trace('')}
      onFocus={() => trace(node.id || '')}
      onBlur={() => trace('')}
    >
      <Shape node={node} size={16} />
      <span className="relText">
        <b>{heading || node.name}</b>
        {sub && <small>{sub}</small>}
      </span>
      {accessory && <small className="relCount">{accessory}</small>}
      {action && <ChevronRight size={14} />}
    </Target>
  )
}
function Uses({ api, graph, edit, trace }) {
  const [opened, open] = useState('')
  return (
    <PageSlice
      items={api.uses}
      filter={(e) => graph.index[e.source].name}
      render={(e) => {
        const many = e.jobs.length > 1
        return (
          <div key={e.source}>
            <LinkRow
              node={graph.index[e.source]}
              trace={trace}
              sub={many ? e.jobs.length + '개 작업에서 호출' : e.jobs[0].no + ' ' + e.jobs[0].name}
              title={many ? '호출 작업 펼치기' : '호출 작업 열기'}
              action={() =>
                many ? open(opened === e.source ? '' : e.source) : edit(e.source, e.jobs[0].id)
              }
            />
            {opened === e.source && (
              <div className="useJobs">
                <PageSlice
                  items={e.jobs}
                  placeholder="단계 또는 작업 검색"
                  filter={(j) => j.stageName + ' ' + j.name + ' ' + j.no}
                  limit={5}
                  render={(j) => (
                    <button key={j.id} onClick={() => edit(e.source, j.id)}>
                      <CornerDownRight size={13} />
                      <div>
                        <small>{j.stageName}</small>
                        {j.no} {j.name}
                      </div>
                      <ChevronRight size={13} />
                    </button>
                  )}
                />
              </div>
            )}
          </div>
        )
      }}
    />
  )
}
function Caller({ a, n, select, trace, edit }) {
  const jobs = a.uses.find((u) => u.source === n.id).jobs
  const [shown, toggle] = useState(false)
  return (
    <div className="operationUse">
      <div
        data-rel={a.id}
        onPointerEnter={() => trace(a.id)}
        onPointerLeave={() => trace('')}
        onFocus={() => trace(a.id)}
        onBlur={() => trace('')}
      >
        <button className="callInfo" aria-label={a.name + ' 상세'} onClick={() => select(a.id)}>
          <Shape node={a} size={16} />
          <span className="relText">
            <b>{a.name}</b>
            <small>{a.path}</small>
          </span>
        </button>
        <button
          className="jobTag"
          title={jobs.length > 1 ? '호출 작업 펼치기' : jobs[0].name + ' 작업 열기'}
          aria-label={a.name + ' 호출 작업 열기'}
          onClick={() => (jobs.length === 1 ? edit(n.id, jobs[0].id) : toggle(!shown))}
        >
          {jobs.length > 1 ? jobs.length + '곳' : jobs[0].no}
          {jobs.length > 1 ? <ChevronDown size={12} /> : <ArrowUpRight size={12} />}
        </button>
      </div>
      {shown && (
        <div className="useJobs">
          <PageSlice
            items={jobs}
            placeholder="단계 또는 작업 검색"
            filter={(j) => j.stageName + ' ' + j.no}
            limit={5}
            render={(j) => (
              <button key={j.id} onClick={() => edit(n.id, j.id)}>
                <CornerDownRight size={13} />
                <div>
                  <small>{j.stageName}</small>
                  {j.no} {j.name}
                </div>
                <ChevronRight size={13} />
              </button>
            )}
          />
        </div>
      )}
    </div>
  )
}
export default function Relations({ n, graph: g, select, openPath, trace, edit, initialTab = 0 }) {
  const api = n.kind === 'api'
  const linked = g.neighbors[n.id].filter((x) => x.kind === (api ? 'field' : 'api'))
  const others = api
    ? []
    : g.nodes
        .filter((o) => o.kind === 'proc' && o.id !== n.id)
        .map((o) => [o, g.neighbors[o.id].filter((x) => linked.includes(x))])
        .filter(([, via]) => via.length)
        .sort((a, b) => b[1].length - a[1].length)
  const tabs = api
    ? [
        ['사용 절차', n.uses.length],
        ['결과', Object.keys(n.outputs).length],
        ['입력', Object.keys(n.inputs).length],
      ]
    : [
        ['사용 API', linked.length],
        ['관련 절차', others.length],
      ]
  const [tab, setTab] = useState(initialTab)
  useEffect(() => () => trace(''), [])
  return (
    <div className="relations">
      <div className="relationTabs" aria-label="연결 정보">
        {tabs.map(([label, count], i) => (
          <button
            key={i}
            className={tab === i ? 'current' : ''}
            onClick={() => setTab(i)}
            aria-pressed={tab === i}
          >
            {label} <span>{count}</span>
          </button>
        ))}
      </div>
      <div className="relList" key={tab}>
        {!api && tab === 0 && linked.map((a) => <Caller {...{ a, n, select, trace, edit }} key={a.id} />)}
        {!api && tab === 0 && !linked.length && <p className="emptyline">호출하는 API가 없습니다.</p>}
        {!api && tab === 1 && !!others.length && (
          <>
            <p className="relHint">같은 API를 쓰는 절차를 선택해 연결 경로를 확인하세요.</p>
            <PageSlice
              items={others}
              filter={([o]) => o.name}
              render={([o, via]) => (
                <LinkRow
                  key={o.id}
                  node={o}
                  sub={via[0].name + (via.length > 1 ? ' 외 ' + (via.length - 1) + '개' : '')}
                  trace={trace}
                  title="공통 API 경로"
                  action={() => openPath(n.id, o.id)}
                />
              )}
            />
          </>
        )}
        {!api && tab === 1 && !others.length && (
          <p className="emptyline">같은 API를 쓰는 다른 절차가 없습니다.</p>
        )}
        {api && tab === 0 && <Uses {...{ api: n, graph: g, edit, trace }} />}
        {api && tab === 1 && (
          <>
            <p className="relHint">후속 입력에 연결된 필드를 누르면 값의 사용처가 표시됩니다.</p>
            {Object.entries(n.outputs).map(([key, f]) => {
              const actual = linked.find((v) => v.key === key)
              return (
                <LinkRow
                  key={key}
                  node={actual || { ...f, kind: 'field' }}
                  trace={trace}
                  dim={!actual}
                  sub={key}
                  accessory={actual ? actual.connections.length + '곳' : '미연결'}
                  action={actual ? () => select(actual.id) : null}
                />
              )
            })}
          </>
        )}
        {api &&
          tab === 2 &&
          Object.entries(n.inputs).map(([k, f]) => (
            <div className="param" key={k}>
              <span>{f.name}</span>
              <code>{k}</code>
            </div>
          ))}
      </div>
    </div>
  )
}
