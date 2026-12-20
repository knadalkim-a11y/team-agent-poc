import { Connected, Suggestion } from './guided.jsx'
import { Panel, countText } from '@app/connections/Panel.jsx'
import { compactSteps, operations } from './linked.mjs'
import { runLinked } from './linked.mjs'
import { sampleCall, requestRows } from './engine.mjs'
import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  X,
  Link2,
  Maximize2,
  RotateCcw,
  ExternalLink,
  Info,
  Braces,
  Columns3,
  SquarePen,
  SlidersHorizontal,
  GitBranch,
  ChevronsLeftRight,
  FileSearch,
  ArrowUpRight,
  Database,
} from 'lucide-react'
import { types, inTypes, project, localDate, uid } from './schema.mjs'
import {
  kinds,
  modes,
  groups,
  funcs,
  formulas,
  allOps,
  rule,
  configure,
  metric,
  ref,
  sources,
  wire,
  showVal,
} from './engine.mjs'
import { IconBtn, Field, Segment, Select, Warning, Glyph, Table, name } from './common.jsx'

const options = (fields = []) => fields.map((f) => [f.key, f.label])
const values = (rows, k) => [...new Set((rows || []).map((r) => r.vals[k]).filter((v) => v != null))]
const at = (fields, key) => fields?.find((f) => f.key === key)
const fieldName = (f, i) => f?.label || '항목 ' + (i + 1)
const jobName = (s) => [s.job.id, name(s) + ' · ' + s.rows.length + '행']
export function Typed({ label, type, value = '', set, choices = [], native = false, placeholder }) {
  const id = React.useId()
  const pick =
    choices.length > 0 &&
    choices.length < 24 &&
    type === 'string' &&
    native &&
    !choices.some((v) => v === '')
  if (type === 'boolean' || pick)
    return (
      <Select
        label={label}
        options={[
          ['', type === 'boolean' ? '선택' : '전체'],
          ...(type === 'boolean'
            ? [
                ['true', '예'],
                ['false', '아니요'],
              ]
            : choices.map((x) => [String(x), String(x)])),
        ]}
        value={String(value)}
        onChange={set}
      />
    )
  return (
    <>
      <input
        aria-label={label}
        className="g-input"
        type={type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
        step={type === 'number' ? 'any' : undefined}
        value={value ?? ''}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder || inTypes[type]}
        list={type === 'string' && choices.length ? id : undefined}
      />
      {type === 'string' && choices.length > 0 && (
        <datalist id={id}>
          {choices.map((v) => (
            <option key={v} value={String(v)} />
          ))}
        </datalist>
      )}
    </>
  )
}
function From({ g, item, patch, available }) {
  const j = item.job
  function pick(id) {
    const input = available.find((s) => s.job.id === id)
    if (j.kind === 'api')
      patch({ source: id, mode: j.mode, pick: '', args: wire(item.api, input, j.mode) })
    else patch(configure(j, input))
  }
  return (
    <Field
      title="이전 작업 결과"
      extra={
        item.input && (
          <button className="g-quiet" onClick={() => g.pick(item.input.job.id)}>
            작업 보기
            <ExternalLink size={13} />
          </button>
        )
      }
    >
      <div className="g-inlet">
        <Link2 size={16} />
        <Select
          label="입력으로 사용할 작업"
          value={item.input ? j.source : ''}
          options={[
            ['', available.length ? '작업을 선택하세요' : '먼저 결과를 만드는 작업이 필요합니다'],
            ...available.map(jobName),
          ]}
          onChange={pick}
        />
      </div>
    </Field>
  )
}
function Filter({ item, patch }) {
  const j = item.job,
    fields = item.input?.fields || []
  const setRule = (r, x, merge) =>
    patch({ rules: j.rules.map((v) => (v.id === r.id ? { ...r, ...x } : v)), omit: [] }, merge)
  function add() {
    const f =
      fields.find((v) => !j.rules.some((r) => r.field === v.key) && v.role === 'state') ||
      fields.find((v) => !j.rules.some((r) => r.field === v.key)) ||
      fields[0]
    patch({ rules: [...j.rules, rule(f, item.input?.rows[0]?.vals[f?.key] ?? '')], omit: [] })
  }
  return (
    <Field
      title="선별 조건"
      extra={
        j.rules.length > 1 && (
          <Segment
            label="조건 결합"
            value={j.match}
            set={(match) => patch({ match, omit: [] })}
            options={{ all: '모두 충족', any: '하나 이상' }}
          />
        )
      }
    >
      <div className="n-rules">
        {j.rules.map((r, i) => {
          const f = at(fields, r.field),
            type = f?.type
          const change = (key) => {
            const next = at(fields, key)
            setRule(r, { ...rule(next, ''), id: r.id })
          }
          const others = fields.filter((a) => a.type === type && a.key !== r.field)
          const noInput = ['exists', 'empty'].includes(r.op)
          const recent = r.op === 'recent'
          const title = '조건 ' + (i + 1) + ' '
          return (
            <div className="n-one-rule" key={r.id}>
              <div className={'n-rule' + (noInput ? ' n-short' : '')}>
                <Select
                  label={title + '항목'}
                  value={f ? r.field : ''}
                  options={!f ? [['', '항목 선택'], ...options(fields)] : options(fields)}
                  onChange={change}
                />
                {!noInput &&
                  (r.other ? (
                    <Select
                      label={title + '비교 열'}
                      value={r.other}
                      options={options(others)}
                      onChange={(other) => setRule(r, { other })}
                    />
                  ) : (
                    <Typed
                      label={title + (f?.label || '값')}
                      value={r.value}
                      type={recent ? 'number' : type}
                      set={(value) => setRule(r, { value }, r.id)}
                      choices={values(item.input?.rows, r.field)}
                    />
                  ))}
                <Select
                  label={title + '비교'}
                  value={r.op}
                  options={allOps(type)}
                  onChange={(op) =>
                    setRule(r, {
                      op,
                      ...(op === 'recent' ? { other: '', value: '30' } : recent ? { value: '' } : {}),
                    })
                  }
                />
              </div>
              <div className="n-under">
                {recent ? (
                  <small>{localDate} 기준</small>
                ) : (
                  !!others.length &&
                  !noInput && (
                    <button
                      className="g-quiet"
                      aria-label={title + (r.other ? '값 직접 입력' : '다른 열과 비교')}
                      onClick={() => setRule(r, { other: r.other ? '' : others[0].key })}
                    >
                      <Columns3 size={13} />
                      {r.other ? '값 직접 입력' : '다른 열과 비교'}
                    </button>
                  )
                )}
                {j.rules.length > 1 && (
                  <button
                    className="g-quiet"
                    aria-label={title + '삭제'}
                    onClick={() => patch({ rules: j.rules.filter((t) => t.id !== r.id), omit: [] })}
                  >
                    <X size={13} />
                    삭제
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <button className="g-textlink g-plus" disabled={!fields.length} onClick={add}>
        <Plus size={14} />
        조건 추가
      </button>
    </Field>
  )
}
export function Parameters({ item, patch }) {
  const { job: j, input, api } = item,
    fields = input?.fields || []
  const opts = useMemo(() => {
    try {
      return project(api)
    } catch {
      return []
    }
  }, [api])
  if (!api.inputs.length) return <p className="g-help">입력 없이 호출할 수 있는 API입니다.</p>
  return (
    <Field title="API 입력 연결" extra={<small>필수 항목 *</small>}>
      <div className="n-params">
        {api.inputs.map((p) => {
          const b = j.args[p.key] || { from: 'omit' }
          const multi = j.mode === 'batch'
          const valid =
            j.mode === 'once'
              ? []
              : fields.filter((f) => (multi ? p.type === 'array' : p.type === f.type))
          const update = (next, merge) => patch({ args: { ...j.args, [p.key]: next } }, merge)
          const setFrom = (key) => {
            if (key.startsWith('key:')) update({ from: 'field', key: key.slice(4) })
            else update({ from: key, value: key === 'omit' ? '' : p.value })
          }
          const linked = b.from === 'field'
          const key = linked ? 'key:' + b.key : b.from
          const choices = values(opts, p.match)
          const all = [
            ...(!p.required ? [['omit', '전체 · 입력 생략']] : []),
            ['fixed', '고정값'],
            ['prompt', '실행할 때 입력'],
            ...valid.map((f) => ['key:' + f.key, (multi ? '목록 · ' : '현재 행 · ') + f.label]),
          ]
          return (
            <div key={p.id} className="n-param">
              <div className="n-paramline">
                <div>
                  <strong>
                    {p.label}
                    {p.required ? ' *' : ''}
                  </strong>
                  <small>
                    {p.key} · {inTypes[p.type]}
                  </small>
                </div>
                <Select
                  label={p.label + ' 입력 출처'}
                  value={key}
                  options={all.some((a) => a[0] === key) ? all : [['omit', '입력 선택'], ...all]}
                  onChange={setFrom}
                />
              </div>
              {['fixed', 'prompt'].includes(b.from) && (
                <Typed
                  label={p.label + ' 입력값'}
                  value={b.value}
                  type={p.type}
                  set={(value) => update({ ...b, value }, p.id)}
                  choices={choices}
                  native={!!p.match && p.compare === 'eq' && !p.required}
                  placeholder={
                    b.from === 'prompt'
                      ? '실행 전 변경할 기본값'
                      : p.type === 'array'
                        ? '["A","B"]'
                        : p.label
                  }
                />
              )}
            </div>
          )
        })}
      </div>
    </Field>
  )
}
const pickText = (row, fields) =>
  fields
    .slice(0, 3)
    .map((f) => showVal(row.vals[f.key]))
    .join(' · ')
function Api({ item, patch, g, available }) {
  const { job: j, api, input } = item
  const [index, setIndex] = useState('0')
  const shown = item.requests[Number(index)] || item.requests[0]
  const hasBatch = api?.inputs.some((p) => p.type === 'array')
  const opts = g.apis.map((a) => [ref(a), a.name + ' · v' + a.version])
  if (api && !opts.some((pair) => pair[0] === j.api))
    opts.push([j.api, api.name + ' · v' + api.version + ' (연결된 판)'])
  function change(k) {
    const a = g.catalog.find((api) => ref(api) === k)
    if (!a) return
    const source = a.inputs.length ? input || available.at(-1) : undefined
    patch(g.useApi(j, a, source))
    setIndex('0')
  }
  function mode(m) {
    const s = m === 'once' ? null : input || available.at(-1)
    patch({ mode: m, source: s?.job.id || '', pick: '', args: wire(api, s, m) })
    setIndex('0')
  }
  return (
    <>
      <Field
        title="연결할 API"
        extra={
          <button className="g-textlink" onClick={() => g.show('api', { id: j.id, fresh: true })}>
            <Plus size={14} />
            API 등록
          </button>
        }
      >
        <Select
          label="연결할 API"
          value={api ? j.api : ''}
          options={api ? opts : [['', '등록된 API 선택'], ...opts]}
          onChange={change}
        />
        {api && (
          <div className="n-endpoint">
            <span className="n-method">{api.method}</span>
            <code>{api.path}</code>
            <IconBtn
              icon={SquarePen}
              label="API 설정 열기"
              onClick={() => g.show('api', { id: j.id, api })}
            />
          </div>
        )}
      </Field>
      {api && (
        <>
          {(available.length > 0 || j.mode !== 'once') && (
            <Field title="실행 단위" extra={<small>{item.calls}회 호출</small>}>
              <Select
                label="실행 단위"
                value={j.mode}
                onChange={mode}
                options={Object.entries(modes).filter(
                  ([k]) =>
                    k === 'once' ||
                    (k === 'batch' ? hasBatch : api.inputs.some((p) => p.type !== 'array')) ||
                    j.mode === k,
                )}
              />
            </Field>
          )}
          {j.mode !== 'once' && <From {...{ g, item, patch, available }} />}
          {j.mode === 'one' && (
            <Field title="전달할 한 건">
              <Select
                label="전달할 항목"
                value={j.pick}
                onChange={(pick) => patch({ pick })}
                options={[
                  ['', '항목 선택'],
                  ...(input?.rows || []).map((r) => [r.key, pickText(r, input.fields)]),
                ]}
              />
            </Field>
          )}
          <Parameters item={item} patch={patch} />
          {shown && (
            <div className="g-bind">
              <div className="g-caption">
                호출 미리보기
                {item.requests.length > 1 && (
                  <Select
                    label="호출 예시"
                    className="n-pick-call"
                    value={String(shown.index - 1)}
                    options={item.requests.map((v, i) => [
                      String(i),
                      i +
                        1 +
                        ' / ' +
                        item.requests.length +
                        ' · ' +
                        Object.values(v.values).slice(0, 2).map(showVal).join(' · '),
                    ])}
                    onChange={setIndex}
                  />
                )}
              </div>
              <code>{shown.url}</code>
              <small>모의 응답 {shown.results.length}행</small>
            </div>
          )}
        </>
      )}
    </>
  )
}
function Checks({ fields, j, patch }) {
  return (
    <div className="g-checkgrid n-fields">
      {fields.map((f) => (
        <label key={f.key}>
          <input
            type="checkbox"
            checked={j.columns.includes(f.key)}
            onChange={(e) =>
              patch({
                columns: fields
                  .filter((x) => (x.key === f.key ? e.target.checked : j.columns.includes(x.key)))
                  .map((x) => x.key),
              })
            }
          />
          {f.label}
        </label>
      ))}
    </div>
  )
}
function Summary({ item, patch }) {
  const j = item.job,
    input = item.input,
    fields = input?.fields || [],
    canRun = input?.job.kind === 'api'
  if (!input) return null
  const run = j.group === 'run'
  const select = (group) =>
    patch({
      group,
      by: fields[0]?.key || '',
      columns: (group === 'run' ? input.input?.fields || [] : fields).slice(0, 5).map((f) => f.key),
      metrics: [metric()],
    })
  const update = (m, v, edit) =>
    patch(
      { metrics: j.metrics.map((a) => (a.id === m.id ? { ...m, ...v } : a)) },
      edit ? m.id + 'label' : null,
    )
  return (
    <>
      <Field title="취합 기준">
        <Select
          label="취합 기준"
          value={j.group}
          options={Object.entries(groups).filter(([k]) => k !== 'run' || canRun)}
          onChange={select}
        />
        <small>
          {run
            ? '호출마다 한 행을 남깁니다. 빈 응답은 0건으로 표시합니다.'
            : j.group === 'rows'
              ? '응답의 각 행에서 선택한 열을 표시합니다.'
              : '기준 열의 값이 같은 행을 묶어 집계합니다.'}
        </small>
      </Field>
      {j.group === 'group' && (
        <Field title="묶을 항목">
          <Select
            label="묶을 항목"
            value={j.by}
            options={options(fields)}
            onChange={(by) => patch({ by })}
          />
        </Field>
      )}
      {((run && input.input && ['one', 'each'].includes(input.job.mode)) || j.group === 'rows') && (
        <Field title={run ? '함께 표시할 입력 항목' : '결과에 표시할 열'}>
          <Checks fields={run ? input.input.fields : fields} j={j} patch={patch} />
        </Field>
      )}
      {j.group !== 'rows' && (
        <Field title="집계할 값">
          <div className="n-metrics">
            {j.metrics.map((m, i) => {
              const visible = (fn) =>
                fields.filter((f) =>
                  ['avg', 'sum'].includes(fn)
                    ? f.type === 'number'
                    : ['max', 'min'].includes(fn)
                      ? ['number', 'date'].includes(f.type)
                      : true,
                )
              return (
                <div key={m.id} className="n-metric">
                  <div className="g-flex">
                    <Select
                      label={'집계 ' + (i + 1) + ' 방법'}
                      value={m.func}
                      options={Object.entries(funcs).filter(
                        ([key]) => key === 'count' || visible(key).length,
                      )}
                      onChange={(func) => {
                        const chosen = visible(func).find((f) => f.key === m.key) || visible(func)[0]
                        update(m, {
                          func,
                          key: chosen?.key || '',
                          label: func === 'count' ? '건수' : (chosen?.label || '') + ' ' + funcs[func],
                        })
                      }}
                    />
                    {m.func !== 'count' && (
                      <Select
                        label={'집계 ' + (i + 1) + ' 항목'}
                        value={m.key}
                        options={options(visible(m.func))}
                        onChange={(key) =>
                          update(m, { key, label: at(fields, key)?.label + ' ' + funcs[m.func] })
                        }
                      />
                    )}
                    <IconBtn
                      label={'집계 ' + (i + 1) + ' 삭제'}
                      icon={X}
                      onClick={() => patch({ metrics: j.metrics.filter((a) => a.id !== m.id) })}
                    />
                  </div>
                  <div className="n-alias">
                    <span>열 이름</span>
                    <input
                      className="g-input"
                      aria-label={'집계 ' + (i + 1) + ' 열 이름'}
                      value={m.label}
                      onChange={(e) => update(m, { label: e.target.value }, true)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <button
            className="g-textlink g-plus"
            onClick={() =>
              patch({
                metrics: [
                  ...j.metrics,
                  metric('count', '', j.metrics.length ? '건수 ' + (j.metrics.length + 1) : '건수'),
                ],
              })
            }
          >
            <Plus size={14} />
            집계 추가
          </button>
        </Field>
      )}
    </>
  )
}
function Transform({ item, patch }) {
  const j = item.job
  const fields = (item.input?.fields || []).filter((f) => j.op === 'join' || f.type === 'number')
  return (
    <>
      <Field title="계산 방법">
        <Select
          label="계산 방법"
          options={formulas}
          value={j.op}
          onChange={(op) =>
            patch({
              op,
              left: item.input?.fields.find((f) => op === 'join' || f.type === 'number')?.key || '',
              right: '',
            })
          }
        />
      </Field>
      <div className="g-equal">
        <Field title="기준 항목">
          <Select
            label="기준 항목"
            options={options(fields)}
            value={j.left}
            onChange={(left) => patch({ left })}
          />
        </Field>
        <Field title="두 번째 값">
          <Select
            label="두 번째 값"
            options={[['', '직접 입력'], ...options(fields)]}
            value={j.right}
            onChange={(right) => patch({ right })}
          />
        </Field>
      </div>
      {!j.right && (
        <Typed
          type={j.op === 'join' ? 'string' : 'number'}
          label="계산 고정값"
          value={j.constant}
          set={(constant) => patch({ constant }, 'constant')}
        />
      )}
      <Field title="새 열 이름">
        <input
          className="g-input"
          aria-label="새 열 이름"
          value={j.alias}
          onChange={(e) => patch({ alias: e.target.value }, 'alias')}
        />
      </Field>
      {j.op === 'div' && <small>0으로 나누거나 값이 없으면 빈칸으로 남깁니다.</small>}
    </>
  )
}
function Join({ item, patch, available }) {
  const j = item.job
  const other = available.find((s) => s.job.id === j.rightId)
  const left = item.input?.fields || [],
    right = (other?.fields || []).filter((f) => f.type === at(left, j.left)?.type)
  return (
    <>
      <Field title="연결할 다른 결과">
        <Select
          label="연결할 다른 결과"
          value={j.rightId}
          options={[['', '작업 선택'], ...available.filter((v) => v !== item.input).map(jobName)]}
          onChange={(rightId) => patch({ rightId, right: '' })}
        />
      </Field>
      <div className="g-equal">
        <Field title="기준 열">
          <Select
            label="기준 열"
            value={j.left}
            options={options(left)}
            onChange={(left) => patch({ left, right: '' })}
          />
        </Field>
        <Field title="연결 열">
          <Select
            label="연결 열"
            value={j.right}
            options={[['', '항목 선택'], ...options(right)]}
            onChange={(right) => patch({ right })}
          />
        </Field>
      </div>
      <label className="g-inject">
        <input type="checkbox" checked={j.keep} onChange={(e) => patch({ keep: e.target.checked })} />
        일치하는 값이 없어도 기준 행 유지
      </label>
    </>
  )
}
function Manual({ item, patch }) {
  return (
    <>
      {['instructions', 'criteria'].map((key, i) => (
        <Field key={key} title={i ? '완료 기준' : '수행 내용'}>
          <textarea
            className="g-input"
            rows={i ? 3 : 4}
            aria-label={i ? '완료 기준' : '수행 내용'}
            value={item.job[key] || ''}
            placeholder={i ? '무엇을 확인하면 완료인가요?' : '담당자가 해야 하는 일을 작성하세요.'}
            onChange={(e) => patch({ [key]: e.target.value }, key)}
          />
        </Field>
      ))}
      {item.job.kind === 'manual' && (
        <p className="g-help">
          <Info size={15} />
          시험 실행 중 담당자가 완료를 확인할 때까지 기다립니다.
        </p>
      )}
    </>
  )
}
export const previewTitle = (s) =>
  ({
    work: '업무 결과',
    filter: '선별 결과',
    api: '응답 결과',
    summary: '취합 결과',
    join: '연결 결과',
    transform: '계산 결과',
  })[s.job.kind] || '작업 결과'
function Preview({ item, g, patch }) {
  const [view, set] = useState('all')
  const j = item.job,
    filter = j.kind === 'filter'
  const matched = new Set(item.matches.map((r) => r.key))
  const excluded = item.matches.length - item.rows.length
  const data = filter && view === 'all' ? item.input.rows : item.rows
  const primary = item.fields.filter((f) => !f.key.startsWith('in:'))
  const sorted =
    j.kind === 'transform'
      ? [item.fields.at(-1), ...item.fields.slice(0, -1)]
      : j.kind === 'filter'
        ? item.fields.filter(
            (f, i) =>
              i < 3 || f.role === 'state' || j.rules.some((r) => r.field === f.key || r.other === f.key),
          )
        : item.fields
  const open = () => g.show('table', { id: j.id })
  return (
    <div className="g-preview">
      <div className="g-previewtop">
        <strong>{previewTitle(item)}</strong>
        <span className="g-tally" aria-live="polite">
          {item.rows.length}행{filter && <span> / {item.input.rows.length}행</span>}
        </span>
        <div className="grow" />
        <IconBtn icon={Maximize2} label={previewTitle(item) + ' 확대'} onClick={open} />
      </div>
      {filter && (
        <div className="g-viewtools">
          <Segment
            label="선별 결과 범위"
            value={view}
            options={{ all: '전체', pick: '선별만' }}
            set={set}
          />
          <div className="grow" />
          {excluded ? (
            <button className="g-quiet" onClick={() => patch({ omit: [] })}>
              <RotateCcw size={14} />
              제외 {excluded}건 복원
            </button>
          ) : (
            <small>체크를 풀어 대상 제외</small>
          )}
        </div>
      )}
      {!item.rows.length && (
        <p className="g-none">
          {item.reason ||
            (filter
              ? '조건을 통과한 행이 없습니다. 후속 반복은 건너뜁니다.'
              : item.skipped
                ? '입력할 행이 없어 API를 호출하지 않습니다.'
                : '표시할 결과가 없습니다.')}
        </p>
      )}
      {!!data.length && (
        <Table
          label={previewTitle(item) + ' 표'}
          rows={data}
          fields={sorted}
          highlight={
            filter ? (r) => (!matched.has(r.key) || j.omit.includes(r.key) ? 'omitted' : 'picked') : null
          }
          leading={
            filter
              ? (r) => (
                  <input
                    aria-label={pickText(r, item.fields) + ' 포함'}
                    type="checkbox"
                    disabled={!matched.has(r.key)}
                    checked={matched.has(r.key) && !j.omit.includes(r.key)}
                    onChange={() =>
                      patch({
                        omit: j.omit.includes(r.key)
                          ? j.omit.filter((x) => x !== r.key)
                          : [...j.omit, r.key],
                      })
                    }
                  />
                )
              : null
          }
        />
      )}
      <button className="g-textlink g-open" onClick={open}>
        <FileSearch size={15} />
        전체 결과 및 CSV
      </button>
    </div>
  )
}
function Gate({ item, patch, previous }) {
  if (!previous.length && !item.job.gate) return null
  const j = item.job
  return (
    <details className="n-gate">
      <summary>
        <GitBranch size={15} />
        {j.gate
          ? '실행 조건 · ' +
            (item.gate?.number || '연결 확인') +
            (j.when === 'some' ? ' 결과 있음' : ' 결과 없음')
          : '실행 조건 설정'}
      </summary>
      <Field title="분기 기준">
        <Select
          label="분기 기준"
          value={j.gate}
          options={[['', '항상 실행'], ...previous.map(jobName)]}
          onChange={(gate) => patch({ gate })}
        />
      </Field>
      {j.gate && (
        <Segment
          label="실행 조건"
          value={j.when}
          options={{ some: '결과가 있을 때', none: '결과가 없을 때' }}
          set={(when) => patch({ when })}
        />
      )}
    </details>
  )
}
export function Inspector({ g }) {
  const item = g.current,
    job = item.job
  const [renaming, rename] = useState(false)
  const ix = g.plan.steps.indexOf(item),
    prev = g.plan.steps[ix - 1],
    next = g.plan.steps[ix + 1]
  const patch = (values, merge) => g.patch(job.id, values, merge)
  const catalog = React.useMemo(() => operations(g.catalog, g.doc.system), [g.catalog, g.doc.system])
  const isLinked = job.kind === 'linked'
  function change(values, merge) {
    if (values.api_connections) {
      values.kind = values.api_connections.length ? 'linked' : 'manual'
      if (values.kind === 'linked') values.evidence = ''
    }
    patch(values, merge)
  }
  function preview(links, index) {
    try {
      const data = runLinked({
        job: { ...job, api_connections: links },
        previous: g.plan.steps.slice(0, ix),
        catalog,
        fail: new Set(),
        skip: false,
        bindings: {},
        sampleCall,
        requestRows,
      })
      const result = data.connections[index]
      return result.pending ? '실행할 때 입력한 값으로 조회합니다.' : '예상 · ' + countText(result)
    } catch (e) {
      return e.message
    }
  }
  const Body = {
    manual: Manual,
    api: Api,
    filter: Filter,
    summary: Summary,
    transform: Transform,
    join: Join,
  }[job.kind]
  const available = sources(g.plan.steps.slice(0, ix), job.kind)
  const previous = sources(g.plan.steps.slice(0, ix), 'api')
  return (
    <>
      <div className="g-ihead">
        <strong>작업 설정</strong>
        <span className="g-index">{item.number}</span>
        <div className="grow" />
        <IconBtn
          label="이전 작업"
          icon={ChevronLeft}
          disabled={!prev}
          onClick={() => g.pick(prev.job.id)}
        />
        <IconBtn
          label="다음 작업"
          icon={ChevronRight}
          disabled={!next}
          onClick={() => g.pick(next.job.id)}
        />
        <span className="rule" />
        <IconBtn label="작업 편집" icon={MoreHorizontal} onClick={() => g.show('job', { id: job.id })} />
      </div>
      <div className="g-settings">
        <div className="g-iname">
          <Glyph
            kind={job.workIcon || (job.kind === 'api' && job.mode !== 'once' ? 'history' : job.kind)}
          />
          {renaming ? (
            <input
              className="g-input"
              aria-label="작업 이름"
              autoFocus
              value={job.name}
              onFocus={(e) => e.target.select()}
              onChange={(e) => patch({ name: e.target.value }, 'name')}
              onBlur={() => rename(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.target.blur()
              }}
            />
          ) : (
            <button onClick={() => rename(true)} title="작업 이름 수정">
              {job.name || '작업 이름 입력'}
              <Pencil size={14} />
            </button>
          )}
        </div>
        <div className="g-form">
          {(job.kind === 'manual' || isLinked) && (
            <Panel
              node={job}
              catalog={catalog}
              steps={compactSteps(g.plan.steps)}
              number={item.number}
              patch={change}
              results={item.connections?.filter((c) => !c.pending)}
              preview={preview}
              register={() => g.show('api', { id: job.id, fresh: true })}
              initial={g.incoming?.id === job.id ? g.incoming.link : undefined}
              onClose={() => g.setIncoming(null)}
            />
          )}
          {isLinked ? null : job.kind === 'work' ? (
            <Connected g={g} item={item} patch={patch} previous={previous} />
          ) : (
            <>
              {job.kind === 'manual' ? (
                <>
                  {(previous.length > 0 || job.evidence) && (
                    <Field title="판단할 때 참고할 결과">
                      <Select
                        label="판단할 때 참고할 결과"
                        value={job.evidence ?? 'auto'}
                        options={[
                          [
                            'auto',
                            '바로 앞의 조회 결과' +
                              (previous.length ? ' · ' + previous.at(-1).number : ''),
                          ],
                          ...previous.map((s) => [s.job.id, name(s)]),
                          ['', '참고하지 않음'],
                        ]}
                        onChange={(v) => patch({ evidence: v === 'auto' ? null : v })}
                      />
                      {item.input && (
                        <small>{name(item.input)} 결과를 시험 실행 중에 함께 보여 줍니다.</small>
                      )}
                    </Field>
                  )}
                  <Field title="완료 기준">
                    <textarea
                      className="g-input"
                      rows={2}
                      aria-label="완료 기준"
                      value={job.criteria || ''}
                      onChange={(e) => patch({ criteria: e.target.value }, 'criteria')}
                    />
                  </Field>
                  <details className="w-tech">
                    <summary>고급 설정</summary>
                    <button className="g-textlink" onClick={() => g.show('connect', { id: job.id })}>
                      저장한 업무 기능 사용
                    </button>
                    <Field title="수행 방법">
                      <Select
                        label="수행 방법"
                        options={kinds}
                        value={job.kind}
                        onChange={(kind) => g.changeKind(item, kind)}
                      />
                    </Field>
                  </details>
                </>
              ) : (
                <>
                  <div className="g-kind">
                    <span>수행 방법</span>
                    <Select
                      label="수행 방법"
                      options={kinds}
                      value={job.kind}
                      onChange={(kind) => g.changeKind(item, kind)}
                    />
                  </div>
                  {job.kind !== 'api' && <From g={g} available={available} item={item} patch={patch} />}
                  <Body item={item} g={g} available={available} patch={patch} />
                </>
              )}
            </>
          )}
          {job.kind !== 'manual' && (
            <details className="g-stored">
              <summary>GSOP 수행 내용과 완료 기준</summary>
              <Manual item={item} patch={patch} />
            </details>
          )}
          {job.kind !== 'work' && item.problem && <Warning>{item.problem}</Warning>}
        </div>
        {!item.problem && !['manual', 'linked', 'work'].includes(job.kind) && (
          <Preview key={job.kind} item={item} patch={patch} g={g} />
        )}
        <Gate item={item} patch={patch} previous={previous} />
      </div>
      <div className="g-next">
        <button className="g-quiet g-back" onClick={() => g.detailSet(false)}>
          <ArrowLeft size={15} />
          절차
        </button>
        {next ? (
          <>
            <span className="g-nextlabel">다음 작업</span>
            <button className="g-textlink" onClick={() => g.pick(next.job.id)}>
              <span className="ell">
                {next.number} {next.job.name}
              </span>
              <ArrowRight size={15} />
            </button>
          </>
        ) : (
          <>
            <span className="g-nextlabel">마지막 작업</span>
            <button className="g-textlink" onClick={() => g.show('trial')}>
              시험 실행
              <ArrowRight size={15} />
            </button>
          </>
        )}
      </div>
    </>
  )
}
