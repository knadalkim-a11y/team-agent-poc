import { useK } from './model/Kits'
import { EES, Icon, Modal } from './model/common'
import { workspaces, perspectives } from './navigation.js'
import { SaveExample } from './Offline'
import {
  PanelsTopLeft,
  History,
  Braces,
  Star,
  Map,
  CircleHelp,
  Maximize2,
  Minimize2,
  PanelLeft,
  Network,
  Route,
  ScanSearch,
  X,
  ChevronLeft,
  Waypoints,
  FolderTree,
  BookOpenText,
  SquareStack,
  ClipboardList,
  ChevronRight,
} from 'lucide-react'

const symbols = { atlas: Map, procedures: PanelsTopLeft, records: History, tools: Braces }
const glyph = { atlas: Network, home: Waypoints, subjects: ScanSearch, apis: Braces }

export function Side({ section, graph, pins, open, select, close, help, recents }) {
  const nav = useK()
  const ongoing = Object.values(nav.trialState || {}).filter((x) => x && !x.done && !x.archived).length
  const bookmarks = pins.flatMap((id) => (graph.index[id] ? [graph.index[id]] : []))
  const recent = recents.filter((id) => !pins.includes(id) && graph.index[id]).slice(0, 4)
  function link(item, saved) {
    const Mark = item.kind === 'proc' ? ClipboardList : Braces
    return (
      <button
        key={item.id}
        className="navItem sPin"
        aria-label={(saved ? '즐겨찾기 ' : '최근 ') + item.name}
        title={item.name}
        onClick={() => select(item.id)}
      >
        <Mark size={16} />
        <span>{item.name}</span>
      </button>
    )
  }
  return (
    <aside className="rail sRail" aria-label="워크스페이스 탐색">
      <div className="brand">
        <button className="home" aria-label="EES Workflow 홈" onClick={() => nav.atlas('featured')}>
          <EES />
          <span>
            EES <b>Workflow</b>
          </span>
        </button>
        <Icon className="railClose" label="메뉴 닫기" onClick={close}>
          <X size={18} />
        </Icon>
      </div>
      <div className="navScroll">
        <nav className="sMain" aria-label="주 메뉴">
          <h5>워크스페이스</h5>
          {workspaces.map(({ id, name }) => {
            const Mark = symbols[id]
            return (
              <div key={id} className="sEntry">
                {id === 'tools' && <h5>관리</h5>}
                <button
                  className={'navItem ' + (id === section ? 'selected' : '')}
                  aria-current={id === section ? 'page' : undefined}
                  aria-label={name}
                  title={name}
                  onClick={() => open(id)}
                  data-space={id}
                >
                  <Mark size={19} />
                  <span>{name}</span>
                  {id === 'records' && ongoing > 0 && (
                    <b className="v-count" title={'진행 중인 모의 수행 ' + ongoing + '건'}>
                      {ongoing}
                    </b>
                  )}
                </button>
              </div>
            )
          })}
        </nav>
        <div className="pins uFavorites">
          <h5>
            <Star size={13} />
            즐겨찾기
          </h5>
          {bookmarks.map((n) => link(n, true))}
          {!bookmarks.length && <p>절차나 API에 별표를 표시해 두세요.</p>}
        </div>
        {recent.length > 0 && (
          <div className="pins uRecents">
            <h5>최근 열어본 항목</h5>
            {recent.map((id) => link(graph.index[id], false))}
          </div>
        )}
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

export function Help({ close }) {
  return (
    <Modal title="EES Workflow 사용법" className="sHelp" close={close}>
      <p>63번 시안은 합성 자료로 구성했습니다. 이 탭에서 수정한 내용은 새로고침하면 사라집니다.</p>
      <div className="sHelpRows">
        {[
          [
            Map,
            '업무 지도',
            '노드를 눌러 세부 내용을 확인하고 끌어서 배치를 바꾸세요. 빈 곳을 끌면 지도가 움직입니다. 휠이나 두 손가락으로 확대하고 화면 맞춤으로 전체를 볼 수 있습니다.',
          ],
          [
            BookOpenText,
            '업무 절차',
            '작업을 선택해 입력 출처와 완료 기준을 확인하세요. 새 절차는 담당자 작업부터 시작할 수 있습니다.',
          ],
          [
            History,
            '실행 기록',
            '진행 중인 모의 수행을 이어가거나 R041과 이전 게시본의 입력 출처를 대조하세요.',
          ],
          [
            Braces,
            '도구',
            '영향 분석에서 결과 항목을 고르면 자동 입력, 실행 기록과 사람이 확인할 후보를 구분해 볼 수 있습니다.',
          ],
        ].map(([Mark, name, note]) => (
          <div key={name}>
            <Mark size={18} />
            <span>
              <strong>{name}</strong>
              {note}
            </span>
          </div>
        ))}
      </div>
      <div className="sHelpEnd">
        <span>
          <kbd>/</kbd> 검색　 <kbd>Esc</kbd> 닫기
        </span>
        <SaveExample />
      </div>
    </Modal>
  )
}

export function MapHeader({ menu, full, setFull, children = null }) {
  const nav = useK()
  const { mode, lens, pid, subject } = nav.mapContext
  let extra = children
  if (!extra) {
    if (mode === 'home')
      extra = (
        <button className="btn outline sAction" onClick={() => nav.handoff('all', pid)}>
          <Route size={16} />
          인계 경로
        </button>
      )
    if (mode === 'outline' || mode === 'tree' || mode === 'handoff')
      extra = (
        <button className="btn outline sAction" onClick={() => nav.home(pid)}>
          <Waypoints size={16} />
          연결 지도
        </button>
      )
    if (mode === 'bytopic')
      extra = (
        <button className="btn outline sAction" onClick={() => nav.toTopic(subject, pid)}>
          <SquareStack size={16} />
          역할별 절차
        </button>
      )
  }
  return (
    <header className="bar sHeader">
      <Icon label="사이드바 열기 및 접기" className="menuSwitch" onClick={menu}>
        <PanelLeft size={19} />
      </Icon>
      <span className="sep" />
      <h1>업무 지도</h1>
      <nav className="sLenses" aria-label="지도 보기 방식">
        {perspectives.map((t) => {
          const Mark = glyph[t.id]
          return (
            <button
              key={t.id}
              data-lens={t.id}
              aria-current={lens === t.id ? 'page' : undefined}
              onClick={() => nav.perspective(t.id)}
            >
              <Mark size={17} />
              <span>{t.name}</span>
            </button>
          )
        })}
      </nav>
      <div className="push" />
      {extra}
      <Icon label={full ? '기본 화면으로' : '넓게 보기'} onClick={() => setFull(!full)}>
        {full ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
      </Icon>
    </header>
  )
}
export function Breadcrumb({ area = null, system = '' }) {
  const nav = useK()
  const name = area?.system || system
  return (
    <nav className="sLocation" aria-label="업무 위치">
      <button onClick={() => nav.atlas('all')}>
        <FolderTree size={16} />
        전체
      </button>
      <ChevronRight size={13} />
      {area ? (
        <>
          <button onClick={() => nav.atlas(name)}>{name}</button>
          <ChevronRight size={13} />
          <b>{area.name}</b>
        </>
      ) : (
        <b>{name}</b>
      )}
    </nav>
  )
}
export function BackToTool() {
  const nav = useK()
  return (
    <button
      className="sBackTool"
      title="도구로 돌아가기"
      aria-label="도구로 돌아가기"
      onClick={nav.backTool}
    >
      <ChevronLeft size={16} />
      <span>도구</span>
    </button>
  )
}
