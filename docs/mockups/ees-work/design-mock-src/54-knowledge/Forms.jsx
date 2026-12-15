import { useState, useRef, useEffect } from 'react'
import {
  Braces,
  ChevronRight,
  ArrowRight,
  Check,
  UserRound,
  CornerDownRight,
  AlertCircle,
  History,
  ChevronDown,
} from 'lucide-react'
import { apiOf, bindings, nextUses, source, ref } from './model'
import { knowledge, taskOf } from './knowledge'
import { shiftRun } from './execution'
import { Shape, Modal, SearchBox } from './common'

export function optionsFor(jobs, job) {
  const prev = jobs
    .slice(
      0,
      jobs.findIndex((j) => j.id === job.id),
    )
    .filter((j) => j.api)
  return prev.flatMap((origin) =>
    Object.entries(apiOf(origin).outputs).map(([key, output]) => ({ origin, key, output })),
  )
}
const valueKeys = (job, key) => job + '.' + key
const valueLabel = (v) => (v.kind === 'result' ? valueKeys(v.job, v.key) : v.value)
const equivalent = (left, right) => left?.kind === right?.kind && valueLabel(left) === valueLabel(right)
export function InputModal({ jobs, op, target, close, apply, initial }) {
  const a = apiOf(op),
    f = a.inputs[target],
    current = op.inputs[target]
  const start = initial || current
  const [mode, select] = useState(start.kind)
  const [pick, setPick] = useState(start.kind === 'result' ? valueLabel(start) : '')
  const [fixed, type] = useState(String(start.kind !== 'result' ? start.value : f.example))
  const [query, search] = useState('')
  const candidates = optionsFor(jobs, op)
  const matches = candidates.filter(({ origin, key, output }) =>
    (origin.no + ' ' + origin.name + ' ' + output.name + ' ' + key + ' ' + origin.stageName)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const chosen = candidates.find(({ origin, key }) => valueKeys(origin.id, key) === pick)
  const candidate =
    mode === 'result'
      ? chosen
        ? ref(chosen.origin.id, chosen.key)
        : null
      : { kind: mode, value: fixed.trim() }
  const numberType = ['integer', 'number'].includes(f.type)
  const validNumber =
    !numberType ||
    (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(fixed.trim()) &&
      Number.isFinite(Number(fixed)) &&
      (f.type !== 'integer' || Number.isInteger(Number(fixed))))
  const valid =
    candidate && (mode === 'result' ? chosen?.output.type === f.type : !!candidate.value && validNumber)
  const example = mode === 'result' ? chosen?.output.example : candidate.value
  const unchanged = valid && equivalent(candidate, current)
  const semanticWarning =
    mode === 'result' &&
    chosen &&
    chosen.key !== target &&
    chosen.output.name !== f.name &&
    !(target === 'level' && chosen.key === 'minLevel')
  return (
    <Modal title="입력 연결 설정" className="bindingDialog" close={close}>
      <div className="bindTarget">
        <Shape node={{ kind: 'api' }} size={18} />
        <div>
          <small>
            {op.no} {op.name} · {a.name}
          </small>
          <b>
            {f.name}
            <code>{target}</code>
            <span>{f.type}</span>
          </b>
        </div>
      </div>
      <h3 className="formTitle">입력 출처</h3>
      <div className="modeRow">
        {['result', 'constant', 'user', 'context'].map((k) => (
          <button
            key={k}
            disabled={k === 'result' && !candidates.length}
            className={mode === k ? 'chosen' : ''}
            onClick={() => select(k)}
            aria-pressed={mode === k}
          >
            {bindings[k]}
          </button>
        ))}
      </div>
      {mode === 'result' ? (
        <>
          <div className="choiceHeading">
            <span>이전 작업의 결과</span>
            <small>필드 {candidates.length}개</small>
          </div>
          {candidates.length > 7 && (
            <SearchBox placeholder="작업 또는 필드 검색" value={query} set={search} />
          )}
          <div className="choiceList">
            {matches.map(({ origin, key, output }) => {
              const id = valueKeys(origin.id, key)
              return (
                <button
                  className={pick === id ? 'chosen' : ''}
                  aria-pressed={pick === id}
                  key={id}
                  onClick={() => setPick(id)}
                  disabled={output.type !== f.type}
                >
                  <span>
                    <small>
                      {origin.no} {origin.name}
                    </small>
                    <b>
                      {output.name} <code>{key}</code>
                    </b>
                  </span>
                  <code>{output.example}</code>
                  {pick === id ? <Check size={17} /> : <span className="checkspace" />}
                </button>
              )
            })}
            {!matches.length && <p className="emptyline">일치하는 이전 결과가 없습니다.</p>}
          </div>
          <div className="hintLine">같은 절차에서 이 작업보다 앞선 작업의 결과만 연결할 수 있습니다.</div>
        </>
      ) : (
        <label className="formField">
          {mode === 'constant' ? '고정값' : mode === 'user' ? '담당자 입력 예시' : '실행 위치 예시'}
          <input
            value={fixed}
            onChange={(e) => type(e.target.value)}
            placeholder={f.example}
            maxLength={64}
            autoComplete="off"
          />
        </label>
      )}
      {!!semanticWarning && (
        <div className="caution">
          <AlertCircle size={15} />
          <span>출력과 입력의 이름이 다릅니다. 두 값의 의미가 맞는지 확인하세요.</span>
        </div>
      )}
      <div className="exampleBand">
        <span>전달 예시</span>
        <code>{target}</code>
        <ArrowRight size={14} />
        <code>{example || '값 없음'}</code>
      </div>
      {mode !== 'result' && !validNumber && (
        <p role="alert" className="caution">
          숫자 형식으로 입력하세요.
        </p>
      )}
      <div className="dialogActions">
        <button className="btn outline" onClick={close}>
          취소
        </button>
        <button className="btn primary" disabled={!valid || unchanged} onClick={() => apply(candidate)}>
          연결 적용
        </button>
      </div>
    </Modal>
  )
}

export function ToolChooser({ tool, change }) {
  const [show, toggle] = useState(false)
  const [q, search] = useState('')
  const [point, setPoint] = useState(0)
  const [count, limit] = useState(16)
  const list = useRef(null),
    headline = useRef(null),
    input = useRef(null)
  const options = Object.entries(knowledge.tasks).filter(([id, item]) =>
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((term) => (item.search + ' ' + id.toLowerCase()).includes(term)),
  )
  const chosen = knowledge.tasks[tool]
  function pick(id) {
    if (id) change(id)
    toggle(false)
    search('')
    setPoint(0)
    limit(16)
    headline.current?.focus()
  }
  useEffect(() => {
    if (show) input.current?.focus()
  }, [show])
  useEffect(() => {
    list.current?.querySelector('.toolHot')?.scrollIntoView({ block: 'nearest' })
  }, [point, q])
  function move(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') pick(null)
      else if (options[point]) pick(options[point][0])
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      setPoint((n) => Math.max(0, Math.min(n + (e.key === 'ArrowUp' ? -1 : 1), options.length - 1)))
    }
  }
  return (
    <div className="chooseTool">
      <h3 className="formTitle">공통 작업과 호출할 도구</h3>
      <button
        className="toolPick"
        type="button"
        ref={headline}
        aria-label="호출할 도구 선택"
        aria-expanded={show}
        onClick={() => (show ? pick(null) : toggle(true))}
      >
        <Shape node={{ kind: 'api' }} size={16} />
        <span>
          <b>{chosen.name}</b>
          <code>
            {chosen.operation.method} {chosen.operation.path} · v{chosen.apiVersion}
          </code>
        </span>
        <ChevronDown size={16} />
      </button>
      {show && (
        <div className="toolFind">
          <SearchBox
            inputRef={input}
            placeholder="작업, API 이름 또는 경로 검색"
            onKeyDown={move}
            value={q}
            set={(s) => {
              search(s)
              setPoint(0)
              limit(16)
            }}
          />
          <div className="toolChoices" ref={list}>
            {options.slice(0, Math.max(count, point + 1)).map(([id, a], i) => (
              <button
                type="button"
                className={point === i ? 'toolHot' : ''}
                aria-pressed={tool === id}
                key={id}
                onClick={() => pick(id)}
              >
                <span>
                  <b>{a.name}</b>
                  <code>
                    {a.operation.method} {a.operation.path} · v{a.apiVersion}
                  </code>
                  <small>
                    {a.base ? '기본 작업' : '별도 판정'} · 절차 {a.pids.length}개 · 배치 {a.uses.length}곳
                  </small>
                </span>
                {tool === id && <Check size={16} />}
              </button>
            ))}
            {!options.length && <p className="emptyline">일치하는 작업이 없습니다.</p>}
            {count < options.length && (
              <button type="button" className="text" onClick={() => limit((c) => c + 24)}>
                더 보기 · {options.length}개
              </button>
            )}
          </div>
        </div>
      )}
      {!show && (
        <p className="kChoiceInfo">
          <b>
            {chosen.base ? '기본 작업' : '별도 판정'} · {chosen.pids.length}개 절차에서 {chosen.uses.length}
            곳에 배치
          </b>
          {chosen.rule}
        </p>
      )}
    </div>
  )
}
export function JobModal({ op, kind, close, apply }) {
  const add = kind !== 'edit',
    addingStep = kind === 'stage'
  const [name, text] = useState(add ? '' : op.name)
  const [desc, describe] = useState(add ? '' : op.description)
  const [stageName, setStage] = useState('')
  const [category, change] = useState(add ? 'manual' : op.api ? 'api' : 'manual')
  const [tool, select] = useState(taskOf(op) || 'equipment')
  const definition = knowledge.tasks[tool],
    a = definition.operation
  const valid = !!name.trim() && (!addingStep || !!stageName.trim())
  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    const job = {
      name: name.trim(),
      description:
        desc.trim() || (category === 'manual' ? '담당자가 직접 수행하는 작업입니다.' : a.description),
    }
    if (add && category === 'api') {
      job.api = definition.api
      job.apiVersion = definition.apiVersion
      job.task = definition.id
      job.taskVersion = definition.version
      job.inputs = Object.fromEntries(
        Object.entries(a.inputs).map(([key, f]) => [key, { kind: 'constant', value: f.example }]),
      )
    }
    apply(job, stageName.trim())
  }
  return (
    <Modal title={addingStep ? '단계 추가' : add ? '작업 추가' : '작업 수정'} close={close}>
      <form onSubmit={submit}>
        {addingStep ? (
          <label className="formField">
            단계 이름
            <input
              data-first
              value={stageName}
              onChange={(e) => setStage(e.target.value)}
              placeholder="단계 이름"
              maxLength={28}
            />
          </label>
        ) : (
          <p className="stepContext">
            {op.stageNo}단계 · {op.stageName}
          </p>
        )}
        {add && (
          <>
            <h3 className="formTitle">{addingStep ? '첫 작업 유형' : '작업 유형'}</h3>
            <div className="modeRow">
              <button
                type="button"
                className={category === 'manual' ? 'chosen' : ''}
                onClick={() => {
                  change('manual')
                  if (name === definition.name) text('')
                }}
              >
                <UserRound size={16} />
                담당자 작업
              </button>
              <button
                type="button"
                className={category === 'api' ? 'chosen' : ''}
                onClick={() => {
                  change('api')
                  if (!name) text(definition.name)
                }}
              >
                <Braces size={16} />
                API 호출
              </button>
            </div>
            {category === 'api' && (
              <>
                <ToolChooser
                  tool={tool}
                  change={(id) => {
                    select(id)
                    if (!name || name === definition.name) text(knowledge.tasks[id].name)
                  }}
                />
                <div className="hintLine">
                  이 위치에서 사용할 이름을 정하세요. 입력은 예시 값으로 시작하며 추가 후에 출처를 바꿀 수
                  있습니다.
                </div>
              </>
            )}
          </>
        )}
        <label className="formField">
          {addingStep ? '첫 작업 이름' : '작업 이름'}
          <input
            data-first={addingStep ? undefined : 'true'}
            value={name}
            onChange={(e) => text(e.target.value)}
            placeholder="작업 이름"
            maxLength={28}
          />
        </label>
        <label className="formField">
          설명
          <textarea
            value={desc}
            onChange={(e) => describe(e.target.value)}
            rows="3"
            placeholder="작업에 필요한 내용을 입력하세요."
            maxLength={250}
          />
        </label>
        <div className="dialogActions">
          <button type="button" className="btn outline" onClick={close}>
            취소
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            {add ? '추가' : '적용'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function SampleModal({ jobs, op, close, proc, openRun }) {
  const [pos, set] = useState(jobs.findIndex((j) => j.id === op.id))
  const item = jobs[pos]
  const a = apiOf(item)
  const uses = nextUses(jobs, item)
  return (
    <Modal title="실행 미리보기" close={close} className="sampleDialog">
      <p className="sampleNote">실제 API 호출 없이 예시 데이터로 값의 전달 과정을 확인합니다.</p>
      {proc.id === 'shift' && shiftRun.byJob.has(item.id) && (
        <button className="sampleHistory" onClick={() => openRun(item.id)}>
          <History size={15} />
          게시본의 실행 기록 예시
          <ChevronRight size={14} />
        </button>
      )}
      <label className="formField">
        {proc.name} · {pos + 1} / {jobs.length}
        <select value={pos} onChange={(e) => set(Number(e.target.value))}>
          {jobs.map((j, i) => (
            <option value={i} key={j.id}>
              {j.no} {j.name}
            </option>
          ))}
        </select>
      </label>
      {a ? (
        <>
          <div className="request">
            <b>{a.method}</b>
            <code>{a.path}</code>
          </div>
          <h3 className="formTitle">요청 입력</h3>
          {Object.entries(item.inputs).map(([k, v]) => {
            const { origin, value } = source(jobs, item, k)
            return (
              <div className="sampleRow" key={k}>
                <span>
                  <b>{a.inputs[k].name}</b>
                  <small>{origin ? origin.no + ' ' + origin.name + ' · ' + v.key : bindings[v.kind]}</small>
                </span>
                <code>{value}</code>
              </div>
            )
          })}
          <h3 className="formTitle">이 작업에 보관할 결과</h3>
          {Object.entries(a.outputs).map(([key, f]) => (
            <div key={key} className="sampleRow">
              <span>
                <b>{f.name}</b>
                <small>{key}</small>
              </span>
              <code>{f.example}</code>
            </div>
          ))}
          {!!uses.length && (
            <>
              <h3 className="formTitle">이 결과를 입력으로 받는 작업</h3>
              {uses.map(({ key, to, input }) => (
                <button
                  className="sampleJump"
                  key={to.id + input}
                  onClick={() => set(jobs.findIndex((j) => j.id === to.id))}
                >
                  <CornerDownRight size={15} />
                  {to.no} {to.name}
                  <code>
                    {key} → {input}
                  </code>
                  <ChevronRight size={14} />
                </button>
              ))}
            </>
          )}
        </>
      ) : (
        <p className="manualSample">{item.description}</p>
      )}
      <div className="dialogActions">
        <button className="btn outline" onClick={() => set(pos - 1)} disabled={!pos}>
          이전 작업
        </button>
        <button className="btn primary" onClick={pos === jobs.length - 1 ? close : () => set(pos + 1)}>
          {pos === jobs.length - 1 ? '닫기' : '다음 작업'}
        </button>
      </div>
    </Modal>
  )
}
