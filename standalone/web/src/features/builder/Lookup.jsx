import { requestView } from './exchange110.js'
import { ExchangeHeader, ExchangeReply, RequestJson } from './ExchangePanel.jsx'
import { AfterLookup104 } from '../tools/AfterLookup104.jsx'
import { fromCall } from '../../domain/reviewRefs.js'
import { definition101, places101 } from '../tools/http101.js'
import { Field99, Transfer99 } from '../../shared/Inputs99.jsx'
import { RequestRows } from '../../shared/dataflow/Trace.jsx'
import { describeInputs } from '../tools/discovery.js'
import { ManualDelivery } from './Delivery.jsx'
import { suggestedId } from '../../domain/graph/editConnections.js'
import { pathIssues, receivesResult100 } from '../../domain/graph/editor.js'
import { sharedCandidates, meaningError } from '../../domain/outcomes.js'
import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react'
import {
  ArrowRight,
  ArrowDownRight,
  Braces,
  Link2,
  Plus,
  Check,
  ChevronRight,
  Columns3,
  Filter,
  ChevronDown,
  ChevronUp,
  Trash2,
  Play,
} from 'lucide-react'
import { newId } from '../../domain/graph/actions.js'
import {
  compatibleFields,
  outputFields,
  join,
  linksOf,
  readMethod,
  filterOps,
  needsValue,
  sourceFor,
  valueText,
  validateLink,
  nullableBody,
  sendsNull,
  makeKey,
} from '../../domain/connections/plan.js'
import { repeatPlan } from '../../domain/connections/preview.js'
import { cls, Btn, Select, IconBtn, Editable, SearchBox } from '../../shared/Controls.jsx'
import { Results } from '../../shared/PreviewTable.jsx'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { keyOf, signature, trialPlan } from '../../domain/graph/connectionPlan.js'
import { exchangeFor, filterSample100, registrationTrial, testRead } from './testRead.js'
import { same, clean, validateValue } from '../../domain/connections/inputs.js'

export function ApiPicker({ node, ops, forward, choose, register, advanced }) {
  const [text, search] = useState(''),
    [scope, setScope] = useState('')
  const active = ops.filter((o) => o.selectable && readMethod(o))
  const requested = node.requested_outputs || []
  const candidates = active.filter(
    (o) =>
      (!scope || scope === o.service_id) &&
      clean(
        [
          o.name,
          o.service,
          o.method,
          definition101(o),
          o.purpose,
          ...o.fields.map((f) => f.label),
          ...o.inputs.map((f) => f.label),
        ].join(' '),
      ).includes(clean(text)),
  )
  const score = (op) =>
    forward
      ? Number(
          op.inputs.some(
            (p) => same(p.label, forward.label) || same(p.name, forward.field.split('.').at(-1)),
          ),
        )
      : requested.filter((x) => op.fields.some((f) => same(f.label, x))).length
  const directory = new Map(active.map((op) => [op.service_id, op.service]))
  return (
    <div className="picker">
      <div className="picker-top">
        <div className="pickHead104">
          <h3>{node.name}</h3>
          {register && (
            <Btn icon={Plus} onClick={register}>
              새 API 등록
            </Btn>
          )}
        </div>
        {forward ? (
          <p className="forward-from">
            <ArrowDownRight size={15} />
            {forward.from} · {forward.label} 사용
          </p>
        ) : (
          requested.length > 0 && (
            <p>
              필요한 결과 <b>{requested.join(' · ')}</b>
            </p>
          )
        )}
        <SearchBox label="API, 주소, 입력 항목 검색" value={text} onChange={search} />
        <div className="horizontal">
          <Select
            label="서비스 선택"
            options={[['', '모든 서비스'], ...directory]}
            value={scope}
            onChange={setScope}
          />
          <span className="fill" />
          <span>{candidates.length}개</span>
        </div>
      </div>
      <div className="pick-list">
        {candidates
          .sort((a, b) => score(b) - score(a))
          .map((op) => (
            <button key={op.id} onClick={() => choose(op)} title={op.name + ' 선택'}>
              <div className="pick-name">
                <strong>{op.name}</strong>
                {op.service && !/^https?:\/\//i.test(op.url) && <span>{op.service}</span>}
                <span className="opMethod101" data-method={op.method}>
                  {op.method}
                </span>
                {score(op) > 0 && <Check className="good" size={15} />}
              </div>
              <code className="pickUrl101">{definition101(op)}</code>
              <div className="io-mini">
                <span>입력</span>
                <span>
                  {op.inputs.map((f) => (f.label || f.name) + (f.required ? '' : '(선택)')).join(' · ') ||
                    '없음'}
                </span>
                <span>결과</span>
                <span>
                  {op.fields
                    .slice(0, 4)
                    .map((f) => f.label)
                    .join(' · ')}
                  {op.fields.length > 4 ? ' 외 ' + (op.fields.length - 4) + '개' : ''}
                </span>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
        {!candidates.length && (
          <p className="pick-none">조회할 API가 없습니다. 검색 조건이나 접근 권한을 확인하세요.</p>
        )}
      </div>
      <div className="picker-foot">
        {advanced && (
          <Btn className="flat" onClick={advanced}>
            변경 요청 설정
          </Btn>
        )}
      </div>
    </div>
  )
}

function TrialPrompt100({ p, label, value, write, direct }) {
  const [manual, set] = useState(false)
  const text = direct && (manual || (!!value && !p.options.some((o) => o.id === value)))
  return (
    <>
      {nullableBody(p) && (
        <label className="initial100">
          <input
            type="checkbox"
            aria-label={label + ' null 보내기'}
            checked={value === null}
            onChange={(e) => write(e.target.checked ? null : '')}
          />
          시험값으로 null 보내기
        </label>
      )}
      {!sendsNull(p, value) && (
        <ParamValue
          p={text ? { ...p, options: undefined } : p}
          value={value}
          label={label}
          onChange={write}
        />
      )}
      {direct && !sendsNull(p, value) && (
        <button
          className="sampleSwitch100"
          type="button"
          onClick={() => {
            if (text && !p.options.some((o) => o.id === value)) write('')
            set(!text)
          }}
        >
          {text ? '예시에서 선택' : '직접 입력'}
        </button>
      )}
    </>
  )
}
function LookupInput({
  p,
  fileParts,
  workbook,
  local,
  procedure,
  step,
  facts,
  link,
  prior,
  patch,
  model,
  trial,
  write,
  repeats,
  forward,
}) {
  const name = p.label || p.name
  const src = link.inputs[p.name],
    ref = src?.result
  const options = prior.flatMap((s) =>
    compatibleFields(s, p).map((f) => ({ s, f, source: join(s, f, p) })),
  )
  const chosen = options.findIndex(({ s, f }) => ref && s.key === keyOf(ref) && ref.field === f.path)
  const source = options[chosen]
  const onZero =
    ref &&
    ref.job_id !== step.node.id &&
    !facts.get(step.node.id)?.data.has(ref.job_id) &&
    receivesResult100(procedure, facts.get(step.node.id), ref)
  if (p.in === 'file' && !workbook)
    return (
      <div className="lookup-param">
        <b>{name} · 원본 파일</b>
        {(fileParts || [p]).map((part, index) => (
          <Field99
            key={index}
            field={{
              ...p,
              label: fileParts?.length > 1 ? part.name + ' · ' + (index + 1) : name,
              extensions: ['*'],
              original110: true,
            }}
            value={trial[p.name]?.[index]}
            onChange={(refs) =>
              write((prev) => {
                const files = Array.from({ length: fileParts?.length || 1 }, (_, i) =>
                  i === index ? refs[0] : prev[p.name]?.[i],
                )
                return { ...prev, [p.name]: files.some(Boolean) ? files : [] }
              })
            }
            compact
            samples={false}
            withTitle={false}
          />
        ))}
        <p className="input-note">이번 호출에만 사용합니다. 절차를 수행할 때는 다시 첨부하세요.</p>
      </div>
    )
  if (p.in === 'file')
    return (
      <div className="lookup-param fileFrom99">
        <b>{name} · 파일 입력</b>
        <div className="sourceModes99">
          <button
            type="button"
            aria-pressed={!!src?.input}
            onClick={() => change({ input: src?.input || newId('v') })}
          >
            직접 첨부
          </button>
          <button
            type="button"
            aria-pressed={!!ref}
            disabled={!options.length}
            onClick={() => change(join(options[0].s, options[0].f, p, 'one'))}
          >
            앞 API의 파일
          </button>
        </div>
        {options.map(({ s, f }, i) => (
          <button
            type="button"
            key={s.key + f.path}
            className="fileSource99"
            aria-pressed={chosen === i}
            onClick={() => change(join(s, f, p, 'one'))}
          >
            <b>
              {chosen === i ? '선택됨 · ' : ''}
              {f.label || f.path}
            </b>
            <small>{s.title}</small>
          </button>
        ))}
        <p className="input-note">
          {ref
            ? onZero
              ? '앞 API가 파일을 반환하지 않으면 이 호출은 건너뜁니다.'
              : '연결한 파일을 자동으로 전달해요.'
            : '실행할 때 이 API에 파일을 첨부해요.'}
        </p>
        {!ref && src?.input && (
          <div className="trialAttach99">
            <small>이번 호출용 파일 · 절차에 저장되지 않습니다.</small>
            <Field99
              field={p}
              value={trial[p.name]}
              compact
              withTitle={false}
              onChange={(v) => write({ ...trial, [p.name]: v })}
            />
          </div>
        )}
      </div>
    )
  const all = sharedCandidates(procedure, step.node.id, link, p, facts)
  const candidate = all.find((x) => x.all)
  const picked = all.find((x) => x.key === src?.input)
  const missing =
    ref && ref.job_id !== step.node.id && !receivesResult100(procedure, facts.get(step.node.id), ref)
  const mismatch = meaningError(p, source?.f)
  const wrong =
    mismatch ||
    (ref &&
      source &&
      /(^id$|Id$|_id$|ID$)/.test(p.name) &&
      !/(id$|번호|식별|코드)/i.test(source.f.path + ' ' + source.f.label) &&
      !/id$/i.test(source.f.path))
  function reuse(option) {
    if (!option?.all) return
    const origin = option.value.shared
    const prev = model.results.get(makeKey(origin.job_id, origin.connection_id))?.trial?.[origin.name]
    change(option.value)
    if (prev !== undefined) write({ ...trial, [p.name]: prev })
  }
  const mode = src?.shared
    ? 'common'
    : src?.table
      ? 'table'
      : ref || (p.prior && !src)
        ? 'source'
        : src?.input
          ? 'run'
          : src
            ? 'constant'
            : 'none'
  const flexible =
    suggestedId(p) &&
    !step.node.inputs?.some((f) => src?.input && f.id === src.input && !f.source?.api_connection_id)
  const original = step.node.inputs?.find((f) => f.id === src?.input)
  const initialExample =
    src?.initialExample ?? !!(original?.example && !original?.quick99 && !original?.blank99)
  const direct =
    flexible &&
    (src?.inputStyle || step.node.inputs?.find((f) => f.id === src?.input)?.type || 'text') === 'text'
  const vals = ref ? model.lookup(ref)?.items.map((i) => i.row[ref.field]) : null
  function change(value) {
    const next = { ...link, inputs: { ...link.inputs, [p.name]: value } }
    if (!value) delete next.inputs[p.name]
    if (!Object.values(next.inputs).some((x) => (x.result || x.table)?.mode === 'each')) delete next.per
    else if (value?.table?.mode === 'each' && !next.per) next.per = 'unique'
    else if (ref?.mode === 'each' || value?.result?.mode === 'each') delete next.per
    patch(next)
  }
  const switchTo = (key) => {
    if (key === 'null' && nullableBody(p)) return change({ constant: null })
    if (flexible && (key === 'run' || key === 'options')) {
      return change({
        input: mode === 'run' ? src.input : newId('v'),
        inputStyle: key === 'run' ? 'text' : 'single',
      })
    }
    if (key === 'common') return reuse(candidate)
    if (key === 'table') {
      const table = Object.values(link.inputs).find((v) => v.table)?.table
      return change({
        table: {
          input: table?.input || newId('table'),
          field: newId('col'),
          mode: p.type === 'array' ? 'batch' : 'each',
        },
      })
    }
    if (key === 'source' || key === 'local') {
      const available = options.filter((o) => !!o.s.local === (key === 'local'))
      const from = available.find(
        ({ s, f }) => forward && s.key === keyOf(forward) && f.path === forward.field,
      )
      return change(
        (from || (available.length === 1 ? available[0] : null))?.source || {
          result: {
            job_id: key === 'local' ? step.node.id : '',
            connection_id: '',
            field: '',
            mode: 'each',
          },
        },
      )
    }
    change(key === 'run' ? { input: newId('v') } : key === 'constant' ? { constant: '' } : null)
  }
  const labels = [
    ['run', flexible ? '수행 시 직접 입력' : '수행 시 입력'],
    ...(flexible ? [['options', '수행 시 목록 선택']] : []),
    ...(candidate || src?.shared ? [['common', '처음 입력한 값']] : []),
    ['constant', '고정값'],
    ...(nullableBody(p) ? [['null', 'null 보내기']] : []),
    ...(options.some((x) => x.s.local) || ref?.job_id === step.node.id
      ? [['local', '앞 API 결과', !options.some((x) => x.s.local)]]
      : []),
    ['source', '이전 작업 결과', !options.some((x) => !x.s.local)],
    ...(['string', 'boolean', 'integer', 'number', 'array'].includes(p.type)
      ? [['table', '엑셀·CSV 열']]
      : []),
    ...(!p.required ? [['none', '보내지 않음']] : []),
  ]
  return (
    <div data-input110={p.name} className="lookup-param">
      <div className="horizontal param-label">
        <b>{name}</b>
        <small className={p.required ? 'must101' : ''}>{p.required ? '필수' : '선택'}</small>
        <span className="fill" />
        <Select
          label={name + ' 입력 방식'}
          className="mode-choice"
          options={labels}
          value={
            sendsNull(p, src?.constant)
              ? 'null'
              : mode === 'source' && ref?.job_id === step.node.id
                ? 'local'
                : mode === 'run' && flexible && !direct
                  ? 'options'
                  : mode
          }
          onChange={switchTo}
        />
      </div>
      {p.prior && !src && (
        <p className="input-note">
          {options.some((x) => !x.s.local)
            ? '이전에 등록한 작업에서 가져올 결과 항목을 선택하세요.'
            : '연결할 결과가 없습니다. 먼저 앞 작업에 같은 자료형의 결과를 추가하거나 입력 방식을 바꾸세요.'}
        </p>
      )}
      {onZero && <p className="input-note">앞 결과가 0건이면 이 API는 호출하지 않습니다.</p>}
      <div className="fieldKey101">
        <code>{p.wire_name || p.name}</code>
        <span>{places101[p.in] || '주소 뒤'}</span>
        {p.format === 'date' && <span>연-월-일</span>}
      </div>
      {p.hint && <p className="input-note">{p.hint}</p>}
      {mode === 'common' ? (
        <div className={'origin83 ' + (picked?.all ? '' : 'warn83')}>
          <strong>
            <Link2 size={15} />
            {picked?.all ? '모든 경로에서 사용 가능' : '입력 출처 확인 필요'}
          </strong>
          {all.length > 1 ? (
            <Select
              label={name + ' 처음 입력한 위치'}
              value={src.input}
              options={all.map((a) => [a.key, a.title + ' · ' + a.label, !a.all])}
              onChange={(v) => reuse(all.find((x) => x.key === v))}
            />
          ) : (
            <p>
              {picked?.title || '연결이 끊긴 작업'} · {src.shared.label}
            </p>
          )}
          <small>
            {picked?.all
              ? '조회가 실패해도 이 값을 다시 입력하지 않습니다.'
              : '앞 작업의 입력을 확인하거나 수행 시 입력으로 바꾸세요.'}
          </small>
        </div>
      ) : (missing || wrong || candidate) &&
        mode !== 'constant' &&
        mode !== 'table' &&
        mode !== 'none' ? (
        <div className={'origin83 ' + (missing || wrong ? 'warn83' : '')}>
          {mismatch ? (
            <>
              <strong>입력에 맞지 않는 결과예요</strong>
              <p>{mismatch}</p>
            </>
          ) : missing ? (
            <>
              <strong>이 값이 없는 경로가 있어요</strong>
              <p>조회 실패나 다른 분기를 거치면 {source?.s?.name || '앞 작업'} 결과를 쓸 수 없습니다.</p>
            </>
          ) : wrong ? (
            <>
              <strong>입력과 결과의 의미를 확인하세요</strong>
              <p>
                {name}에 ‘{source.f.label}’ 값을 보내도록 연결했습니다.
              </p>
            </>
          ) : (
            <p>
              {candidate.title}에서 받은 {name}를 그대로 쓸 수 있어요.
            </p>
          )}
          {candidate && (
            <button type="button" onClick={() => reuse(candidate)}>
              처음 입력한 {name} 사용
            </button>
          )}
          {(missing || wrong) && (
            <button type="button" onClick={() => switchTo('run')}>
              다시 입력받기
            </button>
          )}
        </div>
      ) : null}
      {mode === 'table' ? (
        <div className="sample-only">
          <span>
            {name} 열 · {p.type === 'array' ? '목록으로 한 번' : '행마다 값 하나'}
          </span>
          <small>시험·수행할 때 파일에서 시트와 열을 직접 고릅니다.</small>
        </div>
      ) : mode === 'source' ? (
        <div className="source-ref">
          <Select
            label={name + ' 가져올 항목'}
            options={[
              ['', '값을 가져올 항목 선택', true],
              ...options.flatMap(({ s, f }, i) =>
                !!s.local === (ref?.job_id === step.node.id)
                  ? [[i, (s.local ? '' : s.no + ' ') + s.name + ' · ' + f.label]]
                  : [],
              ),
            ]}
            value={chosen >= 0 ? chosen : ''}
            onChange={(i) => change(options[i].source)}
          />
          {source && (
            <div className="sample-bits">
              <div className="source-values">
                {!repeats && vals?.slice(0, 3).map((v, i) => <span key={i}>{valueText(v)}</span>)}
                {!repeats && vals?.length > 3 && <small>외 {vals.length - 3}건</small>}
                {!vals?.length && (
                  <small>{vals ? '전달할 값이 없습니다.' : '아직 조회한 값이 없습니다.'}</small>
                )}
              </div>
              {ref.mode === 'batch' ? (
                <span>목록으로 한 번에</span>
              ) : (
                <Select
                  className="count-choice"
                  label={name + ' 여러 값 처리'}
                  options={[
                    ['each', '각각 조회'],
                    ['one', '한 건만'],
                  ]}
                  value={ref.mode}
                  onChange={(value) => change({ result: { ...ref, mode: value } })}
                />
              )}
            </div>
          )}
        </div>
      ) : sendsNull(p, src?.constant) ? (
        <p className="input-note">이 항목을 본문에 포함하고 값은 항상 null로 보냅니다.</p>
      ) : mode === 'constant' ? (
        <ParamValue p={p} value={src.constant} onChange={(constant) => change({ constant })} />
      ) : mode === 'run' || mode === 'common' ? (
        <div className="sample-only">
          <TrialPrompt100
            p={p}
            direct={mode === 'run' && direct}
            value={trial[p.name]}
            write={(v) => write({ ...trial, [p.name]: v })}
            label={name + ' 호출값'}
          />
          {p.example != null && p.example !== '' && (
            <button
              type="button"
              className="trialExample101"
              onClick={() => write({ ...trial, [p.name]: p.example })}
            >
              예시 {String(p.example)} 넣기
            </button>
          )}
          {mode === 'run' && direct && local && (
            <label className="initial100">
              <input
                type="checkbox"
                checked={initialExample}
                onChange={(ev) => change({ ...src, initialExample: ev.target.checked })}
              />
              수행 시 {p.options[0]?.id}로 미리 채우기
            </label>
          )}
          <small>
            {mode === 'common'
              ? '이번 호출에만 씁니다. 수행 중에는 처음 입력한 값을 씁니다.'
              : direct && initialExample
                ? '시작할 때 입력값을 바꿀 수 있습니다.'
                : '이번 호출에만 씁니다. 수행할 때 다시 입력합니다.'}
          </small>
        </div>
      ) : null}
    </div>
  )
}

function ColumnEditor({ op, link, locked, patch }) {
  const fields = [...outputFields(link, op), ...op.fields.filter((f) => !link.outputs.includes(f.path))]
  return (
    <div className="column-editor">
      <div className="horizontal">
        <strong>사용할 항목과 순서</strong>
        <span className="fill" />
        <small>이 작업에만 적용</small>
      </div>
      {fields.map(({ path: k, label }, i) => {
        const picked = link.outputs.includes(k)
        const move = (delta) => {
          const outputs = link.outputs.slice()
          outputs.splice(i, 1)
          outputs.splice(i + delta, 0, k)
          patch({ ...link, outputs })
        }
        const fixed = locked.has(k) || link.filters?.some((f) => [f.field, f.other].includes(k))
        return (
          <div className="edit-col" key={k}>
            <input
              type="checkbox"
              aria-label={label + ' 결과에 포함'}
              checked={picked}
              disabled={fixed}
              onChange={() => {
                const output_labels = { ...link.output_labels }
                if (picked) delete output_labels[k]
                patch({
                  ...link,
                  outputs: picked ? link.outputs.filter((x) => x !== k) : [...link.outputs, k],
                  output_labels,
                })
              }}
            />
            {picked ? (
              <Editable
                value={label}
                maxLength={180}
                label={label + ' 작업 표시 이름 변경'}
                onChange={(v) =>
                  patch({ ...link, output_labels: { ...link.output_labels, [k]: v || label } })
                }
              />
            ) : (
              <span>{label}</span>
            )}
            <span className="fill" />
            {fixed && <small>사용 중</small>}
            {picked && (
              <>
                <IconBtn
                  icon={ChevronUp}
                  small
                  label={label + ' 위로'}
                  disabled={!i}
                  onClick={() => move(-1)}
                />
                <IconBtn
                  icon={ChevronDown}
                  small
                  label={label + ' 아래로'}
                  disabled={i === link.outputs.length - 1}
                  onClick={() => move(1)}
                />
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Filters({ fields, link, patch }) {
  const simple = fields.filter((f) => !['array', 'object'].includes(f.type))
  const filters = link.filters || []
  const edit = (idx, v) =>
    patch({ ...link, filters: filters.map((r, i) => (i === idx ? { ...r, ...v } : r)) })
  return (
    <div className="ex-filters">
      {filters.length > 1 && (
        <Select
          label="선별 방식"
          value={link.match || 'all'}
          options={[
            ['all', '조건을 모두 충족'],
            ['any', '한 조건 이상 충족'],
          ]}
          onChange={(match) => patch({ ...link, match })}
        />
      )}
      {filters.map((r, i) => {
        const f = simple.find((x) => x.path === r.field)
        return (
          <div className="live-filter" key={i}>
            <Select
              label={'선별 ' + (i + 1) + ' 항목'}
              options={simple.map((x) => [x.path, x.label])}
              value={r.field}
              onChange={(field) => edit(i, { field, op: 'eq', value: '', other: undefined })}
            />
            <Select
              label={'선별 ' + (i + 1) + ' 조건'}
              options={Object.entries(filterOps(f?.type))}
              value={r.op}
              onChange={(op) =>
                edit(i, {
                  op,
                  ...(!needsValue(op)
                    ? { other: undefined, value: undefined }
                    : !needsValue(r.op)
                      ? { value: '' }
                      : {}),
                })
              }
            />
            <IconBtn
              small
              icon={Trash2}
              label={'선별 ' + (i + 1) + ' 삭제'}
              onClick={() => patch({ ...link, filters: filters.filter((_, j) => j !== i) })}
            />
            {needsValue(r.op) && f && (
              <div className="filter-val">
                {r.other ? (
                  <Select
                    label={f.label + ' 비교 항목'}
                    value={r.other}
                    options={simple
                      .filter((x) => x.type === f.type && x.path !== f.path)
                      .map((x) => [x.path, x.label])}
                    onChange={(other) => edit(i, { other })}
                  />
                ) : (
                  <ParamValue
                    p={f}
                    label={f.label + ' 비교값'}
                    value={r.value}
                    onChange={(value) => edit(i, { value })}
                  />
                )}
                {simple.some((x) => x.type === f.type && x.path !== f.path) && (
                  <Btn
                    small
                    className="flat"
                    onClick={() =>
                      edit(
                        i,
                        r.other
                          ? { value: '', other: undefined }
                          : {
                              other: simple.find((x) => x.type === f.type && x.path !== f.path).path,
                              value: undefined,
                            },
                      )
                    }
                  >
                    {r.other ? '직접 입력' : '열과 비교'}
                  </Btn>
                )}
              </div>
            )}
          </div>
        )
      })}
      <Btn
        small
        icon={Plus}
        className="flat tinted"
        disabled={!simple.length || filters.length >= 12}
        onClick={() =>
          patch({ ...link, filters: [...filters, { field: simple[0].path, op: 'eq', value: '' }] })
        }
      >
        조건 추가
      </Btn>
    </div>
  )
}

const shortLabel = (s) => s.replace(/\s*(ID|번호|코드)$/i, '').trim() || s
const counter = (s) => (/설비|지그|계측기/.test(s) ? '대' : '개')
function RepeatChoice({ plan, cfg, patch, model, prior }) {
  const { refs, groups, unique, total } = plan
  const from = model.calls.get(keyOf(refs[0]))?.op
  const unit = from?.unit || '결과'
  const fields = sourceFor(prior, refs[0])?.fields || []
  const labels = refs.map((r) => fields.find((f) => f.path === r.field)?.label || '값')
  const key = labels.length === 1 ? shortLabel(labels[0]) : '입력 조합'
  const noun = key || '값'
  const desc =
    groups
      .slice(0, 3)
      .map((g) => g.tuple.map(valueText).join(' / ') + ' ' + g.indexes.length + '건')
      .join(' · ') + (groups.length > 3 ? ' 외 ' + (groups.length - 3) + '건' : '')
  return (
    <fieldset className="repeat-choice">
      <legend>
        {unit} {total}건 · {noun} {unique}
        {labels.length === 1 ? counter(labels[0]) : '개'}
      </legend>
      <p>{desc}</p>
      <div>
        {[
          ['unique', noun + '별로 한 번', unique],
          ['row', (unit === '결과' ? '결과 한 건' : unit) + '마다', total],
        ].map(([id, label, num]) => (
          <label key={id} className={cls(cfg.l.per === id && 'chosen-repeat')}>
            <input
              type="radio"
              name={'per-' + cfg.l.id}
              checked={cfg.l.per === id}
              onChange={() => patch({ l: { ...cfg.l, per: id } })}
            />
            <span>{label}</span>
            <b>{num}회</b>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Forward({
  picked,
  newHuman,
  fields,
  node,
  link,
  step,
  model,
  result,
  navigate,
  deliver,
  procedure,
}) {
  const [key, choose] = useState(picked?.field.path || fields[0]?.path)
  const choices = model.steps
    .slice(model.steps.indexOf(step) + 1)
    .filter((x) => !x.node.api_binding && ['human', 'tool'].includes(x.node.mode || 'human'))
  const eligible = choices.filter((c) => picked?.kind !== 'human' || c.node.human_confirmation !== false)
  const [target, pick] = useState(eligible[0]?.node.id || 'new')
  const recipient = procedure.byId.get(target)
  const [kind, setKind] = useState(picked?.kind || '')
  const person = (recipient || (target === 'new' && picked?.kind === 'human')) && target !== node.id
  const showPerson =
    person &&
    (kind ? kind === 'human' : !recipient?.calls.length || recipient.node.human_confirmation !== false)
  const forwardRef = useRef()
  useEffect(() => {
    const element = forwardRef.current
    const t = requestAnimationFrame(() => element?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(t)
  }, [target, kind, key])
  const field = fields.find((f) => f.path === key) || fields[0]
  const values = result?.items.map((i) => i.row[field.path]) || []
  const missing = values.some((v) => v == null || v === '')
  return (
    <div className="forward send86" ref={forwardRef}>
      {picked ? (
        <div className="intent110">
          <strong>{picked.kind === 'human' ? '담당자에게 표시' : '다음 API에 입력'}</strong>
          <span>{field.label}</span>
        </div>
      ) : (
        <label>
          보낼 결과
          <Select
            label="보낼 결과"
            options={fields.map((f) => [f.path, f.label])}
            value={field.path}
            onChange={choose}
          />
        </label>
      )}
      {values.length > 0 && (
        <p className="forward-values">
          {values.length}건 · {[...new Set(values.map(valueText))].slice(0, 4).join(' · ')}
        </p>
      )}
      {missing && (
        <p className="lookup-warn">값이 비어 있는 행이 있습니다. 값이 있는 결과만 선별하세요.</p>
      )}
      <label>
        받을 작업
        <Select
          label="받을 작업"
          options={[
            ...eligible.map((s) => [s.node.id, s.no + ' ' + s.node.name]),
            ...(picked?.kind === 'human' ? [] : [[node.id, '현재 작업에 API 추가']]),
            ['new', '다음 작업 만들기'],
          ]}
          value={target}
          onChange={(v) => {
            pick(v)
            setKind(picked?.kind || '')
          }}
        />
      </label>
      {person && !picked && (
        <label>
          사용 방법
          <Select
            label="전달 방법"
            options={[
              ['human', '담당자에게 표시'],
              ['api', 'API에 입력'],
            ]}
            value={showPerson ? 'human' : 'api'}
            onChange={setKind}
          />
        </label>
      )}
      {showPerson && target === 'new' ? (
        <Btn primary onClick={() => newHuman(field)}>
          확인 작업 만들기
        </Btn>
      ) : showPerson ? (
        <ManualDelivery
          key={target + ':' + field.path}
          p={procedure}
          to={target}
          field={field}
          from={step}
          link={link}
          deliver={deliver}
        />
      ) : (
        <Btn
          icon={Link2}
          primary
          disabled={missing}
          onClick={() =>
            navigate(target, {
              job_id: node.id,
              connection_id: link.id,
              field: field.path,
              label: field.label,
              from: step.no + ' ' + node.name,
            })
          }
        >
          API 찾기
        </Btn>
      )}
    </div>
  )
}

export function Lookup({
  createBranch,
  newHuman,
  changeApi,
  procedure,
  model: rawModel,
  link,
  op,
  prior,
  step,
  forward,
  patch,
  apply,
  cancel,
  draft,
  locked,
  apiTest,
  rehearse,
  trialSeed,
  request,
  bridge,
  record,
  choose,
  openPicker,
  remove,
  navigate,
  deliver,
}) {
  const { node } = step
  const facts = pathIssues(procedure, true)
  const model = { ...rawModel, lookup: (ref) => rawModel.lookup(ref, node.id) }
  const key = makeKey(node.id, link.id)
  const base = linksOf(node).find((l) => l.id === link.id)
  const old = model.results.get(key)
  // This decision belongs to a job, never to the reusable HTTP tool.
  const canChoose104 =
    !!draft &&
    !linksOf(node).length &&
    readMethod(op) &&
    !node.route?.judge &&
    !node.confirmation_items?.length &&
    !node.confirmation_note_required &&
    !node.confirmation_notes &&
    !node.review_source &&
    !node.manual_outputs?.length
  const [confirm104, setConfirm104] = useState(() => node.human_confirmation !== false)

  const [trial, setTrial] = useState(() => {
    if (old?.trial) return old.trial
    const seed = trialSeed?.current
    const recent = seed && seed.id === op?.id && seed.version === op?.version ? seed.args : null
    if (!recent) return {}
    return Object.fromEntries(Object.entries(recent).filter(([name]) => link.inputs[name]?.input))
  })
  const [section, set] = useState('')
  const [picked, pickField] = useState(null)
  const [cursor, move] = useState(0)
  const [wide, setWide] = useState(false)
  const [failure, failed] = useState(null)
  const [outdated, markOutdated] = useState(false)

  const [local, update] = useState(() =>
    !old && apiTest
      ? registrationTrial({ seed: trialSeed?.current, op, link, trial, lookup: model.lookup })
      : null,
  )
  const [progress, count] = useState('')
  const mounted = useRef(false)
  const anchor = useRef()
  useEffect(() => {
    if (trialSeed?.current?.id === op?.id && trialSeed?.current?.version === op?.version)
      trialSeed.current = null
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  function write(values) {
    if (result || errors) markOutdated(true)
    failed(null)
    setConfirmation(null)
    move(0)
    pickField(null)
    set('')
    setTrial(values)
    update(null)
    // Other panels share these rows through plan(). A trial edit is not a workflow edit.
    if (old) record(key, null)
  }
  const fields = outputFields(link, op)
  const stamp = signature(link, model.lookup, trial)
  const matchingPreview = [local, old].find((r) => r?.signature === stamp)
  const plan = repeatPlan(link, model.lookup)
  const repeats = plan && plan.unique < plan.total
  const existing = !!base && !draft
  // Direct probes have a private link and result. They never overwrite the procedure or
  // seed a subsequent API with values that were not produced by the configured route.
  const [direct, setDirect] = useState(false)
  const [example, exampleChange] = useState({})
  const [probe, probeSet] = useState(null)
  const canProbe =
    (existing || op.fileMode99) &&
    apiTest &&
    op.inputs.some((f) => link.inputs[f.name]?.result || link.inputs[f.name]?.constant !== undefined) &&
    !op.inputs.some((f) => (f.in === 'file' && !op.fileMode99) || link.inputs[f.name]?.table)
  const isolated = canProbe && direct
  const probeLink = isolated
    ? {
        ...link,
        per: undefined,
        inputs: Object.fromEntries(
          Object.keys(link.inputs).map((name) => [name, { input: 'probe-' + name }]),
        ),
      }
    : link
  const testValues = isolated ? example : trial
  const rescreen = useMemo(() => {
    if (isolated || matchingPreview || validateLink(link, op, prior)) return null
    return (
      filterSample100(local, link, model.lookup, trial) || filterSample100(old, link, model.lookup, trial)
    )
  }, [stamp, local, old, matchingPreview, isolated])
  const result = isolated ? probe : matchingPreview || rescreen
  // A frame can arrive before React replaces the shorter pending row.
  // Reveal only the response requested here, never a cached result on revisit.
  const reveal = useRef(null)
  useLayoutEffect(() => {
    if (request.pending || !result?.stamp || result.stamp !== reveal.current) return
    reveal.current = null
    // Keep the first linked receiver in sight when both fit. If the answer
    // is taller than the panel, leave its status and first rows in view.
    const reply = anchor.current
    if (!reply) return
    const next = reply.parentElement?.querySelector('.nextQuery85')
    if (next && window.matchMedia('(max-width: 760px)').matches) {
      reply.scrollIntoView({ block: 'start' })
    } else {
      next?.scrollIntoView({ block: 'nearest' })
      reply.scrollIntoView({ block: 'nearest' })
    }
  }, [result?.stamp, request.pending])
  const resetMode = (v) => {
    failed(null)
    setConfirmation(null)
    move(0)
    setDirect(v === 'manual')
    markOutdated(false)
    pickField(null)
    set('')
    request.setError('')
    probeSet(null)
    if (v === 'manual')
      exampleChange(
        Object.fromEntries(
          op.inputs.map((f) => {
            const a = link.inputs[f.name]
            const rows = a?.result && model.lookup(a.result)?.items
            if (sendsNull(f, a?.constant) || (a?.input && sendsNull(f, trial[f.name])))
              return [f.name, null]
            const val =
              a?.result && rows?.length === 1
                ? rows[0].row[a.result.field]
                : (a?.constant ?? trial[f.name])
            return [f.name, val ?? '']
          }),
        ),
      )
  }

  const missing =
    !!forward &&
    !Object.values(link.inputs).some(
      (v) => v.result && keyOf(v.result) === keyOf(forward) && v.result.field === forward.field,
    )
  const conflict = op.inputs.find((f) => {
    const src = link.inputs[f.name],
      ref = src?.result
    if (src?.shared)
      return !sharedCandidates(procedure, node.id, link, f, facts).some(
        (a) => a.key === src.input && a.all,
      )
    return (
      ref &&
      ref.job_id !== node.id &&
      facts.get(node.id) &&
      !receivesResult100(procedure, facts.get(node.id), ref)
    )
  })
  const problem =
    validateLink(link, op, prior) ||
    (conflict &&
      '모든 경로에서 사용할 수 있는 ' + (conflict.label || conflict.name) + ' 값을 선택하세요.') ||
    op.inputs
      .flatMap((p) => {
        const x = link.inputs[p.name]
        return x && 'constant' in x ? [validateValue(p, x.constant)] : []
      })
      .find(Boolean) ||
    (!fields.length && op.fields.length ? '한 개 이상의 결과를 선택하세요.' : '') ||
    (missing ? '보낼 값에서 연결할 결과를 선택하세요.' : '') ||
    (repeats && !link.per && !existing ? '조회 단위를 선택하세요.' : '')
  let prerequisite = null
  let preview = null,
    details = isolated ? '' : problem
  const used = [...model.calls.values()]
    .filter((c) => c.step.node.id === node.id && c.l.id !== link.id)
    .reduce((n, c) => n + (c.result?.requests.length || 0), 0)
  if (!details) {
    try {
      preview = trialPlan(op, probeLink, testValues, model.lookup, isolated ? 100 : 100 - used, existing)
    } catch (error) {
      details =
        error.message?.replace('시험값을', '값을').replace('시험 조회', '조회') ||
        '조회에 사용할 입력값을 확인하세요.'
      if (error.waitingFor && existing) {
        const before = model.calls.get(keyOf(error.waitingFor))
        if (before?.op && before.l?.id && before.step?.node?.id) prerequisite = before
      }
    }
  }
  const [confirmation, setConfirmation] = useState(null)
  const file = op.inputs.some((f) => f.in === 'file')
  const inspectable = readMethod(op)
  const multiple = !!preview?.length && (preview.length > 1 || file)
  const observation = exchangeFor(result)
  const errors =
    failure?.signature === (isolated ? JSON.stringify([stamp, example]) : stamp) ? failure.data : null
  const exchanges = observation || errors
  const total = exchanges?.length || preview?.length || 0
  const index = Math.min(cursor, Math.max(total - 1, 0))
  const pending = requestView(op, preview?.[index]?.values || {})
  const exchange = exchanges?.[index]

  const previewKey = multiple ? JSON.stringify([op.id, op.version, preview, isolated]) : null
  const reviewing = multiple && confirmation === previewKey
  async function test() {
    if (details) throw Error(details)
    if (multiple && !reviewing) {
      setConfirmation(previewKey)
      return
    }
    setConfirmation(null)
    set('')
    pickField(null)
    move(0)
    failed(null)
    if (!mounted.current || !apiTest || !inspectable || !preview?.length) return
    markOutdated(false)
    if (isolated) probeSet(null)
    else {
      update(null)
      record(key, null)
    }
    try {
      const answer = await testRead({
        bridge,
        op,
        link: probeLink,
        trial: testValues,
        lookup: model.lookup,
        existing,
        remaining: isolated ? 100 : 100 - used,
        notify: (i, total) => count(i + ' / ' + total + '회 조회 중'),
        alive: () => mounted.current,
      })
      if (!mounted.current) return
      reveal.current = answer.stamp
      if (isolated) probeSet(answer)
      else {
        update(answer)
        if (existing) record(key, answer)
      }
    } catch (error) {
      if (!mounted.current) return
      if (!error.data110) throw error
      failed({ signature: isolated ? JSON.stringify([stamp, example]) : stamp, data: error.data110 })
      requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'nearest' }))
    } finally {
      if (mounted.current) count('')
    }
  }
  const toggle = (part) => set((prev) => (prev === part ? '' : part))
  const inputs = Object.values(link.inputs)
  const choices = linksOf(node)
  const nextCall =
    existing && !isolated && result?.count
      ? [...model.calls.values()].find(
          (c) => c.op && Object.values(c.l.inputs || {}).some((v) => v.result && keyOf(v.result) === key),
        )
      : null
  const recipient = nextCall?.l
  const usedFields =
    recipient &&
    fields.filter((f) =>
      Object.values(recipient.inputs || {}).some(
        (v) => v.result && keyOf(v.result) === key && v.result.field === f.path,
      ),
    )
  const responseGap = result?.items
    ?.map((item, i) => ({ i, field: fields.find((f) => !String(item.row[f.path] ?? '').trim()) }))
    .find((g) => g.field)
  return (
    <div
      data-expanded110={wide || undefined}
      className={'lookup lookup85 lookup87 lookup110' + (result?.fromRegistration ? ' received106' : '')}
    >
      <div className={'operation-bar' + (choices.length <= 1 && base && !draft ? ' single87' : '')}>
        <Braces size={18} className="blue" />
        {choices.length > 1 && base ? (
          <Select
            className="operation-choice"
            label="연결된 API"
            options={choices.map((l, i) => [
              l.id,
              i +
                1 +
                '. ' +
                (l.label || model.calls.get(makeKey(node.id, l.id))?.op?.name || '연결 확인'),
            ])}
            value={link.id}
            onChange={(id) => choose(node.id, id)}
          />
        ) : (
          <strong>
            {choices.length <= 1 && base && !draft ? step.no + ' ' + node.name : link.label || op.name}
          </strong>
        )}
        <span className="fill" />
        {changeApi ? (
          <button className="blue change87" disabled={request.pending} onClick={changeApi}>
            API 변경
          </button>
        ) : (
          <small title={op.service}>{op.service}</small>
        )}
        {existing && (
          <IconBtn
            small
            icon={Trash2}
            label="작업에서 API 분리"
            disabled={locked.size > 0}
            onClick={remove}
          />
        )}
      </div>
      <div className="lookup-inputs" inert={!!request.pending}>
        <ExchangeHeader
          {...{ op, exchange, pending, total, index, move, wide }}
          sent={!!exchange}
          expand={() => setWide(!wide)}
        />
        <div className="testBar86">
          <h3 className="lookupTitle85">
            <small className="tag110">INPUT</small>
            {exchange?.http_status ? '보낸 값' : '보낼 값'}
          </h3>
          {canProbe && (
            <Select
              label="시험값 출처"
              value={isolated ? 'manual' : 'linked'}
              options={[
                ['linked', '연결값 사용'],
                ['manual', '이번만 직접 입력'],
              ]}
              onChange={resetMode}
            />
          )}
        </div>
        {isolated ? (
          <div className="manualTest86">
            <p>여기서 넣은 값은 이번 조회에만 씁니다. 앞 API는 실행하지 않습니다.</p>
            {op.inputs
              .filter((f) => link.inputs[f.name])
              .map((f) => (
                <div key={f.name} data-input110={f.name} className="probeField86">
                  <b>{f.label || f.name}</b>
                  {f.in === 'file' ? (
                    <Field99
                      field={f}
                      compact
                      withTitle={false}
                      value={example[f.name]}
                      onChange={(v) => {
                        exampleChange((prev) => ({ ...prev, [f.name]: v }))
                        probeSet(null)
                        request.setError('')
                      }}
                    />
                  ) : (
                    <TrialPrompt100
                      p={f}
                      label={(f.label || f.name) + ' 단독 시험값'}
                      value={example[f.name]}
                      write={(v) => {
                        failed(null)
                        if (probe || errors) markOutdated(true)
                        exampleChange((a) => ({ ...a, [f.name]: v }))
                        probeSet(null)
                        request.setError('')
                      }}
                    />
                  )}
                </div>
              ))}
          </div>
        ) : (
          <>
            {forward && (
              <p className="forward-from">
                <Link2 size={14} />
                {forward.from} · {forward.label}
              </p>
            )}
            {op.inputs.map((p) => (
              <LookupInput
                workbook={!!op.fileMode99}
                fileParts={op.request_settings?.file_parts}
                local={op.local}
                procedure={procedure}
                step={step}
                facts={facts}
                key={p.name}
                {...{ p, link, prior, patch, model, trial, write, repeats, forward }}
              />
            ))}

            {repeats ? (
              <RepeatChoice
                plan={plan}
                cfg={{ l: !link.per && existing ? { ...link, per: 'row' } : link }}
                patch={(v) => patch(v.l)}
                model={model}
                prior={prior}
              />
            ) : (!plan || link.per === 'unique') &&
              inputs.some((x) => (x.result || x.table)?.mode === 'each') ? (
              <div className="horizontal live-per">
                <small>같은 입력이 반복되면</small>
                <span className="fill" />
                <Select
                  label="조회 단위"
                  value={link.per || 'row'}
                  onChange={(per) => patch({ ...link, per })}
                  options={[
                    ['row', '행마다 조회'],
                    ['unique', '같은 입력은 한 번'],
                  ]}
                />
              </div>
            ) : null}
          </>
        )}
        <RequestJson {...{ op, pending, exchange, index }} ready={!!preview?.length} />
        {!inspectable ? (
          <p className="unavailable110">
            데이터를 변경할 수 있어 편집 중에는 전송하지 않습니다. 게시한 절차에서 수행하세요.
          </p>
        ) : !apiTest ? (
          <p className="unavailable110" role="status">
            관리자 권한이 있어야 편집 중에 API를 호출할 수 있습니다. 설정은 확인할 수 있습니다.
          </p>
        ) : prerequisite ? (
          <div className="sourceHelp85">
            <p>연결된 값을 쓰려면 아래 API부터 조회하세요.</p>
            <button
              type="button"
              disabled={request.pending}
              className="prior85"
              onClick={() => choose(prerequisite.step.node.id, prerequisite.l.id)}
            >
              <Link2 size={15} aria-hidden="true" />
              <span>{prerequisite.l.label || prerequisite.op.name}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            <small>값을 알고 있다면 위에서 ‘이번만 직접 입력’을 고르세요.</small>
          </div>
        ) : (
          <div className={'run-line' + (reviewing ? ' confirmLookup86' : '')}>
            {reviewing ? (
              <>
                <span role="status">
                  {file
                    ? op.fileMode99
                      ? '내장 도구에서 선택한 파일을 확인합니다.'
                      : op.name + '에 선택한 원본 파일을 ' + preview.length + '회 전송합니다.'
                    : op.name +
                      ' · ' +
                      preview.length +
                      (op.local ? '회 내장 조회합니다.' : '회 실제 호출합니다.')}
                </span>
                <Btn onClick={() => setConfirmation(null)}>취소</Btn>
              </>
            ) : (
              <span>
                {progress ||
                  details ||
                  (preview?.length === 0
                    ? '전달할 결과가 없어 조회를 건너뜁니다.'
                    : preview?.length > 1
                      ? '요청 ' + preview.length + '건 · 결과 취합'
                      : op.local || op.fileMode99
                        ? '내장 조회 · 외부 전송 없음'
                        : file
                          ? '원본 파일 전송 전 확인'
                          : '등록된 주소로 실제 전송')}
              </span>
            )}
            {apiTest && (
              <Btn
                primary={!result || !draft}
                icon={Play}
                disabled={!!details || !preview?.length || request.pending}
                onClick={() => request.run(test)}
              >
                {request.pending
                  ? '조회 중…'
                  : reviewing
                    ? 'API 호출 ' + preview.length + '회'
                    : multiple
                      ? '요청 확인'
                      : 'API 호출'}
              </Btn>
            )}
          </div>
        )}
      </div>
      <div className="lookup-output">
        <div className="horizontal return-head">
          <h3>
            <small className="tag110">OUTPUT</small>
            {errors
              ? '호출 결과'
              : result
                ? isolated
                  ? '단독 조회 결과'
                  : result.fromRegistration
                    ? '등록 시 받은 값'
                    : '받은 값'
                : '받을 값'}
          </h3>
          {result && !rescreen && result.requests?.length <= 1 && (
            <span className="return-num">
              {result.received !== result.count ? result.received + '건 중 ' : ''}
              {result.count}건
            </span>
          )}
          <span className="fill" />
          {!isolated && (
            <>
              <button
                className={cls('lookup-tool', section === 'columns' && 'active')}
                aria-pressed={section === 'columns'}
                onClick={() => toggle('columns')}
              >
                <Columns3 size={14} />열 선택
              </button>
              <button
                className={cls('lookup-tool', section === 'filters' && 'active')}
                aria-pressed={section === 'filters'}
                onClick={() => toggle('filters')}
              >
                <Filter size={14} />
                선별
              </button>
            </>
          )}
        </div>
        {section === 'columns' && <ColumnEditor {...{ op, link, locked, patch }} />}
        {section === 'filters' ? (
          <Filters {...{ fields, link, patch }} />
        ) : (
          !isolated &&
          !!link.filters?.length && (
            <button className="filter-summary" onClick={() => toggle('filters')}>
              {link.filters
                .map((r) =>
                  [
                    fields.find((f) => f.path === r.field)?.label,
                    filterOps(fields.find((f) => f.path === r.field)?.type)[r.op],
                    r.other
                      ? fields.find((f) => f.path === r.other)?.label || '비교 항목 확인'
                      : needsValue(r.op)
                        ? valueText(r.value)
                        : '',
                  ]
                    .filter(Boolean)
                    .join(' '),
                )
                .join(link.match === 'any' ? ' 또는 ' : ' · ')}
            </button>
          )
        )}
        {rescreen && (
          <div className="rescreen100" role="status">
            <Filter size={14} />
            <span>
              시험 결과 {result.received}건 중 <b>{result.count}건 선택</b>
            </span>
            <small>재호출 없이 반영</small>
          </div>
        )}
        <div className="live-result" ref={anchor}>
          <ExchangeReply
            key={(result?.stamp || 'no-result') + ':' + index}
            {...{ op, result, exchanges, index, move, fields, procedure, node, link, wide }}
            expand={() => setWide(!wide)}
            disabledReason={
              isolated
                ? '직접 입력한 단독 조회입니다. 연결값으로 조회해 주세요.'
                : !existing
                  ? '작업에 연결한 뒤 사용할 수 있습니다.'
                  : node.local_result
                    ? '이 작업에서만 확인하도록 설정했습니다.'
                    : !result?.count
                      ? '선별된 결과가 없습니다.'
                      : ''
            }
            forward={(field, kind) => {
              pickField({ field, kind })
              set('forward')
            }}
            create={createBranch}
          >
            {result?.requests?.some((r) => r.transfer99) ? (
              <Transfer99 calls={[result]} />
            ) : result?.requests?.length > 1 ? (
              <RequestRows call={result} />
            ) : result?.status === 'skipped' ? (
              <p className="skip87">앞 결과가 0건이라 이 API는 호출하지 않았습니다.</p>
            ) : result ? (
              <>
                {!exchange && (
                  <div className="sentHint87">
                    보낸 값 · {describeInputs(op.inputs, result.requests[0]?.values)}
                  </div>
                )}
                <Results
                  key={result.stamp}
                  {...{ op, result, fields }}
                  empty="조회 결과가 없습니다. 조건을 확인하세요."
                />
              </>
            ) : (
              <div className="pending-fields">
                <div>
                  {fields.length ? fields.map((f) => <span key={f.path}>{f.label}</span>) : '항목 선택'}
                </div>
                <p>
                  {outdated
                    ? '입력이 바뀌었습니다. 다시 호출해 새 결과를 확인하세요.'
                    : '호출하면 여기에 응답이 표시됩니다.'}
                </p>
              </div>
            )}
          </ExchangeReply>
        </div>
        {responseGap && !isolated && section !== 'filters' && (
          <p className="emptyWarn87">
            {responseGap.i + 1}행의 {responseGap.field.label} 값이 비어 있습니다. 선별에서 ‘값 있음’을
            선택하면 제외할 수 있습니다.
          </p>
        )}
        {nextCall?.op && usedFields?.length > 0 && (
          <button
            type="button"
            className="nextQuery85"
            onClick={() => choose(nextCall.step.node.id, recipient.id)}
            disabled={request.pending}
          >
            <Link2 size={16} aria-hidden="true" />
            <span>
              <small>
                {nextCall.step.node.id !== node.id
                  ? nextCall.step.no + ' ' + nextCall.step.node.name + ' · '
                  : ''}
                {usedFields.map((f) => f.label).join(' · ')} 사용
              </small>
              <b>{recipient.label || nextCall.op.name} 설정</b>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
        <div className="output-links">
          <span className="fill" />
          {!errors && existing && !isolated && !node.local_result && fields.length > 0 && (
            <button
              className="blue"
              aria-expanded={section === 'forward'}
              onClick={() => {
                pickField(null)
                toggle('forward')
              }}
            >
              {section === 'forward' ? '전달 설정 닫기' : '다음 작업에 전달'} <Link2 size={14} />
            </button>
          )}
        </div>
        {!isolated && existing && node.local_result && (
          <small className="hint85">‘이 작업에서만 확인’이 켜져 있어 결과를 전달하지 않습니다.</small>
        )}
        {section !== 'forward' &&
          !isolated &&
          existing &&
          procedure.steps
            .filter((s) => fromCall(s.node, node.id, link.id))
            .map((s) => (
              <button type="button" key={s.key} className="nextQuery85" onClick={() => choose(s.key)}>
                <Link2 size={15} />
                <span>
                  <small>
                    {fromCall(s.node, node.id, link.id).label || '조회 결과'} · 담당자에게 표시
                  </small>
                  <b>
                    {s.no} {s.title}
                  </b>
                </span>
                <ChevronRight size={14} />
              </button>
            ))}
        {!errors &&
          section === 'forward' &&
          existing &&
          !isolated &&
          !node.local_result &&
          fields.length > 0 && (
            <Forward
              key={picked?.kind + ':' + picked?.field.path}
              {...{
                picked,
                newHuman,
                fields,
                node,
                link,
                step,
                model,
                result,
                navigate,
                deliver,
                procedure,
              }}
            />
          )}
      </div>
      {draft ? (
        <div className={'commit-bar' + (canChoose104 ? ' commit105' : '')}>
          {canChoose104 && <AfterLookup104 {...{ confirm104, setConfirm104 }} compact />}
          <Btn small className="flat" onClick={cancel}>
            {base ? '변경 취소' : '취소'}
          </Btn>
          <span className="fill" />
          <Btn
            icon={Check}
            primary={!!result || !!details || !apiTest}
            disabled={!!problem || request.pending}
            onClick={() => apply(result, canChoose104 ? confirm104 : undefined, trial)}
          >
            {base ? '변경 적용' : '작업에 연결'}
          </Btn>
        </div>
      ) : (
        !isolated && (
          <div className="horizontal">
            {rehearse && (
              <Btn
                className="flat"
                onClick={rehearse}
                disabled={request.pending}
                title="외부 호출 없이 이 API의 결과를 가정합니다."
              >
                이 API만 연습
              </Btn>
            )}
            <span className="fill" />
            <Btn
              className="flat tinted"
              icon={Plus}
              disabled={choices.length >= 16}
              onClick={() => openPicker(node.id)}
            >
              API 추가
            </Btn>
          </div>
        )
      )}
    </div>
  )
}
