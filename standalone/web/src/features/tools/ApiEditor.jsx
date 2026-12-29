import Direct109 from './Direct109.jsx'
import Http101 from './Http101.jsx'
import FileRegistration99 from './FileRegistration99.jsx'
import ApiRegistration from './Registration.jsx'
import { prepare, saveOperation } from './registration.js'
import { useState, useRef } from 'react'
import {
  ArrowRight,
  Braces,
  Check,
  ChevronLeft,
  CircleCheck,
  FileJson,
  Play,
  Plus,
  Save,
} from 'lucide-react'
import { useAction, Message } from '../../shared/ActionUI.jsx'
import { ConnectionHelp } from '../../shared/ConnectionHelp'
import { useConfirmation } from '../../shared/Confirmation'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { readMethod } from '../../domain/connections/plan.js'
import { responseOptions, mappedColumns } from '../../domain/connections/responseFields.js'
import { Btn, Select, Surface, cls } from '../../shared/Controls.jsx'
import { DocumentPicker, Columns, Parameters } from './ApiFields.jsx'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { Results } from '../../shared/PreviewTable.jsx'
import { wireValues, rowCount } from '../../domain/connections/inputs.js'

const blank = {
  method: 'GET',
  name: '',
  purpose: '',
  url: '',
  inputs: [],
  fields: [],
  result_path: '',
  unit: '',
  state: 'active',
  group_ids: [],
}
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

function RuntimeForm({ op, values, write }) {
  if (!op.inputs.length) return <p className="empty-condition">별도 입력 없이 요청합니다.</p>
  return (
    <div className="example-inputs">
      {op.inputs.map((p, i) => (
        <div className={cls('test-param', p.format === 'date' && 'date-pair')} key={p.name + i}>
          <span>
            {p.label || p.name || '입력 ' + (i + 1)}
            <small>{p.required ? '필수' : '선택'}</small>
          </span>
          <ParamValue
            p={p}
            value={Object.hasOwn(values, p.name) ? values[p.name] : ''}
            onChange={(v) => write({ ...values, [p.name]: v })}
            label={(p.label || p.name) + ' 시험값'}
          />
          {p.hint && <p className="input-note">{p.hint}</p>}
        </div>
      ))}
    </div>
  )
}
function ServiceSetup({ item, create }) {
  const { user } = useWork()
  const [name, setName] = useState('')
  if (item?.configured || item?.local) return null
  return (
    <div className="service-help">
      {item ? (
        <>
          <strong>PC에서 허용 주소를 설정해 주세요</strong>
          <ConnectionHelp service={item.id} actor={user.id} />
        </>
      ) : (
        <>
          <strong>먼저 API를 제공하는 서비스를 등록하세요</strong>
          <div className="horizontal">
            <input
              className="field-input"
              aria-label="서비스 이름"
              value={name}
              maxLength={180}
              onChange={(e) => setName(e.target.value)}
              placeholder="서비스 이름"
            />
            <Btn icon={Plus} disabled={!name.trim()} onClick={() => create(name.trim())}>
              서비스 등록
            </Btn>
          </div>
        </>
      )}
      <small>허용 주소와 인증 정보는 서버 운영자가 PC에서 관리합니다.</small>
    </div>
  )
}

export default function ApiEditor({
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
  sample,
  returnToRegistration,
  inspectSample,
  advanced,
  context,
}) {
  const request = useAction(locks)
  const confirm = useConfirmation()
  const { data, initial } = useWork()
  const [services, setServices] = useState(() =>
    catalog.services.filter((s) => !s.local || s.id === current?.service_id),
  )
  const [form, update] = useState(
    () =>
      current || {
        ...blank,
        service_id: services.find((s) => s.configured)?.id || services[0]?.id || '',
      },
  )
  const [selecting, select] = useState(false)
  const [other, setOther] = useState(false)
  const [relative, useRelativeForm] = useState(false)
  const [example, inspectLocal] = useState(null)
  const [values, input] = useState(current?.test_values || {})
  const [result, show] = useState(null)
  const [found, setFound] = useState([])
  const [done, saved] = useState(null)
  const [system, setSystem] = useState(() =>
    data.managed_systems.includes(initial.system) ? initial.system : data.managed_systems[0],
  )
  const testing = action.kind === 'test'
  const service = services.find((s) => s.id === form.service_id)
  const file = form.inputs.some((f) => f.in === 'file')
  const read = readMethod(form) && !file
  const preview = useRef()
  const scroller = useRef()
  const columns = form.fields.filter((f) => f.selected !== false)
  const clear = () => {
    request.setNotice('')
    request.setError('')
    show(null)
  }
  function patch(changes) {
    locks.dirty = true
    clear()
    if ('url' in changes || 'method' in changes || 'service_id' in changes || 'inputs' in changes) {
      setFound([])
      if ('url' in changes || 'method' in changes || 'service_id' in changes) input({})
      else
        input((prev) =>
          Object.fromEntries(
            changes.inputs.flatMap((p) =>
              Object.hasOwn(prev, p.name) &&
              form.inputs.some((old) => old.name === p.name && old.type === p.type && old.in === p.in)
                ? [[p.name, prev[p.name]]]
                : [],
            ),
          ),
        )
    }
    update((prev) => ({ ...prev, ...changes }))
  }
  const write = (v) => {
    clear()
    setFound([])
    input(v)
  }
  const open = (op) => {
    const incoming = op
      ? Object.fromEntries(Object.keys(blank).map((key) => [key, op[key] ?? blank[key]]))
      : blank
    patch({
      ...incoming,
      service_id: op?.service_id ?? form.service_id,
      auth_requirements: op?.auth_requirements,
      body_required: op?.body_required,
    })
    select(false)
    scroller.current?.scrollTo({ top: 0 })
  }
  const pickGroup = (group) => {
    patch({ result_path: group.path, fields: mappedColumns(group.columns, form.fields) })
  }
  const focusResult = () =>
    requestAnimationFrame(() => preview.current?.scrollIntoView({ block: 'nearest' }))
  async function trial(discover = false) {
    show(null)
    const api = prepare(form, discover)
    if (file) {
      if (!api.fields.length) throw Error('파일 분석 결과에서 사용할 열을 선택하세요.')
      show({ method: 'POST', preview: true, argument_names: api.inputs.map((x) => x.name) })
      focusResult()
      return
    }
    const args = wireValues(api.inputs, values)
    const response = await bridge.submit(
      testing
        ? {
            action: 'api_test',
            transient: true,
            api_id: current.id,
            version: current.version,
            expected_revision: current.revision,
            arguments: args,
          }
        : { action: 'api_probe', api, discover, arguments: args, expected_revision: 0 },
    )
    const r = response.result
    if (r.status === 'partial') throw Error('응답 일부만 받았습니다. 범위를 좁혀 다시 조회하세요.')
    if (discover) {
      if (r.observed == null)
        throw Error('이 조건에서는 결과 항목을 찾지 못했습니다. 다른 값으로 조회하세요.')
      const groups = responseOptions(JSON.stringify(r.observed))
      const chosen = (form.result_path && groups.find((g) => g.path === form.result_path)) || groups[0]
      setFound(groups)
      pickGroup(chosen)
      request.setNotice(
        '응답에서 ' +
          chosen.columns.length +
          '개 항목을 찾았습니다. 필요한 열을 고르고 다시 시험 조회하세요.',
      )
      return
    }
    show(r)
    focusResult()
  }
  async function save() {
    const api = prepare(form, false)
    if (api.method === 'GET' && !api.fields.length) throw Error('사용할 결과 항목을 선택하세요.')
    const item = await saveOperation({ api, current, bridge, confirm })
    if (!item) return
    locks.dirty = false
    saved(item)
    requestAnimationFrame(() => scroller.current?.scrollTo({ top: 0 }))
  }
  function place() {
    if (onRegistered) return onRegistered(done)
    replaceAction({ kind: 'new', systemId: system, addApi: done.id })
  }
  const close = () =>
    done
      ? onRegistered
        ? onRegistered(done, true)
        : finish({ space: 'tools', tool: done.id, tab: 'uses' }, done.name + ' 저장 완료')
      : back()
  const discover = () => request.run(() => trial(true))
  const canTry = file || testing || !!service?.configured
  async function createService(name) {
    const { service: s } = await bridge.submit({
      action: 'api_service_save',
      expected_revision: 0,
      service: { name },
    })
    setServices([...services, s])
    return s
  }
  if (file && (other === 'workbook' || current?.fileMode99)) {
    return (
      <FileRegistration99
        {...{
          form,
          current,
          bridge,
          context,
          onRegistered,
          replaceAction,
          close,
          testing,
          request,
          locks,
          confirm,
          saved,
          done,
        }}
        returnToForm={() => {
          if (!locks.pending) {
            setOther(false)
            clear()
            locks.dirty = false
            update({ ...blank, service_id: form.service_id })
          }
        }}
      />
    )
  }
  if (!other && !relative && !testing && (!current || current?.http101)) {
    const Register = (!current || current.request_settings) && !action.demo101 ? Direct109 : Http101
    return (
      <Register
        {...{
          current,
          action,
          request,
          locks,
          catalog,
          bridge,
          onRegistered,
          replaceAction,
          close,
          context,
          confirm,
          saved,
          done,
          advanced,
          groups,
        }}
        relative={async () => {
          if (
            locks.pending ||
            (locks.dirty &&
              !(await confirm(
                '서비스 경로 등록으로 이동할까요?',
                '작성 중인 HTTP 설정은 사라집니다.',
                '이동',
              )))
          )
            return
          locks.dirty = false
          request.setError('')
          useRelativeForm(true)
        }}
        file={(op) => {
          setOther('workbook')
          open({
            ...op,
            method: 'POST',
            inputs: [{ name: 'files', label: '분석할 파일', in: 'file', type: 'array', required: true }],
          })
          update((prev) => ({ ...prev, origin101: op.origin101 }))
        }}
      />
    )
  }
  if (!other && !current?.inputs?.some((p) => p.in === 'file')) {
    const restore = () => inspectLocal(null)
    const showSample = async (op) => {
      if (locks.pending) return
      if (locks.dirty && !(await confirm('내장 API를 열까요?', '입력한 등록 내용이 사라집니다.', '열기')))
        return
      locks.dirty = false
      inspectLocal(op)
    }
    return (
      <ApiRegistration
        key={example?.id || 'registration'}
        {...{ catalog, bridge, locks, groups, replaceAction, context, advanced, services }}
        current={example || current}
        action={example ? { kind: 'test' } : action}
        finish={example ? restore : finish}
        back={example ? restore : returnToRegistration || back}
        onRegistered={example ? null : onRegistered}
        sample={example}
        firstExample={sample?.id}
        returnToDraft={example && onRegistered ? back : undefined}
        showSample={showSample}
        setup={(item, onCreate, task) => (
          <ServiceSetup
            item={item}
            create={(name) =>
              task.run(async () => {
                const s = await createService(name)
                onCreate(s)
              })
            }
          />
        )}
        openOther={(op) => {
          setOther(op.method === 'WORKBOOK' ? 'workbook' : true)
          open(
            ['FILE', 'WORKBOOK'].includes(op.method)
              ? {
                  ...op,
                  method: 'POST',
                  inputs: [
                    { name: 'files', label: '분석할 파일', in: 'file', type: 'array', required: true },
                  ],
                }
              : op,
          )
        }}
      />
    )
  }
  return (
    <Surface
      api
      register={onRegistered ? close : undefined}
      title={testing ? '도구 테스트' : current ? 'API 명세 관리' : 'API 등록'}
      back={returnToRegistration || close}
    >
      <div className="screen76 register-work">
        <div className="workbar reg-bar">
          <Btn className="flat back" icon={ChevronLeft} onClick={returnToRegistration || close}>
            {returnToRegistration ? 'API 등록' : onRegistered ? '업무 절차' : '도구'}
          </Btn>
          <div className="vline" />
          <h1>{testing ? 'API 시험 조회' : current ? 'API 명세 관리' : '새 API 등록'}</h1>
          <span className="fill" />
          {selecting ? (
            <Btn onClick={advanced}>명세 직접 작성</Btn>
          ) : !done && !current ? (
            <Btn
              icon={FileJson}
              onClick={async () => {
                if (
                  !locks.dirty ||
                  (await confirm(
                    '문서 선택으로 돌아갈까요?',
                    '지금 작성한 항목이 교체됩니다.',
                    '돌아가기',
                  ))
                ) {
                  clear()
                  select(true)
                }
              }}
            >
              API 문서 열기
            </Btn>
          ) : !done && current && !testing ? (
            <Btn onClick={advanced}>상세 명세</Btn>
          ) : null}
        </div>
        <div className="reg-scroller scroll" ref={scroller}>
          <fieldset className="live-form" disabled={request.pending}>
            {selecting ? (
              <DocumentPicker
                {...{ request, open, locks }}
                service={form.service_id}
                submit={bridge.submit}
              >
                {sample && !locks.dirty && (
                  <section className="sampleTool">
                    <div>
                      <b>{sample.name}로 시험해 보기</b>
                      <p>
                        설비 ID를 바꿔 입력과 결과를 확인해 보세요. 제품에 내장된 데이터만 조회합니다.
                      </p>
                    </div>
                    <Btn icon={Play} onClick={inspectSample}>
                      시험 조회 열기
                    </Btn>
                  </section>
                )}
              </DocumentPicker>
            ) : (
              <div className="reg-content">
                {done || testing ? (
                  <section className="definition">
                    <div className="def-top">
                      <h2>{form.name}</h2>
                      <span className="fill" />
                      <span className="service-sign">{service?.name}</span>
                    </div>
                    <p className="input-note">{form.purpose || form.name}</p>
                    <code className="live-url">
                      {form.method} {form.url}
                    </code>
                    <h3>보낼 값</h3>
                    {form.inputs.map((p) => (
                      <div className="registered-param" key={p.name}>
                        <b>{p.label || p.name}</b>
                        <code>{p.name}</code>
                        <small>{p.required ? '필수' : '선택'}</small>
                      </div>
                    ))}
                    <h3>받을 결과</h3>
                    {columns.map((f) => (
                      <div className="registered-param" key={f.path}>
                        <b>{f.label || f.path}</b>
                        <code>{f.path}</code>
                      </div>
                    ))}
                    {done && (
                      <div className="save-op">
                        <Btn onClick={close}>{onRegistered ? '작업으로 돌아가기' : '등록 목록 보기'}</Btn>
                      </div>
                    )}
                  </section>
                ) : (
                  <section className="definition">
                    <div className="def-top">
                      <h2>
                        {file ? '파일 분석과 결과' : read ? '조회 조건과 결과' : '변경 요청과 결과'}
                      </h2>
                      <span className="fill" />
                      <small>{service?.configured ? '허용 주소 설정됨' : '서비스 설정 확인'}</small>
                    </div>
                    <div className="definition-id">
                      <label>
                        API 이름
                        <input
                          type="text"
                          aria-label="API 이름"
                          className="field-input"
                          value={form.name}
                          maxLength={180}
                          placeholder="조회 목적이 드러나게 입력"
                          onChange={(e) => patch({ name: e.target.value })}
                        />
                      </label>
                      <div>
                        서비스
                        <Select
                          label="서비스"
                          value={form.service_id}
                          options={[...services.map((s) => [s.id, s.name]), ['', '새 서비스']]}
                          onChange={(service_id) => patch({ service_id })}
                        />
                      </div>
                    </div>
                    <ServiceSetup
                      item={service}
                      create={(name) =>
                        request.run(async () => {
                          const s = await createService(name)
                          patch({ service_id: s.id })
                        })
                      }
                    />
                    <div className="live-address">
                      <Select
                        label="요청 방식"
                        value={file ? 'FILE' : form.method}
                        options={[...methods, ['FILE', '사내 API로 파일 전송 · POST']]}
                        disabled={!!current && file}
                        onChange={(method) =>
                          method === 'FILE'
                            ? patch({
                                method: 'POST',
                                inputs: [
                                  {
                                    name: 'files',
                                    label: '분석할 파일',
                                    in: 'file',
                                    type: 'array',
                                    required: true,
                                  },
                                  ...form.inputs
                                    .filter((f) => f.in !== 'file')
                                    .map((f) => ({ ...f, in: 'body' })),
                                ],
                              })
                            : patch({
                                method,
                                inputs: file
                                  ? form.inputs
                                      .filter((f) => f.in !== 'file')
                                      .map((f) => ({ ...f, in: 'query' }))
                                  : form.inputs,
                              })
                        }
                      />
                      <input
                        aria-label="요청 경로"
                        autoComplete="off"
                        className="field-input"
                        placeholder="/equipment 또는 허용된 URL"
                        value={form.url}
                        onChange={(e) => patch({ url: e.target.value })}
                      />
                    </div>
                    <p className="input-note">
                      허용 주소 뒤에 붙는 경로입니다. 주소와 입력에 키나 비밀번호를 넣지 마세요.
                    </p>
                    <Parameters op={form} patch={patch} />
                    <Columns
                      op={form}
                      patch={patch}
                      groups={found}
                      selectGroup={(path) => pickGroup(found.find((g) => g.path === path))}
                      discover={discover}
                    />
                    <details className="live-access">
                      <summary>
                        용도 · 사용 그룹{' '}
                        {form.group_ids.length ? form.group_ids.length + '개' : '제한 없음'}
                      </summary>
                      <label>
                        용도
                        <input
                          className="field-input"
                          aria-label="용도"
                          placeholder="API 이름과 같으면 생략"
                          value={form.purpose}
                          onChange={(e) => patch({ purpose: e.target.value })}
                        />
                      </label>
                      {groups.map((g) => (
                        <label className="live-tick" key={g.id}>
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
                      <small>
                        그룹을 선택하지 않으면 모든 그룹에서 볼 수 있습니다. 실제 호출에는 서비스 접근
                        권한이 필요합니다.
                      </small>
                    </details>
                  </section>
                )}
                <section className="reg-preview" ref={preview}>
                  <div className="def-top">
                    <h2>{done ? '등록 완료' : '사용 화면'}</h2>
                    <span className="fill" />
                    {done ? (
                      <CircleCheck size={21} className="good" />
                    ) : (
                      <span className="test-badge">
                        {!read ? '전송 안 함' : form.local ? '내장 조회' : '실제 서비스 조회'}
                      </span>
                    )}
                  </div>
                  <div className="preview-title">
                    <Braces size={19} />
                    <h3>{form.name || '새 API'}</h3>
                    <span className="service-sign">{service?.name}</span>
                  </div>
                  {!done && (
                    <>
                      {file ? (
                        <div className="input-note">
                          <b>multipart/form-data</b>
                          <p>
                            원본은 절차를 수행할 때 첨부합니다. 운영자가 허용한 조회 전용 경로로만 보낼 수
                            있습니다.
                          </p>
                          {form.inputs.map((f) => (
                            <p key={f.name}>
                              {f.label || f.name} · {f.wire_name || f.name} ·{' '}
                              {f.in === 'file' ? '파일' : '본문'}
                            </p>
                          ))}
                        </div>
                      ) : (
                        <RuntimeForm op={form} {...{ values, write }} />
                      )}
                      <div className="run-line">
                        <span>
                          {file
                            ? '파일은 전송하지 않습니다.'
                            : !read
                              ? '승인 전에는 요청을 보내지 않습니다.'
                              : canTry
                                ? '시험값은 작업에 고정되지 않습니다.'
                                : '허용 주소를 설정한 뒤 조회하세요.'}
                        </span>
                        <Btn
                          primary
                          icon={Play}
                          disabled={!canTry}
                          onClick={() =>
                            request.run(() => trial(!testing && form.method === 'GET' && !columns.length))
                          }
                        >
                          {read ? '시험 조회' : '요청 미리보기'}
                        </Btn>
                      </div>
                    </>
                  )}
                  <div className="reg-result">
                    <div className="return-head horizontal">
                      <h3>{read ? '조회 결과' : '요청 확인'}</h3>
                      {result && !result.preview && (
                        <span className="return-num">{rowCount(form, result.count)}</span>
                      )}
                      <span className="fill" />
                      <small>{columns.length}개 항목</small>
                    </div>
                    {result?.preview ? (
                      <p className="input-note">
                        {result.method} · {result.argument_names.length}개 입력을 준비했습니다.{' '}
                        {file
                          ? '작업에서 첨부 파일과 분석 대상을 확인하세요.'
                          : '실제 변경은 절차의 변경 요청에서 승인 후 수행합니다.'}
                      </p>
                    ) : result ? (
                      <Results
                        op={form}
                        fields={columns}
                        result={result}
                        limit={5}
                        empty="조회 결과가 없습니다. 조건을 변경해서 다시 조회해 보세요."
                      />
                    ) : (
                      <div className="reg-placeholder">
                        <div>
                          {columns.map((f, i) => (
                            <span key={i}>{f.label || f.path}</span>
                          ))}
                        </div>
                        <p>
                          {columns.length
                            ? read
                              ? '시험 조회하면 이 항목에 값이 채워집니다.'
                              : '전송할 값과 형식을 확인하세요.'
                            : '항목을 선택하면 여기에 표시됩니다.'}
                        </p>
                      </div>
                    )}
                  </div>
                  {done ? (
                    <>
                      <p className="input-note">
                        <Check size={15} /> {done.version}판으로 저장했습니다. 조회 결과는 작업을 수행할
                        때 다시 가져옵니다.
                      </p>
                      <div className="save-op">
                        {!onRegistered && data.managed_systems.length > 1 && (
                          <Select
                            label="절차의 시스템"
                            options={data.managed_systems}
                            value={system}
                            onChange={setSystem}
                          />
                        )}
                        {(onRegistered || system) && (
                          <Btn primary icon={ArrowRight} onClick={place}>
                            작업에서 사용
                          </Btn>
                        )}
                      </div>
                    </>
                  ) : (
                    !testing && (
                      <div className="save-op">
                        <span>
                          {result
                            ? '명세와 표시 이름만 저장합니다.'
                            : read
                              ? '시험 조회 후 등록할 수 있습니다.'
                              : '요청을 미리 확인하세요.'}
                        </span>
                        <Btn primary disabled={!result} icon={Save} onClick={() => request.run(save)}>
                          {current ? '새 판 저장' : '목록에 등록'}
                        </Btn>
                      </div>
                    )
                  )}
                </section>
              </div>
            )}
          </fieldset>
        </div>
        {(request.pending || request.error || request.notice) && (
          <div className="live-feedback">
            <Message state={request} />
          </div>
        )}
      </div>
    </Surface>
  )
}
