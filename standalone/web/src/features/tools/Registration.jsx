import { useRef, useState, useLayoutEffect } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  Play,
  Save,
  Table2,
  Paperclip,
  SlidersHorizontal,
  CircleAlert,
  Plus,
} from 'lucide-react'
import { useAction } from '../../shared/ActionUI.jsx'
import { prepare, saveOperation } from './registration.js'
import { useConfirmation } from '../../shared/Confirmation'
import { nameFields, nameColumns, suggestFieldName } from './address.js'
import { Surface, Btn, Select, Editable } from '../../shared/Controls.jsx'
import { DocumentPicker, Parameters, SheetInput } from './ApiFields.jsx'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import {
  detectResponse,
  resolveParameters,
  hydrateParameters,
  selectResponseFields,
  sheetMatch,
} from './discovery.js'
import { protectedKey, safeMeta } from './parameters.js'
import ApiPlacement from './Placement.jsx'
import ResponseFields, { FieldShortcuts } from './ResponseFields.jsx'

import { MethodHelp, ReviewRequest } from './Method.jsx'
import { previewOnly, metadataOnly } from '../../domain/connections/methods.js'
import { ResponseColumns } from './Bench.jsx'
const initialRegistration = {
  method: 'GET',
  name: '',
  purpose: '',
  url: '',
  inputs: [],
  fields: [],
  group_ids: [],
  state: 'active',
  result_path: '',
  unit: '',
}
export default function ApiRegistration({
  current,
  catalog,
  bridge,
  action,
  back,
  finish,
  locks,
  groups,
  onRegistered,
  replaceAction,
  context,
  openOther,
  advanced,
  setup,
  services,
  sample,
  firstExample,
  returnToDraft,
  showSample,
}) {
  const request = useAction(locks),
    preview = useRef(null),
    scroller = useRef(null),
    editor = useRef(null)
  const confirm = useConfirmation()
  const [form, update] = useState(
    () =>
      current || {
        ...initialRegistration,
        method: action.method88 || 'GET',
        service_id: services.find((s) => s.configured)?.id || services[0]?.id || '',
      },
  )
  const [absolute, showAbsolute] = useState(false)
  const [path, editPath] = useState(form.url)
  const [values, input] = useState(current?.test_values || {})
  const [mode, selectMode] = useState('')
  const [doc, setDoc] = useState(null)
  const [result, show] = useState(null),
    [done, saved] = useState(null)
  const [template, setTemplate] = useState(null)
  const sheet = template?.fields.map((f) => f.label) || []
  const [matched, assign] = useState({})
  const [extra, setExtra] = useState(false)
  const service = services.find((s) => s.id === form.service_id)
  const testing = action.kind === 'test',
    readOnly = !!done || testing
  const count = form.fields.filter((f) => f.selected !== false).length
  const loaded = !!form.url && path === form.url
  const sending = previewOnly(form)
  const metadata = metadataOnly(form)
  const canSave =
    result &&
    (result.preview ||
      result.rows.length > 0 ||
      (metadata && result.status >= 200 && result.status < 300))
  const selectMethod = (method) => {
    if (method === 'FILE') {
      // Keyboard selection can happen before the text field blurs.
      const parsed = !loaded && path.trim() ? openPath() : null
      if (!loaded && path.trim() && !parsed) return
      return openOther({
        ...form,
        ...(template || {}),
        url: parsed?.url ?? (loaded ? form.url : ''),
        method,
      })
    }
    if (method === form.method) return
    showAbsolute(false)
    const custom = form.name !== form.autoName87 ? form.name : ''
    const inputs = form.inputs.filter((p) => p.in !== 'body' || ['POST', 'PATCH', 'PUT'].includes(method))
    modify({
      method,
      name: custom,
      autoName87: '',
      inputs,
      fields: template?.fields || [],
      result_path: template?.result_path || '',
    })
    input({})
    assign({})
    setExtra(false)
  }
  const top = () => requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }))
  // Scroll after the table exists, including slower mobile paints.
  useLayoutEffect(() => {
    if (
      (result || request.error || done) &&
      !request.pending &&
      window.matchMedia('(max-width: 920px)').matches
    )
      preview.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [result, done, request.error, request.pending])
  const focusValue = () => {
    const from = document.activeElement
    requestAnimationFrame(() => {
      // A fast Tab or click can already have moved to the name or a trial value.
      if (from?.isConnected && from !== document.activeElement) return
      const value = editor.current?.querySelector('.values87 :is(select,input,textarea)')
      const name = editor.current?.querySelector('[aria-label="API 이름"]')
      ;(value || (name && !name.value && name) || editor.current?.querySelector('#path87'))?.focus()
    })
  }
  const stale = () => {
    show(null)
    request.setError('')
    request.setNotice('')
  }
  const change = (x) => {
    locks.dirty = true
    update((prev) => ({ ...prev, ...x }))
    request.setError('')
  }
  const modify = (x) => {
    stale()
    change(x)
  }
  const write = (name, v) => {
    stale()
    input((prev) => ({ ...prev, [name]: v }))
  }
  const local = testing && current?.local
  const openPath = (raw = path, id = form.service_id, preset = null) => {
    if (!raw.trim()) return
    try {
      const details = hydrateParameters(raw, id, catalog, form)
      const keep = details.url === form.url && id === form.service_id && details.method === form.method
      showAbsolute(details.absolute)
      editPath(details.url)
      modify({
        method: details.method,
        name: !preset && form.name && form.name !== form.autoName87 ? form.name : details.name,
        autoName87: details.name,
        service_id: id,
        url: details.url,
        inputs: details.inputs,
        ...(!keep
          ? { fields: template?.fields || details.fields, result_path: template?.result_path || '' }
          : {}),
      })
      input(preset?.test_values || (keep ? { ...values, ...details.values } : details.values))
      if (!keep) {
        assign({})
        setExtra(false)
      }
      return details
    } catch (err) {
      stale()
      showAbsolute(false)
      editPath(raw.trim().startsWith('/') && !protectedKey.test(raw) ? raw : '')
      request.setError(err.message)
      return null
    }
  }
  const open = (entry) => {
    if (!entry?.url) return

    showAbsolute(false)
    modify({
      ...initialRegistration,
      method: entry.method || 'GET',
      name: entry.name,
      autoName87: entry.name,
      purpose: entry.purpose || '',
      unit: entry.unit || '',
      url: entry.url,
      inputs: nameFields(entry.inputs),
      body_required: entry.body_required,
      auth_requirements: entry.auth_requirements,
      fields: nameColumns(entry.fields),
      result_path: entry.result_path,
    })
    editPath(entry.url)
    input(entry.values || {})
    setTemplate(null)
    setDoc(null)
    assign({})
    selectMode('')
    setExtra(false)
    top()
  }
  const close = () => {
    if (mode) {
      selectMode('')
      setDoc(null)
      request.setError('')
      top()
      return
    }
    if (sample) return back()
    if (done)
      return onRegistered
        ? onRegistered(done, true)
        : finish({ space: 'tools', tool: done.id, tab: 'uses' }, done.name + ' 저장 완료')
    return back()
  }
  const patchGroup = (observed, path, original) => {
    const { fields, rows } = selectResponseFields(observed, path, original)
    const matching = sheetMatch(fields, sheet, matched)
    assign(matching)
    const formatted = fields.map((f) => (matching[f.path] ? { ...f, label: matching[f.path] } : f))
    update((f) => ({ ...f, result_path: path, fields: formatted }))
    show({ ...observed, path, rows })
  }
  async function trial() {
    stale()
    if (!service?.configured && !local) throw Error('먼저 허용된 서비스를 선택하세요.')
    let value = values,
      definition = form
    if (!loaded && !readOnly) {
      if (!path.trim()) throw Error('요청 경로를 입력하세요.')
      const details = openPath()
      if (!details) return
      const keep = details.url === form.url && details.method === form.method
      definition = {
        ...form,
        method: details.method,
        url: details.url,
        inputs: details.inputs,
        name: form.name || details.name,
        ...(!keep ? { fields: template?.fields || [], result_path: template?.result_path || '' } : {}),
      }
      value = keep ? { ...values, ...details.values } : details.values
    }
    const args = resolveParameters(definition, value)
    if (previewOnly(definition)) {
      show({ preview: true, args, rows: [] })
      return
    }
    const discover = definition.method === 'GET'
    const { result: r } = await bridge.submit(
      testing
        ? {
            action: 'api_test',
            api_id: current.id,
            version: current.version,
            expected_revision: current.revision,
            arguments: args,
            transient: true,
          }
        : {
            action: 'api_probe',
            api: prepare({ ...definition, name: definition.name.trim() || '등록 전 조회' }, discover),
            discover,
            arguments: args,
            expected_revision: 0,
          },
    )
    if (r.status !== 'succeeded' || r.completeness === 'partial')
      throw Error('응답이 완전하지 않습니다. 조회 범위를 줄여 다시 시도하세요.')
    if (testing || !discover) show({ rows: r.items.map((x) => x.row), args, status: r.http_status })
    else {
      const observed = detectResponse(r.observed, definition, catalog)
      patchGroup({ ...observed, args, status: r.http_status }, observed.path, definition.fields)
    }
  }
  async function save() {
    const name = form.name.trim()
    const fields = form.fields.filter((f) => f.selected !== false).map(safeMeta)
    if (!name) throw Error('도구 목록에서 찾을 API 이름을 입력하세요.')
    if ((!sending && !metadata && !fields.length) || fields.length > 100)
      throw Error('업무에 사용할 열을 1~100개 선택하세요.')
    if (new Set(fields.map((f) => f.label.trim())).size !== fields.length)
      throw Error('같은 열 이름이 있습니다. 구별할 수 있는 이름을 붙여 주세요.')
    if (!canSave) throw Error('결과가 있는 조건으로 시험 조회한 뒤 사용할 열을 확인하세요.')
    const { test_values, autoName87, ...contract } = form
    const api = prepare(
      {
        ...contract,
        name,
        fields,
        inputs: form.inputs.map(({ value, example, ...p }) => ({ ...p, label: p.label || p.name })),
      },
      false,
    )
    const item = await saveOperation({ api, current, bridge, confirm })
    if (!item) return
    locks.dirty = false
    saved(item)
    if (!window.matchMedia('(max-width: 920px)').matches) top()
  }
  const call = () => request.run(trial)
  const empty = !loaded && !result && !testing
  const title = done
    ? 'API 등록 완료'
    : testing
      ? 'API 시험 조회'
      : current
        ? 'API 명세 관리'
        : '새 API 등록'
  return (
    <Surface
      api
      register={returnToDraft || (onRegistered ? close : undefined)}
      title={title}
      back={close}
    >
      <div className="screen76 register-work read87">
        <div className="workbar reg-bar">
          <Btn className="flat back" icon={ChevronLeft} onClick={close}>
            {mode || sample ? 'API 등록' : onRegistered ? '업무 절차' : '도구'}
          </Btn>
          <div className="vline" />
          <h1>{title}</h1>
          <span className="fill" />
          {!readOnly && !mode && !current && (
            <>
              <Btn icon={Paperclip} onClick={() => selectMethod('FILE')}>
                파일 API
              </Btn>
              <DocumentPicker
                locks={locks}
                open={open}
                request={request}
                submit={bridge.submit}
                service={form.service_id}
                inline
                onDoc={(v) => {
                  setDoc(v)
                  selectMode('doc')
                  top()
                }}
              />
              <Btn
                className="flat sheetBtn87"
                icon={Table2}
                onClick={() => {
                  request.setError('')
                  selectMode('sheet')
                  top()
                }}
              >
                표 붙여넣기
              </Btn>
            </>
          )}
        </div>
        <div className="reg-scroller scroll" ref={scroller}>
          <fieldset className="live-form" disabled={request.pending}>
            {mode === 'doc' ? (
              <DocumentPicker
                locks={locks}
                open={open}
                request={request}
                submit={bridge.submit}
                service={form.service_id}
                initialDoc={doc}
              />
            ) : mode === 'sheet' ? (
              <SheetInput
                locks={locks}
                inline
                back={close}
                open={(v) => {
                  setTemplate(v)
                  modify(v)
                  assign({})
                  stale()
                  selectMode('')
                  locks.dirty = true
                  top()
                }}
              />
            ) : (
              <div className="bench87">
                <section ref={editor} className="request87" aria-label="API 설정">
                  {loaded && (
                    <span className="channel88" aria-hidden="true">
                      <ArrowRight size={18} />
                    </span>
                  )}
                  <header>
                    <h2>{readOnly ? form.name : 'API 설정'}</h2>
                    {readOnly ? (
                      <small>{service?.name}</small>
                    ) : (
                      <Select
                        label="서비스"
                        value={form.service_id}
                        options={[...services.map((s) => [s.id, s.name]), ['', '＋ 서비스 등록']]}
                        onChange={(id) => {
                          showAbsolute(false)
                          modify({ service_id: id })
                          input({})
                          assign({})
                        }}
                      />
                    )}
                  </header>
                  {context && !done && <div className="context87">{context}에 연결할 API</div>}
                  {readOnly ? (
                    <code className="url87">
                      {form.method} {form.url}
                    </code>
                  ) : (
                    <>
                      {setup(service, (s) => modify({ service_id: s.id }), request)}
                      <label className="formLine87" htmlFor="path87">
                        요청 방식과 경로
                      </label>
                      <div className="path87">
                        <Select
                          label="요청 방식"
                          value={form.method}
                          options={[
                            'GET',
                            'POST',
                            'PUT',
                            'PATCH',
                            'DELETE',
                            'HEAD',
                            'OPTIONS',
                            ...(!current ? [['FILE', '사내 API로 파일 전송 · POST']] : []),
                          ]}
                          onChange={selectMethod}
                        />
                        <input
                          type="text"
                          autoComplete="off"
                          id="path87"
                          aria-label="요청 경로"
                          className="field-input"
                          value={path}
                          onChange={(e) => {
                            stale()
                            locks.dirty = true
                            showAbsolute(false)
                            editPath(e.target.value)
                          }}
                          onBlur={(e) => {
                            if (!loaded && path.trim() && !e.relatedTarget?.closest('[data-probe]'))
                              openPath()
                          }}
                          onPaste={(e) => {
                            const raw = e.clipboardData.getData('text')
                            if (
                              /^(?:(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+)?\//i.test(raw.trim()) ||
                              /https?:/i.test(raw)
                            ) {
                              e.preventDefault()
                              openPath(raw)
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              e.preventDefault()
                              if (!loaded) {
                                if (openPath()) focusValue()
                              } else call()
                            }
                          }}
                          placeholder={
                            form.method === 'GET'
                              ? '/equipment?plantCd=P01'
                              : form.method === 'POST'
                                ? '/history/search'
                                : 'API 문서의 경로'
                          }
                        />
                      </div>
                      <MethodHelp op={loaded ? form : { ...form, url: '' }} />
                      {absolute && loaded ? (
                        <p className="hint87 parsed89" role="status">
                          붙여넣은 주소에서 경로와 입력값만 가져왔습니다. 선택한 서비스의 허용 주소로
                          조회합니다.
                        </p>
                      ) : (
                        <p className="hint87 protect88">
                          전체 주소나 경로를 붙여넣으세요. 키와 비밀번호는 빼 주세요.
                        </p>
                      )}
                      <label className="formLine87">
                        API 이름
                        <input
                          aria-label="API 이름"
                          className="field-input"
                          value={form.name}
                          maxLength={180}
                          placeholder="업무에서 찾기 쉬운 이름"
                          onChange={(e) => change({ name: e.target.value })}
                        />
                      </label>
                      {sheet.length > 0 && (
                        <p className="sheet87">
                          붙여 넣은 표 · {sheet.join(' / ')}
                          <button
                            onClick={() => {
                              setTemplate(null)
                              assign({})
                              stale()
                            }}
                          >
                            해제
                          </button>
                        </p>
                      )}
                    </>
                  )}
                  {!done && (
                    <>
                      <div className="section87">
                        <div className="title87">
                          <h3>보낼 값</h3>
                          {!readOnly && (
                            <Btn
                              small
                              className="flat tinted"
                              icon={form.inputs.length || extra ? SlidersHorizontal : Plus}
                              aria-expanded={extra}
                              onClick={() => {
                                setExtra(!extra)
                                if (!extra && !form.inputs.length)
                                  modify({
                                    inputs: [
                                      {
                                        name: '',
                                        label: '',
                                        type: 'string',
                                        in: ['POST', 'PUT', 'PATCH'].includes(form.method)
                                          ? 'body'
                                          : 'query',
                                        required: true,
                                      },
                                    ],
                                  })
                              }}
                            >
                              {extra ? '접기' : form.inputs.length ? '입력 설정' : '입력 추가'}
                            </Btn>
                          )}
                        </div>
                        {form.inputs.length > 0 ? (
                          <div className="values87">
                            {form.inputs.map((p, i) => (
                              <div key={i} className="input87">
                                <div>
                                  {!readOnly && p.name ? (
                                    <Editable
                                      className="label89"
                                      value={p.label || p.name}
                                      label={(p.label || p.name) + ' 표시 이름 변경'}
                                      onChange={(v) => {
                                        if (v)
                                          change({
                                            inputs: form.inputs.map((a, n) =>
                                              n === i ? { ...a, label: v } : a,
                                            ),
                                          })
                                      }}
                                    />
                                  ) : (
                                    <b>{p.label || p.name || '입력 ' + (i + 1)}</b>
                                  )}
                                  <small>{p.required ? '필수' : '선택'}</small>
                                  {p.name && p.label && p.label !== p.name && (
                                    <code className="key88">{p.name}</code>
                                  )}
                                </div>
                                <ParamValue
                                  p={p}
                                  value={values[p.name] ?? ''}
                                  onChange={(v) => write(p.name, v)}
                                  label={(p.label || p.name || '입력 ' + (i + 1)) + ' 시험값'}
                                />
                                {p.hint ? (
                                  <p className="hint87">{p.hint}</p>
                                ) : !readOnly &&
                                  i === 0 &&
                                  p.name &&
                                  (p.label === p.name || p.label === suggestFieldName(p.name)) ? (
                                  <p className="hint87 nameHint89">
                                    {p.label === p.name
                                      ? '이름을 눌러 업무에서 부르는 말로 바꿀 수 있습니다.'
                                      : '추천 이름을 바꿔도 API 항목명은 유지됩니다.'}
                                  </p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="hint87">
                            {empty
                              ? '경로 또는 API 문서에서 입력 항목을 가져옵니다.'
                              : '이 요청은 입력값이 없습니다.'}
                          </p>
                        )}
                        {extra && !readOnly && (
                          <Parameters
                            op={form}
                            patch={(patch) => {
                              modify(patch)
                              input((old) =>
                                Object.fromEntries(
                                  patch.inputs
                                    .filter((p) => Object.hasOwn(old, p.name))
                                    .map((p) => [p.name, old[p.name]]),
                                ),
                              )
                            }}
                          />
                        )}
                      </div>
                      <div className="foot87">
                        <small>
                          {sending ? '요청은 전송하지 않습니다.' : '시험값은 업무에 저장되지 않습니다.'}
                        </small>
                        <Btn
                          data-probe=""
                          primary={!result}
                          icon={Play}
                          disabled={(!service?.configured && !local) || (!path.trim() && !testing)}
                          onClick={call}
                        >
                          {sending
                            ? '요청 미리보기'
                            : request.pending && !result
                              ? '조회 중'
                              : '시험 조회'}
                        </Btn>
                      </div>
                    </>
                  )}
                  {done && (
                    <div className="registeredDef87">
                      <h3>업무에서 사용할 항목</h3>
                      <dl>
                        <dt>입력</dt>
                        <dd>{form.inputs.map((p) => p.label || p.name).join(', ') || '없음'}</dd>
                        <dt>결과</dt>
                        <dd>{done.fields.map((f) => f.label).join(', ') || '결과 항목 미지정'}</dd>
                      </dl>
                      <small>
                        {sending
                          ? 'API 명세만 등록했습니다. 요청은 보내지 않았습니다.'
                          : '시험값은 저장하지 않았습니다. 업무 수행 시 새로 조회합니다.'}
                      </small>
                    </div>
                  )}
                  {!readOnly && (
                    <details className="other87">
                      <summary>용도와 사용 권한</summary>
                      <div className="horizontal live-unit">
                        <span>표 한 줄의 의미</span>
                        <Editable
                          value={form.unit || ''}
                          label="표 한 줄의 의미 변경"
                          placeholder="설비, 보전 기록 등"
                          maxLength={40}
                          onChange={(unit) => change({ unit })}
                        />
                      </div>
                      <label className="formLine87">
                        용도
                        <input
                          className="field-input"
                          aria-label="용도"
                          value={form.purpose}
                          onChange={(e) => change({ purpose: e.target.value })}
                          placeholder="이름과 같으면 생략"
                        />
                      </label>
                      {groups.map((g) => (
                        <label key={g.id}>
                          <input
                            type="checkbox"
                            checked={form.group_ids.includes(g.id)}
                            onChange={(e) =>
                              change({
                                group_ids: e.target.checked
                                  ? [...form.group_ids, g.id]
                                  : form.group_ids.filter((x) => x !== g.id),
                              })
                            }
                          />
                          {g.name}
                        </label>
                      ))}
                      <p className="hint87">
                        그룹을 고르지 않으면 모든 그룹에 표시됩니다. 실제 조회에는 서비스 접근 권한이
                        필요합니다.
                      </p>
                      {advanced && <Btn onClick={advanced}>상세 명세</Btn>}
                    </details>
                  )}
                </section>
                <section
                  ref={preview}
                  className="received87"
                  aria-label={empty ? '입력 예시' : sending ? '전송 내용' : '조회 결과'}
                >
                  <header>
                    <h2>
                      {empty && !request.error
                        ? '내장 API로 해보기'
                        : sending
                          ? '전송 내용'
                          : result
                            ? '조회 결과'
                            : '받는 결과'}
                    </h2>
                    {(!sending || !result?.preview) && (
                      <small className="sim87">
                        {empty
                          ? '입력 예시'
                          : sending
                            ? '전송 안 함'
                            : local
                              ? '내장 API'
                              : result?.status
                                ? 'HTTP ' + result.status
                                : '연결된 서비스'}
                      </small>
                    )}
                  </header>
                  {request.error ? (
                    <div className="issue87" role="alert">
                      <CircleAlert size={19} />
                      <div>
                        <b>{result ? '등록 내용을 확인하세요' : '입력 내용을 확인하세요'}</b>
                        <p>{request.error}</p>
                      </div>
                    </div>
                  ) : null}
                  {result?.preview ? (
                    <ReviewRequest op={form} args={result.args} />
                  ) : result ? (
                    <ResponseFields
                      {...{ form, result, readOnly, sheet, matched, assign }}
                      patch={(fields) => change({ fields })}
                      pathChange={(key) => patchGroup(result, key, form.fields)}
                      again={!done ? focusValue : null}
                    />
                  ) : !testing && (!loaded || request.error) ? (
                    <FieldShortcuts catalog={catalog} firstExample={firstExample} choose={showSample} />
                  ) : !request.error ? (
                    <div className="waiting87">
                      <Table2 size={24} />
                      <strong>
                        {sending
                          ? '보낼 값을 먼저 확인하세요'
                          : request.pending
                            ? '조회 중입니다'
                            : '시험 조회로 결과를 확인하세요'}
                      </strong>
                      {!sending && !!form.fields.length ? (
                        <ResponseColumns op={form} />
                      ) : (
                        <p>
                          {sending
                            ? '요청 미리보기에서 전송할 내용을 검토할 수 있습니다.'
                            : '받은 값과 보낸 조건을 함께 보여줍니다.'}
                        </p>
                      )}
                    </div>
                  ) : null}
                  {canSave && !readOnly && (
                    <div className="foot87 registerNow87">
                      <span>
                        {!form.name.trim()
                          ? '등록할 이름을 입력하세요'
                          : sending
                            ? '명세만 등록'
                            : count
                              ? count + '개 열 사용'
                              : metadata
                                ? '응답 상태 확인'
                                : '열을 하나 이상 선택하세요'}
                      </span>
                      <Btn
                        icon={Save}
                        primary
                        disabled={(!sending && !metadata && !count) || !form.name.trim()}
                        onClick={() => request.run(save)}
                      >
                        {current ? '새 판 저장' : '목록에 등록'}
                      </Btn>
                    </div>
                  )}
                  {sending && done && (
                    <div className="foot87">
                      <Btn primary onClick={close}>
                        {onRegistered ? '작업으로 돌아가기' : '도구 목록으로'}
                      </Btn>
                    </div>
                  )}
                  {!sample && !sending && (done || (testing && canSave)) && (
                    <ApiPlacement
                      {...{ bridge, context, onRegistered, replaceAction, close, testing }}
                      item={done || current}
                      args={result?.args}
                    />
                  )}
                </section>
              </div>
            )}
            {mode && request.error && (
              <p role="alert" className="warn87">
                {request.error}
              </p>
            )}
          </fieldset>
        </div>
      </div>
    </Surface>
  )
}
