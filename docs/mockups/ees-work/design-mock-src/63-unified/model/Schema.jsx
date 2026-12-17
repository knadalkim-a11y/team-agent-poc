import {visibleGraph,publishedOnly} from '../evidence.js'
import { useState, useMemo, useRef, useEffect } from 'react'
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  Blocks,
  Monitor,
  Workflow,
  Layers3,
  SquareStack,
  Braces,
  History,
  Hash,
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  Download,
  BookOpen,
  ChevronRight,
  FileClock,
  ChevronLeft,
} from 'lucide-react'
import {
  knowledge as k,
  address,
  exampleRun,
  graphSnapshot,
  terms,
  verbs,
  relations,
  evidenceTypes,
  selectionFor,
  taskForProc,
} from '../knowledge.js'
import { bindings } from './model'
import { TitleBar, useK, purposeIcons, objectIcons } from './Kits'
import { SearchBox, Modal } from './common'
const icons = {area:Boxes,scope:Layers3,service:Monitor,action:Workflow,concept:Hash,role:ClipboardList,
  purpose: Workflow,
  object: Boxes,
  system: Monitor,
  workflow: ClipboardList,
  stage: Layers3,
  position: Blocks,
  task: SquareStack,
  api: Braces,
  input: Hash,
  output: Hash,
  run: History,
  attempt: FileClock,
  topic: Boxes,
  asset: Monitor,
  gate: Workflow,
  observation: FileClock,
  decision: ClipboardList,
  request: CornerDownRight,
  case: BookOpen,
  report: ClipboardList,
  verification: History,
}
function indexGraph() {
  const graph = graphSnapshot()
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
  const out = new Map(),
    counts = {},
    edgesByType = {}
  for (const n of graph.nodes) {
    out.set(n.id, [])
    counts[n.type] = (counts[n.type] || 0) + 1
  }
  for (const e of graph.edges) {
    out.get(e.source).push(e)
    out.get(e.target).push(e)
    ;(edgesByType[e.relation] ??= []).push(e)
  }
  return { graph, nodes, out, counts, edgesByType }
}
function Part({ node, active, select, accent = false, caption = '', Mark = null }) {
  const Symbol = Mark || icons[node.type]
  return (
    <button
      className={'kPart ' + node.type + (accent ? ' kMainPart' : '')}
      aria-pressed={active === node.id}
      onClick={() => select(node.id)}
      data-part={node.id}
    >
      <span>
        <Symbol size={18} />
      </span>
      <div>
        <small>{caption || terms[node.type]}</small>
        <b>{node.name}</b>
      </div>
    </button>
  )
}
function Inspector({ vertex, select, index, previous, goBack, selectedEdge }) {
  const [q, set] = useState(''),
    [limit, more] = useState(8)
  const { nodes, out } = index
  const edges = out.get(vertex.id)
  const direction = (e) => e.source === vertex.id
  const other = (e) => nodes.get(direction(e) ? e.target : e.source)
  const matching = edges.filter((e) =>
    [other(e).name, verbs[e.relation], other(e).id, terms[other(e).type]]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase().trim()),
  )
  const scroll = useRef(null)
  useEffect(() => {
    scroll.current.scrollTop = 0
  }, [vertex.id])
  const Symbol = icons[vertex.type]
  return (
    <aside className="kInspector" ref={scroll}>
      <button className="kReturnDiagram" onClick={() => scroll.current.parentElement.scrollTo({ top: 0 })}>
        <ArrowUp size={16} />
        구조로 돌아가기
      </button>
      <div className="kInsTitle">
        {previous ? (
          <button className="text" onClick={goBack}>
            <ChevronLeft size={16} />
            이전 항목
          </button>
        ) : (
          <span>선택한 항목</span>
        )}
        <span>{terms[vertex.type]}</span>
      </div>
      <h2>
        <Symbol size={20} />
        {vertex.name}
      </h2>
      <code>{vertex.id}</code>
      {vertex.criterion && <p>{vertex.criterion}</p>}
      {vertex.start && (
        <p>
          시작 · {vertex.start}
          <br />
          완료 · {vertex.finish}
        </p>
      )}
      {vertex.inputs?.length > 0 && (
        <div className="kInputSources">
          {vertex.inputs.map((i) => (
            <span key={i.name}>
              <code>{i.name}</code>
              {bindings[i.source]}
            </span>
          ))}
        </div>
      )}
      {vertex.scope&&<p>{vertex.subject} · {vertex.scope}</p>}{vertex.hash&&<code>게시본 {vertex.hash}</code>}{vertex.serviceId&&<code>서비스 · {vertex.serviceId}</code>}{vertex.manual && <p>담당자가 직접 수행하는 작업입니다.</p>}
      {vertex.path && (
        <code>
          {vertex.method} {vertex.path}
        </code>
      )}
      {vertex.key && (
        <p>
          {vertex.key} · {vertex.dataType}
        </p>
      )}
      {selectedEdge && (
        <div className="kBasis">
          <b>
            {verbs[selectedEdge.relation]}
            {selectedEdge.role && ' · ' + selectedEdge.role}
          </b>
          <span>{evidenceTypes[selectedEdge.basis]}</span>
          <div className="kEvidenceFrom">
            {nodes.get(selectedEdge.source).name} → {nodes.get(selectedEdge.target).name}
          </div>
          <code>{selectedEdge.evidence}</code>{selectedEdge.origins?.map(item=><small key={item.ref}>{evidenceTypes[item.source]} · {item.ref}</small>)}{selectedEdge.origins?.map(t=><small key={t.ref}>{{definition:"작업 지정",inherited:"단계에서 상속",binding:"입력 연결"}[t.source]} · {t.ref}</small>)}
          {selectedEdge.output && (
            <>
              <button onClick={() => select(selectedEdge.output)}>
                출력 · {nodes.get(selectedEdge.output).name}
              </button>
              <button onClick={() => select(selectedEdge.input)}>
                입력 · {nodes.get(selectedEdge.input).name}
              </button>
            </>
          )}
        </div>
      )}
      <h3>
        직접 연결 <small>{edges.length}</small>
      </h3>
      {edges.length > 8 && (
        <SearchBox
          value={q}
          set={(v) => {
            set(v)
            more(8)
          }}
          placeholder="관계, 이름 또는 ID 검색"
        />
      )}
      {matching.slice(0, limit).map((e) => {
        const otherNode = other(e),
          forward = direction(e)
        return (
          <button className="kNeighbor" key={e.id} onClick={() => select(otherNode.id, e)}>
            <span className={'kWay ' + (forward ? 'out' : 'in')}>
              {forward ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
            </span>
            <span>
              <small>
                {forward ? '나가는' : '들어오는'} 관계 · {verbs[e.relation]}
              </small>
              <b>{otherNode.name}</b>
              {e.output && (
                <code>
                  {nodes.get(e.output).key} → {nodes.get(e.input).key}
                </code>
              )}
            </span>
            <ChevronRight size={15} />
          </button>
        )
      })}
      {matching.length > limit && (
        <button className="kMore" onClick={() => more((n) => n + 20)}>
          더 보기 · {limit} / {matching.length}
        </button>
      )}
      {!matching.length && <p className="emptyline">찾는 관계가 없습니다.</p>}
    </aside>
  )
}
function Dictionary({ index, select, place }) {
  const [query, search] = useState('')
  const key = query.toLowerCase().trim()
  const ordered = Object.entries(relations).filter(([id, r]) =>
    [id, terms[r.source], r.name, terms[r.target], r.meaning].join(' ').toLowerCase().includes(key),
  )
  const near = [place.id, address.procedure(place.proc), address.stage(place.proc, place.job.stage)]
  if (place.tid) {
    const t = k.tasks[place.tid]
    near.push(address.task(t), address.api(t.api, t.operation))
  }
  return (
    <div className="kDictionary">
      <p>
        노드 {Object.keys(terms).length}종을 잇는 {Object.keys(relations).length}가지 관계입니다. 각 관계를
        선택하면 예시와 근거를 확인할 수 있습니다.
      </p>
      <SearchBox value={query} set={search} placeholder="관계 이름, 유형 또는 설명 검색" />
      {ordered.map(([id, r]) => {
        const list = index.edgesByType[id]
        const example =
          near.flatMap((node) => index.out.get(node)).find((e) => e.relation === id) || list[0]
        return (
          <button
            key={id}
            data-relation={id}
            className="kRuleRow"
            onClick={() => select(example.target, example)}
          >
            <span>
              <strong>{terms[r.source]}</strong>
              <ArrowRight size={13} />
              <b>{r.name}</b>
              <ArrowRight size={13} />
              <strong>{terms[r.target]}</strong>
            </span>
            <span className="kRuleCount">
              {list.length.toLocaleString()}
              <ChevronRight size={15} />
            </span>
            <small>{r.meaning}</small>
            <code>{id}</code>
          </button>
        )
      })}
      {!ordered.length && <p className="emptyline">일치하는 관계가 없습니다.</p>}
    </div>
  )
}
function ExportData({ index, close }) {
  const [proof,setProof]=useState(true);const graph=useMemo(()=>proof?index.graph:visibleGraph(publishedOnly,index.graph),[proof,index]);const counts={};for(const n of graph.nodes)counts[n.type]=(counts[n.type]||0)+1
  const countsBy = {}
  for (const e of graph.edges) countsBy[e.relation] = (countsBy[e.relation] || 0) + 1
  const save = () => {
    const blob = new Blob([JSON.stringify(graph)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'ees-workflow-63-graph.json'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  return (
    <Modal title="지식그래프 내보내기" close={close} className="kDownload">
      <p>
        합성 자료로 만든 노드 {graph.nodes.length.toLocaleString()}개와 방향이 있는 관계{' '}
        {graph.edges.length.toLocaleString()}개입니다. 현재 게시한 절차를 기준으로 합니다. 사용자 초안과 모의 수행, 실행값은 제외합니다.
      </p>
      <label className="v-checkRow"><input type="checkbox" checked={proof} onChange={e=>setProof(e.target.checked)}/>실행 예시의 시도와 인계 근거 포함</label><div className="kExportGrid">
        {[
          [counts, terms, '노드'],
          [countsBy, verbs, '관계'],
        ].map(([c, dict, title]) => (
          <div key={title}>
            <h3>
              {title} {Object.keys(c).length}종
            </h3>
            {Object.entries(c).map(([id, n]) => (
              <div key={id}>
                <span>{dict[id]}</span>
                <b>{n.toLocaleString()}</b>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="dialogActions">
        <button className="btn outline" onClick={close}>
          닫기
        </button>
        <button className="btn primary" onClick={save}>
          <Download size={16} />
          JSON 다운로드
        </button>
      </div>
    </Modal>
  )
}
export default function Schema({ menu, back, pid, jid, mode, change }) {
  const nav = useK()
  const index = useMemo(indexGraph, [])
  const place = selectionFor(pid, jid) || taskForProc(pid)
  const { job, proc } = place,
    task = k.tasks[place.tid]
  const actual = proc.id === exampleRun.procedure.id ? exampleRun.byJob.get(job.id) : null
  const [history, record] = useState([
    { id: mode === 'run' && actual ? address.attempt(exampleRun.id, actual.at(-1).key) : place.id },
  ])
  const [exporting, set] = useState(false)

  const active = history.at(-1).id
  const wrap = useRef(null)
  const select = (id, edge = undefined) => {
    if (id !== active || edge?.id !== history.at(-1).edge?.id)
      record((stack) => [...stack.slice(-35), { id, edge }])
    if (innerWidth < 920)
      requestAnimationFrame(() =>
        wrap.current?.querySelector('.kInspector')?.scrollIntoView({ block: 'start', behavior: 'instant' }),
      )
  }
  const part = (id, props = {}) => (
    <Part key={id} node={index.nodes.get(id)} {...{ active, select, ...props }} />
  )
  const pickMode = (next) => change(next)
  const rel = (label) => (
    <div className="kStem">
      <span>{label}</span>
    </div>
  )
  const flows = index.out.get(place.id).filter((e) => e.relation === 'BINDS')
  const prereq = index.out.get(place.id).filter((e) => e.relation === 'PRECEDES')
  return (
    <div className="view kSchemaView">
      <TitleBar menu={menu} back={back} title="지식 모델">
        <button className="btn outline" aria-label="지식그래프 내보내기" onClick={() => set(true)}>
          <Download size={16} />
          내보내기
        </button>
      </TitleBar>
      <div className="kSchemaBody" ref={wrap}>
        <section className="kSchemaScroll">
          <div className="kSchemaCore">
            <div className="kSchemaHead">
              <div>
                <small>
                  게시본 v{proc.version} · 작업 {job.no}
                </small>
                <h2>{proc.name}</h2>
              </div>
              <button className="btn outline" onClick={() => nav.work(proc.id, job.id)}>
                <BookOpen size={16} />
                작업 열기
              </button>
            </div>
            <div className="kSteps kSchemaSteps">
              {[
                ['definition', '작업 구조'],
                ['bindings', '연결 근거'],
                ['run', '실행 기록'],
                ['types', '전체 모델'],
              ].map(([id, label]) => (
                <button key={id} aria-pressed={mode === id} onClick={() => pickMode(id)}>
                  {label}
                </button>
              ))}
            </div>
            {mode === 'types' ? (
              <Dictionary {...{ index, select, place }} />
            ) : mode === 'definition' ? (
              <div className="kBlueprint">
                <div className="kRoots">
                  {part('purpose:' + proc.category, { Mark: purposeIcons[proc.category] })}
                  {part('system:' + proc.system)}
                  {part('object:' + proc.object, { Mark: objectIcons[proc.object] })}
                </div>
                <div className="kRootLine" />
                {part(address.procedure(proc), { caption: '업무 절차 · v' + proc.version })}
                {rel('포함')}
                {part(address.stage(proc, job.stage), { caption: job.stageNo + '단계' })}
                {rel('배치')}
                {part(place.id, { accent: true, caption: '작업 배치 · ' + job.no })}
                {task ? (
                  <>
                    {rel('사용')}
                    {part(address.task(task), { caption: '작업 정의 · v' + task.version })}
                    {rel('호출')}
                    {part(address.api(task.api, task.operation), {
                      caption: 'API 명세 · ' + task.operation.method + ' · v' + task.apiVersion,
                    })}
                  </>
                ) : (
                  <p>담당자가 수행하는 작업입니다.</p>
                )}
              </div>
            ) : mode === 'bindings' ? (
              <div className="kEvidence">
                <h3>
                  설정한 값 전달 <small>{flows.length}</small>
                </h3>
                <p>
                  작업의 입력에 지정한 이전 결과를 읽습니다. 연결을 선택하면 해당 필드와 근거가 열립니다.
                </p>
                {flows.map((e) => (
                  <button
                    className="kBindProof"
                    key={e.id}
                    onClick={() => select(e.source === place.id ? e.target : e.source, e)}
                  >
                    <span>
                      <b>{index.nodes.get(e.source).name}</b>
                      <code>{index.nodes.get(e.output).key}</code>
                    </span>
                    <CornerDownRight size={18} />
                    <span>
                      <b>{index.nodes.get(e.target).name}</b>
                      <code>{index.nodes.get(e.input).key}</code>
                    </span>
                  </button>
                ))}
                {!flows.length && <p className="emptyline">직접 연결된 결과가 없습니다.</p>}
                <h3>
                  선행 조건 <small>{prereq.length}</small>
                </h3>
                {prereq.map((e) => (
                  <button
                    className="kBindProof"
                    key={e.id}
                    onClick={() => select(e.source === place.id ? e.target : e.source, e)}
                  >
                    <span>
                      <b>{index.nodes.get(e.source).name}</b>
                      <small>완료 후</small>
                    </span>
                    <CornerDownRight size={18} />
                    <span>
                      <b>{index.nodes.get(e.target).name}</b>
                      <small>진행 가능</small>
                    </span>
                  </button>
                ))}
                {!prereq.length && <p>이 작업에 직접 지정한 선행 조건이 없습니다.</p>}
              </div>
            ) : (
              <div className="kEvidence">
                {actual ? (
                  <>
                    <h3>실행 예시 #041 · {job.name}</h3>
                    <p>수신 작업이 입력으로 채택한 시도만 연결합니다.</p>
                    {actual.map((call) => (
                      <div key={call.key} className="kAttempt">
                        {part(address.attempt(exampleRun.id, call.key), { caption: call.time })}
                        {call.consumers.map((c) => {
                          const target = exampleRun.byKey.get(c.target)
                          const edge = index.out
                            .get(address.attempt(exampleRun.id, call.key))
                            .find(
                              (e) =>
                                e.target === address.attempt(exampleRun.id, c.target) &&
                                e.input.endsWith(':' + c.name),
                            )
                          return (
                            <button
                              className="kBindProof"
                              key={c.target + c.name}
                              onClick={() => select(edge.target, edge)}
                            >
                              <span>
                                <code>{c.source}</code>
                                <b>{call.outputs[c.source]}</b>
                              </span>
                              <CornerDownRight size={18} />
                              <span>
                                <b>
                                  {target.job.no} {target.job.name}
                                </b>
                                <code>{c.name}</code>
                              </span>
                            </button>
                          )
                        })}
                        <button className="text" onClick={() => nav.run(call.id, call.attempt)}>
                          <History size={16} />
                          {call.attempt}차 기록 열기
                        </button>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <p>
                      이 배치의 실행 예시는 준비되지 않았습니다. 교대 전 설비 점검에 재시도 예시가 있습니다.
                    </p>
                    <button className="btn outline" onClick={() => nav.run('alert')}>
                      실행 예시 열기
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </section>
        <Inspector
          key={active + (history.at(-1).edge?.id || '')}
          index={index}
          vertex={index.nodes.get(active)}
          select={select}
          previous={history.length > 1}
          goBack={() => record((x) => x.slice(0, -1))}
          selectedEdge={history.at(-1).edge}
        />
      </div>
      {exporting && <ExportData index={index} close={() => set(false)} />}
    </div>
  )
}
