import { useEffect, useRef, useState } from 'react'
import {
  Workflow,
  ClipboardCheck,
  Siren,
  Wrench,
  Blocks,
  Activity,
  ScanSearch,
  ClipboardList,
  ChartNoAxesCombined,
  Braces,
  Server,
  Hash,
  Search,
  X,
  Star,
  CircleHelp,
  Route,
  Network,
  PanelsTopLeft,
  History,
  Boxes,
  MonitorCog,
  Factory,
  SquareActivity,
  Cpu,
  Zap,
  SlidersHorizontal,
  FlaskConical,
  Package,
  Gauge,
  ChartSpline,
  DatabaseZap,
  SquareStack,
  LifeBuoy,
  Waypoints,
} from 'lucide-react'
import { SYSTEMS, PROCEDURES } from './model'
import { categories } from './plant'
import { knowledge as k } from './knowledge'
const counts = Object.fromEntries(
  Object.keys(categories).map((id) => [id, k.procedures.filter((p) => p.category === id).length]),
)

export const pictures = {
  EMS: MonitorCog,
  MES: Factory,
  FDC: SquareActivity,
  ems1: ClipboardCheck,
  ems2: Siren,
  ems3: Wrench,
  ems4: Cpu,
  ems5: Zap,
  mes1: SlidersHorizontal,
  mes2: ChartNoAxesCombined,
  mes3: FlaskConical,
  mes4: Package,
  mes5: ClipboardList,
  fdc1: Activity,
  fdc2: ScanSearch,
  fdc3: Gauge,
  fdc4: ChartSpline,
  fdc5: DatabaseZap,
}

export const iconSet = {
  proc: Workflow,
  api: Braces,
  field: Hash,
  system: Server,
  shift: ClipboardCheck,
  incident: Siren,
  regular: Wrench,
  transfer: Blocks,
  production: ChartNoAxesCombined,
  anomaly: Activity,
  analysis: ScanSearch,
  quality: ClipboardList,
}
export function Glyph({ node, size = 18, ...props }) {
  const Icon = node?.grouped
    ? pictures[node.id] || Boxes
    : iconSet[node?.id] || iconSet[node?.kind] || Workflow
  return <Icon size={size} {...props} />
}
export function Shape({ node, round = false, className = '', size = 17 }) {
  return (
    <span className={'shape ' + node?.kind + ' ' + (round ? 'round ' : '') + className}>
      <Glyph node={node} size={size || 17} />
    </span>
  )
}
export const nodeDetail = (n, g) => {
  if (n.kind === 'api') return 'GET ' + n.path
  if (n.kind === 'proc') return n.system + ' · ' + n.stages.length + '단계 · 작업 ' + n.jobs.length + '개'
  if (n.kind === 'system') return n.full
  return g.index[n.api].name + ' · ' + n.key
}
export function Icon({ label, onClick, active = false, children, className = '', ...rest }) {
  return (
    <button
      type="button"
      className={'icon ' + className + (active ? ' active' : '')}
      title={label}
      aria-label={label}
      onClick={onClick}
      {...rest}
    >
      {children}
    </button>
  )
}
export function StarButton({ node, pins, togglePin }) {
  const saved = pins.includes(node.id)
  return (
    <Icon
      className={'star ' + (saved ? 'fav' : '')}
      label={saved ? '즐겨찾기 해제' : '즐겨찾기 추가'}
      onClick={() => togglePin(node.id)}
      aria-pressed={saved}
    >
      <Star size={17} fill={saved ? 'currentColor' : 'none'} />
    </Icon>
  )
}
export function useBox() {
  const [rect, set] = useState({ w: 0, h: 0 })
  const ref = useRef(null)
  useEffect(() => {
    let element = ref.current
    if (!element) return
    const update = () => set({ w: element.clientWidth, h: element.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, rect]
}
export function SearchBox({
  id = undefined,
  value,
  set,
  placeholder,
  onFocus = undefined,
  shortcut = undefined,
  inputRef = undefined,
  ...rest
}) {
  return (
    <div className="searchbox">
      <Search size={17} />
      <input
        id={id}
        aria-label={placeholder}
        ref={inputRef}
        autoComplete="off"
        value={value}
        onChange={(e) => set(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        {...rest}
      />
      {value ? (
        <Icon
          label="검색어 지우기"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            set('')
            inputRef?.current?.focus()
          }}
        >
          <X size={15} />
        </Icon>
      ) : (
        shortcut && <kbd>{shortcut}</kbd>
      )}
    </div>
  )
}
export function EES() {
  return (
    <svg className="logo" viewBox="0 0 32 32" width="31" height="31" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#245bef" />
      <path
        fill="#fff"
        d="M7 8.4C7 7.6 7.6 7 8.4 7H25.5L22 11H7Zm0 5.6h14.8l-3.4 4H7Zm0 7h15l3.5 4H8.4A1.4 1.4 0 0 1 7 23.6Z"
      />
    </svg>
  )
}
export function Side({
  graph,
  largeScope,
  view,
  open,
  pins,
  sys,
  scope,
  close,
  select,
  help,
  purposeMode,
  purposeScope,
  activePurpose,
}) {
  const main = [
    ['graph', '업무 지도', Network],
    ['procedures', '업무 절차', PanelsTopLeft],
    ['tasks', '공통 작업', SquareStack],
    ['tools', '도구', Braces],
    ['map', 'API 관계', Waypoints],
    ['atlas', '전체 업무', Boxes],
  ]
  return (
    <aside className="rail" aria-label="워크스페이스 탐색">
      <div className="brand">
        <button className="home" aria-label="EES Workflow 홈" onClick={() => open('graph')}>
          <EES />
          <span>
            EES <b>Workflow</b>
          </span>
        </button>
        <Icon className="railClose" label="메뉴 닫기" onClick={close}>
          <X />
        </Icon>
      </div>
      <div className="navScroll">
        <nav className="mainNav" aria-label="주 메뉴">
          <h5>워크스페이스</h5>
          {main.map(([key, label, Icon]) => (
            <button
              key={key}
              aria-current={view === key || (view === 'edit' && key === 'procedures') ? 'page' : undefined}
              aria-label={label}
              title={label}
              className={
                'navItem ' + (view === key || (view === 'edit' && key === 'procedures') ? 'selected' : '')
              }
              onClick={() => open(key)}
            >
              <Icon size={19} strokeWidth={1.9} />
              <span>{label}</span>
              {key === 'atlas' && <small>{Object.keys(graph.table).length}</small>}
            </button>
          ))}
        </nav>
        {purposeMode ? (
          <div className="sysnav kSys">
            <h5>업무 목적</h5>
            {Object.entries(categories).map(([id, p]) => {
              const Mark = { setup: SlidersHorizontal, ops: Activity, incident: LifeBuoy }[id]
              return (
                <button
                  key={id}
                  title={p.name}
                  aria-label={p.name + ' 분류 보기'}
                  aria-pressed={activePurpose === 'g-' + id}
                  className={'navItem kp-' + id + (activePurpose === 'g-' + id ? ' tinted' : '')}
                  onClick={() => purposeScope(id)}
                >
                  <Mark size={17} />
                  <span>{p.name}</span>
                  <small>{counts[id]}</small>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="sysnav">
            <h5>{view === 'map' && !largeScope ? '주요 업무 · 시스템' : '시스템'}</h5>
            {Object.keys(SYSTEMS).map((id) => {
              const n = graph.index[id]
              return (
                <button
                  key={id}
                  className={'navItem ' + (sys === id ? 'tinted' : '')}
                  aria-label={id + ' 업무 보기'}
                  title={n.full}
                  onClick={() => scope(sys === id ? 'all' : id)}
                >
                  <span className={'sysdot ' + id}></span>
                  <span>{id}</span>
                  <small>
                    {view === 'map' && !largeScope
                      ? graph.neighbors[id].filter((n) => Object.hasOwn(PROCEDURES, n.id)).length
                      : graph.neighbors[id].length}
                  </small>
                </button>
              )
            })}
          </div>
        )}
        <div className="pins">
          <h5>즐겨찾기</h5>
          {!pins.length && <p>상세 정보에서 별표를 누르면 여기에 표시됩니다.</p>}
          {pins.map((id) => (
            <button
              aria-label={'즐겨찾기 ' + graph.index[id].name}
              title={graph.index[id].name}
              key={id}
              onClick={() => select(id)}
              className="navItem"
            >
              <Glyph node={graph.index[id]} size={16} />
              <span>{graph.index[id].name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="railFoot">
        <button onClick={help} className="railHelp" aria-label="사용법과 단축키">
          <CircleHelp size={17} />
          <span>사용법과 단축키</span>
        </button>
        <div className="profile">
          <span className="avatar">김</span>
          <div>
            <b>김지훈</b>
            <small>설비운영팀</small>
          </div>
        </div>
      </div>
    </aside>
  )
}
export function Modal({ title, children, close, className = '', aside = null }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    d.querySelector('[data-first]')?.focus()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div className="dialogHead">
          <h2>{title}</h2>
          {aside}
          <Icon label="닫기" onClick={close}>
            <X size={19} />
          </Icon>
        </div>
        <div className="dialogContent">{children}</div>
      </section>
    </dialog>
  )
}
export function Help({ close }) {
  return (
    <Modal title="업무 지도 사용법" className="helpModal" close={close}>
      <p>
        업무 대상 연결, 공통 작업 정의와 시도 이력은 이번 시안의 합성 예시입니다. 같은 API를 쓰는 절차들은
        작업 배치에서, 실제로 연결한 입력과 결과는 데이터 흐름에서 확인하세요.
      </p>
      <div className="helper">
        <Network />
        <div>
          <b>업무 지도</b>
          <small>
            업무 목적, 시스템, 업무 대상으로 분류를 바꿔 보세요. 큰 원은 분류, 작은 원은 대표 절차입니다.
            가운데 작업과 이어진 절차를 고르면 입력 출처가 보입니다. 파란 점선은 여러 절차의 사용 건수를
            묶은 선입니다.
          </small>
        </div>
      </div>
      <div className="helper">
        <SquareStack />
        <div>
          <b>공통 작업</b>
          <small>
            동일한 API 버전에 추가 판정이 없으면 기본 작업으로 묶습니다. 배치 비교에서 입력과 결과 사용처를,
            그래프 구조에서 각 연결의 근거를 봅니다.
          </small>
        </div>
      </div>
      <div className="helper">
        <Waypoints />
        <div>
          <b>API 관계</b>
          <small>
            원을 누르면 상세 정보가 열립니다. 빈 곳을 끌어 이동하고 마우스 휠이나 두 손가락으로 확대하세요.
          </small>
        </div>
      </div>
      <div className="helper">
        <Boxes />
        <div>
          <b>전체 업무</b>
          <small>
            소속 지도에서는 시스템과 영역을 펼칩니다. 공유 API에서는 같은 도구를 쓰는 영역을 찾고, 호출한
            작업을 엽니다.
          </small>
        </div>
      </div>
      <div className="helper">
        <Hash />
        <div>
          <b>값 흐름</b>
          <small>
            확대하거나 범례에서 결과 필드를 켜세요. 필드를 고르면 파란 선은 출력 API, 초록 점선은 수신 API를
            가리킵니다. ‘영향 범위 보기’에서 작업별 입력을 확인하세요.
          </small>
        </div>
      </div>
      <div className="helper">
        <Route />
        <div>
          <b>경로 찾기</b>
          <small>두 항목을 선택하면 가장 짧은 관계 경로와 각 연결의 근거를 볼 수 있습니다.</small>
        </div>
      </div>
      <div className="helper">
        <Workflow />
        <div>
          <b>작업의 데이터 연결</b>
          <small>
            절차를 열고 입력을 눌러 출처를 바꿔 보세요. 연결 편집에서는 출력 단자를 입력까지 끌거나 두
            단자를 차례로 누를 수 있습니다.
          </small>
        </div>
      </div>
      <div className="helper">
        <History />
        <div>
          <b>실행 기록 예시</b>
          <small>
            교대 전 설비 점검의 ‘실행 예시’에서 재시도 전후의 결과와 각 작업이 사용한 값을 확인하세요.
          </small>
        </div>
      </div>
      <div className="shortcuts">
        {[
          ['/', '지도 검색'],
          ['+ / −', '확대 · 축소'],
          ['F', '화면 맞춤'],
          ['Esc', '닫기'],
        ].map(([k, l]) => (
          <div key={k}>
            <span>{l}</span>
            <kbd>{k}</kbd>
          </div>
        ))}
      </div>
      <div className="notice">
        54번 시안 · 합성 자료입니다. 저장·실행 안 됨. 편집 내용은 새로고침하면 초기화됩니다.
      </div>
    </Modal>
  )
}
