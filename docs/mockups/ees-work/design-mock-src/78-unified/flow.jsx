import { useState, useRef, useEffect } from 'react'
import {
  Play,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  PanelRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Rows3,
  Link2,
  Search,
  Filter,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Braces,
  ShieldCheck,
  FileOutput,
  AlertCircle,
  X,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  UserRoundCheck,
  UserRound,
  Columns3,
  GitMerge,
} from 'lucide-react'
import { IconBtn, Icon, TextBtn, cls, num, SearchBox, Switcher, icons } from './ui.jsx'
import { jobsFor, graphReachable, routed } from './logic78.mjs'
import { displayApi, ops } from './model.mjs'
export function makeFlow(p, d, t) {
  if (p.kind === 'status') {
    const all = jobsFor(p).map((s) => ({
      ...s,
      icon: s.type === 'api' ? Braces : ShieldCheck,
      tone: s.type === 'api' ? 'blue' : 'human',
    }))
    return {
      stages: ['가동 상태 확인', '이상 대응 및 확인'].map((name, i) => ({
        name,
        steps: all.filter((j) => j.stage === i + 1),
      })),
      steps: all,
      links: [],
    }
  }
  const sheet = p.kind === 'sheet',
    raw = p.kind === 'raw',
    out = sheet ? ops[p.op].label : '조치 이력'
  const input = {
    key: 'input',
    no: '1.1',
    title: sheet ? '점검표 가져오기' : raw ? '분석할 로그 준비' : '점검 증빙 첨부',
    icon: icons[p.kind],
    tone: p.kind,
  }
  const lookup = {
    key: 'lookup',
    no: '1.2',
    title: sheet ? out + ' 조회' : '로그 분석',
    icon: Braces,
    tone: 'blue',
  }
  const result = {
    key: 'result',
    no: '2.1',
    title: sheet ? '점검 결과표 만들기' : '오류별 조치 이력 조회',
    icon: sheet ? FileOutput : Braces,
    tone: sheet ? 'sheet' : 'blue',
  }
  const review = {
    key: 'review',
    no: !sheet && !raw ? '2.1' : '2.2',
    title: raw ? '분석 결과 확인 및 인계' : sheet ? '담당자 확인 및 인계' : '점검표 확인 및 인계',
    icon: ShieldCheck,
    tone: 'human',
  }
  const end = p.confirm || p.kind === 'proof' ? [review] : []
  const stages = [
    {
      name: sheet ? '점검 대상 확인' : raw ? '설비 이상 분석' : '점검 자료 준비',
      steps: [input, ...(sheet || raw ? [lookup] : [])],
    },
    {
      name: sheet ? '결과 취합 및 인계' : raw ? '조치 검토 및 인계' : '담당자 검토',
      steps: [...(sheet || raw ? [result] : []), ...end],
    },
  ]
  const links = sheet
    ? [
        {
          from: 'input',
          to: 'lookup',
          title: t.date ? '설비 ID · 기준일' : '설비 ID',
          more: '선별한 행에서 필요한 값만 전달',
        },
        {
          from: 'lookup',
          to: 'result',
          title:
            '보전 이력' === out && p.fields.join('|') === '최근 보전일|조치 내용'
              ? '최근 보전일 · 조치 내용'
              : p.fields.length > 1
                ? p.fields[0] + ' 외 ' + (p.fields.length - 1) + '개'
                : p.fields[0] || '결과 미선택',
          more: '원본 행에 조회 결과 연결',
        },
        {
          from: 'result',
          to: 'review',
          title: p.exportFile ? '점검 결과표.xlsx' : '결과 표',
          more: '담당자가 결과표 확인',
        },
      ]
    : raw
      ? [
          {
            from: 'input',
            to: 'lookup',
            title: '원본 파일 · 설비 ID',
            more: '분석 API에서 파일까지 함께 받음',
          },
          { from: 'lookup', to: 'result', title: '오류 코드', more: '분석 결과의 오류 코드만 전달' },
          { from: 'result', to: 'review', title: '조치 이력', more: '오류 코드별 조치 결과 확인' },
        ]
      : [{ from: 'input', to: 'review', title: p.label, more: '담당자에게만 표시' }]
  if (!p.confirm && p.kind !== 'proof') links.pop()
  if (raw && p.sendReport && p.confirm)
    links.push({
      from: 'lookup',
      to: 'review',
      title: '분석 보고서',
      more: '1.2에서 받은 보고서를 2.2의 담당자에게 직접 전달',
      file: true,
    })
  return { stages, steps: stages.flatMap((s) => s.steps), links }
}
export function Outline({ p, testOne, testStage, flow, current, select, kind, go, close, mobile, create }) {
  const [search, show] = useState(false),
    [query, set] = useState(''),
    [fold, toggle] = useState([])
  const key = query.toLocaleLowerCase().trim()
  const reachable = routed(p) ? graphReachable(p) : null
  const visible = flow.stages.map((s) =>
    s.steps.filter((v) => (v.no + v.title + s.name).toLowerCase().includes(key)),
  )
  return (
    <aside className="outline outline77" aria-label="절차 구성">
      <div className="strip">
        <h2>절차 구성</h2>
        <div className="fill" />
        <IconBtn
          icon={search ? X : Search}
          label={search ? '검색 닫기' : '작업 검색'}
          active={search}
          onClick={() => {
            show(!search)
            set('')
          }}
        />
        {mobile ? (
          <IconBtn icon={X} label="절차 구성 닫기" onClick={close} />
        ) : (
          <IconBtn
            icon={fold.length ? ChevronsUpDown : ChevronsDownUp}
            label={fold.length ? '모든 단계 펼치기' : '모든 단계 접기'}
            onClick={() => toggle(fold.length ? [] : [0, 1])}
          />
        )}
      </div>
      {search && (
        <div className="out-search">
          <SearchBox auto value={query} onChange={set} label="단계, 작업 검색" />
        </div>
      )}
      <div className="tree scroll">
        <p className="tree-count">
          {flow.stages.length}단계 · 작업 {flow.steps.length}개
        </p>
        {flow.stages.map(
          (s, i) =>
            visible[i].length > 0 && (
              <div
                className={cls('tree-stage', s.steps.some((x) => x.key === current) && 'phase')}
                key={s.name}
              >
                <div className="tree-cap">
                  <button
                    type="button"
                    aria-expanded={!!key || !fold.includes(i)}
                    onClick={() => {
                      if (key) set('')
                      toggle(fold.includes(i) ? fold.filter((v) => v !== i) : [...fold, i])
                    }}
                  >
                    <i>{num(i + 1)}</i>
                    {s.name}
                    <span className="fill" />
                    {fold.includes(i) && !key ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                  </button>
                  <IconBtn
                    className="treeTry78"
                    small
                    icon={Play}
                    label={i + 1 + '단계만 시험'}
                    onClick={() => testStage(s.steps[0].key)}
                  />
                </div>
                {(key || !fold.includes(i)) && (
                  <div className="tree-nodes">
                    {visible[i].map((v) => (
                      <div
                        key={v.key}
                        className={cls('treeLine78', reachable && !reachable.has(v.key) && 'orphan78')}
                      >
                        <button
                          type="button"
                          className={cls('tree-node', current === v.key && 'current')}
                          aria-current={current === v.key ? 'step' : undefined}
                          onClick={() => select(v.key)}
                        >
                          <small>{v.no}</small>
                          {v.title}
                          {reachable && !reachable.has(v.key) && (
                            <span title="전체 절차에서 연결되지 않은 작업" className="orphanMark78">
                              미연결
                            </span>
                          )}
                        </button>
                        <IconBtn
                          small
                          className="treeTry78"
                          label={v.no + ' ' + v.title + '만 시험'}
                          icon={Play}
                          onClick={() => testOne(v.key)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ),
        )}
        {!visible.flat().length && <div className="empty77">검색 결과가 없습니다.</div>}
      </div>
      <div className="caseFoot77">
        <div className="row77">
          <b>연습할 업무 절차</b>
          <div className="fill" />
          <TextBtn onClick={create}>새로 시작</TextBtn>
        </div>
        <Switcher kind={kind} go={go} compact />
      </div>
    </aside>
  )
}
function Body({ v, p, d, t, r }) {
  const sheet = p.kind === 'sheet',
    raw = p.kind === 'raw'
  if (v.key === 'input') {
    if (sheet)
      return (
        <>
          <span className="nodeLine77">
            <FileSpreadsheet size={15} />
            <span className="ellipsis77">{d.book?.name || '수행 시 엑셀 또는 CSV 선택'}</span>
            <span className="sep77">·</span>
            {p.sheet}
            <span className="fill" />
            <span className="muted77">{t.all.length}행</span>
          </span>
          <span className="band77">
            <Filter size={14} />
            <span className="ellipsis77">{p.filter ? p.filter + ' = ' + p.equals : '모든 행 사용'}</span>
            <span className="fill" />
            <b>
              {t.all.length}행 중 {t.rows.length}행
            </b>
          </span>
        </>
      )
    return (
      <>
        <span className="nodeLine77">
          <Paperclip size={15} />
          <span className="ellipsis77">
            {d.files[0]?.name || '수행 시 파일 선택'}
            {d.files.length > 1 && ' 외 ' + (d.files.length - 1) + '개'}
          </span>
          <span className="fill" />
          {d.files.length}개
        </span>
        <span className="band77">
          <UserRound size={15} />
          {raw ? (
            <>
              설비 ID<span className="sep77">·</span>
              <b>{d.equipment || '수행자가 입력'}</b>
            </>
          ) : (
            <>
              담당자 확인용
              <span className="fill" />
              API 전송 없음
            </>
          )}
        </span>
      </>
    )
  }
  if (v.key === 'lookup') {
    return (
      <>
        <span className="nodeLine77">
          <Corner />
          <span className="ellipsis77">{displayApi(p)}</span>
          <span className="fill" />
          <span className="smallCall77">{sheet ? t.number + '회 조회' : r.number + '회 분석'}</span>
        </span>
        {sheet ? (
          <span className="nodeLine77">
            <Columns3 size={14} />
            <span className="ellipsis77">{p.fields.join(' · ') || '받을 결과 선택'}</span>
            <span className="fill" />
            <span className="soft77">{t.valid.length}행에 연결</span>
          </span>
        ) : (
          <span className="nodeLine77">
            <Columns3 size={15} />
            오류 코드 · 분석 보고서
            <span className="fill" />
            {r.codes.length}개 코드
          </span>
        )}
      </>
    )
  }
  if (v.key === 'result')
    return sheet ? (
      <>
        <span className="nodeLine77">
          <GitMerge size={15} />
          원본 행에 {ops[p.op].label} 붙이기
          <span className="fill" />
          <span className="soft77">{p.exportFile ? 'XLSX' : '표'}</span>
        </span>
      </>
    ) : (
      <>
        <span className="nodeLine77">
          <Corner />
          오류별 과거 조치 조회
          <span className="fill" />
          <span className="smallCall77">{r.codes.length}회 조회</span>
        </span>
        <span className="nodeLine77">
          <Columns3 size={15} />
          원인 · 조치 방법
        </span>
      </>
    )
  return (
    <span className="nodeLine77">
      <UserRoundCheck size={16} />
      {p.kind === 'proof' ? '첨부 파일 확인' : sheet ? '점검 결과 대조' : '조치 방법 검토'}
      {p.attach && ' · 증빙 첨부'}
      {raw && p.sendReport && ' · 분석 보고서 인계'}
    </span>
  )
}
function Corner() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
      <path d="M3 2v6q0 3 3 3h6" stroke="currentColor" fill="none" strokeWidth="1.3" />
    </svg>
  )
}
function Wire({ link, show, choose, between = false }) {
  return (
    <div className={cls('wire77', between && 'between77')}>
      <span className="order77" aria-hidden="true" />
      {show && link && (
        <button
          type="button"
          className="edge77"
          title={link.more + ' · 전달값 보기'}
          onClick={(e) => {
            e.stopPropagation()
            choose(link)
          }}
        >
          <svg
            width="34"
            height="42"
            viewBox="0 0 34 42"
            fill="none"
            aria-hidden="true"
            preserveAspectRatio="none"
          >
            <path d="M5 0 V8 C5 22 28 20 28 33 V40 M24 36 l4 4 4-4" />
            <circle cx="5" cy="2" r="2.6" fill="white" />
          </svg>
          <span>{link.title}</span>
        </button>
      )}
    </div>
  )
}
export function Canvas({
  flow,
  p,
  d,
  t,
  r,
  select,
  current,
  left,
  toggleLeft,
  toggleRight,
  right,
  focus,
  toggleFocus,
  open,
  selectLink,
  testOne,
  links,
  showLinks,
  collapsed,
  compact,
}) {
  const [fold, hide] = useState([])
  const board = useRef(null),
    root = useRef(null)
  const report = flow.links.find((l) => l.file)
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    const el = board.current?.querySelector('[data-task="' + current + '"]')
    if (!el) return
    const wrap = board.current.getBoundingClientRect(),
      rect = el.getBoundingClientRect()
    if (rect.top < wrap.top || rect.bottom > wrap.bottom) {
      if (current === 'input') board.current.scrollTop = 0
      else el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
  }, [current, stamp])
  useEffect(() => {
    const group = flow.stages.findIndex((s) => s.steps.some((v) => v.key === current))
    if (fold.includes(group)) {
      hide((v) => v.filter((n) => n !== group))
      setStamp((x) => x + 1)
    }
  }, [current])
  return (
    <section className="canvas-area canvas77" aria-label="작업 흐름">
      <div className="strip canvas-bar">
        <IconBtn icon={PanelLeft} label={left ? '절차 구성 숨기기' : '절차 구성 열기'} onClick={toggleLeft} />
        <h2>작업 흐름</h2>
        <div className="fill" />
        <TextBtn className="muted77 compactBtn77" icon={Rows3} onClick={() => compact(!collapsed)}>
          {collapsed ? '자세히' : '간단히'}
        </TextBtn>
        <button
          type="button"
          role="switch"
          aria-checked={links}
          className={cls('show-links', links && 'on')}
          onClick={() => showLinks(!links)}
        >
          <Link2 size={15} />
          결과 연결
          <span className="mini-toggle">
            <i />
          </span>
        </button>
        {!right && !focus && <IconBtn label="작업 설정 열기" icon={PanelRight} onClick={toggleRight} />}
        <IconBtn
          className="focusBtn77"
          icon={focus ? Minimize2 : Maximize2}
          label={focus ? '작업 흐름 축소' : '작업 흐름 확대'}
          onClick={toggleFocus}
        />
      </div>
      <div className="canvas-scroll scroll" ref={board}>
        <div ref={root} className={cls('path77', collapsed && 'isShort', links && report && 'withReport77')}>
          {links && report && !fold.length && (
            <DirectTransfer root={root} l={report} onClick={() => selectLink(report)} />
          )}
          {flow.stages.map((s, i) => (
            <div className="stage77" key={i}>
              <button
                type="button"
                className="stageLabel77"
                aria-expanded={!fold.includes(i)}
                onClick={() => hide(fold.includes(i) ? fold.filter((n) => n !== i) : [...fold, i])}
              >
                <span>{num(i + 1)}</span>
                <b>{s.name}</b>
                {fold.includes(i) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <small>작업 {s.steps.length}개</small>
                <i />
              </button>
              {!fold.includes(i) &&
                s.steps.map((v, j) => {
                  const link = flow.links.find((l) => !l.file && l.from === v.key),
                    selected = current === v.key
                  const nextStage = j === s.steps.length - 1
                  return (
                    <div key={v.key} className="unit77">
                      <div className={cls('job77', selected && 'active77', 'testable78')}>
                        <button
                          type="button"
                          className="jobMain77"
                          data-task={v.key}
                          aria-pressed={selected}
                          onClick={() => select(v.key)}
                        >
                          <span className="jobHead77">
                            <Icon icon={v.icon} tone={v.tone} />
                            <span className="no77">{v.no}</span>
                            <b>{v.title}</b>
                            <span className="fill" />
                            {(v.key === 'input' || v.key === 'review') && (
                              <span className="type77">
                                {v.key === 'input' ? '파일 입력' : '담당자 확인'}
                              </span>
                            )}
                            <ChevronRight className="go77" size={16} />
                          </span>
                          {!collapsed && (
                            <span className="jobBody77">
                              <Body v={v} p={p} d={d} t={t} r={r} />
                            </span>
                          )}
                        </button>
                        <IconBtn
                          small
                          className="fileTest78"
                          icon={Play}
                          label={v.no + ' 작업만 시험'}
                          onClick={() => testOne(v.key)}
                        />
                        {v.key === 'lookup' && !collapsed && p.kind === 'sheet' && t.error && (
                          <button
                            type="button"
                            className="quickFix77"
                            onClick={() =>
                              !p.fields.length ? select('lookup') : open(t.missing.length ? 'issues' : 'grid')
                            }
                          >
                            <AlertCircle size={15} />
                            <span className="ellipsis77">
                              {t.schemaError ||
                                (t.missing.length
                                  ? t.missing.length === 1
                                    ? '원본 ' + t.missing[0].line + '번째 줄 · ' + t.missing[0].issue
                                    : t.missing.length + '행 · 입력 확인 필요'
                                  : t.error)}
                            </span>
                            <span className="fill" />
                            확인
                            <ChevronRight size={13} />
                          </button>
                        )}
                      </div>
                      {link && (!nextStage || !fold.includes(i + 1)) && (
                        <Wire link={link} show={links} between={nextStage} choose={selectLink} />
                      )}
                    </div>
                  )
                })}
            </div>
          ))}
        </div>
      </div>
      <footer className="canvasFoot77">
        <span>
          <i className="legend77" />
          작업 순서
        </span>
        <button type="button" onClick={() => open('edges')}>
          <i className="legend77 blue" />
          결과 전달 {flow.links.length}개<ChevronRight size={13} />
        </button>
        <div className="fill" />
        {p.kind === 'sheet' && t.missing.length > 0 ? (
          <TextBtn icon={AlertCircle} className="amber" onClick={() => open('issues')}>
            확인할 행 {t.missing.length}개
          </TextBtn>
        ) : (
          <TextBtn icon={SlidersHorizontal} onClick={() => select(current)}>
            작업 설정
          </TextBtn>
        )}
      </footer>
    </section>
  )
}
function DirectTransfer({ root, l, onClick }) {
  const [pos, draw] = useState(null)
  useEffect(() => {
    const container = root.current
    if (!container) return
    const card = (key) => container.querySelector('[data-task="' + key + '"]')?.closest('.job77')
    const from = card(l.from),
      to = card(l.to)
    if (!from || !to) return
    function resize() {
      const rect = container.getBoundingClientRect(),
        start = from.getBoundingClientRect(),
        end = to.getBoundingClientRect()
      const x = start.right - rect.left + 1,
        y = start.bottom - rect.top - 25,
        x2 = end.right - rect.left + 1,
        y2 = end.top - rect.top + 23,
        outer = rect.width - 5,
        bend = Math.min(10, (outer - x) * 0.6)
      draw({
        x,
        y,
        x2,
        y2,
        outer,
        bend,
        width: rect.width,
        height: rect.height,
        top: end.top - rect.top - 31,
      })
    }
    resize()
    const observer = new ResizeObserver(resize)
    for (const e of [from, to, container]) observer.observe(e)
    return () => observer.disconnect()
  }, [root, l.from, l.to])
  if (!pos) return null
  const { x, y, x2, y2, bend: b, outer, width, height, top } = pos
  return (
    <>
      <svg className="reportWire77" width={width} height={height} aria-hidden="true">
        <path
          d={
            'M' +
            x +
            ' ' +
            y +
            ' H' +
            (outer - b) +
            ' Q' +
            outer +
            ' ' +
            y +
            ' ' +
            outer +
            ' ' +
            (y + b) +
            ' V' +
            (y2 - b) +
            ' Q' +
            outer +
            ' ' +
            y2 +
            ' ' +
            (outer - b) +
            ' ' +
            y2 +
            ' H' +
            x2 +
            ' m5 -4 l-5 4 5 4'
          }
          fill="none"
        />
        <circle cx={x} cy={y} r="3" fill="white" />
      </svg>
      <button type="button" className="reportTag77" style={{ top }} title={l.more} onClick={onClick}>
        <FileText size={13} />
        {l.title}
      </button>
    </>
  )
}
