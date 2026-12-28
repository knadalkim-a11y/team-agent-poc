import { PickPanel99 } from './Gestures99.jsx'
import React, { useState, useMemo } from 'react'
import {
  Plus,
  Move,
  ArrowRight,
  GitBranch,
  GitMerge,
  CornerDownRight,
  CircleStop,
  Link2,
  ArrowDown,
  ChevronRight,
  Split,
  Trash2,
  MousePointer2,
  CircleCheck,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import {
  Form,
  Callout,
  Button,
  Intro,
  Field,
  Select,
  Summary,
  Chain,
  Warnings,
  forward,
  NextPath,
} from './PanelParts98.jsx'
import { Branch98 } from './Branch98.jsx'
import { Preview98 } from './Preview98.jsx'
import { Data98, Repairs98 } from './Data98.jsx'
import { attempt } from './useDesign98.js'
import {
  slotKey,
  slotFor,
  slotInfo,
  beforeSlot,
  describe,
  wireTo,
  moveOrRemove,
  movable,
  insertAt,
  moveDescription,
  duplicateJob,
} from '../../domain/graph/edit98.js'
import { graphReachable } from '../../domain/graph/routing.js'

function RouteList() {
  const { design: d, f, select } = useFlow()
  const { from, add } = d.data
  const job = f.byJob[from].job,
    branch = job.route.mode === 'branch'
  const exits = job.exits.length ? job.exits : [{ id: 'ok', to: '', text: '완료 후' }]
  return (
    <Form
      title={add ? '추가할 경로 선택' : '분기 편집'}
      foot={
        <Button icon={GitBranch} className="wide98" onClick={() => select(from, 'route')}>
          실행 조건 편집
        </Button>
      }
    >
      <Intro k={from} />
      <p className="small98">
        {add
          ? '작업을 넣을 경로를 선택하세요.'
          : '경로를 선택해 작업을 추가하거나 도착지를 바꿀 수 있어요.'}
      </p>
      <div className="ways98">
        {exits.map((e, i) => (
          <Button key={e.id} onClick={() => d.show('slot', slotFor(job, [e]))}>
            <span>
              <b>{e.text}</b>
              <span>
                <CornerDownRight size={14} />
                {describe(f, e.to)}
              </span>
            </span>
            {add ? <Plus size={16} /> : <ChevronRight size={16} />}
          </Button>
        ))}
      </div>
      <NextPath from={from} />
      {!branch && (
        <Button icon={GitBranch} onClick={() => d.show('branch', { from })}>
          분기 만들기
        </Button>
      )}
    </Form>
  )
}
function SlotPanel() {
  const { design: d, p, f, def, select, setWire } = useFlow()
  const slot = d.data,
    record = slotInfo(f, slot),
    before = slot.kind === 'before'
  const { to, source, job, caption, entries } = record
  const [which, limit] = useState('*')
  const chosen =
    before || which === '*'
      ? slot
      : slotFor(
          job,
          entries.filter((r) => r.exit.id === which).map((r) => r.exit),
        )
  const group = before && entries.length > 1,
    multiple = !before && entries.length > 1
  const scoped = slotInfo(f, chosen)
  const [name, rename] = useState(''),
    [next, pick] = useState(slot.to)
  const all =
    before ||
    (to &&
      new Set(to.incoming.map((r) => r.from)).size === 1 &&
      entries.length === to.incoming.length &&
      which === '*')
  const [parent, place] = useState((before ? to : job).step.node.parent)
  const paths = to && new Set(to.incoming.map((r) => r.from)).size > 1
  const gap = !before && to && to.step.node.parent !== job.step.node.parent
  const suffix = to ? describe(f, to.id) : '여기서 종료'
  const change = next !== slot.to
  const plan = change ? attempt(() => wireTo(def, p, chosen, next)) : null
  function apply() {
    if (change) {
      if (name.trim()) return d.report('작업 추가와 도착지 변경 중 한 가지만 선택하세요.')
      d.connect(chosen, next)
    } else d.run(() => insertAt(def, p, chosen, name, parent), '작업을 추가하고 앞뒤를 연결했어요.')
  }
  const capture = () => {
    d.arm99({ type: 'wire', slot: chosen })
  }
  return (
    <Form
      title={group ? '합류 편집' : before ? '첫 작업 추가' : '경로 편집'}
      submit={apply}
      label={change ? '도착지 변경' : group ? '공통 작업 추가' : '작업 추가'}
      disabled={!!plan?.error}
    >
      {before ? (
        <>
          <Intro k={to.id} kind={group ? '합류하는 작업' : '현재 첫 작업'} />
          {group && (
            <>
              <div className="joins98">
                {entries.map(({ from, exit }, i) => (
                  <div key={i}>
                    <span>{describe(f, from)}</span>
                    <b>{exit.text}</b>
                  </div>
                ))}
              </div>
              <Callout good>어느 경로로 와도 한 번만 실행해요. 종료된 경로는 기다리지 않아요.</Callout>
            </>
          )}
        </>
      ) : (
        <>
          <Intro k={job.id}>
            <Chain parts={[scoped.caption, suffix]} />
          </Intro>
          {multiple && (
            <Select
              label="적용할 조건"
              value={which}
              change={(v) => {
                limit(v)
                pick(slot.to)
              }}
              options={[
                ['*', caption + ' 모두'],
                ...entries.map(({ exit }) => [exit.id, exit.text + '만']),
              ]}
            />
          )}
          <p className="small98">
            {paths || (multiple && which !== '*')
              ? '선택한 조건에만 적용해요. 다른 경로는 그대로 유지해요.'
              : !slot.to
                ? '이 경로에 작업을 추가하면 작업을 마친 뒤 종료해요.'
                : '새 작업을 마치면 기존 도착지로 이어져요.'}
          </p>
        </>
      )}
      {!change && (
        <>
          <Field
            label={group ? '합류 후 함께 할 작업' : '여기에 추가할 작업'}
            aria="새 작업 이름"
            auto
            placeholder="작업 이름 입력"
            value={name}
            change={rename}
          />
          {gap && (
            <Select
              label="추가할 단계"
              value={parent}
              change={place}
              options={[job, to].map((j) => {
                const s = f.byJob[j.id].stage
                return [s.id, s.title]
              })}
            />
          )}
          {name.trim() && (
            <Chain parts={[before ? (group ? '합류' : '시작') : scoped.caption, name, suffix]} />
          )}
        </>
      )}
      {!before && (
        <>
          <div className="section98">
            <Select
              label="연결할 곳"
              value={next}
              change={pick}
              disabled={!!name.trim()}
              options={[...forward(f, job.id), ['', '여기서 종료']]}
            />
            {change && (
              <>
                <Summary
                  items={[
                    ['현재', suffix],
                    ['변경 후', describe(f, next)],
                  ]}
                />
                <Warnings plan={plan} />
              </>
            )}
            {!change && chosen.ids.length === 1 && job.exits.length > 0 && (
              <Button className="text98" icon={MousePointer2} onClick={capture}>
                그래프에서 도착지 선택
              </Button>
            )}
          </div>
          {paths && (
            <Button icon={GitMerge} onClick={() => d.show('slot', beforeSlot(to))}>
              합류 뒤에 공통 작업 추가
            </Button>
          )}
          {job.route.mode === 'branch' ? (
            <Button icon={GitBranch} onClick={() => d.show('routes', { from: job.id })}>
              다른 경로와 조건 보기
            </Button>
          ) : (
            <Button icon={GitBranch} onClick={() => d.show('branch', { from: job.id })}>
              분기 만들기
            </Button>
          )}
        </>
      )}
      {group && (
        <Button className="text98" icon={GitMerge} onClick={() => select(to.id, 'join')}>
          합류 지점으로 전달되는 값 확인
        </Button>
      )}
    </Form>
  )
}
function MovePanel({ remove = false }) {
  const { design: d, def, p, f } = useFlow()
  const { from } = d.data
  const block = movable(p, from)
  const available = d.picks.filter(
    (v) =>
      !block.keys?.has(v.to) &&
      !block.keys?.has(v.from) &&
      !(v.kind === 'before' && block.continuation === v.to),
  )
  const [val, pick] = useState('')
  const slot = available.find((s) => slotKey(s) === val)
  const plan =
    remove || slot ? attempt(() => moveOrRemove(def, p, from, slot, { withBranches: true })) : null
  const task = f.byJob[from].job
  function submit() {
    if (!remove && !slot) return d.report('이동할 위치를 선택하세요.')
    d.run(plan, remove ? '작업을 삭제하고 앞뒤를 연결했어요.' : '선택한 위치로 옮기고 앞뒤를 연결했어요.')
  }
  return (
    <Form
      title={remove ? '작업 삭제' : '위치 이동'}
      label={remove ? (block.split ? '분기와 함께 삭제' : '작업 삭제') : '여기로 이동'}
      submit={submit}
      disabled={!!plan?.error || !!block.error || (!remove && !slot)}
      danger={remove}
    >
      <Intro k={from} kind={remove ? '삭제할 작업' : '옮길 작업'} />
      {block.error ? (
        <Callout warn>{block.error}</Callout>
      ) : (
        <>
          {block.split && (
            <div className="section98">
              <h3>
                함께 {remove ? '삭제' : '이동'}할 작업 {block.inside.length}개
              </h3>
              {block.inside.map((j) => (
                <p key={j.key}>{describe(f, j.key)}</p>
              ))}
            </div>
          )}
          {!remove && (
            <>
              <p className="small98">작업 왼쪽 손잡이를 원하는 연결선이나 + 위로 끌어도 돼요.</p>
              <Select
                label="이동할 위치"
                value={val}
                change={pick}
                options={[
                  ['', '위치 선택'],
                  ...available.map((s) => [slotKey(s), moveDescription(f, s)]),
                ]}
              />
            </>
          )}
          <Summary
            items={[
              [
                remove ? '삭제 후' : '기존 자리',
                task.incoming.length
                  ? task.incoming.map((r) => f.byJob[r.from].no).join(' · ') +
                    ' → ' +
                    describe(f, block.continuation)
                  : '시작 → ' + describe(f, block.continuation),
              ],
              slot && [
                '이동 후',
                slotInfo(f, slot).caption + ' → ' + task.title + ' → ' + describe(f, slot.to),
              ],
            ]}
          />
          <Warnings plan={plan} />
          {!remove && (
            <Button className="text98 red98" icon={Trash2} onClick={() => d.show('remove', { from })}>
              작업 삭제 후 앞뒤 연결
            </Button>
          )}
          {remove && !plan?.error && <Callout warn>삭제한 작업은 실행 취소로 복원할 수 있어요.</Callout>}
        </>
      )}
    </Form>
  )
}
function CopyPanel() {
  const { design: d, def, p, f } = useFlow(),
    { from } = d.data
  const block = movable(p, from)
  const plan = attempt(() => duplicateJob(def, p, from))
  return (
    <Form
      title="분기 복제"
      label="분기 복제"
      submit={() => d.run(plan, '분기와 경로를 복제했어요.')}
      disabled={!!plan.error}
    >
      <Intro k={from} />
      {block.inside && (
        <>
          <p className="small98">
            아래 작업과 조건을 복사해 기존 경로 바로 뒤에 연결해요. 같이 쓰는 합류 작업은 한 번만
            실행해요.
          </p>
          <div className="joins98">
            {block.inside.map((s) => (
              <div key={s.key}>{describe(f, s.key)}</div>
            ))}
          </div>
          <Summary items={[['복제 뒤', describe(f, block.continuation)]]} />
        </>
      )}
      <Warnings plan={plan} />
    </Form>
  )
}
function RestorePanel() {
  const { design: d, f, p, def } = useFlow(),
    { from } = d.data
  const [val, pick] = useState('')
  const included = graphReachable(p)
  const options = d.picks.filter(
    (s) => s.kind === 'edge' && included.has(s.from) && f.byJob[s.from].m < f.byJob[from].m,
  )
  const s = options.find((s) => slotKey(s) === val)
  const plan = s ? attempt(() => wireTo(def, p, s, from)) : null
  return (
    <Form
      title="앞 작업과 연결"
      label="연결 적용"
      submit={() => d.connect(s, from)}
      disabled={!plan || !!plan.error}
    >
      <Intro k={from} kind="도착할 작업" />
      <Select
        label="이 작업으로 이어질 경로"
        value={val}
        change={pick}
        options={[
          ['', '경로 선택'],
          ...options.map((v) => [slotKey(v), describe(f, v.from) + ' · ' + slotInfo(f, v).caption]),
        ]}
      />
      {s && (
        <Summary
          items={[
            ['현재', describe(f, s.to)],
            ['변경 후', describe(f, from)],
          ]}
        />
      )}
      <Warnings plan={plan} />
    </Form>
  )
}
function Confirm() {
  const { design: d, p, f, def } = useFlow()
  const { slot, to } = d.data
  const plan = attempt(() => wireTo(def, p, slot, to))
  const data = slotInfo(f, slot)
  const [repairs, set] = useState([])
  return (
    <Form
      title="연결 변경 확인"
      label="변경 적용"
      submit={() => d.run(repairs.plan || plan, '연결을 변경했어요.')}
      disabled={!!plan.error}
      back={() => d.show('slot', slot)}
    >
      <Intro k={slot.from}>
        <p>{data.caption}</p>
      </Intro>
      <Summary
        items={[
          ['현재', describe(f, slot.to)],
          ['변경 후', describe(f, to)],
        ]}
      />
      <Warnings plan={repairs.plan || plan} />
      <Repairs98 plan={plan} repairs={repairs} set={set} />
      {!!plan.warnings?.length && (
        <p className="small98">연결이 남아 있지 않거나 필수 입력이 빠진 상태에서는 게시할 수 없어요.</p>
      )}
    </Form>
  )
}
function DragPanel() {
  const { design: d, f, p } = useFlow(),
    drag = d.drag
  const wire = drag.type === 'wire',
    s = drag.zone,
    plan = drag.candidate
  const rec = slotInfo(f, wire ? drag.slot : s)
  const block = wire ? null : movable(p, drag.from)
  if (drag.tap) return <PickPanel99 block={block} rec={rec} />
  return (
    <Form title={wire ? '도착지 변경' : '작업 이동'} bare>
      <Intro k={drag.from} kind={wire ? '출발하는 작업' : '옮기는 작업'} />
      {wire && <h3>{rec?.caption}</h3>}
      {s ? (
        <Summary
          items={
            wire
              ? [
                  ['현재', describe(f, drag.slot.to)],
                  ['변경 후', describe(f, s.to)],
                ]
              : [
                  ['위치', rec?.source + ' · ' + rec?.caption],
                  ['옮길 범위', block?.name],
                  ['그다음', describe(f, s.to)],
                ]
          }
        />
      ) : (
        <Callout>
          {wire
            ? '뒤의 작업이나 ‘여기서 종료’ 위에 놓으세요.'
            : '연결선이나 + 버튼 위에 놓으세요. 합류점에 놓으면 모든 경로에 적용돼요.'}
        </Callout>
      )}
      <Warnings plan={plan} />
      {s && !plan?.error && (
        <Callout good>
          {plan?.warnings?.length
            ? '놓은 뒤 변경 내용을 확인하세요.'
            : '여기에 놓으면 앞뒤를 다시 연결해요.'}
        </Callout>
      )}
      <p className="small98">Esc 또는 빈 곳에 놓으면 취소돼요.</p>
    </Form>
  )
}

export function GraphPanel98() {
  const { design: d } = useFlow()
  const show = {
    duplicate: CopyPanel,
    slot: SlotPanel,
    routes: RouteList,
    branch: Branch98,
    move: MovePanel,
    restore: RestorePanel,
    confirm: Confirm,
    preview: Preview98,
    data: Data98,
    remove: MovePanel,
  }
  const Content = show[d.mode]
  return (
    <>
      {Content && (
        <div className="kept92" hidden={!!d.drag}>
          <Content key={d.mode + JSON.stringify(d.data)} remove={d.mode === 'remove'} />
        </div>
      )}
      {d.drag && (
        <div className="kept92">
          <DragPanel />
        </div>
      )}
    </>
  )
}
