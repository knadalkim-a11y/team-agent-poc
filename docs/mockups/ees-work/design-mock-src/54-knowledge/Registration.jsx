import { useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowDown,
  Braces,
  Network,
  Blocks,
  SquareStack,
  ClipboardList,
  Plus,
  ChevronLeft,
} from 'lucide-react'
import { Modal } from './common'
import { Purpose, purposeIcons } from './Kits'
import { ToolChooser } from './Forms'
import { categories, objects } from './plant'
import { SYSTEMS, bindings } from './model'
import { verbs, knowledge } from './knowledge'
import { registrationPreview, newRegistration } from './draft.js'

const dimensions = Object.values(categories)
function Field({ name, form, update, children, max = 35, first = false, code = false }) {
  return (
    <label className="formField">
      {children}
      <input
        data-first={first || undefined}
        aria-label={children}
        maxLength={max}
        className={code ? 'mono' : ''}
        value={form[name]}
        onChange={(e) => update({ [name]: e.target.value })}
        required
      />
    </label>
  )
}
function Dimensions({ form, update, edit = false }) {
  return (
    <>
      <h3 className="formTitle">업무 목적</h3>
      <div className="modeRow kSelectPurpose">
        {dimensions.map(({ id, name }) => {
          const Mark = purposeIcons[id]
          return (
            <button
              type="button"
              key={id}
              aria-pressed={form.category === id}
              className={'kp-' + id + (form.category === id ? ' chosen' : '')}
              onClick={() => update({ category: id })}
            >
              <Mark size={16} />
              {name}
            </button>
          )
        })}
      </div>
      <p className="hintLine">{categories[form.category].description}</p>
      <div className="kFieldColumns">
        <label className="formField">
          업무 대상
          <select value={form.object} onChange={(e) => update({ object: e.target.value })}>
            {Object.values(objects).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label className="formField">
          관리 시스템
          <select disabled={edit} value={form.system} onChange={(e) => update({ system: e.target.value })}>
            {Object.values(SYSTEMS).map((o) => (
              <option key={o.name} value={o.name}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  )
}
export function ProcedureForm({ proc, close, save }) {
  const [form, set] = useState(proc)
  const update = (change) => set((s) => ({ ...s, ...change }))
  return (
    <Modal title="업무 절차 정보" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (form.name.trim())
            save({ ...form, name: form.name.trim(), description: form.description.trim() })
        }}
      >
        <Field first name="name" {...{ form, update }}>
          절차 이름
        </Field>
        <Dimensions edit {...{ form, update }} />
        <label className="formField">
          절차 설명
          <textarea
            rows={3}
            maxLength={240}
            value={form.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </label>
        <p className="hintLine">
          이 탭에서 초안을 수정합니다. 지도의 분류와 사용 건수는 게시본을 따릅니다.
        </p>
        <div className="dialogActions">
          <button className="btn outline" type="button" onClick={close}>
            취소
          </button>
          <button className="btn primary" type="submit" disabled={!form.name.trim()}>
            초안에 적용
          </button>
        </div>
      </form>
    </Modal>
  )
}
function ApiDefinition({ form, update }) {
  const data = { form, update }
  return (
    <>
      <div className="kFieldColumns">
        <Field {...data} first name="apiName">
          API 이름
        </Field>
        <Field {...data} name="service">
          서비스 이름
        </Field>
      </div>
      <Field {...data} name="operation" code max={40}>
        API 식별자
      </Field>
      <Field {...data} name="path" code max={92}>
        GET 요청 경로
      </Field>
      <div className="kFieldColumns">
        <Field {...data} name="input" code max={40}>
          입력 필드
        </Field>
        <Field {...data} name="output" code max={40}>
          결과 필드
        </Field>
      </div>
      <label className="kExtra">
        <input
          type="checkbox"
          checked={form.variant}
          onChange={(e) => update({ variant: e.target.checked })}
        />
        <span>별도 완료 기준을 가진 작업 추가</span>
      </label>
      {form.variant ? (
        <>
          <Field {...data} name="taskName">
            별도 작업 이름
          </Field>
          <label className="formField">
            완료 기준
            <textarea
              value={form.criterion}
              onChange={(e) => update({ criterion: e.target.value })}
              maxLength={160}
              rows={2}
            />
          </label>
        </>
      ) : (
        <p className="hintLine">같은 작업을 다른 입력으로 호출하는 경우에는 배치에서 값을 설정하세요.</p>
      )}
    </>
  )
}
function FirstPosition({ form, update, fromTool }) {
  const fields = fromTool
    ? { [form.input.trim()]: { example: 'EQP-1042' } }
    : knowledge.tasks[form.task].operation.inputs
  const set = (key, v) => update({ inputs: { ...form.inputs, [key]: { ...form.inputs[key], ...v } } })
  return (
    <>
      <Field first name="name" {...{ form, update }}>
        절차 이름
      </Field>
      <Dimensions {...{ form, update }} />
      <Field name="stage" {...{ form, update }}>
        첫 단계
      </Field>
      {!fromTool && (
        <ToolChooser
          tool={form.task}
          change={(id) => update({ task: id, inputs: {}, label: knowledge.tasks[id].name })}
        />
      )}
      <Field name="label" {...{ form, update }}>
        이 절차에서의 작업 이름
      </Field>
      {Object.entries(fields).map(([key, port]) => (
        <div key={key} className="kFieldColumns kFieldInput">
          <label className="formField">
            {key} 출처
            <select
              value={form.inputs[key]?.kind || 'user'}
              onChange={(e) => set(key, { kind: e.target.value })}
            >
              {['user', 'constant', 'context'].map((kind) => (
                <option key={kind} value={kind}>
                  {bindings[kind]}
                </option>
              ))}
            </select>
          </label>
          <label className="formField">
            예시 값
            <input
              required
              maxLength={56}
              aria-label={key + ' 예시 값'}
              value={form.inputs[key]?.value ?? port.example}
              onChange={(e) => set(key, { value: e.target.value })}
            />
          </label>
        </div>
      ))}
    </>
  )
}
function Preview({ data, includeProc, fromTool }) {
  if (data.error)
    return (
      <aside className="kRegPreview">
        <h3>연결 미리보기</h3>
        <div className="caution" role="status">
          {data.error}
        </div>
      </aside>
    )
  const { task, tasks, job, proc, operation, previous, graph, existing } = data
  const vertices = new Set(graph.edges.flatMap((e) => [e.source, e.target]))
  return (
    <aside className="kRegPreview">
      <h3>
        <Network size={17} />
        연결 미리보기
      </h3>
      {includeProc && (
        <>
          <div className="kRegStep">
            <ClipboardList size={17} />
            <div>
              <small>
                업무 절차 · {proc.system} · {objects[proc.object].name}
              </small>
              <strong>{proc.name}</strong>
              <Purpose compact id={proc.category} />
            </div>
          </div>
          <div className="kRegConnector">
            <ArrowDown size={15} />
            {proc.stages[0].name}
          </div>
          <div className="kRegStep">
            <Blocks size={17} />
            <div>
              <small>작업 배치 · 1.1</small>
              <strong>{job.name}</strong>
              {Object.entries(job.inputs).map(([name, r]) => (
                <small key={name}>
                  {name} · {bindings[r.kind]} <code>{r.value}</code>
                </small>
              ))}
            </div>
          </div>
          <div className="kRegConnector">
            <ArrowDown size={15} />
            사용
          </div>
        </>
      )}
      <div className="kRegStep kRegCore">
        <SquareStack size={17} />
        <div>
          <small>
            {task.base ? '기본' : '별도 판정'} 작업 · v{task.version}
          </small>
          <strong>{task.name}</strong>
          <p>{task.rule}</p>
          {includeProc && (
            <small className="kRegCounts">
              절차 {existing} → {existing + 1}개 · 배치 {previous} → {previous + 1}곳
            </small>
          )}
        </div>
      </div>
      <div className="kRegConnector">
        <ArrowDown size={15} />
        호출
      </div>
      <div className="kRegStep">
        <Braces size={17} />
        <div>
          <small>API 명세 · v{operation.version}</small>
          <strong>{operation.name}</strong>
          <code>
            {operation.method} {operation.path}
          </code>
          <small>결과 · {Object.keys(operation.outputs).join(', ')}</small>
        </div>
      </div>
      {!includeProc && (
        <p>
          {tasks.length > 1
            ? '기본 작업 ‘' + tasks[0].name + '’과 별도 판정 작업을 함께 생성합니다.'
            : 'API를 등록하면 같은 이름의 기본 작업을 만듭니다.'}
        </p>
      )}
      {includeProc && fromTool && tasks.length > 1 && (
        <p>기본 작업도 남아 있습니다. 이 절차에는 별도 판정 작업을 배치합니다.</p>
      )}
      <details>
        <summary>
          이 예시의 노드 {vertices.size}개 · 관계 {graph.edges.length}개
        </summary>
        {graph.edges.map((e) => (
          <div key={e.id} className="kRegLink">
            <span>{verbs[e.relation]}</span>
            <code>{e.target}</code>
          </div>
        ))}
      </details>
    </aside>
  )
}
export function Registration({ fromTool, draft, close, keep }) {
  const [form, set] = useState(draft?.form || newRegistration)
  const [includeProc, show] = useState(!fromTool || !!draft?.includeProc)
  const top = useRef(null)
  const priorTask = useRef(draft?.includeProc ? (form.variant ? form.taskName : form.apiName) : null)
  const update = (change) => set((s) => ({ ...s, ...change }))
  const next = (val) => {
    if (val) {
      const taskName = form.variant ? form.taskName : form.apiName
      const customName = priorTask.current && form.label !== priorTask.current
      update({ label: customName ? form.label : taskName })
      priorTask.current = taskName
    }
    show(val)
    requestAnimationFrame(() => {
      top.current?.closest('dialog')?.scrollTo(0, 0)
      top.current?.querySelector('[data-first]')?.focus()
    })
  }
  const data = registrationPreview(form, fromTool, includeProc)
  return (
    <Modal className="kRegister" title={includeProc ? '업무 절차 등록' : '도구 등록'} close={close}>
      <form
        ref={top}
        onSubmit={(e) => {
          e.preventDefault()
          if (!data.error) keep({ form, includeProc })
        }}
      >
        <p className="kExampleText">
          등록 시안입니다. 초안은 현재 탭에만 남고 게시된 지도에는 반영되지 않습니다.
        </p>
        <div className="kRegisterGrid">
          <div className="kRegFields">
            {includeProc ? (
              <FirstPosition {...{ form, update, fromTool }} />
            ) : (
              <ApiDefinition {...{ form, update }} />
            )}
          </div>
          <Preview {...{ data, includeProc, fromTool }} />
        </div>
        <div className="dialogActions">
          {fromTool && includeProc ? (
            <button type="button" className="text" onClick={() => next(false)}>
              <ChevronLeft size={15} />
              도구 정보
            </button>
          ) : (
            <button className="btn outline" type="button" onClick={close}>
              취소
            </button>
          )}
          <div className="push" />
          {fromTool && !includeProc && (
            <button
              type="button"
              className="btn outline"
              disabled={!!data.error}
              onClick={() => next(true)}
            >
              절차에 배치
              <ArrowRight size={14} />
            </button>
          )}
          <button type="submit" className="btn primary" disabled={!!data.error}>
            초안 보관
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function RegisterButton({ fromTool, draft, setDraft }) {
  const [open, show] = useState(false)
  const name = fromTool ? '도구 등록' : '절차 등록'
  return (
    <>
      <button
        className="btn primary kNewButton"
        aria-label={draft ? '등록 초안 열기' : name}
        onClick={() => show(true)}
      >
        {draft ? <Blocks size={16} /> : <Plus size={16} />}
        <span>{draft ? '등록 초안' : name}</span>
      </button>
      {open && (
        <Registration
          fromTool={fromTool}
          draft={draft}
          close={() => show(false)}
          keep={(value) => {
            setDraft(value)
            show(false)
          }}
        />
      )}
    </>
  )
}
