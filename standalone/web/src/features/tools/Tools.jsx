import { definition101 } from './http101.js'
import '../knowledge/atlas.css'
import './tools.css'
import './deleteTool.css'
import './toolWorkspace.css'
import { createPortal } from 'react-dom'
import React, { useMemo, useState } from 'react'
import { Braces, FilePenLine, MapPin, Network as Tree, Plus, Search, Star, Trash2, X } from 'lucide-react'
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
import { useAction, useLoad, Wait } from '../../shared/ActionUI.jsx'
import { benchState, benchKey, rememberBench, forgetBench } from './benchState.js'
import Bench from './Bench.jsx'
import Locations from './Uses.jsx'
import ApiPlacement from './Placement.jsx'
import { canEditDirect109 } from './request109.js'
import { meanings, previewOnly, operationPurpose, queryKind } from '../../domain/connections/methods.js'

const ToolForm = React.lazy(() => import('./ToolForm.jsx'))

function filteredTools(data, pins, { query = '', service = '', favorites = false }) {
  return data.tools.filter(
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
}

function Catalog({ active, select, list, filters, setFilters, newTool }) {
  const { data } = useWork()
  const { query = '', service = '', favorites = false } = filters
  React.useLayoutEffect(() => {
    document.querySelector('.toolLibrary .jump[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [active?.id])
  return (
    <aside className="library toolLibrary">
      {newTool}
      <SearchBox
        primary
        value={query}
        placeholder="API, 주소, 입력 항목 검색"
        shortHint="도구 검색"
        change={(query) => setFilters({ ...filters, query })}
      />
      <div className="row">
        <Select
          label="서비스"
          value={service}
          change={(service) => setFilters({ ...filters, service })}
          options={[['', '모든 서비스'], ...data.services.map((s) => [s.id, s.name])]}
        />
        <Icon
          label="즐겨찾기만 보기"
          className={'outline ' + (favorites ? 'favorite on' : '')}
          aria-pressed={favorites}
          onClick={() => setFilters({ ...filters, favorites: !favorites })}
        >
          <Star size={15} />
        </Icon>
      </div>
      <div className="row libraryCount">
        <span>API {list.length}개</span>
        <span className="grow" />
        게시본 사용 위치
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
                {tool.version}판 · 입력 {tool.inputs?.length || 0} · 산출물{' '}
                {(tool.fields?.length || 0) + (tool.file_outputs?.length || 0)}
              </small>
            </span>
            <small>{tool.uses.length}곳</small>
          </button>
        ))}
        {!list.length && (
          <Empty
            title="표시할 API가 없습니다"
            action={
              <button className="link" onClick={() => setFilters({})}>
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

function deleteProblem(code, detail) {
  switch (code) {
    case 'api_in_use':
      return detail || '사용 중인 도구는 삭제할 수 없습니다.'
    case 'revision_conflict':
    case 'api_version_changed':
      return '다른 변경이 있어 삭제하지 않았습니다. 최신 명세를 확인하세요.'
    case 'api_not_found':
      return '목록에서 도구를 찾을 수 없습니다. 최신 목록을 확인하세요.'
    case 'admin_required':
      return '관리자만 도구를 삭제할 수 있습니다.'
    case 'api_provider_managed':
      return '서비스에서 관리하는 도구는 삭제할 수 없습니다.'
    default:
      return '삭제 결과를 확인하지 못했습니다. 목록을 새로고침한 뒤 도구가 남아 있는지 확인하세요.'
  }
}

export default function Tools() {
  const { Header, data, route, patch, launch, bridge, pins, togglePin, locks, refresh, leaveEditor } =
    useWork()
  const [filters, setFilters] = useState(() => bridge.memory.toolFilter || {})
  React.useLayoutEffect(() => {
    bridge.memory.toolFilter = filters
  }, [bridge, filters])
  const list = useMemo(() => filteredTools(data, pins, filters), [data, pins, filters])
  const removal = useAction(locks)
  const notice = React.useRef(null)
  React.useEffect(() => {
    if (!removal.pending && (removal.error || removal.notice)) notice.current?.focus()
  }, [removal.pending, removal.error, removal.notice])
  function clearNotice() {
    removal.setError('')
    removal.setNotice('')
  }
  const narrow = useMedia('(max-width: 800px)')
  const [picker, open] = useState(false)
  const [controls, setControls] = useState(null)
  const admin = data.is_admin
  const tab = route.tab || 'uses'
  const targeted = !!(route.id || route.detail || tab !== 'uses')
  const tool = route.tool ? data.toolById.get(route.tool) : admin && !targeted ? null : data.tools[0]
  const [generation, resetForm] = useState(0)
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
  const [imported115, setImported] = useState(null)
  function showTool(id, imported = null) {
    setImported(imported)
    locks.dirty = false
    clearNotice()
    open(false)
    setPin(false)
    resetForm((n) => n + 1)
    patch({
      tool: id,
      tab: 'uses',
      id: '',
      version: null,
      job: '',
      detail: undefined,
      diagram: undefined,
      savedFrom: undefined,
    })
  }
  async function select(item) {
    if (item && item.id === tool?.id && !targeted && !route.diagram && route.savedFrom == null) {
      open(false)
      return
    }
    if (await leaveEditor()) showTool(item?.id)
  }
  function saved(item) {
    // Keep the editor's result and its procedure handoff mounted until the
    // author leaves the receipt. Only the saved ID goes into browser history.
    patch({ tool: item.id, savedFrom: route.tool || '' })
    refresh(true)
  }
  function finish(next) {
    showTool(next.tool)
    refresh(true)
  }

  function remove(item) {
    removal.run(async () => {
      let problem = ''
      let detail = ''
      try {
        const result = await bridge.submit({
          action: 'api_delete',
          api_id: item.id,
          version: item.version,
          expected_revision: item.revision,
        })
        if (!result.ok || result.api_id !== item.id || result.version !== item.version) {
          problem = 'invalid_response'
        }
      } catch (e) {
        problem = e.code || 'unknown'
        detail = e.message
      }
      // Never remove a row on an ambiguous response. The graph is authoritative.
      if (!problem || problem === 'api_not_found') {
        const index = list.findIndex((t) => t.id === item.id)
        const next = list[index + 1] || list[index - 1]
        if (!next) setFilters({})
        showTool(next?.id)
        if (pins.includes('api:' + item.id)) togglePin('api:' + item.id)
        forgetBench(bridge, item)
      }
      if (problem) removal.setError(deleteProblem(problem, detail))
      else removal.setNotice('‘' + item.name + '’ 도구를 삭제했습니다.')
      await refresh(true)
    })
  }
  function choose({ job, proc }) {
    patch({ id: proc.id, version: proc.version, job: job.id, diagram: false })
    setPin(false)
  }
  const edit = () => launch({ kind: 'api', apiId: tool.id, version: tool.version })
  const newTool = admin && (
    <button className="btn newHttpTool" disabled={removal.pending} onClick={() => select()}>
      <Plus size={16} aria-hidden="true" />새 도구
    </button>
  )
  const docked = admin && !targeted && !route.diagram
  const library = (
    <Catalog
      active={tool}
      newTool={!docked && !narrow && newTool}
      {...{ select, list, filters, setFilters }}
    />
  )
  return (
    <>
      <Header
        title={docked ? (tool ? 'HTTP 도구 수정' : 'HTTP 도구 등록') : undefined}
        tabs={
          docked ? (
            <div className="toolTabs115">
              <button
                className="open115"
                data-open-search
                disabled={removal.pending}
                onClick={() => open(true)}
              >
                <Search size={15} />
                도구 목록
              </button>
              <div ref={setControls} className="toolBar115" />
            </div>
          ) : undefined
        }
      >
        {narrow && !docked && (
          <Icon label="도구 검색" data-open-search disabled={removal.pending} onClick={() => open(true)}>
            <Search size={16} />
          </Icon>
        )}
        {!!tool?.uses.length && (
          <button
            className="btn"
            aria-label={route.diagram ? '도구 정보' : '도구 관계도'}
            disabled={removal.pending}
            onClick={async () => {
              if (await leaveEditor()) patch({ diagram: !route.diagram, savedFrom: undefined })
            }}
          >
            <Tree size={16} />
            <span className="wide">{route.diagram ? '도구 정보' : '도구 관계도'}</span>
          </button>
        )}
        {!admin && !!data.managed_systems.length && !narrow && (
          <span className="roleHint87">API 등록은 관리자에게 요청하세요.</span>
        )}
        {(docked || narrow) && newTool}
      </Header>
      {(removal.pending || removal.error || removal.notice) && (
        <div
          className="deleteNotice"
          role={removal.error ? 'alert' : 'status'}
          tabIndex={-1}
          ref={notice}
        >
          <span>
            {removal.pending ? '삭제 결과를 확인하고 있습니다.' : removal.error || removal.notice}
          </span>
          {!removal.pending && (
            <Icon
              label="삭제 안내 닫기"
              onClick={() => {
                clearNotice()
                document.querySelector('.toolLibrary .jump[aria-current], [data-open-search]')?.focus()
              }}
            >
              <X size={16} />
            </Icon>
          )}
        </div>
      )}
      <div className="guideBody" inert={removal.pending} aria-busy={removal.pending}>
        {!docked && !narrow && library}
        {!tool && !(admin && (!route.tool || route.savedFrom != null)) ? (
          <Empty
            title="열람할 수 있는 API가 없습니다"
            action={
              route.tool ? (
                <button className="link" onClick={() => select()}>
                  목록으로
                </button>
              ) : null
            }
          >
            권한이 있는 서비스의 명세만 표시됩니다.
          </Empty>
        ) : route.diagram && graph?.nodes.length ? (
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
            key={JSON.stringify([data.actor_id, admin, route.savedFrom ?? tool?.id ?? '', generation])}
            {...{
              tool,
              controls,
              imported115,
              newFromSpec: (draft) => showTool(undefined, draft),
              tab,
              stale,
              admin,
              targeted,
              edit,
              remove,
              saved,
              finish,
              back: () => select(),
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
        <Modal title="도구 목록" className="library115" close={() => open(false)}>
          {library}
        </Modal>
      )}
    </>
  )
}

function ToolDetail(props) {
  const { locks, route } = useWork()
  const { tool } = props
  // A refresh can report a new revision while the author is typing. Keep
  // the original expected_revision until they explicitly reopen the tool.
  const [origin, setOrigin] = useState(tool)
  const changed = origin?.version !== tool?.version
  const accessChanged = origin?.can_use !== tool?.can_use || origin?.state !== tool?.state
  const receipt = route.savedFrom != null
  if (!receipt && (accessChanged || (changed && !locks.dirty && !locks.pending))) setOrigin(tool)
  return (
    <ToolContent key={origin ? benchKey(origin) : 'new'} {...props} origin={origin} receipt={receipt} />
  )
}

function ToolContent({
  tool,
  controls,
  imported115,
  newFromSpec,
  origin,
  receipt,
  targeted,
  saved,
  finish,
  back,
  ...rest
}) {
  const { bridge, locks, launch, leaveEditor } = useWork()
  const [details, showDetails] = useState(false)
  const [deletion, setDeletion] = useState(null)
  const catalog = useLoad(
    async (signal) => (await bridge.inspect('catalog', {}, signal)).api_catalog,
    [bridge],
  )
  if (!catalog.value) return <Wait state={catalog} inline title="도구" />
  const item =
    origin && catalog.value.apis.find((op) => op.id === origin.id && op.version === origin.version)
  if (origin && !item) return <Empty title="API 명세가 바뀌었습니다. 목록을 다시 열어 주세요." />
  const manage = rest.admin && catalog.value.can_manage
  const canDelete = manage && item?.can_delete
  const selected = item && { ...tool, ...item }
  const direct = manage && !targeted && canEditDirect109(item)
  const changed = !receipt && item && tool?.version !== item.version
  async function confirmRemoval() {
    if (locks.pending || changed || !canDelete) return
    locks.pending = true
    setDeletion({ pending: true })
    try {
      const preview = await bridge.submit({
        action: 'api_delete_preview',
        api_id: item.id,
        version: item.version,
        expected_revision: item.revision,
      })
      if (!preview.ok || !Array.isArray(preview.blockers)) throw Error('연결 상태를 확인하지 못했습니다.')
      setDeletion({ reasons: preview.blockers })
    } catch (e) {
      setDeletion({ reasons: [e.message || '최신판을 열고 다시 확인하세요.'] })
    } finally {
      locks.pending = false
    }
  }
  const removeDialog = deletion && (
    <Modal
      className="review115"
      title={
        deletion.pending
          ? '연결 확인 중'
          : deletion.reasons.length
            ? '사용 중인 도구는 삭제할 수 없습니다'
            : '도구를 삭제할까요?'
      }
      close={() => !deletion.pending && setDeletion(null)}
    >
      <div className="reviewBody115">
        <strong>
          {item.name} · {tool.service} · {item.version}판
        </strong>
        <code>
          {item.method} {item.url}
        </code>
        {!deletion.pending &&
          (deletion.reasons.length ? (
            deletion.reasons.map((reason) => <p key={reason}>{reason}</p>)
          ) : (
            <>
              <span>
                연결된 업무 절차나 진행 중인 실행, 예약이 없습니다. 목록에서 삭제하면 새 작업에 연결할 수
                없습니다.
              </span>
              <p>
                서비스 연결, 인증 정보와 과거 실행 기록은 유지됩니다.
                {locks.dirty ? ' 저장하지 않은 수정 사항과 시험 내용도 사라집니다.' : ''}
              </p>
            </>
          ))}
        <div className="reviewActions115">
          <button className="btn" disabled={deletion.pending} onClick={() => setDeletion(null)}>
            {deletion.reasons?.length ? '닫기' : '취소'}
          </button>
          {!changed && canDelete && deletion.reasons?.length === 0 && (
            <button
              className="btn remove115"
              onClick={() => {
                setDeletion(null)
                rest.remove(selected)
              }}
            >
              <Trash2 size={16} /> 도구 삭제
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
  if (direct) {
    return (
      <section className="toolWorkspace" aria-label={item?.name || '새 HTTP 요청'}>
        {removeDialog}
        {controls &&
          item &&
          !receipt &&
          createPortal(
            <>
              <span className="version115" title={tool.service}>
                {item.version}판
              </span>
              <Favorite item={tool} api />
              <button
                className="btn"
                onClick={() => showDetails(true)}
                aria-label={`게시본 사용 위치 ${tool.uses.length}곳`}
                title={`게시본 사용 위치 ${tool.uses.length}곳`}
              >
                <MapPin size={15} />
                <span>게시본 </span>사용 위치 <b>{tool.uses.length}곳</b>
              </button>
              {canDelete && !changed && (
                <button
                  className="btn deleteTool"
                  title="도구 삭제"
                  onClick={confirmRemoval}
                  aria-label="삭제"
                >
                  <Trash2 size={15} />
                  <span>삭제</span>
                </button>
              )}
            </>,
            controls,
          )}
        {changed && (
          <div className="deleteNotice" role="alert">
            다른 곳에서 명세가 변경됐습니다. 현재 입력은 그대로 유지됩니다.
            <button
              className="btn"
              onClick={async () => {
                if (await leaveEditor()) finish({ tool: tool.id })
              }}
            >
              최신판 열기
            </button>
          </div>
        )}
        <React.Suspense fallback={<div role="status">HTTP 도구를 여는 중입니다.</div>}>
          <ToolForm
            inline
            catalog={catalog.value}
            action={item ? { kind: 'api', apiId: item.id, version: item.version } : { kind: 'register' }}
            {...{ bridge, locks, back, finish }}
            stale115={changed}
            imported115={item ? undefined : imported115}
            newFromSpec={newFromSpec}
            onSaved={saved}
            replaceAction={launch}
          />
        </React.Suspense>
        {details && (
          <Modal title={item.name + ' · 사용 위치'} large close={() => showDetails(false)}>
            <div className="usage115">
              <strong>
                {tool.service} · {item.version}판
              </strong>
              {tool.uses.map(({ proc, job }, i) => (
                <div key={i}>
                  <span>
                    {proc.name} · {job.name}
                  </span>
                  {job.op?.version && <b>{job.op.version}판 연결</b>}
                </div>
              ))}
              <p>
                {tool.uses.length
                  ? '기존 작업은 연결된 판을 계속 사용합니다. 새 판은 작업 설정 → API 변경에서 다시 연결하세요.'
                  : '열람 가능한 게시본에는 연결된 작업이 없습니다. 삭제할 때 초안과 실행, 예약도 확인합니다.'}
              </p>
            </div>
            <ToolOverview {...rest} tool={selected} detailsOnly />
          </Modal>
        )}
      </section>
    )
  }
  if (!item) return <Empty title="도구를 등록할 권한이 없습니다." />
  return (
    <>
      {removeDialog}
      <ToolOverview {...rest} tool={selected} canDelete={canDelete} confirmRemoval={confirmRemoval} />
    </>
  )
}

function ToolOverview({
  tool,
  tab,
  entry,
  linked,
  op,
  pin,
  setPin,
  admin,
  edit,
  stale,
  canDelete,
  confirmRemoval,
  detailsOnly,
}) {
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
      {!detailsOnly && (
        <>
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
              {canDelete && op.version === tool.version && (
                <button type="button" className="btn deleteTool" onClick={confirmRemoval}>
                  <Trash2 size={15} aria-hidden="true" />
                  삭제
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
        </>
      )}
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
