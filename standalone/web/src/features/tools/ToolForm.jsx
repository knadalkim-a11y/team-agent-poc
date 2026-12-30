import '../connections/connections.css'
import '../builder/author.css'
import '../connections/forms.css'
import '../connections/live.css'
import './registration.css'
import './tools.css'
import React, { useState } from 'react'
import ApiEditor from './ApiEditor.jsx'
import { useConfirmation } from '../../shared/Confirmation'
import Response from './ResponsePicker.jsx'
import {
  ArrowDown,
  ArrowRight,
  Braces,
  ChevronRight,
  Link2,
  Plus,
  Trash2,
  Play,
  Save,
} from 'lucide-react'
import { Results } from '../execution/TaskResults.jsx'
import { Modal, Icon, useWork } from '../../shared/WorkspaceUI.jsx'
import { useLoad, useAction, Wait, Message, Field } from '../../shared/ActionUI.jsx'
import { isRead, entries, asText } from '../../domain/graph/actions.js'

const types = [
  ['string', '문자'],
  ['number', '숫자'],
  ['integer', '정수'],
  ['boolean', '참·거짓'],
  ['array', '목록'],
  ['object', '객체'],
]
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
const empty = {
  name: '',
  url: '',
  method: 'GET',
  purpose: '',
  service_id: '',
  inputs: [],
  fields: [],
  state: 'active',
  result_path: '',
  group_ids: [],
}

export default function ToolForm(props) {
  const { bridge, action, back, inline, locks } = props
  const { data } = useWork()
  const [legacy, setLegacy] = useState(false)
  const [preview, setPreview] = useState(false)
  const confirm = useConfirmation()
  // Losing the selected tool or its access must also release its unsaved-input guard.
  React.useLayoutEffect(() => {
    if (inline)
      return () => {
        locks.dirty = false
      }
  }, [inline, locks])
  const info = useLoad(async (signal) => {
    const [{ api_catalog: catalog }, state] = await Promise.all([
      props.catalog ? { api_catalog: props.catalog } : bridge.inspect('catalog', {}, signal),
      bridge.inspect('state', {}, signal),
    ])
    if (!catalog?.can_manage) throw Error('도구 등록 권한이 없습니다.')
    const current = catalog.apis.find((a) => a.id === action.apiId)
    if (action.apiId && (!current || current.version !== action.version))
      throw Error('도구 명세가 변경되었습니다. 목록에서 다시 선택하세요.')
    return { catalog, current, groups: state.groups_directory || [] }
  }, [])
  if (inline && !info.value) return <Wait state={info} inline title="HTTP 도구" />
  if (
    info.value &&
    !legacy &&
    (!info.value.current?.local || info.value.current?.customFile99 || action.kind === 'test')
  ) {
    // Resolve the installed operation through the visible publication. A service
    // with the same display name can never be used by this shortcut.
    const op =
      !info.value.current &&
      data.workflows.find((item) => item.alias === 'inspection' && item.version === 1)?.jobs[0]?.op
    const sample =
      op?.local &&
      info.value.catalog.apis.find(
        (item) =>
          item.id === op.id &&
          item.version === op.version &&
          item.local &&
          item.can_use &&
          item.state === 'active',
      )
    const testing = sample && preview
    return (
      <ApiEditor
        key={testing ? 'preview' : 'form'}
        {...props}
        {...info.value}
        sample={sample}
        inspectSample={() => setPreview(true)}
        current={testing ? sample : info.value.current}
        action={testing ? { kind: 'test' } : action}
        returnToRegistration={testing ? () => !props.locks.pending && setPreview(false) : undefined}
        advanced={async () => {
          if (
            props.locks.dirty &&
            !(await confirm('상세 명세로 전환할까요?', '저장하지 않은 입력은 사라집니다.', '전환'))
          )
            return
          props.locks.dirty = false
          setLegacy(true)
        }}
      />
    )
  }
  return (
    <Modal
      title={action.kind === 'test' ? '도구 테스트' : action.apiId ? 'API 명세 관리' : 'API 등록'}
      className="aToolModal"
      close={back}
    >
      {info.value ? <Form {...props} {...info.value} /> : <Wait state={info} inline />}
    </Modal>
  )
}
function Ports({ list, input, change, results = [] }) {
  const side = input ? '입력' : '결과'
  const add = () =>
    change([
      ...list,
      {
        type: 'string',
        label: '',
        ...(input ? { name: '', in: 'query', required: false } : { path: '' }),
      },
    ])
  return (
    <div className="aStack">
      {list.map((field, i) => {
        const patch = (v) => change(list.map((item, k) => (k === i ? { ...item, ...v } : item)))
        const key = input ? 'name' : 'path'
        return (
          <div className="aPort" key={i}>
            <div className="row">
              <b>
                {side} {i + 1}
              </b>
              <span className="grow" />
              <Icon
                label={side + ' ' + (i + 1) + ' 삭제'}
                onClick={() => change(list.filter((_, n) => n !== i))}
              >
                <Trash2 size={16} />
              </Icon>
            </div>
            <div className="aPair">
              <Field
                label="표시명"
                value={field.label}
                placeholder="설비 ID"
                change={(label) => patch({ label })}
              />
              <Field
                label={input ? '입력 이름' : '필드 경로'}
                value={field[key]}
                placeholder="equipmentId"
                change={(name) =>
                  patch({
                    [key]: name,
                    ...(input && (!field.wire_name || field.wire_name === field.name)
                      ? { wire_name: name }
                      : {}),
                  })
                }
              />
              <Field
                label="자료형"
                options={types}
                value={field.type}
                change={(type) => patch({ type })}
              />
              {input && (
                <Field
                  label="전달 위치"
                  options={[
                    ['query', '쿼리'],
                    ['path', '경로'],
                    ['body', '본문'],
                    ['header', '헤더'],
                  ]}
                  value={field.in}
                  change={(v) =>
                    patch({
                      in: v,
                      required: v === 'path' || field.required,
                      whole_body: v === 'body' && !!field.whole_body,
                    })
                  }
                />
              )}
            </div>
            {input && (
              <>
                <label className="aTick">
                  <input
                    type="checkbox"
                    disabled={field.in === 'path'}
                    checked={field.required}
                    onChange={(e) => patch({ required: e.target.checked })}
                  />
                  필수 입력
                </label>
                {!!results.length && (
                  <details className="aDetails">
                    <summary>예시 응답 미리보기 설정</summary>
                    <p className="aHint">
                      예시에서 이 입력과 값이 같은 항목만 보여줍니다. 실제 조회에는 영향을 주지 않습니다.
                    </p>
                    <Field
                      label="예시에서 대조할 항목"
                      value={field.sample_match?.field || ''}
                      options={[
                        ['', '입력과 대조하지 않음'],
                        ...results.filter((f) => f.path).map((f) => [f.path, f.label || f.path]),
                      ]}
                      change={(v) => patch({ sample_match: v ? { field: v } : undefined })}
                    />
                    {field.sample_match?.field && ['number', 'integer'].includes(field.type) && (
                      <Field
                        label="최근 일수 계산 기준일 (선택)"
                        placeholder="YYYY-MM-DD"
                        value={field.sample_match.as_of || ''}
                        change={(v) =>
                          patch({
                            sample_match: v
                              ? { field: field.sample_match.field, as_of: v }
                              : { field: field.sample_match.field },
                          })
                        }
                      />
                    )}
                  </details>
                )}
                <details className="aDetails">
                  <summary>
                    전송 이름
                    {field.wire_name && field.wire_name !== field.name ? ' · ' + field.wire_name : ''}
                  </summary>
                  <Field
                    label="전송에 쓰는 이름"
                    value={field.wire_name ?? field.name}
                    change={(wire_name) => patch({ wire_name })}
                  />
                </details>
              </>
            )}
          </div>
        )
      })}
      {!list.length && (
        <p className="aHint">
          {input ? '작업이 API에 보낼 값을 정의합니다.' : '다음 작업에서 사용할 응답 필드를 지정하세요.'}
        </p>
      )}
      <button className="btn" onClick={add}>
        <Plus size={15} />
        {side} 추가
      </button>
    </div>
  )
}
function Sketch({ api, show, values, result }) {
  const preview = result?.items?.[0]?.row
  const section = (k, list, label) => (
    <button className="aNode" onClick={() => show(k)}>
      <span className="row">
        {label} {list.length}
        <span className="grow" />
        <ChevronRight size={14} />
      </span>
      {list.map((v, i) => (
        <div key={i}>
          <strong>{v.label || v.name || v.path || '항목 ' + (i + 1)}</strong>
          <code>{v.name || v.path}</code>
          <em>
            {k === 'inputs' && Object.hasOwn(values, v.name)
              ? values[v.name]
              : k === 'fields' && preview && Object.hasOwn(preview, v.path)
                ? asText(preview[v.path])
                : v.type}
          </em>
        </div>
      ))}
    </button>
  )
  return (
    <aside className="aSketch">
      <h3 className="row">
        <Link2 size={16} />
        연결 미리보기
      </h3>
      {section('inputs', api.inputs, '요청 입력')}
      <ArrowDown size={16} />
      <button className="aNode api" onClick={() => show('base')}>
        <b className="row">
          <Braces size={15} />
          {api.name || '새 API'}
        </b>
        <code>
          {api.method} {api.url || '요청 주소'}
        </code>
      </button>
      <ArrowDown size={16} />
      {section('fields', api.fields, '응답 결과')}
      <p className="aHint">
        {isRead(api)
          ? '선택한 결과 필드를 다음 작업의 입력으로 연결할 수 있습니다.'
          : '테스트에서는 전송할 요청만 미리 봅니다.'}
      </p>
    </aside>
  )
}
function Form({
  action,
  catalog,
  current,
  groups,
  locks,
  bridge,
  finish,
  replaceAction,
  back,
  onRegistered,
}) {
  const request = useAction(locks)
  const { data, initial } = useWork()
  const [destination, selectSystem] = useState(
    data.managed_systems.includes(initial.system) ? initial.system : data.managed_systems[0],
  )
  const [form, write] = useState(current || empty)
  const [serviceName, setName] = useState('')
  const local = !!current?.local
  const options = catalog.services.filter((s) => !s.local || s.id === current?.service_id)
  const [newService, createService] = useState(!options.length)
  const [tab, show] = useState(action.kind === 'test' ? 'test' : 'base')
  const [values, setValues] = useState(current?.test_values || {})
  const [result, setResult] = useState(null)
  const [example, exampleText] = useState(
    current?.example == null ? '' : JSON.stringify(current.example, null, 2),
  )
  const [saved, setSaved] = useState(current)
  const [impact, setImpact] = useState(null)
  const [dirty, mark] = useState(false)
  const patch = (changes) => {
    locks.dirty = true
    mark(true)
    setResult(null)
    request.setNotice('')
    request.setError('')
    write((prev) => ({ ...prev, ...changes }))
  }
  const read = isRead(form)
  const verb = read ? '조회 테스트' : '요청 미리보기'
  const fields = (label, k, ph, rows) => (
    <Field
      label={label}
      disabled={local && k === 'url'}
      value={form[k]}
      change={(v) => patch({ [k]: v })}
      placeholder={ph}
      rows={rows}
    />
  )
  async function save(mode, approved = false) {
    if (saved && !dirty) {
      if (mode === 'place') return place(saved)
      if (mode === 'test') show('test')
      return
    }
    if (!form.name.trim() || !form.purpose.trim() || !form.url.trim()) {
      show('base')
      throw Error('이름, 요청 주소, 용도를 입력하세요.')
    }
    if (newService ? !serviceName.trim() : !form.service_id) {
      show('base')
      throw Error('서비스 이름을 입력하거나 선택하세요.')
    }
    const api = { ...form, service_id: newService ? '' : form.service_id }
    delete api.can_use
    try {
      api.example = example.trim() ? JSON.parse(example) : null
    } catch {
      show('fields')
      throw Error('예시 응답의 JSON 형식을 확인하세요.')
    }
    const command = {
      api,
      expected_revision: saved?.revision || 0,
      ...(newService ? { service_name: serviceName.trim() } : {}),
    }
    if (saved && !approved) {
      const { operation } = await bridge.submit({ ...command, action: 'api_change_preview' })
      if (operation.uses.length && operation.changes.length) {
        setImpact({ operation, mode })
        return
      }
    }
    const res = await bridge.submit({ ...command, action: 'api_save', repairs: [] })
    const next = res.api
    setSaved(next)
    write(next)
    mark(false)
    locks.dirty = false
    setValues(current?.test_values || {})
    setResult(null)
    setImpact(null)
    if (mode === 'test') {
      if (newService) createService(false)
      show('test')
      request.setNotice('명세를 저장했습니다. 테스트할 입력값을 확인하세요.')
      return
    }
    if (onRegistered) return onRegistered(next)
    if (mode === 'place') return place(next)
    finish(
      { space: 'tools', tool: next.id, tab: 'uses' },
      next.name + ' ' + next.version + '판을 저장했습니다.',
    )
  }
  function place(api) {
    const systemId = destination
    if (!systemId) return
    replaceAction({ kind: 'new', systemId, addApi: api.id })
  }
  async function test() {
    if (!saved || dirty) throw Error('변경한 명세를 먼저 저장하세요.')
    setResult(null)
    const args = entries(values, saved.inputs)
    const response = await bridge.submit({
      action: 'api_test',
      transient: true,
      api_id: saved.id,
      version: saved.version,
      expected_revision: saved.revision,
      arguments: args,
    })
    setResult(response.result)
  }
  const services = options.map((s) => [s.id, s.name])
  if (saved && !services.some(([id]) => id === saved.service_id))
    services.push([saved.service_id, serviceName])
  const tabs = [
    ['base', '기본 정보'],
    ['inputs', '입력 ' + form.inputs.length],
    ['fields', '결과 ' + form.fields.length],
    ['test', '테스트'],
  ]
  return (
    <div className="aTool">
      <div className="aTabs">
        {tabs.map(([id, label]) => (
          <button key={id} aria-pressed={id === tab} onClick={() => show(id)}>
            {label}
          </button>
        ))}
      </div>
      <fieldset className="aToolGrid" disabled={request.pending}>
        <div className="aStack" key={tab}>
          {tab === 'base' && (
            <>
              <div className="aPair">
                {fields('API 이름', 'name', '설비 상태 조회')}
                <Field
                  label="서비스"
                  disabled={local}
                  options={[['', '서비스 선택'], ...services, ['new', '＋ 새 서비스']]}
                  value={newService ? 'new' : form.service_id}
                  change={(id) => {
                    createService(id === 'new')
                    patch({ service_id: id === 'new' ? '' : id })
                  }}
                />
              </div>
              {newService && (
                <Field
                  label="서비스 이름"
                  value={serviceName}
                  placeholder="설비 관리"
                  change={(v) => {
                    setName(v)
                    patch({})
                  }}
                />
              )}
              <div className="aRequest">
                <Field
                  label="요청 방식"
                  disabled={local}
                  value={form.method}
                  options={methods}
                  change={(method) => patch({ method })}
                />
                {fields('요청 주소', 'url', 'https://service.example/equipment')}
              </div>
              {fields('용도', 'purpose', '설비의 현재 상태를 조회합니다.', 3)}
              <p className="aHint">
                {local
                  ? '제품에 내장된 고정 데이터를 조회합니다. 요청 주소, 입력과 응답 구조는 고정되어 있습니다.'
                  : '인증 정보는 서비스 연결 설정에서 관리하세요. 주소와 입력에 비밀번호나 토큰을 넣지 마세요.'}
              </p>
              {saved && (
                <Field
                  label="사용 상태"
                  value={form.state}
                  options={[
                    ['active', '사용'],
                    ['deprecated', '신규 연결 중단'],
                    ['withdrawn', '사용 중지'],
                  ]}
                  change={(state) => patch({ state })}
                />
              )}
              {groups.length > 0 ? (
                <details className="aDetails">
                  <summary>
                    사용할 수 있는 그룹 ·{' '}
                    {form.group_ids.length ? form.group_ids.length + '개' : '제한 없음'}
                  </summary>
                  <p className="aHint">
                    선택하지 않으면 그룹을 제한하지 않습니다. 저장 즉시 기존 연결에도 적용됩니다.
                  </p>
                  {groups.map((g) => (
                    <label key={g.id} className="aTick">
                      <input
                        type="checkbox"
                        checked={form.group_ids.includes(g.id)}
                        onChange={(e) =>
                          patch({
                            group_ids: e.target.checked
                              ? [...form.group_ids, g.id]
                              : form.group_ids.filter((id) => id !== g.id),
                          })
                        }
                      />
                      {g.name}
                    </label>
                  ))}
                </details>
              ) : (
                <p className="aHint">
                  {form.group_ids.length
                    ? '설정된 그룹 ' + form.group_ids.length + '개로 사용이 제한됩니다.'
                    : '사용 그룹 제한 없이 등록합니다.'}
                </p>
              )}
              {data.managed_systems.length > 1 && (
                <Field
                  label="새 절차에 배치할 시스템"
                  options={data.managed_systems}
                  value={destination}
                  change={selectSystem}
                />
              )}
            </>
          )}
          {tab === 'inputs' && (
            <fieldset className="aContract" disabled={local}>
              <Ports
                list={form.inputs}
                input
                results={form.fields}
                change={(inputs) => patch({ inputs })}
              />
            </fieldset>
          )}
          {tab === 'fields' && (
            <fieldset className="aContract aStack" disabled={local}>
              <Response
                sample={example}
                change={(v) => {
                  exampleText(v)
                  patch({})
                }}
                form={form}
                apply={patch}
              />
              {fields('응답에서 결과를 읽을 경로', 'result_path', '예) data.items')}
              <Ports list={form.fields} change={(fields) => patch({ fields })} />
            </fieldset>
          )}
          {tab === 'test' && (
            <>
              <b>
                {local
                  ? '제품에 내장된 고정 데이터를 조회합니다.'
                  : read
                    ? '저장된 명세로 실제 조회합니다.'
                    : '변경 요청은 전송하지 않습니다.'}
              </b>
              {!saved || dirty ? (
                <p className="aHint">
                  테스트 전에 현재 명세를 저장하세요. 저장만으로 API를 호출하지 않습니다.
                </p>
              ) : (
                <>
                  {form.inputs.map((f) => (
                    <Field
                      key={f.name}
                      label={(f.label || f.name) + (f.required ? ' *' : '')}
                      value={values[f.name]}
                      options={f.options?.map((option) => [
                        option.id,
                        option.name + ' (' + option.id + ')',
                      ])}
                      placeholder={f.name + ' · ' + f.type}
                      change={(v) => {
                        setValues({ ...values, [f.name]: v })
                        setResult(null)
                      }}
                    />
                  ))}
                  <button
                    className="btn primary"
                    onClick={() => request.run(test)}
                    disabled={saved.state === 'withdrawn'}
                  >
                    <Play size={15} />
                    {verb}
                  </button>
                  {result && <Results result={result} />}
                </>
              )}
            </>
          )}
        </div>
        <Sketch api={form} {...{ show, values, result }} />
      </fieldset>
      <div className="aFoot">
        {request.error || request.pending || request.notice ? (
          <Message state={request} />
        ) : (
          <small>{saved ? '명세 ' + saved.version + '판' : '저장 전에는 등록되지 않습니다.'}</small>
        )}
        <div className="row">
          <button className="btn" disabled={request.pending} onClick={back}>
            {!dirty && saved ? '닫기' : '취소'}
          </button>
          {tab === 'test' && (!saved || dirty) && (
            <button
              className="btn"
              disabled={request.pending}
              onClick={() => request.run(() => save('test'))}
            >
              저장 후 테스트 준비
            </button>
          )}
          {!onRegistered &&
            tab !== 'test' &&
            !!data.managed_systems.length &&
            form.state === 'active' && (
              <button
                className="btn"
                title="명세를 저장하고 새 절차에 배치"
                disabled={request.pending}
                onClick={() => request.run(() => save('place'))}
              >
                절차에 배치
                <ArrowRight size={14} />
              </button>
            )}
          {tab !== 'test' && (
            <button
              className="btn primary"
              disabled={request.pending || (saved && !dirty)}
              onClick={() => request.run(() => save('save'))}
            >
              <Save size={15} />
              명세 저장
            </button>
          )}
        </div>
      </div>
      {impact && (
        <Modal
          title="변경 영향 확인"
          close={() => {
            if (!locks.pending) setImpact(null)
          }}
        >
          <div className="aStack">
            <p>
              이 명세를 사용하는 위치가 {impact.operation.uses.length}곳입니다. 저장하면 새 판이
              만들어지고, 기존 게시본과 초안은 연결된 판을 유지합니다.
            </p>
            {impact.operation.state === 'withdrawn' && (
              <p role="alert" className="aMessage err">
                사용을 중지하면 이전 판이 연결된 작업에서도 이 API를 호출할 수 없습니다.
              </p>
            )}
            <ul>
              {impact.operation.uses.map((u, i) => (
                <li key={i}>
                  {u.kind === 'draft' ? '초안' : '게시본'} · {u.workflow_name} · {u.stage_name} ·{' '}
                  {u.job_name} · {u.version}판
                </li>
              ))}
            </ul>
            <div className="row">
              <button className="btn" disabled={request.pending} onClick={() => setImpact(null)}>
                취소
              </button>
              <button
                className="btn primary"
                disabled={request.pending}
                onClick={() => {
                  setImpact(null)
                  request.run(() => save(impact.mode, true))
                }}
              >
                새 판 저장
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
