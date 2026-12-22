import { useState, useRef, useEffect } from 'react'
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
import { newId } from '../actions.js'
import { useConfirmation } from '../Confirmation'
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
  makeKey,
} from '../connections/plan.js'
import { repeatPlan } from '../connections/preview.js'
import { cls, Btn, Select, IconBtn, Editable, SearchBox } from './Controls.jsx'
import { Results } from './Results.jsx'
import { ParamValue } from './Input.jsx'
import { keyOf, signature, testRead, trialPlan } from './live.js'
import { same, clean, validateValue } from './contract.js'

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
        <h3>{node.name}</h3>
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
        <SearchBox label="API 또는 항목 검색" value={text} onChange={search} />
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
                <span>{op.service}</span>
                {score(op) > 0 && <Check className="good" size={15} />}
              </div>
              <div className="io-mini">
                <span>입력</span>
                <span>{op.inputs.map((f) => f.label).join(' · ') || '없음'}</span>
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
        {register && (
          <Btn icon={Plus} onClick={register}>
            새 API 등록
          </Btn>
        )}
        {advanced && (
          <Btn className="flat" onClick={advanced}>
            변경 요청 설정
          </Btn>
        )}
      </div>
    </div>
  )
}

function LookupInput({ p, link, prior, patch, model, trial, write, repeats, forward }) {
  const name = p.label || p.name
  const src = link.inputs[p.name],
    ref = src?.result
  const options = prior.flatMap((s) =>
    compatibleFields(s, p).map((f) => ({ s, f, source: join(s, f, p) })),
  )
  const chosen = options.findIndex(({ s, f }) => ref && s.key === keyOf(ref) && ref.field === f.path)
  const source = options[chosen]
  if (p.in === 'file')
    return (
      <div className="lookup-param">
        <b>{name} · 원본 파일</b>
        <p className="input-note">수행할 때 파일을 선택하고 분석 API로 전송하기 전에 직접 확인합니다.</p>
      </div>
    )
  const mode = src?.table ? 'table' : ref ? 'source' : src?.input ? 'run' : src ? 'constant' : 'none'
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
    if (key === 'source') {
      const from = options.find(
        ({ s, f }) => forward && s.key === keyOf(forward) && f.path === forward.field,
      )
      return change(
        (from || (options.length === 1 ? options[0] : null))?.source || {
          result: { job_id: '', connection_id: '', field: '', mode: 'each' },
        },
      )
    }
    change(key === 'run' ? { input: newId('v') } : key === 'constant' ? { constant: '' } : null)
  }
  const labels = [
    ['run', '수행 시 입력'],
    ['constant', '고정값'],
    ['source', '앞 작업 결과', !options.length],
    ...(['string', 'boolean', 'integer', 'number', 'array'].includes(p.type)
      ? [['table', '엑셀·CSV 열']]
      : []),
    ...(!p.required ? [['none', '보내지 않음']] : []),
  ]
  return (
    <div className="lookup-param">
      <div className="horizontal param-label">
        <b>{name}</b>
        {!p.required && <small>선택</small>}
        <span className="fill" />
        <Select
          label={name + ' 입력 방식'}
          className="mode-choice"
          options={labels}
          value={mode}
          onChange={switchTo}
        />
      </div>
      {p.hint && <p className="input-note">{p.hint}</p>}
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
              ...options.map(({ s, f }, i) => [
                i,
                (s.local ? '현재 작업' : s.no) + ' ' + s.name + ' › ' + f.label,
              ]),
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
                  <small>{vals ? '전달할 값이 없습니다.' : '앞 작업의 시험 조회가 필요합니다.'}</small>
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
      ) : mode === 'constant' ? (
        <ParamValue p={p} value={src.constant} onChange={(constant) => change({ constant })} />
      ) : mode === 'run' ? (
        <div className="sample-only">
          <ParamValue
            p={p}
            value={trial[p.name]}
            onChange={(v) => write({ ...trial, [p.name]: v })}
            label={name + ' 시험값'}
          />
          <small>시험에만 사용합니다. 수행할 때 다시 입력합니다.</small>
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
                    options={simple.filter((x) => x.type === f.type).map((x) => [x.path, x.label])}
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

function Forward({ fields, node, link, step, model, result, navigate }) {
  const [key, choose] = useState(fields[0]?.path)
  const choices = model.steps
    .slice(model.steps.indexOf(step) + 1)
    .filter((x) => !x.node.api_binding && ['human', 'tool'].includes(x.node.mode || 'human'))
  const [target, pick] = useState(choices[0]?.node.id || 'new')
  const field = fields.find((f) => f.path === key) || fields[0]
  const values = result?.items.map((i) => i.row[field.path]) || []
  const missing = values.some((v) => v == null || v === '')
  return (
    <div className="forward">
      <label>
        보낼 결과
        <Select
          label="보낼 결과"
          options={fields.map((f) => [f.path, f.label])}
          value={field.path}
          onChange={choose}
        />
      </label>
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
            ...choices.map((s) => [s.node.id, s.no + ' ' + s.node.name]),
            [node.id, '현재 작업에 API 추가'],
            ['new', '다음 작업 만들기'],
          ]}
          value={target}
          onChange={pick}
        />
      </label>
      <Btn
        icon={ArrowRight}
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
    </div>
  )
}

export function Lookup({
  model,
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
  request,
  bridge,
  record,
  choose,
  openPicker,
  remove,
  navigate,
}) {
  const { node } = step
  const key = makeKey(node.id, link.id)
  const base = linksOf(node).find((l) => l.id === link.id)
  const old = model.results.get(key)
  const [trial, setTrial] = useState(old?.trial || {})
  const [section, set] = useState('')
  const [local, update] = useState(null)
  const [progress, count] = useState('')
  const mounted = useRef(false)
  const anchor = useRef()
  const confirm = useConfirmation()
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  function write(values) {
    setTrial(values)
    update(null)
    // Other panels share these rows through plan(). A trial edit is not a workflow edit.
    if (old) record(key, null)
  }
  const fields = outputFields(link, op)
  const stamp = signature(link, model.lookup, trial)
  const result = [local, old].find((r) => r?.signature === stamp)
  const plan = repeatPlan(link, model.lookup)
  const repeats = plan && plan.unique < plan.total
  const existing = !!base && !draft
  const missing =
    !!forward &&
    !Object.values(link.inputs).some(
      (v) => v.result && keyOf(v.result) === keyOf(forward) && v.result.field === forward.field,
    )
  const problem =
    validateLink(link, op, prior) ||
    op.inputs
      .flatMap((p) => {
        const x = link.inputs[p.name]
        return x && 'constant' in x ? [validateValue(p, x.constant)] : []
      })
      .find(Boolean) ||
    (!fields.length && op.fields.length ? '한 개 이상의 결과를 선택하세요.' : '') ||
    (missing ? '전달할 결과를 사용할 입력에서 ‘앞 작업 결과’를 선택하세요.' : '') ||
    (repeats && !link.per && !existing ? '조회 단위를 선택하세요.' : '')
  let preview = null,
    details = problem
  const used = [...model.calls.values()]
    .filter((c) => c.step.node.id === node.id && c.l.id !== link.id)
    .reduce((n, c) => n + (c.result?.requests.length || 0), 0)
  if (!details) {
    try {
      preview = trialPlan(op, link, trial, model.lookup, 100 - used, existing)
    } catch (error) {
      details = error.message || '조회에 사용할 입력값을 확인하세요.'
    }
  }
  async function test() {
    if (details) throw Error(details)
    if (
      !op.local &&
      preview.length > 1 &&
      !(await confirm(
        '시험 조회를 시작할까요?',
        op.name +
          '에 실제 요청을 ' +
          preview.length +
          '회 보냅니다. 조회 결과는 이 작업의 시험에만 사용합니다.',
        '조회 ' + preview.length + '회',
      ))
    )
      return
    if (!mounted.current) return
    update(null)
    record(key, null)
    try {
      const answer = await testRead({
        bridge,
        op,
        link,
        trial,
        lookup: model.lookup,
        existing,
        remaining: 100 - used,
        notify: (i, total) => count(i + ' / ' + total + '회 조회 중'),
        alive: () => mounted.current,
      })
      if (!mounted.current) return
      update(answer)
      if (existing) record(key, answer)
      requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: 'nearest' }))
    } finally {
      if (mounted.current) count('')
    }
  }
  const toggle = (part) => set((prev) => (prev === part ? '' : part))
  const inputs = Object.values(link.inputs)
  const choices = linksOf(node)
  return (
    <div className="lookup">
      <div className="operation-bar">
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
          <strong>{link.label || op.name}</strong>
        )}
        <span className="fill" />
        <small>{op.service}</small>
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
        {forward && (
          <p className="forward-from">
            <Link2 size={14} />
            {forward.from} · {forward.label}
          </p>
        )}
        {op.inputs.map((p) => (
          <LookupInput
            key={p.name}
            {...{ p, link, prior, patch, model, trial, write, repeats, forward }}
          />
        ))}
        {!op.inputs.length && <small>입력 없이 한 번 조회합니다.</small>}
        {repeats ? (
          <RepeatChoice
            plan={plan}
            cfg={{ l: !link.per && existing ? { ...link, per: 'row' } : link }}
            patch={(v) => patch(v.l)}
            model={model}
            prior={prior}
          />
        ) : inputs.some((x) => (x.result || x.table)?.mode === 'each') ? (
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
        <div className="run-line">
          <span>
            {progress ||
              details ||
              (!apiTest
                ? '초안을 저장하고 시험 실행하세요.'
                : preview?.length === 0
                  ? '전달할 결과가 없어 조회를 건너뜁니다.'
                  : (op.local ? '내장 조회' : '실제 조회') +
                    ' ' +
                    preview?.length +
                    '회' +
                    (preview?.length > 1 ? ' · 결과 취합' : ''))}
          </span>
          {apiTest && (
            <Btn
              primary
              icon={Play}
              disabled={!!details || request.pending}
              onClick={() => request.run(test)}
            >
              시험 조회
            </Btn>
          )}
        </div>
      </div>
      <div className="lookup-output">
        <div className="horizontal return-head">
          <h3>{result ? '조회 결과' : '가져올 결과'}</h3>
          {result && (
            <span className="return-num">
              {result.received !== result.count ? result.received + '건 중 ' : ''}
              {result.count}건
            </span>
          )}
          <span className="fill" />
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
        </div>
        {section === 'columns' && <ColumnEditor {...{ op, link, locked, patch }} />}
        {section === 'filters' ? (
          <Filters {...{ fields, link, patch }} />
        ) : (
          !!link.filters?.length && (
            <button className="filter-summary" onClick={() => toggle('filters')}>
              {link.filters
                .map((r) =>
                  [
                    fields.find((f) => f.path === r.field)?.label,
                    filterOps(fields.find((f) => f.path === r.field)?.type)[r.op],
                    'value' in r ? valueText(r.value) : r.other,
                  ]
                    .filter(Boolean)
                    .join(' '),
                )
                .join(link.match === 'any' ? ' 또는 ' : ' · ')}
            </button>
          )
        )}
        <div className="live-result" ref={anchor}>
          {result ? (
            <Results
              key={result.stamp}
              {...{ op, result, fields }}
              empty="조회 결과가 없습니다. 조건을 확인하세요."
            />
          ) : (
            <div className="pending-fields">
              <div>
                {fields.length ? fields.map((f) => <span key={f.path}>{f.label}</span>) : '항목 선택'}
              </div>
              <p>
                {base
                  ? '설정을 확인한 뒤 시험 조회하세요.'
                  : '시험 조회하면 각 입력에 맞는 결과가 표시됩니다.'}
              </p>
            </div>
          )}
        </div>
        <div className="output-links">
          {result && (
            <button type="button" aria-expanded={section === 'trace'} onClick={() => toggle('trace')}>
              입력별 결과 <ChevronDown size={14} />
            </button>
          )}
          <span className="fill" />
          {existing && fields.length > 0 && (
            <button className="blue" onClick={() => toggle('forward')}>
              다음 작업에 전달 <ArrowRight size={14} />
            </button>
          )}
        </div>
        {section === 'trace' && result && (
          <div className="trace-inline">
            {result.requests.map((r, i) => (
              <div key={i}>
                <span>{i + 1}</span>
                <span>
                  {Object.values(r.values).map(valueText).join(' · ') || '전체'}
                  {r.sourceIndexes.length > 1 ? ' · 원본 ' + r.sourceIndexes.length + '건' : ''}
                </span>
                <b>{r.count}건</b>
              </div>
            ))}
          </div>
        )}
        {section === 'forward' && existing && fields.length > 0 && (
          <Forward {...{ fields, node, link, step, model, result, navigate }} />
        )}
      </div>
      {draft ? (
        <div className="commit-bar">
          <Btn small className="flat" onClick={cancel}>
            {base ? '변경 취소' : '취소'}
          </Btn>
          <span className="fill" />
          <Btn icon={Check} primary disabled={!!problem || request.pending} onClick={() => apply(result)}>
            {base ? '변경 적용' : '작업에 연결'}
          </Btn>
        </div>
      ) : (
        <Btn
          className="flat tinted"
          icon={Plus}
          disabled={choices.length >= 16}
          onClick={() => openPicker(node.id)}
        >
          API 추가
        </Btn>
      )}
    </div>
  )
}
