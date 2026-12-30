import { ConnectionStatus, TokenEditor } from './Token109.jsx'
import Paste107, { draft107, ExampleTable107 } from './Paste107.jsx'
import { authName, documentInput, needsAuth } from './openapi.js'
import './paste107.css'
import Response104 from './Response104.jsx'
import { fromResponse, responseDraft } from './sample104.js'
import { useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ClipboardPaste,
  SquarePen,
  ChevronRight,
  Paperclip,
  Play,
  Save,
  Plus,
  Table2,
  Braces,
  CircleAlert,
  ArrowDownToLine,
  ShieldCheck,
  RotateCcw,
  Link2,
  FileJson2,
  FileText,
  Settings2,
} from 'lucide-react'
import { Btn, Surface } from '../../shared/Controls.jsx'
import { DocumentPicker, SheetInput } from './ApiFields.jsx'
import { detectResponse, selectResponseFields } from './discovery.js'
import { prepare, saveOperation } from './registration.js'
import { meanings } from '../../domain/connections/methods.js'
import {
  domain101,
  practice101,
  method101,
  lesson101,
  lessons101,
  parse101,
  valueError101,
  request101,
  definition101,
  answer101,
  fromBody101,
  parseJson101,
  includesValue,
} from './http101.js'
import { ParamRows101, Response101, RequestView101 } from './HttpParts101.jsx'
import ApiPlacement from './Placement.jsx'
export const blank101 = (method = 'GET') => ({
  method,
  name: '',
  purpose: '',
  url: '',
  origin101: '',
  inputs: [],
  values: {},
  fields: [],
  http101: true,
  read101: method === 'GET',
})
const savedValue105 = (v, fallback) => {
  if (v === null) return 'null'
  if (v === undefined || v === '') return fallback
  if (typeof v === 'boolean') return v ? '예 (true)' : '아니요 (false)'
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}
const pretty = (x) => (x == null ? '' : JSON.stringify(x, null, 2))
const canBody = (m) => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m)

function prepared101(op) {
  const parsed = parse101(op.url, op.method)
  return {
    ...op,
    origin101: parsed.origin101,
    url: parsed.url,
    inputs: op.inputs.map((p) => (p.format === 'date' ? { ...p, type: 'date' } : p)),
    read101: ['GET', 'HEAD', 'OPTIONS'].includes(op.method) || op.read_only_post === true,
    values: { ...op.test_values },
  }
}
export default function Http101({
  returnToDirect,
  connections,
  onTokenPending,
  tokenBusy,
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
  file,
  advanced,
  relative,
  groups = [],
}) {
  const services = catalog.services.filter(
    (s) => !s.local && s.configured && !(connections && s.managed_route),
  )
  for (const route of connections?.routes || []) {
    services.push({
      id: route.id,
      name: route.method + ' ' + route.origin + route.path,
      credential_scope: route.kind,
      route,
    })
  }
  const [authEditor, editAuth] = useState('')

  const [chosenService, selectService] = useState(
    current?.service_id || (services.length === 1 && !services[0].route ? services[0].id : ''),
  )
  const [access, selectAccess] = useState(current?.group_ids || [])

  const [op, write] = useState(() =>
    current
      ? prepared101(current)
      : lessons101[action.demo101]
        ? lesson101(action.demo101)
        : blank101(action.method88),
  )
  const [raw, editUrl] = useState(() => (op.url ? definition101(op) : ''))
  const [method, verb] = useState(op.method)
  const [result, show] = useState(null)
  const [fields, columns] = useState(() => current?.fields || [])
  const [ed, setEd] = useState(null)
  const [sample, sampleText] = useState(() =>
    current && !current.lesson101 ? pretty(current.example) : '',
  )
  const [table, setTable] = useState(() => fromResponse(sample, current?.fields))
  const [responseIssue, explainResponse] = useState('')
  const [resultAttempt, setResultAttempt] = useState(false)
  const editGrid = (d) => {
    const made = responseDraft(d)
    setTable(d)
    sampleText(made.text || '')
    update(op)
  }
  const editJson = (text) => {
    setTable(fromResponse(text, fields))
    sampleText(text)
    update(op)
  }
  const [body, bodyText] = useState('')
  const [bodyIssue, explainBody] = useState('')
  const choiceDrafts = useRef(new Map())
  const [savedRow, showRow] = useState(0)
  const [source, pickSource] = useState(action.import109 ? 'doc' : '')
  const [doc, setDoc] = useState(() => draft107())
  const importing = source === 'doc'
  const openDocument = (text, issue) => {
    editAuth('')
    request.setError('')
    if (text !== undefined) setDoc(issue ? { raw: '', issue } : draft107(text, true))
    pickSource('doc')
    scroller.current?.scrollTo({ top: 0 })
  }
  const [attempted, attempt] = useState(false)
  const [outside, note] = useState('')
  const [formError, setFormError] = useState('')
  const [focusField, traceField] = useState(-1)
  const [modified, revise] = useState(false)
  const [editingAddress, start] = useState(false)
  const scroller = useRef(),
    address = useRef(),
    receipt = useRef(),
    workspace = useRef(),
    resultRef = useRef()
  const active = !!op.url && !editingAddress
  const statusKey = op.inputs.find((p) => (p.lessonKey102 || p.name) === 'eqId')?.name
  const lineKey = op.inputs.find((p) => (p.lessonKey102 || p.name) === 'line')?.name
  const statusPreset = (k) => {
    const values = { ...op.values, [statusKey]: k }
    if (lineKey) values[lineKey] = ''
    update({ ...op, values })
  }
  const practice = practice101(op)
  const metadata = ['HEAD', 'OPTIONS'].includes(op.method)
  const matching =
    active &&
    !practice &&
    connections?.routes.find(
      (r) => r.method === op.method && r.origin + r.path === definition101(op).split('?')[0],
    )
  const serviceId = chosenService || matching?.id || ''
  const service = services.find((s) => s.id === serviceId)
  const connection = service?.route
  // Only infer a single unambiguous authentication method, never a credential or account.
  const hint =
    op.auth_requirements?.length === 1 && op.auth_requirements[0].length === 1
      ? op.auth_requirements[0][0]
      : null
  const suggestedScheme =
    hint?.scheme === 'apiKey'
      ? hint.header.toLowerCase() === 'authorization'
        ? 'raw'
        : 'apikey'
      : hint?.scheme === 'basic'
        ? 'basic'
        : 'bearer'
  const grantTarget =
    active &&
    !practice &&
    connections &&
    !connections.pending &&
    !matching &&
    (!service || connections.can_grant)
      ? {
          method: op.method,
          origin: op.origin101,
          path: op.url,
          scheme: suggestedScheme,
          header: hint?.header,
        }
      : null
  const authTarget =
    grantTarget || (connection === matching && connection?.kind !== 'none' ? connection : null)
  const authKey = grantTarget ? op.method + ' ' + definition101(op) : authTarget?.id
  const authOpen = !!authTarget && authEditor === authKey
  const preview = !op.read101 || (op.method === 'POST' && connection?.read === false)

  const credentialLabel =
    service?.credential_scope === 'personal'
      ? '개인별 인증 설정 사용'
      : service?.credential_scope === 'service'
        ? '서비스 공용 인증 설정 사용'
        : ''
  const selected = fields.filter((x) => x.selected !== false)
  const pending = request.pending || !!tokenBusy
  // The form is disabled during validation. Focus after re-enabling the
  // fieldset, including when the user repeats an unchanged invalid request.
  const [focusAfter, afterValidation] = useState(null)
  const correct = (selector) => afterValidation({ selector })
  useLayoutEffect(() => {
    if (pending || !focusAfter) return
    const el = workspace.current?.querySelector(focusAfter.selector)
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: 'center' })
    }
    afterValidation(null)
  }, [pending, focusAfter])
  const title = done ? '도구 등록 완료' : current ? 'HTTP 도구 수정' : 'HTTP 도구 등록'
  const docButton = (
    <DocumentPicker
      locks={locks}
      open={readDoc}
      request={request}
      submit={bridge.submit}
      service={current?.service_id || ''}
      inline
      onSource={openDocument}
    />
  )
  const issue = op.inputs.find((p) => valueError101(p, op.values[p.name], op))
  const unresolved = op.inputs.filter((p) => p.undecided)
  const invalid = attempted && issue
  const update = (next, stale = true) => {
    if (op.url && !editingAddress && next.url && op.url !== next.url) editUrl(definition101(next))
    locks.dirty = true
    request.setError('')
    setFormError('')
    explainResponse('')
    note('')
    if (stale) {
      if (result) revise(true)
      show(null)
    }
    write(next)
  }
  const clear = () => {
    editAuth('')
    if (connection) selectService('')
    traceField(-1)
    setEd(null)
    attempt(false)
    setTable(fromResponse(''))
    setResultAttempt(false)
    explainResponse('')
    bodyText('')
    sampleText('')
    show(null)
    columns([])
    revise(false)
    start(false)
    setFormError('')
    pickSource('')
    request.setError('')
    note('')
  }
  const setFresh = (next, noDirty = false) => {
    clear()
    verb(next.method)
    editUrl(next.url ? definition101(next) : '')
    write(next)
    if (!noDirty) locks.dirty = true
    scroller.current?.scrollTo({ top: 0 })
  }
  function load(rawUrl = raw, nextMethod = method) {
    try {
      if (ed) throw Error('작성 중인 항목을 적용하거나 취소한 뒤 주소를 확인해 주세요.')
      if (op.inputs.some((p) => p.wireError102)) throw Error('API에 보낼 이름을 먼저 확인하세요.')
      const next = parse101(rawUrl, nextMethod, op)
      const same = op.url === next.url && op.origin101 === next.origin101 && op.method === next.method
      const keptDoc = op.doc101 && op.url === next.url && op.method === next.method
      if (same && !keptDoc) {
        start(false)
        editUrl(definition101(next))
        setEd(null)
        update({ ...op, ...next })
      } else if (keptDoc) {
        if (!same && connection) selectService('')
        start(false)
        editUrl(definition101(next))
        update({
          ...op,
          origin101: next.origin101,
          read101: next.read101,
          values: { ...op.values, ...next.values },
        })
      } else {
        const firstAddress = !op.url && !next.lesson101
        setFresh({
          ...next,
          ...(!next.lesson101 && op.name && !op.lesson101 ? { name: op.name, purpose: op.purpose } : {}),
        })
        if (firstAddress && practice101(next)) {
          setTable(table)
          sampleText(sample)
        }
      }
    } catch (err) {
      setFormError(err.message)
      start(true)
      address.current?.focus()
    }
  }
  function readDoc(entry) {
    const parsed = parse101(entry.url, entry.method)
    const inputs = entry.inputs.map((p) => documentInput(p, entry.values[p.name]))
    // The document describes the operation. It cannot declare a POST safe
    // to run, pick a credential or inject an existing practice lesson.
    const next = {
      ...parsed,
      inputs,
      doc101: true,
      values: entry.values,
      name: entry.name,
      purpose: entry.purpose || '',
      lesson101: '',
      fields: entry.fields || [],
      result_path: entry.result_path || '',
      read101: ['GET', 'HEAD', 'OPTIONS'].includes(entry.method),
      auth_requirements: entry.auth_requirements,
      body_required: entry.body_required,
      preview: entry.preview,
      sampleIndex: entry.sampleIndex,
      openapi: entry.openapi,
    }
    setFresh(next)
    sampleText(pretty(entry.example))
    setTable(fromResponse(pretty(entry.example), next.fields))
    columns(next.fields)
    request.setError('')
  }
  function editAddress(value) {
    editAuth('')
    editUrl(value)
    request.setError('')
    setFormError('')
    const isUnchanged = !!op.url && value.trim() === definition101(op) && op.method === method
    start(!isUnchanged)
    locks.dirty = true
  }
  function pickMethod(m) {
    editAuth('')
    verb(m)
    setFormError('')
    if (!raw.trim()) {
      if (!op.url) {
        if (op.inputs.some((p) => p.in === 'body') && !canBody(m)) {
          verb(op.method)
          return setFormError('본문 항목의 위치를 바꾼 뒤 요청 방식을 변경하세요.')
        }
        update({ ...op, method: m, read101: m === 'GET' })
      }
      return
    }
    load(raw.replace(/^(GET|POST|HEAD|OPTIONS|PUT|DELETE|PATCH)\s+/i, ''), m)
  }
  function pick(observed, path, values = op.values) {
    if (observed === result?.observed && !result.pending105) choiceDrafts.current.set(result.path, fields)
    else if (observed !== result?.observed) choiceDrafts.current.clear()
    const cached = choiceDrafts.current.get(path) || fields
    const { fields: found, rows } = selectResponseFields(observed, path, cached)
    const names = lessons101[op.lesson101]?.labels
    const labels = practice && !op.lesson101 && table && responseDraft(table).labels
    columns(
      found.map((f) => ({
        ...f,
        label:
          labels?.get?.(f.path.replace(/^\$\[\]\./, '')) ||
          cached.find((x) => x.path === f.path)?.label ||
          names?.[f.path.split('.').at(-1)] ||
          f.label,
      })),
    )
    show({ observed, path, rows, args: request101(op, values).args })
  }
  const reveal = (ref) =>
    requestAnimationFrame(() => {
      const el = ref.current
      if (
        el &&
        (el.getBoundingClientRect().top > innerHeight - 185 || el.getBoundingClientRect().top < 75)
      ) {
        el.scrollIntoView({ block: 'start' })
      }
    })
  function contract(probe = false) {
    if (practice && (preview || metadata))
      throw Error(
        '연습용 주소는 GET과 조회용 POST만 지원합니다. 실제 요청은 허용된 서비스 주소를 입력하세요.',
      )
    if (!practice && connection && connection.id !== matching?.id)
      throw Error('허용한 연결의 요청 방식, 서버와 경로를 확인하세요.')
    if (!practice && connection && !connection.ready) {
      editAuth(connection.id)
      throw Error('선택한 서비스에 사용할 토큰을 등록하세요.')
    }
    if (!service && grantTarget) {
      editAuth(authKey)
      throw Error('먼저 이 주소와 요청 방식의 호출을 허용하세요.')
    }
    if (!practice && !service)
      throw Error(
        '허용된 연결 서비스를 선택하세요. 연결 전이라면 서비스 경로로 등록에서 서비스 연결을 먼저 설정하세요.',
      )
    const name = op.name?.trim() || '등록 전 조회'
    return prepare(
      {
        ...(current?.id ? { id: current.id } : {}),
        service_id: practice ? 'svc-ees-practice-v1' : service.id,
        method: op.method,
        url: definition101(op),
        name,
        http101: true,
        auth_requirements: op.auth_requirements,
        body_required: op.body_required,
        read_only_post: op.method === 'POST' && !preview,
        purpose: op.purpose?.trim() || name,
        inputs: op.inputs.map(
          ({
            name,
            wire_name,
            whole_body,
            constraints,
            required_with_body,
            label,
            hint,
            type,
            required,
            format,
            lessonKey102,
            in: place,
            enum: options,
            aliases,
          }) => ({
            name,
            wire_name: wire_name || name,
            label,
            hint,
            required: !!required,
            constraints,
            required_with_body,
            in: place,
            ...(whole_body && place === 'body' ? { whole_body: true } : {}),
            enum: options,
            aliases,
            type: type === 'date' ? 'string' : type,
            format: type === 'date' ? 'date' : format,
            ...(practice && lessonKey102 ? { lessonKey102 } : {}),
          }),
        ),
        fields:
          probe || preview || metadata
            ? []
            : selected.map(({ selected, ...f }) => ({ ...f, label: f.label.trim() })),
        result_path: result?.path || '',
        example: practice && !probe ? (result?.observed?.raw ?? null) : null,
        state: current?.state || 'active',
        group_ids: access,
        unit: current?.unit || '',
      },
      probe,
    )
  }
  async function trial() {
    attempt(true)
    if (ed) throw Error('입력 설정을 먼저 적용하거나 취소해 주세요.')
    if (!active) {
      load()
      return
    }
    if (issue) {
      correct((issue.wireError102 ? '#wire102-' : '#http101-param-') + op.inputs.indexOf(issue))
      return
    }
    const { args } = request101(op, op.values)
    if (preview) show({ preview: true, args, rows: [] })
    else if (metadata) {
      const { result: response } = await bridge.submit({
        action: 'api_probe',
        api: contract(true),
        arguments: args,
        discover: false,
        expected_revision: 0,
      })
      if (response.status !== 'succeeded') throw Error('응답 상태를 확인하세요.')
      show({ metadata: true, status: response.http_status, args, rows: [] })
    } else {
      if (practice && !op.lesson101 && table) {
        const made = responseDraft(table)
        setResultAttempt(true)
        if (made.issue) {
          correct(made.j == null ? '#mockkey-' + made.i : '#mockval-' + made.i + '-' + made.j)
          throw Error(made.issue)
        }
      }
      let observed
      if (!practice) {
        show(null)
        const api = contract(true)
        const { result: response } = await bridge.submit({
          action: 'api_probe',
          api,
          arguments: args,
          discover: true,
          expected_revision: 0,
        })
        if (response?.status !== 'succeeded' || response.observed == null)
          throw Error('결과 항목을 찾을 수 없습니다. 응답과 조회 조건을 확인하세요.')
        observed = detectResponse(
          response.observed,
          { ...api, fields, result_path: op.result_path },
          catalog,
        )
      } else
        try {
          const rawResult = op.lesson101 ? answer101(op, args) : parseJson101(sample)
          observed = detectResponse(rawResult, { ...op, fields }, catalog)
        } catch (e) {
          if (op.lesson101) throw e
          show(null)
          explainResponse(e.message)
          correct('[aria-label="응답 JSON 예시"]')
          return
        }
      explainResponse('')
      const lists = observed.groups.filter((g) => g.path?.includes('[]'))
      const explicit = current || op.lesson101 || op.result_path
      if (lists.length > 1 && !explicit) {
        choiceDrafts.current.clear()
        show({ observed, path: null, rows: [], args, pending105: true })
      } else pick(observed, !explicit && lists.length === 1 ? lists[0].path : observed.path)
    }
    revise(false)
    reveal(resultRef)
  }
  const test = () => request.run(trial)
  async function save() {
    if (!active || !result || ed) throw Error('먼저 입력 설정을 마치고 현재 값으로 시험해 주세요.')
    if (!op.name?.trim()) {
      correct('[aria-label="도구 이름"]')
      throw Error('목록과 절차에서 찾을 도구 이름을 입력하세요.')
    }
    if (unresolved.length) {
      correct('.resolve101')
      throw Error('필수 여부를 확인해 주세요. 확인이 필요한 값이 ' + unresolved.length + '개 남았어요.')
    }
    if (!preview && !metadata && !result.rows?.length)
      throw Error('결과가 있는 조건으로 다시 조회해 주세요.')
    if (!preview && !metadata && (!selected.length || selected.length > 100))
      throw Error('작업에 남길 값을 1~100개 선택하세요.')
    const names = selected.map((f) => f.label.trim())
    if (names.includes('') || new Set(names).size !== names.length)
      throw Error('작업에 남길 값의 이름은 서로 다르게 입력하세요.')
    const api = contract()
    const registered = await saveOperation({ api, current, bridge, confirm })
    if (!registered) return
    locks.dirty = false
    saved(registered)
    scroller.current?.scrollTo({ top: 0 })
  }
  function bodyApply() {
    try {
      update(fromBody101(op, body))
      explainBody('')
      bodyText('')
      pickSource('')
    } catch (e) {
      explainBody(e.message)
      workspace.current?.querySelector('[aria-label="요청 JSON 예시"]')?.focus()
    }
  }
  function pasteAddress(e) {
    const value = e.clipboardData?.getData('text/plain')?.trim()
    if (!/^(?:(?:GET|POST|HEAD|OPTIONS|PUT|DELETE|PATCH)\s+)?https?:\/\//i.test(value || '')) return
    e.preventDefault()
    editAddress(value)
    load(value)
  }
  const validResponse = !!result && (result.preview || result.metadata || !!result.rows?.length)
  const unknown = !op.lesson101
  // Before an address is chosen, let authors sketch a response. A live
  // service always supplies its own schema and never receives practice data.
  const sketch =
    unknown && !preview && !metadata && (practice || (!op.url && !current)) && !(op.doc101 && sample)
  const cc = () =>
    source === 'doc' && returnToDirect && !op.url
      ? returnToDirect()
      : source
        ? pickSource('')
        : returnToDirect && !done && !op.url
          ? returnToDirect()
          : close()
  return (
    <Surface api register={onRegistered ? close : undefined} title={title} back={cc}>
      <div className={'screen76 register-work read87 httpApp101' + (importing ? ' api106' : '')}>
        <div className="workbar reg-bar">
          <Btn className="flat back" icon={ChevronLeft} onClick={cc}>
            {source
              ? '등록으로'
              : returnToDirect && !done && !op.url
                ? '간편 등록'
                : onRegistered
                  ? '업무 절차'
                  : '도구'}
          </Btn>
          <div className="vline" />
          <h1>{title}</h1>
          <span className="fill" />
          {importing && (
            <>
              {docButton}
              <Btn icon={SquarePen} onClick={cc}>
                {op.url ? '기존 설정으로' : '직접 입력'}
              </Btn>
            </>
          )}
          {!done && !current && !source && (
            <>
              <Btn className="pasteButton107" icon={ClipboardPaste} onClick={() => openDocument()}>
                {op.doc101 ? '명세 다시 보기' : '명세 붙여넣기'}
              </Btn>
              <Btn onClick={relative}>서비스 경로로 등록</Btn>
              {docButton}
              <Btn icon={Table2} className="fromSheet101" onClick={() => pickSource('sheet')}>
                표 붙여넣기
              </Btn>
              <Btn
                icon={Paperclip}
                onClick={() => {
                  try {
                    const next = editingAddress && raw.trim() ? parse101(raw, method) : op
                    file({
                      ...(next.lesson101 ? {} : next),
                      url: next.lesson101 || (editingAddress && !raw.trim()) ? '' : next.url,
                      service_id: serviceId,
                      group_ids: access,
                    })
                  } catch (e) {
                    setFormError(e.message)
                    address.current?.focus()
                  }
                }}
              >
                파일 API
              </Btn>
            </>
          )}
        </div>
        <div className="reg-scroller scroll workScroll101" ref={scroller}>
          {importing ? (
            <Paste107
              draft={doc}
              write={setDoc}
              apply={readDoc}
              submit={bridge.submit}
              scroller={scroller}
            />
          ) : source === 'sheet' ? (
            <SheetInput
              locks={locks}
              inline
              back={() => pickSource('')}
              open={(entry) => {
                columns(entry.fields)
                write({ ...op, result_path: entry.result_path, fields: entry.fields })
                pickSource('')
                note('결과 열을 가져왔어요. HTTP 주소와 응답 예시를 확인하세요.')
              }}
            />
          ) : (
            <fieldset className="desk101" ref={workspace} disabled={pending}>
              {done ? (
                <div className="registered101">
                  <section className="fpanel101 confirmation101">
                    <div className="receipt105">
                      <div className="savedIcon101">
                        <Check size={22} />
                      </div>
                      <span role="status">도구 목록에 저장됨</span>
                      <h2>{done.name}</h2>
                      <RequestView101 op={done} values={result.args} />
                      <div className="handoff101">
                        <div>
                          <b>보낸 값</b>
                          {done.inputs.map((i) => (
                            <span key={i.name}>
                              {i.label}
                              <strong>{savedValue105(result.args[i.name], '생략')}</strong>
                            </span>
                          ))}
                          {!done.inputs.length && <span>없음</span>}
                        </div>
                        <ArrowRight size={18} />
                        <div>
                          <b>
                            작업에 남길 값
                            {result.rows?.length > 1 ? ' · ' + result.rows.length + '건' : ''}
                          </b>
                          {result.rows?.length > 1 && (
                            <select
                              className="savedRow105"
                              aria-label="확인할 결과"
                              value={String(savedRow)}
                              onChange={(e) => showRow(Number(e.target.value))}
                            >
                              {result.rows.map((row, i) => (
                                <option key={i} value={i}>
                                  {i +
                                    1 +
                                    '번째 결과 · ' +
                                    savedValue105(row[done.fields[0]?.path], '').slice(0, 30)}
                                </option>
                              ))}
                            </select>
                          )}
                          {done.fields.map((i) => (
                            <span key={i.path}>
                              {i.label}
                              <strong>
                                {savedValue105(result.rows?.[savedRow]?.[i.path], '값 없음')}
                              </strong>
                            </span>
                          ))}
                          {!done.fields.length && <span>요청 미리보기만 가능</span>}
                        </div>
                      </div>
                    </div>{' '}
                    {!preview ? (
                      <ApiPlacement
                        item={done}
                        {...{ onRegistered, replaceAction, close, bridge, context }}
                        testing
                        args={result.args}
                        rows={practice || metadata || current ? undefined : result.rows}
                      />
                    ) : (
                      <button className="solid101" onClick={close}>
                        도구로 돌아가기
                      </button>
                    )}
                  </section>
                </div>
              ) : (
                <>
                  <section className="fpanel101 addressBlock101">
                    <div className="blockTitle101">
                      <span className="n101">1</span>
                      <h2>HTTP 요청</h2>
                      <span className="subtle101">요청 방식과 전체 주소가 도구 하나를 구성해요.</span>
                      <small className="simOnly101">
                        <ShieldCheck size={14} />
                        {practice
                          ? '연습용 주소 · 외부 전송 없음'
                          : preview
                            ? '요청 미리보기 · 전송 없음'
                            : active
                              ? '시험 조회 시 실제 서비스 호출'
                              : '서버에서 허용한 주소만 호출'}
                      </small>
                    </div>
                    <div className="addressEntry101">
                      <select
                        aria-label="HTTP 요청 방식"
                        value={method}
                        data-method={method}
                        onChange={(e) => pickMethod(e.target.value)}
                      >
                        {method101.map((m) => (
                          <option value={m} key={m}>
                            {m} · {meanings[m][0]}
                          </option>
                        ))}
                      </select>
                      <input
                        ref={address}
                        aria-label="HTTP 전체 주소"
                        value={raw}
                        spellCheck={false}
                        autoComplete="off"
                        placeholder="http:// 또는 https:// 로 시작하는 전체 주소"
                        onChange={(e) => editAddress(e.target.value)}
                        onPaste={pasteAddress}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            load()
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          active
                            ? (start(true), address.current?.focus(), address.current?.select())
                            : load()
                        }
                        className={active ? 'applied101' : 'solid101'}
                      >
                        {active ? (
                          <>
                            <Check size={15} />
                            주소 수정
                          </>
                        ) : (
                          <>
                            입력값 찾기
                            <ArrowRight size={15} />
                          </>
                        )}
                      </button>
                    </div>
                    {active && !practice && (
                      <div className="service105">
                        {(!grantTarget || services.length > 0) && (
                          <label>
                            연결 서비스
                            <select
                              aria-label="연결 서비스"
                              value={serviceId}
                              onChange={(e) => {
                                editAuth('')
                                selectService(e.target.value)
                                update({ ...op })
                              }}
                            >
                              <option value="">서비스 선택</option>
                              {services.map((s) => (
                                <option
                                  key={s.id}
                                  value={s.id}
                                  disabled={!!s.route && s.route !== matching}
                                >
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        {grantTarget && !service ? (
                          !!op.auth_requirements?.length && (
                            <span>문서의 인증 방식 · {authName(op.auth_requirements)}</span>
                          )
                        ) : services.length ? (
                          <span>
                            {!!op.auth_requirements?.length && (
                              <>
                                문서의 인증 방식 · {authName(op.auth_requirements)}
                                <br />
                              </>
                            )}
                            {credentialLabel ||
                              (needsAuth(op.auth_requirements)
                                ? '운영자가 서비스에 인증을 설정해야 합니다.'
                                : '등록한 서비스와 주소가 일치해야 합니다.')}
                            {(credentialLabel || needsAuth(op.auth_requirements)) &&
                              /^http:\/\//i.test(definition101(op)) && (
                                <>
                                  <br />
                                  HTTP는 평문 전송입니다. 운영자가 허용한 요청에만 토큰을 보냅니다.
                                </>
                              )}
                          </span>
                        ) : (
                          <span>
                            아직 허용된 서비스가 없습니다.{' '}
                            {current ? (
                              '관리자에게 서비스 연결을 요청하세요.'
                            ) : (
                              <button type="button" onClick={relative}>
                                서비스 연결 설정
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    )}
                    {authTarget && (
                      <div className="direct108 direct109 imported109">
                        {!authOpen && (
                          <ConnectionStatus
                            route={connection}
                            canGrant={!!connections.can_grant}
                            open={authOpen}
                            done={done}
                            toggle={() => editAuth(authKey)}
                          />
                        )}
                        {authOpen && !done ? (
                          <TokenEditor
                            key={authKey}
                            route={authTarget}
                            store={connections}
                            bridge={bridge}
                            onPending={onTokenPending}
                            cancel={() => editAuth('')}
                            finish={(next) => {
                              editAuth('')
                              selectService(next.id)
                              update(grantTarget ? { ...op, read101: next.read } : op)
                            }}
                          />
                        ) : (
                          <div id="tokenArea109" hidden />
                        )}
                      </div>
                    )}
                    {formError ? (
                      <div className="httpError101" role="alert">
                        <CircleAlert size={15} />
                        {formError}
                      </div>
                    ) : (
                      <div className="methodHint101">
                        <span>
                          <b>{method}</b> · {meanings[method][1]}
                        </span>
                        {active && (
                          <span>
                            {op.lesson101
                              ? '예시 명세에서 불러옴'
                              : op.doc101
                                ? 'OpenAPI ' + op.openapi
                                : '직접 지정'}{' '}
                            · 입력 {op.inputs.length}개
                          </span>
                        )}
                      </div>
                    )}
                    {!current && (
                      <details className="lessons104" open={op.lesson101 ? true : undefined}>
                        <summary>등록 예시 보기</summary>
                        <div className="lessons101">
                          <span>예시로 채우기</span>
                          {Object.entries(lessons101).map(([k, v]) => (
                            <button
                              type="button"
                              key={k}
                              aria-pressed={active && op.lesson101 === k}
                              onClick={() => setFresh(lesson101(k))}
                            >
                              <b data-method={v.method}>{v.method}</b>
                              {v.title}
                            </button>
                          ))}
                          {raw && (
                            <button
                              className="resetBtn101"
                              type="button"
                              onClick={() => {
                                setFresh(blank101(), true)
                                locks.dirty = false
                                address.current?.focus()
                              }}
                            >
                              <RotateCcw size={13} />
                              처음부터
                            </button>
                          )}
                        </div>
                      </details>
                    )}
                    {editingAddress && op.url && (
                      <button
                        className="link101"
                        onClick={() => {
                          editUrl(definition101(op))
                          start(false)
                          verb(op.method)
                          setFormError('')
                        }}
                      >
                        주소 수정 취소
                      </button>
                    )}
                    {outside && <p className="infer101">{outside}</p>}
                  </section>
                  {!!op.url && !active && (
                    <div className="pendingAddress102" role="status">
                      <span>
                        현재 입력 항목은 변경 전 주소 기준입니다. ‘입력값 찾기’로 새 주소를 적용하세요.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          editUrl(definition101(op))
                          verb(op.method)
                          setFormError('')
                          start(false)
                        }}
                      >
                        수정 취소
                      </button>
                    </div>
                  )}
                  <div className="workGrid101">
                    <div>
                      <section
                        className="fpanel101 paramPanel101"
                        onFocusCapture={(e) => {
                          const id = e.target.id?.match(/^(?:http101-param|label102|wire102)-(\d+)$/)
                          traceField(id ? Number(id[1]) : -1)
                        }}
                        onBlurCapture={() => traceField(-1)}
                      >
                        <div className="blockTitle101">
                          <span className="n101">2</span>
                          <h2>보낼 값</h2>
                          <span className="subtle101">
                            {op.inputs.some((x) => x.required)
                              ? '필수 ' + op.inputs.filter((x) => x.required).length + '개'
                              : op.inputs.length
                                ? '선택 입력'
                                : op.url
                                  ? '입력 없이 조회'
                                  : ''}
                            {unresolved.length ? ' · ' + unresolved.length + '개 확인 필요' : ''}
                          </span>
                          {canBody(method) && (
                            <button
                              type="button"
                              className="link101 toBody101"
                              onClick={() => {
                                pickSource(source === 'body' ? '' : 'body')
                                explainBody('')
                                bodyText(pretty(request101(op, op.values).body))
                              }}
                            >
                              <Braces size={15} />
                              본문 붙여넣기
                            </button>
                          )}
                        </div>
                        {source === 'body' && (
                          <div className="codeEditor101">
                            <label>
                              보낼 JSON 본문
                              <textarea
                                aria-label="요청 JSON 예시"
                                value={body}
                                aria-invalid={!!bodyIssue}
                                aria-describedby={bodyIssue ? 'bodyIssue105' : undefined}
                                onChange={(e) => {
                                  bodyText(e.target.value)
                                  explainBody('')
                                }}
                                placeholder={'{"eqId":"EQ-0007"}'}
                              />
                            </label>
                            {bodyIssue && (
                              <p className="bodyIssue105" id="bodyIssue105" role="alert">
                                {bodyIssue}
                              </p>
                            )}
                            <div>
                              <small>기존 본문 항목을 교체합니다.</small>
                              <button onClick={() => pickSource('')}>취소</button>
                              <button className="solid101" type="button" onClick={bodyApply}>
                                입력칸으로 변환
                              </button>
                            </div>
                          </div>
                        )}
                        {!!op.inputs.length && (
                          <p className="explainParam102">
                            이름과 시험값을 바로 수정하세요. <b>API에 보낼 이름</b>은 문서의 표기와 같아야
                            해요.
                            {op.inputs.some((x) => x.nested105) && (
                              <small className="nested105">
                                점(.) 앞의 이름은 요청 본문에서 이 값을 담는 항목이에요.
                              </small>
                            )}
                          </p>
                        )}
                        <ParamRows101 {...{ op, attempted, edit: ed, setEdit: setEd }} change={update} />
                        {op.lesson101 === 'status' && statusKey && (
                          <div className="cases101">
                            <span>설비 바꿔 보기</span>
                            {[
                              ['EQ-0007', '이상'],
                              ['EQ-0001', '정상'],
                              ['EQ-0000', '결과 없음'],
                            ].map(([k, label]) => (
                              <button
                                type="button"
                                key={k}
                                aria-pressed={op.values[statusKey] === k}
                                onClick={() => statusPreset(k)}
                              >
                                {k} · {label}
                              </button>
                            ))}
                          </div>
                        )}
                        {unknown && op.method === 'POST' && !(grantTarget && authOpen) && (
                          <label className="postChoice101">
                            <input
                              type="checkbox"
                              checked={!preview}
                              disabled={connection?.read === false}
                              onChange={(e) => update({ ...op, read101: e.target.checked })}
                            />
                            <span>
                              문서에서 데이터 변경이 없는 검색용 POST임을 확인했어요.
                              <small>
                                {practice
                                  ? '체크하지 않으면 요청 미리보기만 가능합니다.'
                                  : '운영자가 허용한 경로만 전송합니다. 체크하지 않으면 미리보기만 가능합니다.'}
                              </small>
                            </span>
                          </label>
                        )}
                        {sketch && (
                          <Response104
                            beforeAddress={!op.url}
                            responseIssue={responseIssue}
                            draft={table}
                            change={editGrid}
                            write={editJson}
                            text={sample}
                            attempted={resultAttempt}
                          />
                        )}
                      </section>
                    </div>
                    <aside ref={receipt} className="fpanel101 requestPanel101">
                      <div className="blockTitle101">
                        <span className="n101">{sketch ? 4 : 3}</span>
                        <h2>{sketch ? '시험 조회와 등록' : '요청과 결과'}</h2>
                        <span className="subtle101">
                          {op.inputs[focusField]
                            ? op.inputs[focusField].label +
                              ' · ' +
                              (includesValue(op.inputs[focusField], op.values[op.inputs[focusField].name])
                                ? '요청에 포함'
                                : op.inputs[focusField].required
                                  ? '입력 필요'
                                  : '비우면 생략')
                            : !op.inputs.length
                              ? ''
                              : op.inputs.filter((p) => includesValue(p, op.values[p.name])).length +
                                '개 값 입력'}
                        </span>
                      </div>
                      {op.url ? (
                        <RequestView101 op={op} values={op.values} focusField={op.inputs[focusField]} />
                      ) : (
                        <div className="ready104">
                          <ShieldCheck size={17} />
                          <span>
                            주소를 입력하고 <b>입력값 찾기</b>를 누르면 여기에 보낼 요청이 표시돼요.
                          </span>
                        </div>
                      )}
                      <div className="testline101">
                        <p>
                          {!active
                            ? '먼저 주소를 적용하세요.'
                            : invalid
                              ? '표시된 입력값을 확인하세요.'
                              : ed
                                ? '입력 설정을 먼저 적용하세요.'
                                : modified
                                  ? '입력이 바뀌었어요. 다시 시험하세요.'
                                  : result
                                    ? '값을 바꿔 다시 시험할 수 있어요.'
                                    : '시험값은 절차에 고정되지 않아요.'}
                        </p>
                        <button
                          type="button"
                          className="solid101 run101"
                          disabled={!!ed || !active || authOpen}
                          onClick={test}
                        >
                          <Play size={15} fill="currentColor" />
                          {preview ? '요청 미리보기' : result ? '다시 시험 조회' : '시험 조회'}
                        </button>
                      </div>
                      {request.error && (
                        <div role="alert" className="httpError101">
                          <CircleAlert size={16} />
                          {request.error}
                        </div>
                      )}
                      <div ref={resultRef} className="responseSlot102">
                        {op.doc101 && !result && !modified ? (
                          <div className="api106 pending107">
                            <ExampleTable107 op={op} index={op.sampleIndex} />
                            <p>
                              {practice
                                ? '연습용 응답입니다. 외부로 보내지 않아요.'
                                : '문서에 있는 예시입니다. 아직 시험하지 않았어요.'}
                            </p>
                          </div>
                        ) : (
                          <Response101
                            op={{ ...op, practice }}
                            result={result}
                            fields={fields}
                            pick={pick}
                            modify={(i, props) => {
                              if (table && props.label !== undefined && !op.lesson101) {
                                const key = fields[i].path.replace(/^\$\[\]\./, '')
                                setTable({
                                  ...table,
                                  items: table.items.map((x) =>
                                    x.key.trim() === key ? { ...x, label: props.label } : x,
                                  ),
                                })
                              }
                              columns(fields.map((x, k) => (i === k ? { ...x, ...props } : x)))
                            }}
                          />
                        )}
                      </div>
                      <section className="fpanel101 namePanel101">
                        <label>
                          도구 이름
                          <input
                            value={op.name}
                            maxLength={70}
                            aria-label="도구 이름"
                            placeholder="목록에서 찾을 이름"
                            onChange={(e) => update({ ...op, name: e.target.value }, false)}
                          />
                        </label>
                        <label>
                          설명 <small>선택</small>
                          <input
                            value={op.purpose || ''}
                            maxLength={200}
                            placeholder="어떤 때 사용하는 도구인가요?"
                            onChange={(e) => update({ ...op, purpose: e.target.value }, false)}
                          />
                        </label>
                        <GroupScope {...{ groups, access, selectAccess, locks }} />
                      </section>
                      <div className="callToSave101">
                        <span>
                          {result?.pending105
                            ? '업무에 쓸 목록을 먼저 선택하세요.'
                            : validResponse
                              ? unresolved.length
                                ? '필수 여부를 지정하세요.'
                                : preview
                                  ? '절차 연결 없이 저장합니다.'
                                  : !op.name.trim()
                                    ? '도구 이름을 입력하세요.'
                                    : '등록 후 절차에 연결할 수 있어요.'
                              : '시험 결과를 확인하면 등록할 수 있어요.'}
                        </span>
                        <button
                          className="solid101"
                          disabled={!validResponse || !!ed || !active || authOpen}
                          onClick={() => request.run(save)}
                        >
                          <Save size={15} />
                          {current ? '수정 저장' : '도구 등록'}
                        </button>
                      </div>
                    </aside>
                  </div>
                </>
              )}
            </fieldset>
          )}
          {(source === 'doc' || source === 'sheet' || !active) && request.error && (
            <p className="httpError101" role="alert">
              {request.error}
            </p>
          )}
        </div>
      </div>
    </Surface>
  )
}

export function GroupScope({ groups, access, selectAccess, locks }) {
  return (
    !!groups?.length && (
      <details className="groups105">
        <summary>사용 범위 · {access.length ? access.length + '개 그룹' : '전체 그룹'}</summary>
        {groups.map((g) => (
          <label key={g.id}>
            <input
              type="checkbox"
              checked={access.includes(g.id)}
              onChange={(e) => {
                selectAccess(e.target.checked ? [...access, g.id] : access.filter((id) => id !== g.id))
                locks.dirty = true
              }}
            />
            {g.name}
          </label>
        ))}
        <small>실제 호출에는 서비스 접근 권한도 필요합니다.</small>
      </details>
    )
  )
}
