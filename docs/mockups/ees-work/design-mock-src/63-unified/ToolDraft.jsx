import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  Braces,
  ChevronRight,
  ClipboardCheck,
  FlaskConical,
  Link2,
  Plus,
  TriangleAlert,
  Trash2,
} from 'lucide-react'
import { Icon, Modal } from './model/common'
import { useK } from './model/Kits'
import { standardMeanings } from './semantics'
import { template, operationOf, fieldTypes, newField, toValue } from './operation.js'

function Field({ label, value, change, placeholder = '', max = 90 }) {
  return (
    <label className="v-field">
      {label}
      <input
        className="v-input"
        type="text"
        maxLength={max}
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  )
}
function Basics({ form, patch }) {
  const control = (label, key, placeholder = '', max) => (
    <Field {...{ label, placeholder, max }} value={form[key]} change={(v) => patch({ [key]: v })} />
  )
  return (
    <div className="v-fields">
      <div className="v-fieldPair">
        {control('API 이름', 'apiName')}
        {control('서비스 이름', 'service')}
      </div>
      {control('API 식별자', 'operation', '영문, 숫자, 밑줄', 48)}
      {control('GET 요청 경로', 'path', '/v1/…', 150)}
      {control('용도', 'description', '어떤 정보를 가져오나요?', 180)}
      <div className="v-variant">
        <label className="v-checkRow">
          <input
            type="checkbox"
            checked={form.variant}
            onChange={(e) => patch({ variant: e.target.checked })}
          />
          별도 완료 기준 추가
        </label>
        <p>같은 API로 별도 판정까지 하는 경우에 선택하세요.</p>
        {form.variant && (
          <div className="v-fields">
            {control('판정 작업 이름', 'taskName')}
            {control('판정 완료 기준', 'criterion', '확인할 기준을 작성하세요.', 220)}
          </div>
        )}
      </div>
    </div>
  )
}
function Ports({ list, side, update }) {
  const name = side === 'inputs' ? '입력' : '결과'
  const focus = useRef(null)
  const [end, move] = useState(null)
  useLayoutEffect(() => {
    if (end != null)
      focus.current?.querySelectorAll('.v-portEditor')?.[end]?.querySelector('input')?.focus()
  }, [end])
  return (
    <div className="v-portList" ref={focus}>
      {list.map((f, n) => {
        const patch = (values) => update(list.map((it, i) => (i === n ? { ...it, ...values } : it)))
        return (
          <section key={n} className="v-portEditor">
            <header>
              <h3>
                {name} {n + 1}
              </h3>
              <Icon
                label={name + ' ' + (n + 1) + ' 삭제'}
                disabled={side === 'outputs' && list.length === 1}
                onClick={() => {
                  move(null)
                  update(list.filter((t, i) => i !== n))
                }}
              >
                <Trash2 size={15} />
              </Icon>
            </header>
            <div className="v-fieldPair">
              <Field
                label="표시명"
                value={f.name}
                max={44}
                placeholder={name + ' 이름'}
                change={(name) => patch({ name })}
              />
              <Field
                label="필드명"
                value={f.key}
                placeholder="영문 식별자"
                max={48}
                change={(key) => patch({ key })}
              />
            </div>
            <div className="v-fieldPair">
              <label className="v-field">
                자료형
                <select
                  className="v-input"
                  value={f.type}
                  onChange={(e) => patch({ type: e.target.value, concept: '', unit: '' })}
                >
                  {Object.entries(fieldTypes).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name} · {id}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label="예시 값"
                value={f.example}
                placeholder={f.type === 'string' ? '예시 입력' : '숫자 입력'}
                change={(example) => patch({ example })}
              />
            </div>
            {f.type === 'string' ? (
              <label className="v-field">
                정보의 의미
                <select
                  className="v-input"
                  value={f.concept}
                  onChange={(e) => patch({ concept: e.target.value })}
                >
                  <option value="">미지정 · 연결 시 담당자 검토</option>
                  {standardMeanings.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.scope}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Field
                label="단위"
                value={f.unit}
                max={16}
                placeholder="선택 사항"
                change={(unit) => patch({ unit })}
              />
            )}
          </section>
        )
      })}
      {!list.length && <p>요청에 입력값이 없습니다.</p>}
      <button
        className="btn outline"
        onClick={() => {
          update([...list, newField()])
          move(list.length)
        }}
      >
        <Plus size={15} />
        {name} 추가
      </button>
    </div>
  )
}
function Request({ compiled }) {
  const api = compiled.operation
  const [values, set] = useState({})
  const [result, test] = useState(null)
  if (!api) return <p>입출력 명세를 먼저 확인하세요.</p>
  const fields = Object.entries(api.inputs)
  function preview() {
    const inputs = {}
    for (const [key, f] of fields) {
      const v = toValue(f, values[key] ?? f.example)
      if (v.error) return test({ error: v.error })
      inputs[key] = v.value
    }
    const outputs = Object.fromEntries(Object.entries(api.outputs).map(([key, f]) => [key, f.example]))
    test({ inputs, outputs })
  }
  return (
    <div className="v-fields v-testForm">
      <h3>요청 값</h3>
      {fields.map(([key, f]) => (
        <Field
          label={f.name + ' · ' + key}
          key={key}
          value={values[key] ?? f.example}
          change={(v) => {
            set({ ...values, [key]: v })
            test(null)
          }}
        />
      ))}
      {!fields.length && <p>설정할 입력이 없습니다.</p>}
      <div>
        <button className="btn outline" onClick={preview}>
          <FlaskConical size={16} />
          모의 테스트
        </button>
      </div>
      {result?.error && <p className="v-error">{result.error}</p>}
      {result?.outputs && (
        <div role="status">
          <h3>응답 예시</h3>
          <pre>{JSON.stringify(result.outputs, null, 2)}</pre>
        </div>
      )}
      <p>입력 형식을 확인하고 설정한 예시 값을 보여줍니다. 요청은 전송하지 않습니다.</p>
    </div>
  )
}
function Sketch({ form, compiled, edit }) {
  const pick = (side) => (
    <button className="v-portSet" onClick={() => edit(side)}>
      <span>
        {side === 'inputs' ? '요청 입력' : '조회 결과'} {form[side].length}
        <ChevronRight size={14} />
      </span>
      {form[side].map((x, n) => (
        <div key={n}>
          <span>
            <b>{x.name || '필드 이름'}</b>
            <code>{x.key || '미입력'}</code>
          </span>
          <em>
            {x.example} {x.unit}
          </em>
        </div>
      ))}
    </button>
  )
  return (
    <aside className="v-toolSketch">
      <h3>
        <Link2 size={16} />
        연결 미리보기
      </h3>
      <div className="v-contractFlow">
        {pick('inputs')}
        <ArrowDown size={17} />
        <button className="v-draftNode" onClick={() => edit('basic')}>
          <span>
            <Braces size={17} />
            {form.apiName || '새 API'}
          </span>
          <code>GET {form.path}</code>
        </button>
        <ArrowDown size={17} />
        {pick('outputs')}
      </div>
      {compiled.task && (
        <div className="v-outcome">
          <ClipboardCheck size={16} />
          <p>
            <b>{form.variant ? form.taskName : '완료 기준'}</b>
            {compiled.task.rule}
          </p>
        </div>
      )}
    </aside>
  )
}
export default function ToolDraft({ draft, keep, close }) {
  const nav = useK()
  const [form, write] = useState(() => draft?.form || template())
  const [page, edit] = useState('basic')
  const compiled = useMemo(() => operationOf(form), [form])
  const patch = (values) => write((v) => ({ ...v, ...values }))
  const host = useRef(null)
  useLayoutEffect(() => {
    if (host.current) host.current.scrollTop = 0
  }, [page])
  function submit(attach) {
    if (compiled.error) {
      edit(compiled.page)
      return
    }
    keep({ form })
    if (attach) nav.compose('draft', 'attach')
    else nav.notify('도구 초안을 이 탭에 보관했습니다.')
  }
  return (
    <Modal title="도구 등록" className="v-toolDraft" close={close}>
      <div className="v-page v-toolPage">
        <div className="v-subtabs" role="group" aria-label="도구 등록 단계">
          {[
            ['basic', '기본 정보'],
            ['inputs', '입력', form.inputs.length],
            ['outputs', '결과', form.outputs.length],
            ['test', '테스트'],
          ].map(([id, title, n]) => (
            <button key={id} aria-pressed={id === page} onClick={() => edit(id)}>
              {title}
              {n != null && <small>{n}</small>}
            </button>
          ))}
        </div>
        <div className="v-draftGrid" ref={host}>
          <section className="v-editTool">
            {page === 'basic' ? (
              <Basics {...{ form, patch }} />
            ) : page === 'test' ? (
              <Request {...{ compiled }} />
            ) : (
              <Ports
                key={page}
                side={page}
                list={form[page]}
                update={(list) => patch({ [page]: list })}
              />
            )}
          </section>
          <Sketch {...{ form, compiled, edit }} />
        </div>
        <footer className="v-act">
          {compiled.error ? (
            <button className="v-error" aria-live="polite" onClick={() => edit(compiled.page)}>
              <TriangleAlert size={15} />
              {compiled.error}
            </button>
          ) : (
            <span>이 탭에만 보관합니다.</span>
          )}
          <button className="btn outline" onClick={close}>
            취소
          </button>
          <button className="btn outline" disabled={!!compiled.error} onClick={() => submit(false)}>
            초안 보관
          </button>
          <button className="btn primary" disabled={!!compiled.error} onClick={() => submit(true)}>
            절차에 배치
            <ArrowRight size={15} />
          </button>
        </footer>
      </div>
    </Modal>
  )
}
