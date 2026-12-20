import { readMethod } from '@app/connections/plan.js'
import { Functions } from './functions.jsx'
import React, { useState, useMemo, useRef, useEffect } from 'react'
import { Modal, useMedia } from '@app/shared.jsx'
import {
  Braces,
  Plus,
  FileJson,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  PanelLeft,
  Check,
  Copy,
  Trash2,
  Save,
  Info,
  Pencil,
  Search,
  Database,
  FilePlus2,
  BookOpen,
  FlaskConical,
  ListTree,
  SquarePen,
  RotateCcw,
  FileCheck,
  AlertCircle,
  CircleCheck,
  Link2,
  Layers,
  FileText,
  Filter,
  SlidersHorizontal,
} from 'lucide-react'
import {
  methods,
  uid,
  emptyApi,
  types,
  inTypes,
  roles,
  systems,
  sampleText,
  parse,
  analyse,
  inferSample,
  checkApi,
  project,
  schemaFor,
  shortRoot,
  columns,
  newParam,
  localDate,
} from './schema.mjs'
import { createJob, ref, compute, wire, allOps, showVal } from './engine.mjs'
import { latest, apiStarters, sampleJson, openApi } from './examples.mjs'
import { IconBtn, Field, Select, Table, Glyph, Segment, Warning, name } from './common.jsx'
import { Typed } from './inspector.jsx'
import { ExampleButton } from './examples.jsx'

const labelOf = (f) => f.label || f.key
function Basic({ a, set, scope }) {
  return (
    <>
      <div className="n-basic">
        <Field title="시스템">
          <Select
            label="API 시스템"
            value={a.system}
            options={Object.keys(systems).filter((s) => scope.includes(s))}
            onChange={(system) => set({ system })}
            disabled={a.version > 0}
          />
        </Field>
        <Field title="API 이름">
          <input
            className="g-input"
            aria-label="API 이름"
            value={a.name}
            placeholder="예) 설비 가동 상태 조회"
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        <Field title="요청 방식">
          <Select
            label="요청 방식"
            value={a.method}
            options={methods}
            onChange={(method) => set({ method })}
          />
        </Field>
        <Field title="요청 경로">
          <input
            className="g-input n-mono"
            aria-label="요청 경로"
            value={a.path}
            placeholder="/system/equipment/{id}"
            onChange={(e) => set({ path: e.target.value })}
          />
        </Field>
      </div>
      <Field title="용도">
        <input
          className="g-input"
          aria-label="API 용도"
          value={a.purpose}
          placeholder="이 API로 어떤 업무 정보를 가져오나요?"
          onChange={(e) => set({ purpose: e.target.value })}
        />
      </Field>
      <p className="g-help">
        <Info size={15} />
        실제 서버 주소, 인증 정보, 사내 데이터는 넣지 마세요. 이 시안은 예시 응답으로만 동작합니다.
      </p>
    </>
  )
}
function Params({ a, set }) {
  const replace = (p, change) =>
    set({ inputs: a.inputs.map((x) => (x.id === p.id ? { ...p, ...change } : x)) })
  const missing = Array.from(a.path.matchAll(/\{([^}]+)\}/g))
    .map((m) => m[1])
    .filter((k) => !a.inputs.some((p) => p.key === k && p.where === 'path'))
  function add(key) {
    set({
      inputs: [...a.inputs, newParam(key || '', 'string', key ? { where: 'path', required: true } : {})],
    })
  }
  return (
    <>
      <div className="n-section">
        <strong>요청 입력 {a.inputs.length}개</strong>
        <button className="btn" onClick={() => add()}>
          <Plus size={15} />
          입력 추가
        </button>
      </div>
      {!!missing.length && (
        <div className="g-flex">
          {missing.map((k, i) => (
            <button key={i} className="g-textlink" onClick={() => add(k)}>
              <Plus size={14} />
              {k} 경로 입력 추가
            </button>
          ))}
        </div>
      )}
      {!a.inputs.length && !missing.length && (
        <div className="n-zero">
          <Braces size={25} />
          <strong>입력 없이 호출하는 API</strong>
          <span>요청에 필요한 값이 있다면 입력을 추가하세요.</span>
        </div>
      )}
      {a.inputs.map((p, i) => {
        const title = '입력 ' + (i + 1) + ' '
        const f = columns(a).find((f) => f.key === p.match)
        const options = columns(a).filter(
          (x) => x.type === p.type || p.type === 'array' || (p.type === 'number' && x.type === 'date'),
        )
        return (
          <section className="n-inputcard" key={p.id}>
            <div className="n-section">
              <strong>
                {i + 1}. {labelOf(p) || '새 입력'}
              </strong>
              <span className="grow" />
              <label className="g-inject">
                <input
                  type="checkbox"
                  aria-label={title + '필수'}
                  checked={p.required}
                  disabled={p.where === 'path'}
                  onChange={(e) => replace(p, { required: e.target.checked })}
                />
                필수
              </label>
              <IconBtn
                icon={Trash2}
                label={title + '삭제'}
                onClick={() => set({ inputs: a.inputs.filter((t) => t.id !== p.id) })}
              />
            </div>
            <div className="n-pgrid">
              <Field title="입력 이름">
                <input
                  className="g-input"
                  aria-label={title + '이름'}
                  value={p.key}
                  placeholder="equipmentId"
                  onChange={(e) =>
                    replace(p, {
                      key: e.target.value,
                      ...(!p.label || p.key === p.label ? { label: e.target.value } : {}),
                    })
                  }
                />
              </Field>
              <Field title="표시 이름">
                <input
                  className="g-input"
                  aria-label={title + '표시 이름'}
                  value={p.label}
                  placeholder="설비 ID"
                  onChange={(e) => replace(p, { label: e.target.value })}
                />
              </Field>
              <Field title="위치">
                <Select
                  label={title + '위치'}
                  value={p.where}
                  options={{ query: '쿼리', path: '경로', body: '본문' }}
                  onChange={(where) => replace(p, { where, required: where === 'path' || p.required })}
                />
              </Field>
              <Field title="자료형">
                <Select
                  label={title + '자료형'}
                  value={p.type}
                  options={inTypes}
                  onChange={(type) => replace(p, { type, match: '', value: '', compare: 'eq' })}
                />
              </Field>
            </div>
            <div className="n-ptest">
              <Field title="예시 입력값">
                <Typed
                  label={title + '예시 입력값'}
                  type={p.type}
                  value={p.value}
                  set={(value) => replace(p, { value })}
                />
              </Field>
              <Field title="모의 응답에서 비교할 열">
                <Select
                  label={title + '모의 필터'}
                  value={p.match}
                  options={[['', '모든 행 반환'], ...options.map((f) => [f.key, f.label])]}
                  onChange={(match) =>
                    replace(p, {
                      match,
                      compare:
                        p.type === 'number' && columns(a).find((f) => f.key === match)?.type === 'date'
                          ? 'recent'
                          : 'eq',
                    })
                  }
                />
              </Field>
              {p.match && (
                <Field title="비교 방식">
                  <Select
                    label={title + '비교 방식'}
                    value={p.compare}
                    options={
                      p.type === 'array'
                        ? { eq: '목록에 포함' }
                        : p.type === 'number' && f?.type === 'date'
                          ? { recent: '최근 N일' }
                          : Object.entries(allOps(f?.type)).filter(
                              ([k]) => !['exists', 'empty', 'recent'].includes(k),
                            )
                    }
                    onChange={(compare) => replace(p, { compare })}
                  />
                </Field>
              )}
            </div>
          </section>
        )
      })}
      <p className="g-help">
        예시 필터를 지정하면 입력값과 일치하는 행만 모의 응답에 포함됩니다. 목록 입력은 여러 값을 한 번에
        받습니다.
      </p>
    </>
  )
}
function Raw({ a, raw, edit, run, meta, changed }) {
  return (
    <div className="n-raw">
      <div className="n-section">
        <strong>예시 응답 또는 OpenAPI</strong>
        <button className="g-textlink" onClick={() => edit(sampleText(sampleJson))}>
          JSON 예시
        </button>
        <button className="g-textlink" onClick={() => edit(sampleText(openApi))}>
          OpenAPI 예시
        </button>
      </div>
      <textarea
        className="g-input n-code"
        aria-label="예시 응답 JSON"
        spellCheck="false"
        value={raw}
        placeholder={'{\n  "items": [\n    { "id": "P-101", "value": 42 }\n  ]\n}'}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="n-section">
        {meta?.operations?.length > 1 ? (
          <Select
            label="OpenAPI 작업 선택"
            options={meta.operations}
            value={meta.selected}
            onChange={(op) => run(raw, op)}
          />
        ) : (
          <small>{changed ? '변경된 예시를 분석하세요.' : 'JSON 형식 · 모의 데이터만 사용'}</small>
        )}
        <button className="btn primary" onClick={() => run(raw)}>
          <ListTree size={16} />
          응답 분석
        </button>
      </div>
      {meta?.generated && (
        <small>명세에서 임의의 예시 값을 만들었습니다. 실제 업무 값과 다를 수 있습니다.</small>
      )}
    </div>
  )
}
function Structure({ a, set, model, rows, issue }) {
  if (!model) return null
  const fields = a.fields,
    enabled = columns(a)
  function update(f, o) {
    set({ fields: fields.map((k) => (k.key === f.key ? { ...k, ...o } : k)) })
  }
  function change(grain) {
    const prior = fields.concat(a.hiddenFields || [])
    const next = schemaFor(model, grain, prior)
    set({
      grain,
      hiddenFields: prior.filter((f) => !next.some((k) => k.key === f.key)),
      fields: next,
      inputs: a.inputs.map((p) => (next.some((f) => f.key === p.match) ? p : { ...p, match: '' })),
    })
  }
  return (
    <>
      <Field
        title="결과 한 행의 기준"
        extra={
          <small>
            {rows?.length || 0}행 · {enabled.length}열
          </small>
        }
      >
        <Select
          label="결과 한 행의 기준"
          options={model.arrays.map((r) => [r.key, shortRoot(r.key) + ' · ' + r.count + '행'])}
          value={a.grain}
          onChange={change}
        />
        {a.grain.split('[]').length > 2 && (
          <small>
            {enabled.some((f) => f.owner !== a.grain)
              ? '각 행에 상위 항목도 표시합니다. 함께 표시할 값은 아래에서 선택하세요.'
              : '상위 항목의 값도 함께 선택할 수 있습니다.'}
          </small>
        )}
      </Field>
      <div className="n-schema">
        <div className="n-section">
          <strong>GSOP에서 사용할 항목</strong>
          <button
            className="g-textlink"
            onClick={() =>
              set({ fields: fields.map((f) => ({ ...f, enabled: enabled.length !== fields.length })) })
            }
          >
            {enabled.length === fields.length ? '전체 해제' : '전체 선택'}
          </button>
        </div>
        <div className="n-struct">
          <div className="n-coltitles">
            <span>응답 필드 · 예시 값</span>
            <span>표시 이름</span>
            <span>자료형</span>
            <span>업무 의미</span>
          </div>
          {fields.map((f, i) => {
            const original = model.fields.find((x) => x.key === f.key)
            return (
              <div key={f.key} className={'n-col' + (!f.enabled ? ' n-off' : '')}>
                <label className="n-key">
                  <input
                    type="checkbox"
                    aria-label={f.key + ' 사용'}
                    checked={f.enabled}
                    onChange={(e) => update(f, { enabled: e.target.checked })}
                  />
                  <span title={f.key}>
                    <code>{f.key === a.grain ? '$' : f.key.replace(f.owner + '.', '')}</code>
                    <small>
                      {f.owner !== a.grain ? '상위 · ' : ''}
                      {showVal(original?.example)}
                    </small>
                  </span>
                </label>
                <input
                  className="g-input"
                  aria-label={f.key + ' 표시 이름'}
                  disabled={!f.enabled}
                  value={f.label}
                  onChange={(e) => update(f, { label: e.target.value })}
                />
                <Select
                  label={f.key + ' 자료형'}
                  value={f.type}
                  options={types}
                  disabled={!f.enabled}
                  onChange={(type) => update(f, { type })}
                />
                <Select
                  label={f.key + ' 업무 의미'}
                  value={f.role}
                  options={roles}
                  disabled={!f.enabled}
                  onChange={(role) => update(f, { role })}
                />
              </div>
            )
          })}
        </div>
      </div>
      {issue ? (
        <Warning>{issue}</Warning>
      ) : (
        <Field title="결과 미리보기" extra={<small>처음 {Math.min(5, rows.length)}행</small>}>
          <Table label="응답 구조 미리보기" fields={enabled} rows={rows.slice(0, 5)} />
        </Field>
      )}
    </>
  )
}
function TestPanel({ a }) {
  const [params, enter] = useState(Object.fromEntries(a.inputs.map((p) => [p.key, p.value])))
  const [result, show] = useState(null)
  const rows = useMemo(() => {
    try {
      return project(a)
    } catch {
      return []
    }
  }, [a])
  function run() {
    try {
      checkApi(a)
      const job = {
        ...createJob('api'),
        api: ref(a),
        args: Object.fromEntries(
          a.inputs.map((p) => [
            p.key,
            !p.required && !params[p.key] ? { from: 'omit' } : { from: 'fixed', value: params[p.key] },
          ]),
        ),
      }
      const out = compute({ system: a.system, name: a.name, stages: [{ name: '시험', jobs: [job] }] }, [
        a,
      ]).steps[0]
      if (out.problem) throw Error(out.problem)
      show(out)
    } catch (e) {
      show({ error: e.message })
    }
  }
  return (
    <>
      <div className="n-section">
        <strong>호출할 입력값</strong>
        <small>실제 전송 없음</small>
      </div>
      {!!a.inputs.length && (
        <div className="n-testgrid">
          {a.inputs.map((p) => (
            <Field
              title={labelOf(p) + (p.required ? ' *' : '')}
              key={p.id}
              extra={<small>{p.key}</small>}
            >
              <Typed
                type={p.type}
                label={'시험 ' + p.label}
                value={params[p.key]}
                placeholder={p.type === 'array' ? '["A","B"]' : '입력값'}
                set={(value) => {
                  enter({ ...params, [p.key]: value })
                  show(null)
                }}
                choices={p.match ? [...new Set(rows.map((r) => r.vals[p.match]))] : []}
              />
            </Field>
          ))}
        </div>
      )}
      <div className="n-testcall">
        <button className="btn primary" onClick={run}>
          <FlaskConical size={16} />
          모의 호출
        </button>
        <small>{localDate} 기준 예시 응답을 사용합니다.</small>
      </div>
      {result?.error ? (
        <Warning>{result.error}</Warning>
      ) : (
        result && (
          <>
            <div className="g-bind">
              <code>{result.requests[0].url}</code>
            </div>
            <Field title={'응답 결과 ' + result.rows.length + '행'}>
              <Table label="모의 호출 결과" rows={result.rows} fields={result.fields} />
            </Field>
          </>
        )
      )}
    </>
  )
}
const tabs = { basic: '기본 정보', inputs: '입력', output: '응답 구조', test: '테스트' }
export function Studio({ app, api, system, jobId, dialog, onLeave, onChange, scope }) {
  const g = app.gs
  const [a, setApi] = useState(() => api || { ...emptyApi(system), version: 0 })
  const [raw, draft] = useState(api?.sample || ''),
    [changed, pending] = useState(false),
    [meta, setMeta] = useState(null)
  const [tab, go] = useState(api ? 'output' : 'basic'),
    [expanded, expand] = useState(!api)
  const [error, warn] = useState(''),
    [message, note] = useState(''),
    [dirty, mark] = useState(false)
  const refArea = useRef()
  const set = (payload) => {
    setApi((o) => ({ ...o, ...payload }))
    warn('')
    note('')
    mark(true)
    onChange?.(true)
  }
  function edit(raw) {
    draft(raw)
    pending(true)
    warn('')
    note('')
    mark(true)
    onChange?.(true)
  }
  function fromExample(ex) {
    const text = sampleText(ex.data)
    draft(text)
    switchTab('output')
    run(text, undefined, ex)
  }
  function run(text, id, starter) {
    try {
      const parsed = inferSample(parse(text), id)
      const model = analyse(parsed.data)
      const grain =
        model.arrays.some((x) => x.key === a.grain) && !!a.fields.length ? a.grain : model.preferred
      const fields = schemaFor(model, grain, a.fields.concat(a.hiddenFields || []))
      if (starter) for (const f of fields) f.label = starter.labels[f.label] || f.label
      if (!fields.length) throw Error('사용할 값이 없습니다. 데이터가 있는 응답으로 다시 시도하세요.')
      set({
        sample: sampleText(parsed.data),
        grain,
        fields,
        hiddenFields: [],
        ...(starter ? { name: starter.name, path: starter.path } : {}),
        ...(parsed.meta || {}),
      })
      pending(false)
      setMeta(parsed)
      expand(!!parsed.operations && parsed.operations.length > 1)
      note(
        parsed.generated
          ? '명세에서 예시 값과 항목을 만들었습니다.'
          : fields.length + '개 항목을 분석했습니다. 이름과 자료형을 확인하세요.',
      )
    } catch (e) {
      warn(e.message)
    }
  }
  const computed = useMemo(() => {
    if (!a.sample) return {}
    let model
    try {
      model = analyse(parse(a.sample))
      return { model, rows: project(a) }
    } catch (e) {
      return { model, rows: [], issue: e.message }
    }
  }, [a])
  function switchTab(key) {
    if (key === 'test' && changed) {
      warn('변경한 JSON에서 응답 분석을 먼저 실행하세요.')
      go('output')
      return
    }
    go(key)
    warn('')
    note('')
    refArea.current?.scrollTo({ top: 0 })
  }
  function save(connect) {
    try {
      if (changed || !a.sample) {
        go('output')
        expand(true)
        throw Error('예시 데이터를 입력하고 응답 분석을 실행하세요.')
      }
      if (!a.name.trim() || !a.path) go('basic')
      checkApi(a)
      const saved = dirty || !a.version ? g.saveApi(a) : a
      setApi(saved)
      mark(false)
      onChange?.(false)
      warn('')
      if (connect) {
        if (jobId) {
          g.bindApi(jobId, saved)
          app.notify(saved.name + ' v' + saved.version + ' · 연결 설정을 확인하세요.')
        } else g.show('attach', { api: saved })
      } else note('API v' + saved.version + ' 등록 완료 · GSOP에서 선택할 수 있습니다.')
    } catch (e) {
      warn(e.message)
    }
  }
  function copy() {
    setApi({ ...a, id: uid(), name: a.name + ' 복사본', version: 0 })
    mark(true)
    onChange?.(true)
    note('새 API로 등록합니다. 이름과 요청 경로를 확인하세요.')
    go('basic')
  }
  const saved = a.version && !dirty
  return (
    <div className="n-studio">
      <div className="n-studio-title">
        <div className="n-titleline">
          <span className="g-glyph g-query">
            <Braces size={19} />
          </span>
          <div className="g-flexcol">
            <h2>{a.name || '새 API 등록'}</h2>
            <small>
              {a.system} · {a.version ? 'v' + a.version : '등록 전'}
              {dirty ? ' · 편집 중' : ''}
            </small>
          </div>
          <span className="grow" />
          {a.version > 0 && <IconBtn icon={Copy} label="새 API로 복제" onClick={copy} />}
        </div>
        <div role="group" className="n-tabs" aria-label="API 설정">
          {Object.entries(tabs).map(([key, label]) => (
            <button key={key} aria-pressed={tab === key} onClick={() => switchTab(key)}>
              {label}
              {key === 'inputs' && <small>{a.inputs.length}</small>}
              {key === 'output' && !!a.fields.length && <small>{columns(a).length}</small>}
            </button>
          ))}
        </div>
      </div>
      <div className="n-sbody" ref={refArea}>
        {tab === 'basic' && <Basic a={a} set={set} scope={scope} />}
        {tab === 'inputs' && <Params a={a} set={set} />}
        {tab === 'output' && (
          <>
            {a.sample !== '' && (
              <button className="n-reveal" aria-expanded={expanded} onClick={() => expand(!expanded)}>
                <FileJson size={16} />
                {expanded ? 'JSON 접기' : '응답 JSON 보기·수정'}
                <span className="grow" />
                <ChevronDown size={15} />
              </button>
            )}
            {(expanded || !a.sample) && <Raw {...{ a, raw, edit, run, meta, changed }} />}
            {!a.sample && !changed && (
              <p className="g-help">
                예시를 붙여넣거나 JSON 예시를 누른 뒤 응답 분석을 실행하세요. 목록과 중첩 필드, 값의
                자료형을 제안합니다.
              </p>
            )}
            {!changed && <Structure a={a} set={set} {...computed} />}
          </>
        )}
        {tab === 'test' && <TestPanel a={a} />}
        {tab === 'basic' && (
          <div className="g-flex">
            <button className="btn" onClick={() => switchTab('inputs')}>
              입력 설정
            </button>
            <button className="btn" onClick={() => switchTab('output')}>
              응답 구조 설정
            </button>
          </div>
        )}
        {tab === 'basic' && !a.version && !dirty && !a.sample && (
          <section className="n-start">
            <strong>예시로 시작</strong>
            <small>응답 형태를 선택하면 기본 정보와 예시 데이터가 채워집니다.</small>
            <div className="n-start-options">
              {apiStarters.map((ex, i) => {
                const Icon = [Database, Layers, FileJson][i]
                return (
                  <button key={ex.title} onClick={() => fromExample(ex)}>
                    <Icon size={17} />
                    <span>{ex.title}</span>
                    <small>{ex.name}</small>
                    <ChevronRight size={15} />
                  </button>
                )
              })}
            </div>
          </section>
        )}
        {tab === 'inputs' && (
          <div>
            <button className="btn" onClick={() => switchTab('output')}>
              응답 구조 설정
            </button>
          </div>
        )}
      </div>
      <div className="n-studio-foot">
        {error ? (
          <Warning>{error}</Warning>
        ) : message ? (
          <p className="n-noted" role="status">
            <Check size={15} />
            {message}
          </p>
        ) : null}
        <div className="g-flex">
          <small>{g.temporaryApi ? '이 탭에만 유지' : '이 브라우저에만 저장'}</small>
          <div className="grow" />
          {jobId ? (
            <button className="btn primary" onClick={() => save(true)}>
              <Link2 size={15} />
              {saved ? '작업에 연결' : '등록 후 연결'}
            </button>
          ) : (
            <>
              {!saved && (
                <button className="btn" onClick={() => save(false)}>
                  <Save size={15} />
                  {a.version ? '새 버전 저장' : '등록'}
                </button>
              )}
              {!!saved && !dialog && a.method === 'GET' && (
                <button className="btn" onClick={() => g.show('define', { api: a })}>
                  <Plus size={15} />
                  업무 기능으로 등록
                </button>
              )}
              <button className="btn primary" onClick={() => save(true)}>
                <Link2 size={15} />
                {saved ? 'GSOP에 연결' : '등록 후 연결'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
export function ApiDialog({ app }) {
  const g = app.gs,
    m = g.modal,
    dirty = useRef(false)
  async function close() {
    if (
      dirty.current &&
      !(await g.ask('API 편집을 닫을까요?', '등록하지 않은 변경 사항은 사라집니다.', '닫기', true))
    )
      return
    g.close()
  }
  return (
    <Modal title={m.api ? 'API 설정' : 'API 등록'} large className="g-dialog n-api-modal" close={close}>
      <Studio
        app={app}
        api={m.api}
        system={g.doc.system}
        scope={[g.doc.system]}
        jobId={m.id}
        dialog
        onChange={(v) => {
          dirty.current = v
        }}
      />
    </Modal>
  )
}
export function Attach({ app }) {
  const g = app.gs,
    api = g.modal.api,
    doc = g.doc
  const [stage, choose] = useState(g.current?.stage.id || doc.stages[0].id)
  const [job, change] = useState(g.current?.job.id || '')
  function add() {
    app.openEditor(doc.system)
    g.addApi(
      api,
      doc.stages.find((s) => s.id === stage),
    )
  }
  const target = g.plan.steps.find((s) => s.job.id === job)?.job
  const connectionProblem =
    target?.kind === 'linked' && !readMethod(api)
      ? '변경 요청은 조회 작업과 분리해 새 작업으로 추가하세요.'
      : target?.api_connections?.length >= 16
        ? '한 작업에 조회 API를 16개까지 연결할 수 있습니다.'
        : ''
  function connect() {
    if (connectionProblem) return
    app.openEditor(doc.system)
    g.bindApi(job, api)
  }
  return (
    <>
      <div className="g-recap">
        <Glyph kind="api" />
        <div>
          <h3>{api.name}</h3>
          <small>
            {api.system} · v{api.version} · 입력 {api.inputs.length}개 · 결과 {columns(api).length}개
          </small>
        </div>
      </div>
      <div className="g-form">
        {!doc.entryForm && doc.system === api.system && (
          <>
            <p>
              편집 중인 절차 · <strong>{doc.name || '새 업무 절차'}</strong>
            </p>
            <Field title="단계에 새 작업으로 추가">
              <div className="g-flex">
                <Select
                  label="추가할 단계"
                  value={stage}
                  options={doc.stages.map((s, i) => [s.id, i + 1 + ' ' + s.name])}
                  onChange={choose}
                />
                <button className="btn" onClick={add}>
                  <Plus size={15} />
                  작업 추가
                </button>
              </div>
            </Field>
            {!!g.plan.steps.length && (
              <Field title={target?.kind === 'linked' ? '기존 작업에 API 추가' : '기존 작업에 연결'}>
                {connectionProblem && <small role="status">{connectionProblem}</small>}
                <div className="g-flex">
                  <Select
                    label="연결할 작업"
                    value={job}
                    options={g.plan.steps.map((s) => [s.job.id, name(s)])}
                    onChange={change}
                  />
                  <button className="btn" disabled={!!connectionProblem} onClick={connect}>
                    <Link2 size={15} />
                    작업 연결
                  </button>
                </div>
              </Field>
            )}
          </>
        )}
        <p className="g-help">
          새 절차로 시작하면 이 API를 첫 작업에 연결합니다. 필수 입력은 작업 설정에서 추가할 수 있습니다.
        </p>
        <div className="g-dialogfoot">
          <button className="btn" onClick={g.close}>
            닫기
          </button>
          <span className="grow" />
          <button
            className="btn primary"
            onClick={() => g.switchDoc(app, null, 'blank', api.system, api)}
          >
            <FilePlus2 size={15} />새 절차로 시작
          </button>
        </div>
      </div>
    </>
  )
}
export function ToolHub({ app, ScopeButton }) {
  const g = app.gs
  const [q, search] = useState(''),
    [writing, writingSet] = useState(false)
  function edit(next) {
    app.locks.dirty = next
    writingSet(next)
  }
  useEffect(
    () => () => {
      app.locks.dirty = false
    },
    [app.locks],
  )
  const scope = app.data.managed_systems
  const list = latest(g.catalog).filter((a) => scope.includes(a.system))
  const filtered = list.filter((a) =>
    [a.name, a.path, a.system].join(' ').toLowerCase().includes(q.toLowerCase().trim()),
  )
  const fresh = g.catalogId === 'new'
  const api = fresh ? null : list.find((a) => a.id === g.catalogId) || list[0]
  const mobile = useMedia('(max-width: 900px)')
  const isWork = g.toolTab === 'work'
  async function safe(fn) {
    if (
      writing &&
      !(await g.ask('API 편집을 종료할까요?', '등록하지 않은 변경 사항은 사라집니다.', '이동', true))
    )
      return
    edit(false)
    fn()
  }
  const open = (id) => {
    if (id !== g.catalogId) safe(() => g.selectApi(id))
  }
  return (
    <div className="g-editor n-hub">
      <header className="k-top bar g-top">
        {!app.showNav && !app.narrow && (
          <>
            <IconBtn label="메뉴 펼치기" icon={PanelLeft} onClick={app.toggleNav} />
            <ScopeButton app={app} mini />
            <span className="rule" />
          </>
        )}
        <IconBtn label="절차 편집으로" icon={ChevronLeft} size={19} onClick={() => safe(app.register)} />
        <h1>도구</h1>
        <Segment
          label="도구 보기"
          options={{ work: '업무 기능', api: 'API 관리' }}
          value={g.toolTab}
          set={(tab) => {
            if (tab !== g.toolTab) safe(() => g.setToolTab(tab))
          }}
        />
        <span className="grow" />
        <button className="g-quiet w-legacy" onClick={() => safe(() => app.go({ space: 'tools' }))}>
          기존 도구
        </button>
        <button className="btn n-return" onClick={() => safe(app.register)}>
          <FileText size={15} />
          절차 편집
        </button>
        <button
          className="btn primary w-tooladd"
          aria-label={isWork ? '업무 기능 등록' : 'API 등록'}
          title={isWork ? '업무 기능 등록' : 'API 등록'}
          onClick={() => (isWork ? g.show('define') : open('new'))}
        >
          <Plus size={16} />
          <span>{isWork ? '업무 기능 등록' : 'API 등록'}</span>
        </button>
      </header>
      {isWork ? (
        <Functions app={app} />
      ) : (
        <div className="n-hubbody">
          {!mobile ? (
            <div className="n-catalog">
              <div className="n-section">
                <strong>등록 API</strong>
                <small>{filtered.length}개</small>
              </div>
              <div className="g-search">
                <Search size={15} />
                <input
                  type="search"
                  data-search="primary"
                  aria-label="등록 API 검색"
                  value={q}
                  placeholder="이름 또는 경로 검색"
                  onChange={(e) => search(e.target.value)}
                />
              </div>
              <div className="n-catrows">
                {scope.map((sys) => (
                  <React.Fragment key={sys}>
                    {filtered.some((a) => a.system === sys) && <h3>{sys}</h3>}
                    {filtered
                      .filter((a) => a.system === sys)
                      .map((a) => (
                        <button
                          className="n-tool"
                          key={a.id}
                          aria-pressed={api?.id === a.id}
                          onClick={() => open(a.id)}
                        >
                          <span className="ell">{a.name}</span>
                          <small>
                            <span className="n-method">{a.method}</span>입력 {a.inputs.length} · 결과{' '}
                            {columns(a).length} · v{a.version}
                          </small>
                        </button>
                      ))}
                  </React.Fragment>
                ))}
                {!filtered.length && <p className="g-empty">검색 결과가 없습니다.</p>}
              </div>
              <small className="n-localnote">모의 API · 사내 서비스에 연결하지 않습니다.</small>
            </div>
          ) : (
            <div className="n-pickapi">
              <Select
                label="등록 API 목록"
                value={api?.id || 'new'}
                options={[['new', '새 API 등록'], ...list.map((a) => [a.id, a.system + ' · ' + a.name])]}
                onChange={open}
              />
            </div>
          )}
          <Studio
            app={app}
            system={scope[0]}
            api={api}
            scope={scope}
            onChange={edit}
            key={(api?.id || 'new') + scope.join()}
          />
        </div>
      )}
    </div>
  )
}
