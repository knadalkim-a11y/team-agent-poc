import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Braces, Check, CircleCheck, Play, RotateCcw, UserRound } from 'lucide-react'
import { Tabs, useWork } from '../shared.jsx'
import { lessons } from '../routes.js'
import { defaults, hours, lessonsById, loadExample, period, team } from './plans.js'
import './practice.css'

const tabs = lessons.map((id) => [id, lessonsById[id].tab || lessonsById[id].title])
const checks = ['전산 기록 확인 요청', '현장 점검 여부 확인', '인수인계 때 재확인']

function Choice({ label, value, items, display = String, onChange }) {
  return (
    <label className="exField">
      {label}
      <select value={value} onChange={(e) => onChange(items[e.target.selectedIndex])}>
        {items.map((v) => (
          <option value={v} key={v}>
            {display(v)}
          </option>
        ))}
      </select>
    </label>
  )
}

function Conditions({ id, options, set }) {
  return (
    <div className="exConditions">
      {id === 'rooms' ? (
        <>
          <Choice
            label="참석 인원"
            value={options.people}
            items={[2, 4, 6, 8, 10, 12]}
            display={(v) => v + '명'}
            onChange={(people) => set({ people })}
          />
          <Choice
            label="회의 시간"
            value={options.hour}
            items={hours}
            display={period}
            onChange={(hour) => set({ hour })}
          />
        </>
      ) : (
        <>
          <Choice
            label="생산 라인"
            value={options.line}
            items={['A', 'B']}
            display={(v) => v + '라인'}
            onChange={(line) => set({ line })}
          />
          <Choice
            label="근무조"
            value={options.shift}
            items={['day', 'night']}
            display={team}
            onChange={(shift) => set({ shift })}
          />
        </>
      )}
    </div>
  )
}

function Stage({ number, title, task, children, done, current }) {
  const Icon = number === 1 ? Braces : UserRound
  return (
    <li className={done ? 'done' : ''} aria-current={current ? 'step' : undefined}>
      <h3>
        <span>{done ? <Check size={15} aria-label="완료" /> : '0' + number}</span>
        {title}
      </h3>
      <div className="exJob">
        <h4>
          <Icon size={16} />
          <small>{number}.1</small>
          {task}
          {done && <CircleCheck size={15} />}
        </h4>
        {children}
      </div>
    </li>
  )
}

function counts(id, data) {
  const { rows, selected, matches } = data
  const size = selected.length
  switch (id) {
    case 'rooms':
      return [
        rows.length + '곳 조회',
        size + '곳 선별',
        matches.length ? '빈 방 ' + matches.length + '곳' : '빈 방 없음',
      ]
    case 'equipment':
      return [
        rows.length + '대 조회',
        size + '대 가동',
        matches.length ? '기록 없음 ' + matches.length + '대' : '모두 기록 있음',
      ]
    case 'alarms':
      return [rows.length + '건 조회', size + '건 선별', '조치 방법 ' + size + '건']
    case 'lots':
      return [rows.length + '개 조회', size + '개 선별', '검토 대상 ' + size + '개']
  }
}

function Steps({ id, options, data, step }) {
  const [open, setOpen] = useState(false)
  const spec = lessonsById[id]
  const size = data?.selected.length
  const method = {
    rooms: options.hour + '시 예약 현황을 회의실별로 조회',
    equipment: team(options.shift) + ' 점검 기록을 설비별로 조회',
    alarms: '설비 ID와 알람 코드로 조치 방법 확인',
    lots: '선별한 LOT별 검토 방법 확인',
  }[id]
  const none = data && !data.matches.length
  const follow = none ? (id === 'rooms' ? '다른 시간 찾기' : '조회 결과 확인') : spec.follow
  const reviewed = step >= (spec.decisions ? 2 : 1)
  return (
    <>
      <div className="exCompact">
        <small>{spec.decisions ? spec.ruleText(options) : spec.first + ' → ' + spec.second}</small>
        <button
          className="link"
          aria-controls="practice-flow"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? '절차 접기' : '절차 보기'}
        </button>
      </div>
      <ol className="exFlow" id="practice-flow" aria-label="단계와 작업">
        <Stage number={1} title={spec.stage} task={spec.task} done={reviewed} current={!reviewed}>
          {spec.decisions && <small>조회 API 2개 · 담당자 확인</small>}
          {(!spec.decisions || !reviewed) && (
            <ol className="exChain" aria-label="연결된 연습용 API">
              <li>
                <b>{spec.first}</b>
                <small>{spec.ruleText(options)}</small>
                {size > 0 && <strong>{data.selected.map((r) => r.label).join(', ')}</strong>}
              </li>
              <li>
                <b>{spec.second}</b>
                <small>{method}</small>
                {data && <strong>{size ? counts(id, data)[2] : '조회할 대상 없음'}</strong>}
              </li>
            </ol>
          )}
        </Stage>
        <Stage
          number={2}
          title={spec.decisions ? '후속 조치' : '담당자 확인'}
          task={follow}
          done={step === 3}
          current={reviewed && step !== 3}
        >
          <small>
            {none ? (id === 'rooms' ? '참석 인원이나 시간 변경' : '추가 확인 대상 없음') : spec.manual}
          </small>
        </Stage>
      </ol>
    </>
  )
}

function Trace({ spec, data, selected }) {
  const [label, setLabel] = useState(
    selected || data.matches[0]?.label || data.selected[0]?.label || data.rows[0]?.label,
  )
  const target = data.rows.find((r) => r.label === label)
  if (!target) return null
  return (
    <details className="exTrace">
      <summary>API 연결 보기 · {spec.mapping} 전달</summary>
      <div>
        <Choice
          label="조회 대상"
          items={data.rows.map((r) => r.label)}
          value={label}
          onChange={setLabel}
        />
        <div>
          <b>1. {spec.first} 결과</b>
          <p>{spec.sourceText(target.item)}</p>
          <p>선별 조건 · {data.ruleText}</p>
          <code>GET /api/practice/{data.source}</code>
          <details>
            <summary>전체 응답 보기</summary>
            <pre className="exRaw" tabIndex={0} role="region" aria-label="첫 번째 API 응답">
              {JSON.stringify(data.first, null, 2)}
            </pre>
          </details>
        </div>
        {target.eligible ? (
          <div>
            <b>2. {spec.second} 입력</b>
            <p>
              {spec.mapping}를 한 건씩 전달해 총 {data.selected.length}회 조회했습니다.
            </p>
            {Object.entries(data.inputs).map(([key, src]) => (
              <div className="exWire" key={key}>
                <code>{src.result?.field || '조건에서 지정'}</code>
                <ArrowRight size={13} />
                <code>
                  {key} = {String(target.values[key])}
                </code>
              </div>
            ))}
            <code>GET /api/practice/{target.path}</code>
            <b>3. 조회 결과</b>
            <p>{spec.replyText(target.reply)}</p>
            <details>
              <summary>응답 데이터 보기</summary>
              <pre className="exRaw">{JSON.stringify(target.reply, null, 2)}</pre>
            </details>
          </div>
        ) : (
          <p>선별 조건에 맞지 않아 두 번째 API는 호출하지 않았습니다.</p>
        )}
      </div>
    </details>
  )
}

function Table({ title, headers, rows }) {
  return (
    <table aria-label={title}>
      <thead>
        <tr>
          {headers.map((k) => (
            <th scope="col" key={k}>
              {k}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ label, cells, tone, check }) => (
          <tr key={label} className={tone}>
            {cells.map((cell, i) => (
              <td key={headers[i]}>
                {check && i === 2 && <Check size={14} />}
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Results({ id, options, data }) {
  const spec = lessonsById[id]
  const room = id === 'rooms'
  const equipment = id === 'equipment'
  const columns = spec.columns.slice()
  if (room) columns[2] = options.hour + '시 예약 현황'
  if (equipment) columns[2] = team(options.shift) + ' 점검 기록'
  const rows = (spec.match ? data.rows : data.selected).map((r) => {
    const match = data.matches.includes(r)
    return {
      label: r.label,
      cells: [id === 'alarms' ? r.item.eqId : r.label, ...spec.detail(r.item, r.reply)],
      tone: !r.eligible ? 'skip' : match && room ? 'free' : match && equipment ? 'missing' : '',
      check: match && room,
    }
  })
  return <Table title={spec.task} headers={columns} rows={rows} />
}

function Footer({ children, primary, onNext, Icon = ArrowRight }) {
  return (
    <div className="exFoot">
      {children}
      <button className="btn primary" onClick={onNext}>
        <Icon size={15} />
        {primary}
      </button>
    </div>
  )
}

function Exercise({ id, options, change, data, restart, step, setStep, condition }) {
  const spec = lessonsById[id]
  const room = id === 'rooms'
  const equipment = id === 'equipment'
  const [chosen, choose] = useState(data.matches[0]?.label)
  const [decisions, decide] = useState({})
  const [decision, setDecision] = useState(spec.decisions?.[0])
  const [plan, setPlan] = useState(spec.plans?.[0])
  const { go } = useWork()
  const focus = useRef(null)
  const previous = useRef(step)
  useLayoutEffect(() => {
    if (previous.current === step) return
    previous.current = step
    focus.current?.focus({ preventScroll: true })
    focus.current?.scrollIntoView({ block: 'nearest' })
  }, [step])
  const action = (r) => decisions[r.label] ?? (r.reply.paperTime ? checks[0] : checks[1])
  const size = data.selected.length
  const [total, filtered, result] = counts(id, data)
  const none = !data.matches.length
  const next = lessons[(lessons.indexOf(id) + 1) % lessons.length]
  const alternative = hours[(hours.indexOf(options.hour) + 1) % hours.length]
  const title = [
    room ? '회의실 조회 결과' : equipment ? '점검 기록 조회 결과' : '결과 미리보기',
    spec.match ? spec.follow : '담당자 확인',
    room ? '안내문 미리보기' : equipment ? '후속 조치 확인' : spec.follow,
    '실습 완료',
  ][step]
  const intro = {
    rooms:
      '정원이 ' + options.people + '명 이상인 회의실 ' + size + '곳의 번호를 예약 조회 API에 넘겼습니다.',
    equipment: none
      ? '가동 중인 설비에 모두 점검 기록이 있습니다.'
      : '가동 설비 ' +
        size +
        '대의 번호를 점검 이력 API에 넘겼습니다. 기록이 없는 설비는 현장 점검표와 대조합니다.',
    alarms: '같은 알람 코드라도 설비에 따라 조치 방법이 다릅니다. 설비 ID와 알람 코드를 함께 넘깁니다.',
    lots: '각 LOT의 측정 온도를 해당 LOT의 상한과 하한에 비교합니다. 범위를 벗어난 LOT만 검토합니다.',
  }[id]
  return (
    <section className="exOutput" aria-label="실습 결과">
      <div className="exBetween">
        <h2 tabIndex={-1} ref={focus}>
          {title}
        </h2>
        <span className={step === 3 ? 'exLabel' : step === 1 ? 'exBadge review' : 'exBadge'}>
          {
            [
              '예시 데이터',
              spec.decisions ? '확인 대기' : '담당자 확인',
              spec.decisions ? '직접 수행' : '연습용',
              '2개 단계 완료',
            ][step]
          }
        </span>
      </div>
      {(step !== 1 || spec.decisions) && (
        <div className="exCounts" role="status">
          {total}
          <ArrowRight />
          {filtered}
          <ArrowRight />
          <b className={(room && none) || (equipment && !none) ? 'attention' : ''}>{result}</b>
        </div>
      )}
      {step > 0 && condition && <small>{condition}</small>}
      {(step === 0 || (step === 1 && !spec.match)) && <Results {...{ id, options, data }} />}
      {step === 0 && (
        <>
          {room && none ? (
            <p className="exWarn">
              이 시간에는 {options.people}명이 들어갈 수 있는 빈 회의실이 없습니다.
            </p>
          ) : (
            <p>{intro}</p>
          )}
          <Trace {...{ spec, data }} />
          {room && none ? (
            <Footer primary={alternative + '시로 변경'} onNext={() => change({ hour: alternative })}>
              <small>실제 예약 없음</small>
            </Footer>
          ) : (
            <Footer
              primary={
                room
                  ? '회의실 고르기'
                  : equipment
                    ? none
                      ? '결과 확인'
                      : '점검표 대조하기'
                    : '예시로 해보기'
              }
              Icon={Play}
              onNext={() => setStep(none ? 3 : 1)}
            >
              <small>{room ? '실제 예약 없음' : '실제 시스템 연결 없음'}</small>
            </Footer>
          )}
        </>
      )}
      {step === 1 && (
        <>
          {room ? (
            <fieldset className="exRooms">
              <legend>사용 가능한 회의실</legend>
              {data.matches.map(({ label, item }) => (
                <label key={label}>
                  <input
                    type="radio"
                    name="room"
                    checked={label === chosen}
                    onChange={() => choose(label)}
                  />
                  <b>{label}</b>정원 {item.capacity}명<small>사용 가능</small>
                </label>
              ))}
            </fieldset>
          ) : equipment ? (
            <>
              <p>
                전산에 기록이 없는 {data.matches.length}대입니다. 현장 점검표를 보고 다음에 할 일을
                선택하세요.
              </p>
              {data.matches.map((r) => (
                <Choice
                  key={r.label}
                  label={
                    <span className="exBetween">
                      <b>{r.label}</b>
                      <small>
                        점검표 · {r.reply.paperTime ? r.reply.paperTime + ' 기록 있음' : '기록 없음'}
                      </small>
                    </span>
                  }
                  items={checks}
                  value={action(r)}
                  onChange={(v) => decide({ ...decisions, [r.label]: v })}
                />
              ))}
            </>
          ) : (
            <>
              <p>{spec.question}</p>
              <Choice
                label="담당자 판단"
                value={decision}
                items={spec.decisions}
                onChange={setDecision}
              />
              <Trace {...{ spec, data }} />
            </>
          )}
          <Footer
            primary={room ? '안내문 보기' : equipment ? '확인 내용 보기' : '확인하고 계속'}
            onNext={() => setStep(2)}
          >
            <button className="btn plain" onClick={() => setStep(0)}>
              {spec.match ? '조건 변경' : '미리보기로'}
            </button>
          </Footer>
        </>
      )}
      {step >= 2 && (
        <>
          {room ? (
            <div className="exMessage">
              <b>
                <UserRound size={16} /> 회의 안내문
              </b>
              <p>
                오늘 회의는 <b>{chosen}</b>에서 열립니다.
                <br />
                시간은 {period(options.hour)}이고, 참석자는 {options.people}명입니다.
              </p>
            </div>
          ) : equipment ? (
            none ? (
              <p>가동 설비 {size}대에 모두 기록이 있어 점검표를 대조할 대상이 없습니다.</p>
            ) : (
              data.matches.map((r) => (
                <div className="exBetween exDecision" key={r.label}>
                  {r.label}
                  <b>{action(r)}</b>
                </div>
              ))
            )
          ) : (
            <>
              <p className="exMessage">담당자 확인 · {decision}</p>
              {step === 2 ? (
                <>
                  <Table
                    title={spec.second + ' 결과'}
                    headers={spec.after}
                    rows={data.selected.map((r) => ({ label: r.label, cells: spec.afterRow(r) }))}
                  />
                  <p>{spec.summary(data.selected)}</p>
                  <Choice label="후속 조치" value={plan} items={spec.plans} onChange={setPlan} />
                </>
              ) : (
                <p>후속 조치 · {plan}</p>
              )}
            </>
          )}
          <p className="exSafe">
            <CircleCheck size={16} />
            {room
              ? '실제 예약이나 안내문 발송은 하지 않습니다.'
              : '실제 요청을 보내거나 업무 기록을 변경하지 않습니다.'}
          </p>
          {step === 2 ? (
            <Footer primary="실습 완료" Icon={Check} onNext={() => setStep(3)}>
              <button className="btn" onClick={() => setStep(1)}>
                이전
              </button>
            </Footer>
          ) : (
            <>
              <Trace spec={spec} data={data} selected={room ? chosen : undefined} />
              <Footer
                primary={lessonsById[next].tab || lessonsById[next].title}
                onNext={() => go({ space: 'practice', view: next })}
              >
                <button className="btn" onClick={restart}>
                  <RotateCcw size={15} />
                  다시 해보기
                </button>
              </Footer>
            </>
          )}
        </>
      )}
    </section>
  )
}

function Outline({ id, options, change, step = 0, condition, data }) {
  const spec = lessonsById[id]
  return (
    <section className="exOutline" aria-label="실습 조건과 업무 절차">
      <div className="exSubject">
        <small>{spec.level}</small>
        <h2>{spec.title}</h2>
      </div>
      {step === 0 && spec.match ? (
        <Conditions id={id} options={options} set={change} />
      ) : (
        condition && <p>{condition}</p>
      )}
      <Steps {...{ id, options, data, step }} />
    </section>
  )
}

function Lesson({ id, read }) {
  const [options, setOptions] = useState(defaults)
  const [step, setStep] = useState(0)
  const [response, show] = useState(null)
  const condition =
    id === 'rooms'
      ? options.people + '명 · ' + period(options.hour)
      : id === 'equipment'
        ? options.line + '라인 · ' + team(options.shift) + ' 근무'
        : ''
  const change = (patch) => {
    setStep(0)
    show(null)
    setOptions((prev) => ({ ...prev, ...patch }))
  }
  const retry = () => change({})
  useEffect(() => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      ctrl.abort()
      show({ error: true })
    }, 15000)
    loadExample(id, options, read, ctrl.signal)
      .then(
        (data) => {
          if (!ctrl.signal.aborted)
            show({ data: { ...data, ruleText: lessonsById[id].ruleText(options) } })
        },
        () => {
          if (!ctrl.signal.aborted) {
            ctrl.abort()
            show({ error: true })
          }
        },
      )
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [id, options, read])
  return (
    <div className="exCanvas">
      <div className="exLayout">
        <Outline {...{ id, options, change, step, condition }} data={response?.data} />
        {response?.data ? (
          <Exercise
            {...{ id, options, change, step, setStep, condition }}
            data={response.data}
            restart={retry}
          />
        ) : (
          <section className="exOutput">
            {response?.error ? (
              <div role="alert" className="exFailure">
                <h3>예시 API 조회를 마치지 못했습니다</h3>
                <p>조회가 끝나지 않아 결과를 표시할 수 없습니다. 연결을 확인하고 다시 시도하세요.</p>
                <button className="btn" onClick={retry}>
                  다시 시도
                </button>
              </div>
            ) : (
              <p className="pending" role="status">
                연습용 API를 조회하는 중입니다.
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

export default function Practice({ read }) {
  const { route, go, Header } = useWork()
  const id = route.view || 'rooms'
  const [revision, refresh] = useState(0)
  return (
    <>
      <Header
        onRefresh={() => refresh((n) => n + 1)}
        tabs={
          <Tabs
            items={tabs}
            value={id}
            label="실습할 업무"
            className="exTabs"
            change={(view) => go({ space: 'practice', view })}
          />
        }
      >
        <span className="exLabel">연습 전용</span>
      </Header>
      <Lesson key={id + revision} id={id} read={read} />
    </>
  )
}
