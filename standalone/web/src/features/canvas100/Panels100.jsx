import { splicePlan101 } from '../../domain/graph/sheet101.js'
import { Fork101 } from './Fork101.jsx'
import { useState, useEffect, useRef } from 'react'
import {
  X,
  ArrowDown,
  ArrowLeft,
  ArrowDownUp,
  GitBranch,
  MousePointer2,
  Unlink2,
  Ungroup,
  Plus,
  CornerDownRight,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { Field, Select, Value, Button, Callout, Intro } from '../graph/PanelParts98.jsx'
import {
  membership100,
  control100,
  judge100,
  protectedStages,
  hasGuidance100,
} from '../../domain/graph/free100.js'
import { predicates, operators, multiRows } from '../../domain/graph/routing.js'
import { typed } from '../../domain/graph/sim98.js'

function Form100({ title, submit, label, disabled, danger, children, foot, feedback, onEdit }) {
  const { free: a, phone, openPanel } = useFlow()
  const form = useRef(null)
  useEffect(() => {
    const previous = a.panel?.keyboard
    if (!previous) return
    form.current?.querySelector('[aria-label="다음 작업"]')?.focus()
    return () => {
      if (previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [a.panel?.keyboard])
  function exit() {
    a.dismiss()
    if (phone) openPanel(false)
  }
  return (
    <aside className="inspector79 act98 freePanel100" aria-label={title}>
      <div className="hd98">
        <button type="button" title="돌아가기" aria-label="돌아가기" onClick={exit}>
          <ArrowLeft size={17} />
        </button>
        <h2>{title}</h2>
        <button aria-label={title + ' 닫기'} type="button" onClick={exit}>
          <X size={17} />
        </button>
      </div>
      <form
        ref={form}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            exit()
          } else if (a.panel?.keyboard && event.key === 'Enter' && event.target.tagName === 'SELECT') {
            event.preventDefault()
            event.currentTarget.requestSubmit()
          }
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (!disabled) submit?.()
        }}
        onChangeCapture={() => {
          onEdit?.()
          if (submit) a.setEditing(true)
        }}
      >
        <div className="body98">{children}</div>
        {(submit || foot) && (
          <div className={'foot98' + (feedback ? ' routeFoot105' : '')}>
            {feedback}
            {foot || (
              <>
                <Button onClick={exit}>취소</Button>
                <Button danger={danger} primary={!danger} type="submit" disabled={disabled}>
                  {label || '적용'}
                </Button>
              </>
            )}
          </div>
        )}
      </form>
    </aside>
  )
}
function Group100({ keys, group }) {
  const { free: a, f, def, startScope, inlineRun } = useFlow()
  const locked = protectedStages(def)
  const fixed = (key) => locked.has(def.nodes[key]?.parent)
  const keep = group && keys.some(fixed)
  const [title, set] = useState(group?.name || '')
  const [members, check] = useState(() => (group ? keys : keys.filter((k) => !fixed(k))))
  const changed = group && (members.length !== keys.length || members.some((k) => !keys.includes(k)))
  const indices = f.jobs.flatMap(({ job }, i) => (members.includes(job.id) ? [i] : []))
  const split = indices.length > 1 && indices.at(-1) - indices[0] + 1 !== indices.length
  function apply() {
    if (group && changed) {
      a.commit(
        (d) => {
          const kept = new Set(members)
          const merged = keys.filter((x) => !kept.has(x))
          if (merged.length) membership100(d, merged, '')
          membership100(d, members, title)
        },
        members[0],
        '단계 구성을 변경했어요.',
      )
    } else a.saveGroup(members, title, group?.id)
  }
  return (
    <Form100
      title={group ? '단계 관리' : '단계로 묶기'}
      label={group ? '변경 적용' : '단계 만들기'}
      submit={apply}
      disabled={!members.length || !title.trim()}
    >
      <Field label="단계 이름" value={title} change={set} auto={!group} placeholder="예) 현장 조치" />
      <p className="small98">
        {keep
          ? group.parts.some((id) => hasGuidance100(def.nodes[id]))
            ? '작성한 단계 안내를 보존하기 위해 이 단계는 이름만 바꿀 수 있어요.'
            : '실행 조건이나 선행 작업을 유지하기 위해 이 단계는 이름만 바꿀 수 있어요.'
          : locked.size
            ? '안내문이나 실행 조건이 있는 단계의 작업은 옮길 수 없어요.'
            : '함께 볼 작업을 선택하세요. 그룹을 바꿔도 연결과 실행 순서는 유지돼요.'}
      </p>
      <div className="chooseMembers100">
        <h3>작업 {members.length}개 선택</h3>
        {f.jobs.map(({ job: z, no }) => {
          const g = a.findGroup(z.id)
          return (
            <label key={z.id}>
              <input
                type="checkbox"
                checked={members.includes(z.id)}
                disabled={keep || fixed(z.id)}
                onChange={(e) =>
                  check(e.target.checked ? [...members, z.id] : members.filter((x) => x !== z.id))
                }
              />
              <span>{no}</span>
              <b>
                {z.title}
                {!keep &&
                  (fixed(z.id) ? (
                    <small>단계 유지</small>
                  ) : (
                    g && g !== group && <small>{g.name}에서 이동</small>
                  ))}
              </b>
            </label>
          )
        })}
      </div>
      {split && (
        <Callout warn>
          다른 작업이 사이에 있어 이 단계는 GSOP에서 구간별로 표시됩니다. 실행할 때는 전체 절차나 작업
          하나를 선택하세요.
        </Callout>
      )}
      {group && (
        <div className="stack100">
          {inlineRun && group.parts.length === 1 && !changed && (
            <Button
              onClick={() => {
                a.clear()
                startScope('stage', group.keys[0])
              }}
            >
              단계 실행
            </Button>
          )}
          <Button icon={Ungroup} disabled={keep} onClick={() => a.ungroup(group)}>
            단계 풀기
          </Button>
        </div>
      )}
    </Form100>
  )
}
function Remove100({ keys }) {
  const { free: a, f, def } = useFlow()
  const plan = document.documentElement.dataset.layout101 === 'free' ? null : splicePlan101(def, keys)
  const [join, toggle] = useState(true)
  const links = f.jobs.flatMap((j) =>
    j.job.exits.filter((x) => x.to && (keys.includes(x.to) || keys.includes(j.job.id))),
  )
  return (
    <Form100 title="작업 삭제" submit={() => a.erase(keys, join ? plan : null)} danger label="작업 삭제">
      <div className="chooseMembers100">
        {keys.map((k) => (
          <p key={k}>
            {f.byJob[k]?.no} {f.byJob[k]?.job.title}
          </p>
        ))}
      </div>
      {plan && (
        <label className="splice101">
          <input type="checkbox" checked={join} onChange={(e) => toggle(e.target.checked)} />
          <span>
            앞뒤 작업을 바로 연결
            <b>
              {def.nodes[plan.from].name} → {def.nodes[plan.to].name}
            </b>
            {!join && <small>체크를 풀면 앞 작업에서 경로가 끝나요.</small>}
          </span>
        </label>
      )}
      <Callout warn>
        {keys.length}개 작업과 연결선 {links.length}개를 초안에서 삭제합니다. 실행 취소로 되돌릴 수
        있어요.
      </Callout>
    </Form100>
  )
}
function Line100({ from, to, ids, proposed, adding }) {
  const { free: a, f, design, select, p } = useFlow()
  const job = f.byJob[from].job
  const exits = job.exits
  const source = job.route.connection_id
  const [basis, setBasis] = useState(source)
  const canChoose = !adding && job.route.mode === 'next' && job.step.calls.length > 1
  const changed = canChoose && basis && basis !== source
  const rows = exits.length ? exits : [{ id: 'ok', to: '', text: '다음 작업' }]
  const together = adding && ids?.length > 1
  const [which, set] = useState(together ? '' : ids?.length ? ids.join('|') : rows[0].id)
  const ports = which ? which.split('|') : []
  const selected = rows.filter((x) => ports.includes(x.id))
  const orig = selected[0]?.to || ''
  const [dest, point] = useState(proposed || orig)
  const targets = f.jobs.filter((x) => !a.errorFor(from, x.job.id))
  const candidates = targets.map((x) => [x.job.id, x.no + ' ' + x.job.title])
  const spec = { from, ids: ports, to: orig }
  const newJoin = f.byJob[dest]?.job.incoming.some((x) => x.from !== from)
  function redirect() {
    if (changed) {
      a.commit(
        (d) => {
          if (dest !== orig || !d.nodes[from].route) control100(d, from, dest, ports)
          if (d.nodes[from].route.mode === 'next') d.nodes[from].route.connection_id = basis
        },
        from,
        '판단할 API와 다음 경로를 저장했어요.',
      )
      return
    }
    if (dest === orig && !adding) {
      a.dismiss()
      return
    }
    if (adding) {
      a.more(from, spec)
      return
    }
    if (!dest) {
      a.detach(spec)
      return
    }
    if (
      selected.some((x) => x.judge) &&
      exits.some((x) => !ports.includes(x.id) && x.to === dest && x.judge)
    ) {
      a.commit(
        (d) => control100(d, from, dest, ports),
        from,
        '두 판정이 같은 작업으로 가서 한 경로로 정리했어요.',
      )
      return
    }
    a.connect(spec, dest)
  }
  return (
    <Form100
      title={adding ? '추가할 경로 선택' : proposed ? '연결할 조건 선택' : '연결선 설정'}
      label={
        adding
          ? '이 경로에 추가'
          : changed
            ? '연결 변경'
            : dest === orig
              ? '확인'
              : dest
                ? '연결 변경'
                : '여기서 종료'
      }
      submit={redirect}
      disabled={together && !which}
    >
      <Intro k={from} />
      {canChoose && (
        <Select
          label="판단할 API"
          value={basis}
          change={setBasis}
          options={job.step.calls.map((c, i) => [c.l.id, i + 1 + '. ' + c.title])}
        />
      )}
      {together ? (
        <div role="group" aria-label="추가할 경로" className="routeChoice103">
          <strong>언제 새 작업을 실행할까요?</strong>
          <span>같은 선으로 이어진 조건 중에서 선택하세요.</span>
          {rows
            .filter((x) => ids.includes(x.id))
            .map((x) => (
              <button
                type="button"
                aria-pressed={which === x.id}
                key={x.id}
                onClick={() => {
                  set(x.id)
                  point(x.to)
                }}
              >
                {x.text}
              </button>
            ))}
          <button
            type="button"
            aria-pressed={which === ids.join('|')}
            onClick={() => {
              set(ids.join('|'))
              point(to)
            }}
          >
            위 조건 각각에 적용
          </button>
        </div>
      ) : (
        <Select
          label="실행 조건"
          value={which}
          options={[
            ...(ids?.length > 1
              ? [
                  [
                    ids.join('|'),
                    rows
                      .filter((x) => ids.includes(x.id))
                      .map((x) => x.text)
                      .join(' · '),
                  ],
                ]
              : []),
            ...rows.map((x) => [x.id, x.text]),
          ]}
          change={(v) => {
            set(v)
            point(proposed || rows.find((x) => x.id === v)?.to || '')
          }}
        />
      )}
      {(!together || which) && (
        <div className="arrowConnect100">
          <ArrowDown size={16} />
        </div>
      )}
      {together && !which ? null : adding ? (
        <p className="small98">
          {together && (
            <b>
              {ports.length > 1
                ? '위 조건 중 하나라도 해당할 때'
                : '‘' + selected[0].text + '’ 조건에서만'}{' '}
              →{' '}
            </b>
          )}
          {orig ? f.byJob[orig]?.job.title + ' 앞에 새 작업을 넣습니다.' : '선택한 경로 끝에 추가합니다.'}
        </p>
      ) : (
        <Select
          label="다음 작업"
          value={dest}
          options={[['', '여기서 종료'], ...candidates]}
          change={point}
        />
      )}
      {ports.length === 1 && ports[0] === 'empty' && !adding && dest && dest === job.route.next && (
        <Callout>
          0건이어도 다음 작업으로 갑니다. 넘겨줄 행이나 파일이 없으면 해당 API는 호출하지 않아요.
        </Callout>
      )}
      {newJoin && !adding && (
        <Callout good>
          다른 경로도 이 작업으로 이어져요. 선택한 경로가 도착하면 한 번만 실행합니다.
        </Callout>
      )}
      {!adding && (
        <div className="stack100">
          <Button
            icon={MousePointer2}
            onClick={() => {
              a.dismiss()
              a.begin(from, ports, orig)
            }}
          >
            그래프에서 도착지 선택
          </Button>
          <Button icon={Plus} onClick={() => a.more(from, spec)}>
            {orig ? '사이에 작업 추가' : '다음 작업 추가'}
          </Button>
          <Button
            icon={GitBranch}
            onClick={() => {
              a.clear()
              design.show(job.route.mode === 'branch' ? 'routes' : 'branch', { from })
            }}
          >
            {job.route.mode === 'branch' ? '분기 조건 편집' : '분기 만들기'}
          </Button>
          {orig && (
            <Button icon={Unlink2} danger onClick={() => a.detach(spec)}>
              이 연결 끊기
            </Button>
          )}
        </div>
      )}
    </Form100>
  )
}
function Fork100({ from, to, original }) {
  const { free: a, f, p } = useFlow()
  const item = f.byJob[from].job
  const api = item.apis.length > 0
  const [type, choose] = useState(api ? 'api' : 'person')
  const [link, bind] = useState(item.route.connection_id || item.apis.at(-1)?.link)
  const fields = predicates(p, from, { connection_id: link })
  const [field, setField] = useState(fields[0].key)
  const target = fields.find((x) => x.key === field) || fields[0]
  const [op, test] = useState('eq')
  const [value, write] = useState(target.type === 'boolean' ? 'true' : '')
  const [first, setFirst] = useState('조치 필요')
  const [second, setSecond] = useState('정상')
  const [flip, swap] = useState(false)
  const [many, setMany] = useState('any')
  const yes = flip ? original : to,
    no = flip ? to : original
  const disabled =
    type === 'person'
      ? !first.trim() || !second.trim() || first.trim() === second.trim()
      : type === 'api' &&
        (!String(value).trim() ||
          (['number', 'integer'].includes(target.type) && !Number.isFinite(Number(value))))
  function apply() {
    a.commit(
      (d) => {
        const node = d.nodes[from]
        if (type === 'person') judge100(node, yes, no, first, second)
        if (type === 'replace') control100(d, from, to)
        if (type === 'api')
          node.route = {
            mode: 'branch',
            connection_id: link,
            rules: [{ field: target.key, op, value: typed(target, value), match: many, to: yes }],
            otherwise: no,
            empty: item.route.empty || '',
            fail: item.route.fail || '',
          }
      },
      from,
      type === 'replace' ? '연결을 바꿨어요.' : '분기를 연결했어요. 두 경로 중 한 곳으로만 진행합니다.',
    )
  }
  return (
    <Form100
      title="두 번째 연결"
      submit={apply}
      label={type === 'replace' ? '도착지 변경' : '분기 연결'}
      disabled={disabled}
    >
      <Intro k={from} />
      <Select
        label="어떻게 이어갈까요?"
        value={type}
        change={choose}
        options={[
          ...(api ? [['api', 'API 결과에 따라 분기']] : []),
          ['person', '담당자 판정에 따라 분기'],
          ['replace', '기존 선의 도착지만 변경'],
        ]}
      />
      {type === 'replace' ? (
        <Callout>
          ‘{f.byJob[original].job.title}’ 대신 ‘{f.byJob[to].job.title}’으로 이어집니다.
        </Callout>
      ) : (
        <>
          <p className="small98">이미 다음 작업이 있어요. 어떤 경우에 새 경로로 갈지 정하세요.</p>
          {type === 'api' && item.apis.length > 1 && (
            <Select
              label="기준 API"
              value={link}
              change={(v) => {
                bind(v)
                const ft = predicates(p, from, { connection_id: v })[0]
                setField(ft.key)
                test('eq')
                write(ft.type === 'boolean' ? 'true' : '')
              }}
              options={item.apis.map((x) => [x.link, x.title])}
            />
          )}
          <div className="arm98">
            {type === 'person' ? (
              <Field auto label="첫 번째 판정" value={first} change={setFirst} />
            ) : (
              <>
                <Select
                  label="결과 항목"
                  value={target.key}
                  options={fields.map((x) => [x.key, x.label])}
                  change={(v) => {
                    setField(v)
                    test('eq')
                    write(fields.find((x) => x.key === v)?.type === 'boolean' ? 'true' : '')
                  }}
                />
                <div className="compare100">
                  <Select label="비교 방식" value={op} change={test} options={operators(target)} />
                  <Value f={target} value={value} change={write} label="비교 값" placeholder="값 입력" />
                </div>
                {field && multiRows(p, from) && (
                  <Select
                    label="여러 건일 때"
                    options={[
                      ['any', '하나라도 일치'],
                      ['all', '모두 일치'],
                    ]}
                    value={many}
                    change={setMany}
                  />
                )}
              </>
            )}
            <b className="target100">
              <CornerDownRight size={15} />
              {f.byJob[yes].no} {f.byJob[yes].job.title}
            </b>
          </div>
          <Button icon={ArrowDownUp} onClick={() => swap((v) => !v)}>
            두 도착지 바꾸기
          </Button>
          <div className="arm98">
            {type === 'person' ? (
              <Field label="두 번째 판정" value={second} change={setSecond} />
            ) : (
              <b>그 외 결과</b>
            )}
            <b className="target100">
              <CornerDownRight size={15} />
              {f.byJob[no].no} {f.byJob[no].job.title}
            </b>
          </div>
          {type === 'person' && first.trim() === second.trim() && (
            <Callout warn>판정 이름을 다르게 적어 주세요.</Callout>
          )}
          {api && <small className="small98">결과 없음과 호출 실패의 기존 경로는 유지됩니다.</small>}
        </>
      )}
    </Form100>
  )
}
export function FreePanel100() {
  const a = useFlow().free
  const panel = a.panel,
    Part = { group: Group100, remove: Remove100, line: Line100, fork: Fork100 }[panel?.kind]
  if (panel?.kind === 'fork101') return <Fork101 key={panel.from} Frame={Form100} from={panel.from} />
  return Part ? (
    <Part key={[panel.kind, panel.from, panel.to, panel.ids, panel.group?.id].join('~')} {...panel} />
  ) : null
}
