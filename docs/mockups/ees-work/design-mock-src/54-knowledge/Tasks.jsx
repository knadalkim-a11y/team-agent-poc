import { useMemo, useState, useEffect, useRef } from 'react'
import { Network, ChevronRight, History, Waypoints, Boxes, CornerDownRight } from 'lucide-react'
import {
  knowledge as k,
  stepLabel,
  byPurpose,
  workflowsFor,
  axesFor,
  scopeUses,
  lenses,
  labelFor,
} from './knowledge'
import { categories } from './plant'
import { bindings } from './model'
import { shiftRun } from './execution'
import { useK, TitleBar, Pick, TaskMark, Purpose, Endpoint, TaskRelated, asFocus } from './Kits'
import { SearchBox, Icon } from './common'
const names = Object.values(categories)
const favorites = ['alarm', 'watchAlarm', 'equipment', 'pm', 'shared_shift', 'state', 'guide', 'history']
const rank = (t) => (favorites.indexOf(t.id) < 0 ? 99 : favorites.indexOf(t.id))
const filterRows = (rows, q) =>
  rows.filter((x) =>
    (labelFor(x.proc) + ' ' + x.proc.name + ' ' + x.job.stageName + ' ' + stepLabel(x))
      .toLowerCase()
      .includes(q.toLowerCase().trim()),
  )
function UseBars({ uses }) {
  const counts = names.map((p) => uses.filter((x) => x.proc.category === p.id).length)
  return (
    <div className="kUseBars" aria-label={names.map((p, i) => p.name + ' ' + counts[i] + '곳').join(', ')}>
      {counts.map((n, i) => (
        <span
          className={'kp-' + names[i].id + (n ? '' : ' vacant')}
          key={i}
          title={names[i].name + ' ' + n + '곳'}
        >
          {n ? names[i].name : '–'}
        </span>
      ))}
    </div>
  )
}
export function TaskLibrary({ menu }) {
  const nav = useK()
  const [q, set] = useState(''),
    [kind, choose] = useState('all'),
    [scope, filter] = useState({}),
    [limit, more] = useState(35),
    [sort, order] = useState('main')
  const scroll = useRef(null)
  const items = useMemo(() => {
    const query = q.trim().toLowerCase()
    const set = k.list
      .filter((t) => t.search.includes(query))
      .map((t) => {
        const uses = scopeUses(t, scope)
        return { t, uses, count: workflowsFor(uses).length, dimensions: axesFor(uses).length }
      })
      .filter((x) => x.count)
    if (sort === 'use') set.sort((a, b) => b.uses.length - a.uses.length)
    else if (sort === 'name') set.sort((a, b) => a.t.name.localeCompare(b.t.name, 'ko'))
    else if (sort === 'proc') set.sort((a, b) => b.count - a.count)
    else set.sort((a, b) => rank(a.t) - rank(b.t) || b.dimensions - a.dimensions || b.count - a.count)
    return set
  }, [scope, q, sort])
  const groups = [
    ['all', '전체', items],
    ['shared', '여러 절차에서 사용', items.filter((x) => x.count > 1)],
    ['repeat', '절차 내 반복', items.filter((x) => x.uses.length > x.count)],
    ['special', '별도 판정', items.filter((x) => !x.t.base)],
  ]
  const shown = groups.find((x) => x[0] === kind)[2]
  useEffect(() => {
    more(35)
    scroll.current?.scrollTo(0, 0)
  }, [kind, scope, q, sort])
  return (
    <div className="view kLibrary">
      <TitleBar menu={menu} title="공통 작업" count={k.list.length + '개 정의'}>
        <button
          className="btn outline"
          disabled={!shown.length}
          onClick={() => nav.graph('task', shown[0].t.id)}
        >
          <Network size={16} />
          지도에서 보기
        </button>
      </TitleBar>
      <div className="kTableScroll" ref={scroll}>
        <div className="kContent">
          <div className="kIntroLine">
            <p>API마다 기본 작업이 있습니다. 별도 완료 기준이 있는 작업은 따로 표시합니다.</p>
          </div>
          <div className="kSteps kLibTabs">
            {groups.map(([id, name, rows]) => (
              <button key={id} aria-pressed={kind === id} onClick={() => choose(id)}>
                {name}
                <b>{rows.length}</b>
              </button>
            ))}
          </div>
          <div className="kLibraryOptions">
            <SearchBox placeholder="작업, API 또는 경로 검색" value={q} set={set} />
            {Object.values(lenses)
              .slice(0, 3)
              .map((l) => (
                <Pick
                  key={l.key}
                  label={l.name}
                  empty={'모든 ' + l.name}
                  chosen={scope[l.key] || ''}
                  items={l.groups}
                  onChange={(v) => filter({ ...scope, [l.key]: v })}
                />
              ))}
            <div className="push" />
            <Pick
              label="작업 정렬"
              chosen={sort}
              onChange={order}
              items={[
                { id: 'main', name: '주요 작업순' },
                { id: 'use', name: '배치 많은 순' },
                { id: 'proc', name: '사용 절차순' },
                { id: 'name', name: '이름순' },
              ]}
            />
          </div>
          <div className="kDefGrid kDefHead">
            <span>작업 정의</span>
            <span>호출 API</span>
            <span>사용 목적</span>
            <span>절차</span>
            <span>배치</span>
            <span />
          </div>
          {shown.slice(0, limit).map(({ t, uses, count }) => (
            <div className="kDefGrid kDefRow" key={t.id}>
              <button onClick={() => nav.compare(t.id)} className="kDefName">
                <TaskMark task={t} />
                <span>
                  <b>{t.name}</b>
                  <small>
                    {t.base ? t.operation.service : '별도 판정 기준'} · v{t.version}
                  </small>
                </span>
              </button>
              <button onClick={() => nav.api(t.api)} className="kDefUrl">
                <b>{t.operation.method}</b>
                <code title={t.operation.path}>{t.operation.path}</code>
              </button>
              <UseBars uses={uses} />
              <button
                className="kNumber"
                aria-label={t.name + ' 사용 절차 ' + count + '개'}
                onClick={() => nav.compare(t.id)}
              >
                {count}
                <span>개 절차</span>
              </button>
              <button
                className="kNumber"
                aria-label={t.name + ' 배치 ' + uses.length + '곳'}
                onClick={() => nav.compare(t.id)}
              >
                {uses.length}
                <span>곳</span>
              </button>
              <div className="kDefMenu">
                <Icon label={t.name + ' 배치 지도'} onClick={() => nav.graph('task', t.id)}>
                  <Network size={17} />
                </Icon>
                <Icon label={t.name + ' 배치 비교'} onClick={() => nav.compare(t.id)}>
                  <ChevronRight size={17} />
                </Icon>
              </div>
            </div>
          ))}
          {limit < shown.length && (
            <button className="kMore" onClick={() => more((n) => n + 35)}>
              더 보기 · {limit} / {shown.length}
            </button>
          )}
          {!shown.length && (
            <div className="kBlank">
              <p>조건에 맞는 작업이 없습니다.</p>
              <button
                className="btn outline"
                onClick={() => {
                  set('')
                  choose('all')
                  filter({})
                }}
              >
                모든 작업 보기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
function Param({ x, i }) {
  const nav = useK()
  const { ref, key, field, from, output } = i
  return (
    <div className="kParam">
      <span className="kColLabel">{field.name}</span>
      <button
        title={key + ' 입력 열기'}
        data-param={key}
        onClick={() => nav.edit(x.proc.id, x.job.id, key)}
      >
        {from ? (
          <>
            <b className="isRef">
              {from.job.no} {from.job.name}
            </b>
            <small>
              <CornerDownRight size={13} />
              {output.name} <code>{ref.key}</code>
            </small>
          </>
        ) : (
          <>
            <b>{bindings[ref.kind]}</b>
            <small>
              <code>{ref.value}</code>
            </small>
          </>
        )}
      </button>
    </div>
  )
}
function Outcome({ x, t }) {
  const nav = useK()
  return (
    <div className="kDest">
      <span className="kColLabel">결과 사용처</span>
      {x.consumers.length ? (
        x.consumers.map((c) => (
          <button key={c.to.id + c.input} onClick={() => nav.edit(x.proc.id, c.to.id, c.input)}>
            <b>
              {c.to.no} {c.to.name}
            </b>
            <small>
              {t.operation.outputs[c.key].name} · <code>{c.input}</code>
            </small>
          </button>
        ))
      ) : (
        <span className="kNone">후속 입력 없음</span>
      )}
    </div>
  )
}
export function Compare({ task: t, back, menu }) {
  const nav = useK()
  const [axis, setAxis] = useState(''),
    [q, search] = useState(''),
    [limit, more] = useState(15)
  const rows = filterRows(
    byPurpose(t.uses).flatMap((x) => x.uses),
    q,
  ).filter((x) => !axis || x.proc.category === axis)
  const api = t.operation,
    fields = Object.entries(api.inputs)
  const different = new Set(
    fields
      .filter(([n]) => new Set(t.uses.map((x) => JSON.stringify(x.job.inputs[n]))).size > 1)
      .map(([n]) => n),
  )
  const ex = rows[0] || t.uses[0]
  const sample = t.uses.find((x) => x.proc.id === 'shift' && shiftRun.byJob.has(x.job.id))
  const [compact, setCompact] = useState(false)
  const keys = compact ? fields.filter(([name]) => different.has(name)) : fields
  return (
    <div className="view kCompare">
      <TitleBar title="작업 배치 비교" menu={menu} back={back}>
        <button
          aria-label="작업 구조"
          className="btn outline kSchema"
          onClick={() => nav.model(ex.proc.id, ex.job.id)}
        >
          <Boxes size={16} />
          <span>그래프 구조</span>
        </button>
        <button
          aria-label="배치 지도"
          className="btn outline kMapJump"
          onClick={() => nav.graph('task', t.id)}
        >
          <Network size={16} />
          <span>배치 지도</span>
        </button>
      </TitleBar>
      <div className="kTableScroll">
        <div className="kContent">
          <div className="kDefinition">
            <div className="kNameBlock">
              <TaskMark task={t} size={22} />
              <div>
                <div className="kFacts">
                  {t.base ? '기본 작업' : '별도 판정 작업'} · v{t.version}
                </div>
                <h2>{t.name}</h2>
              </div>
            </div>
            <Endpoint task={t} />
          </div>
          <p className="kDescription">
            {t.description} {t.rule}
          </p>
          <div className="kCompareMeta">
            <strong>
              {t.pids.length}개 절차 · {t.uses.length}곳
            </strong>
            <UseBars uses={t.uses} />
            <div className="push" />
            {sample && (
              <button className="text" onClick={() => nav.run(sample.job.id)}>
                <History size={15} />
                실행 기록 예시
              </button>
            )}
          </div>
          <div className="kCompareActions">
            <h3>배치별 입력과 결과</h3>
            <div className="push" />
            {t.uses.length > 1 && (
              <Pick
                label="비교할 업무 목적"
                chosen={axis}
                empty="모든 업무 목적"
                items={names.filter((p) => t.axes.includes(p.id))}
                onChange={setAxis}
              />
            )}
            {t.uses.length > 4 && <SearchBox placeholder="절차, 단계, 번호 검색" value={q} set={search} />}
            {fields.length > different.size && t.uses.length > 1 && (
              <button
                type="button"
                className="btn outline"
                aria-pressed={compact}
                onClick={() => setCompact(!compact)}
              >
                {compact ? '모든 입력 보기' : '같은 입력 숨기기'}
              </button>
            )}
          </div>
          <div
            className="kCompareTable"
            style={{
              '--params': keys.length || 0,
              '--columns':
                'minmax(155px,1.35fr) ' +
                keys.map(() => 'minmax(0,1fr)').join(' ') +
                ' minmax(135px,1.14fr) 88px',
            }}
          >
            <div className="kCompGrid kDefHead">
              <span>업무 절차와 배치</span>
              {keys.map(([key, f]) => (
                <span key={key} className={different.has(key) ? 'diff' : ''}>
                  {f.name}
                  <code>{key}</code>
                </span>
              ))}
              <span>결과 사용처</span>
              <span>값 흐름</span>
            </div>
            {rows.slice(0, limit).map((x) => (
              <div className="kCompGrid kCompRow" data-at={x.key} key={x.id}>
                <div className="kPlacement">
                  <Purpose id={x.proc.category} />
                  <span>
                    {x.proc.system} · v{x.proc.version}
                  </span>
                  <button
                    aria-label={x.proc.name + ' ' + stepLabel(x) + ' 열기'}
                    onClick={() => nav.edit(x.proc.id, x.job.id)}
                  >
                    <strong>{x.proc.name}</strong>
                    <small>
                      {x.proc.stages.length > 10 ? x.job.stageName + ' · ' : ''}
                      {stepLabel(x)}
                    </small>
                  </button>
                </div>
                {x.inputs
                  .filter((i) => keys.some(([n]) => i.key === n))
                  .map((i) => (
                    <Param key={i.key} {...{ x, i }} />
                  ))}
                <Outcome x={x} t={t} />
                <button
                  className="kToFlow"
                  aria-label={x.proc.name + ' ' + x.job.no + ' 값 흐름'}
                  onClick={() => nav.graph('flow', t.id, asFocus(x))}
                >
                  <Waypoints size={18} />
                  <span>값 흐름</span>
                </button>
              </div>
            ))}
            {rows.length > limit && (
              <button className="kMore" onClick={() => more((n) => n + 30)}>
                더 보기 · {limit} / {rows.length}
              </button>
            )}
            {!rows.length && <p className="emptyline">일치하는 배치가 없습니다.</p>}
          </div>
          <div className="kCompareNote">
            {different.size > 0 ? (
              <>
                <span className="kDot" />
                {[...different].map((key) => api.inputs[key].name).join(' · ')} 입력 설정이 배치마다
                다릅니다.
              </>
            ) : t.uses.length > 1 ? (
              '입력 설정이 같습니다. 각 배치는 실행할 때마다 결과를 따로 기록합니다.'
            ) : (
              '각 배치에서 호출한 결과는 해당 실행 기록에서 추적합니다.'
            )}
          </div>
          <TaskRelated task={t} onOpen={null} />
        </div>
      </div>
    </div>
  )
}
