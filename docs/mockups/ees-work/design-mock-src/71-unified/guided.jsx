import { columns, project } from './schema.mjs'
import React, { useState, useMemo } from 'react'
import {
  ChevronRight,
  Check,
  Link2,
  Settings2,
  ArrowRight,
  ChevronDown,
  ListFilter,
  Hand,
  ListChecks,
  CircleCheck,
  AlertTriangle,
  FileText,
  Info,
  Table2,
  SquarePen,
  Plus,
  Search,
  Unlink,
  Eye,
  ClipboardCheck,
  SlidersHorizontal,
  Workflow,
  ArrowDown,
} from 'lucide-react'
import {
  businessList,
  alignedName,
  featureOf,
  blueprint,
  recommend,
  possibleSources,
  workSentence,
  opNames,
  sideNames,
  opRef,
} from './work.mjs'
import { compute, allJobs, showVal, allOps, rule } from './engine.mjs'
import { Segment, Field, Select, IconBtn, Table, Warning, Glyph, name, unit } from './common.jsx'
import { Typed } from './inspector.jsx'

export function offer(g, job) {
  const list = businessList(g.doc.system, g.catalog, g.definitions)
  const key = recommend(job, g.doc.system)
  return (
    list.find((d) => d.id === key) || list.find((d) => d.domain === 'custom' && job.name.includes(d.name))
  )
}
export function Suggestion({ item, g }) {
  const def = offer(g, item.job)
  return (
    <div className="w-suggest">
      <div className="g-flex">
        <Link2 size={16} />
        <strong>{def ? '연결할 수 있는 기능' : '업무 기능 설정'}</strong>
      </div>
      <p>{def ? def.name : '반복해서 조회하거나 비교하는 일은 자동으로 처리할 수 있습니다.'}</p>
      <button className="btn" onClick={() => g.show('connect', { id: item.job.id, skill: def?.id })}>
        <Settings2 size={15} />
        업무 기능 설정
        <ChevronRight size={15} />
      </button>
    </div>
  )
}
function Question({ title, options, value, set, hint }) {
  return (
    <Field title={title}>
      <Select label={title} value={value} options={options} onChange={set} />
      {hint && <small>{hint}</small>}
    </Field>
  )
}
function CheckLine({ children, checked, set, disabled = false }) {
  return (
    <label className="w-check">
      <input
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  )
}
function Inputs({ label, value, set }) {
  let text = value || ''
  if (typeof text === 'string' && text.trim().startsWith('[')) {
    try {
      const a = JSON.parse(text)
      if (Array.isArray(a)) text = a.join(', ')
    } catch {}
  }
  return (
    <>
      <textarea
        className="g-input"
        aria-label={label}
        value={text}
        rows={2}
        onChange={(e) => set(e.target.value)}
        placeholder="여러 값은 한 줄에 하나씩 입력하세요."
      />
      <small>쉼표 또는 줄바꿈으로 나눠서 입력하세요.</small>
    </>
  )
}
function CustomFilter({ api, job: j, set }) {
  const t = j.settings,
    f = t.filter
  const fields = columns(api).filter((field) => j.definition.visible.includes(field.key))
  const selected = fields.find((x) => x.key === f?.field)
  const type = f?.op === 'recent' ? 'number' : selected?.type
  const sample = useMemo(() => project(api), [api])
  const update = (obj, k) => set({ filter: { ...f, ...obj }, omitted: [] }, k)
  const choices =
    type === 'string' ? [...new Set(sample.map((r) => r.vals[f.field]).filter((x) => x != null))] : []
  return (
    <Field title="결과에서 고를 대상">
      <Select
        label="선별 항목"
        value={f?.field || ''}
        options={[['', '전체 결과'], ...fields.map((x) => [x.key, x.label])]}
        onChange={(v) => set({ filter: v ? rule(fields.find((x) => x.key === v)) : null, omitted: [] })}
      />
      {selected && (
        <div className="w-filterrow">
          <Select
            label="선별 조건"
            value={f.op}
            options={allOps(selected.type)}
            onChange={(op) => update({ op, value: op === 'recent' || f.op === 'recent' ? '' : f.value })}
          />
          {!['empty', 'exists'].includes(f.op) && (
            <Typed
              label="선별 기준값"
              value={f.value}
              type={type}
              choices={choices}
              placeholder={f.op === 'recent' ? '일수' : '기준값'}
              set={(value) => update({ value }, 'customFilter')}
            />
          )}
        </div>
      )}
      <small>선택한 항목과 조건에 맞는 결과만 사용합니다.</small>
    </Field>
  )
}
export function Settings({ g, item, patch, previous }) {
  const j = item.job,
    d = featureOf(j),
    t = j.settings
  const set = (change, k) => patch({ settings: { ...t, ...change } }, k)
  const choose = (key) => (value) => set({ [key]: value, omitted: [] })
  const prior = possibleSources(j.skill, previous)
  const jig = d.domain === 'jig',
    alarm = d.domain === 'alarm',
    lot = d.domain === 'lot'
  const hasSource = !!j.source
  const candidate = alignedName(j)
  const api = j.definition && g.catalog.find((a) => opRef(a) === j.definition.ref)
  return (
    <div className="g-form w-questions">
      {d.via && (
        <Field
          title={
            jig ? '어떤 지그를 확인할까요?' : alarm ? '어떤 알람을 확인할까요?' : '어떤 LOT를 확인할까요?'
          }
        >
          <Select
            label="확인할 대상"
            value={j.source}
            options={[
              ...(hasSource && !prior.some((s) => s.job.id === j.source)
                ? [[j.source, '연결을 확인하세요']]
                : []),
              ...prior.map((s) => [s.job.id, name(s) + ' · ' + unit(s)]),
              ['', '지금 조건을 정해 조회'],
            ]}
            onChange={(source) => patch({ source, settings: { ...t, omitted: [] } })}
          />
          {hasSource && item.input && (
            <small>
              앞 작업에서 선정한 {d.what} {item.input.rows.length}
              {d.unit}를 그대로 사용합니다.
            </small>
          )}
          {!prior.length && !hasSource && (
            <small>
              이 작업에서 대상을 먼저 찾고 {jig ? '보전 이력을' : alarm ? '조치 지침을' : '후속 조치를'}{' '}
              확인합니다.
            </small>
          )}
        </Field>
      )}
      {!hasSource && jig && (
        <>
          <div className="w-twocol">
            <Question
              title="공장"
              options={['1공장', '2공장']}
              value={t.plant}
              set={(plant) => set({ plant, line: '', omitted: [] })}
            />
            <Question
              title="라인"
              options={[
                ['', '전체 라인'],
                ...(t.plant === '1공장' ? ['A라인', 'B라인', 'C라인'] : ['D라인', 'E라인']),
              ]}
              value={t.line}
              set={choose('line')}
            />
          </div>
          <Field title="사용 횟수">
            <div className="w-numrow">
              {t.op !== 'all' && (
                <div className="w-num">
                  <input
                    className="g-input"
                    aria-label="사용 횟수"
                    type="number"
                    min="0"
                    placeholder="횟수 입력"
                    value={t.threshold}
                    onChange={(e) => set({ threshold: e.target.value, omitted: [] }, 'usage')}
                  />
                  <span>회</span>
                </div>
              )}
              <Select label="사용 횟수 비교" value={t.op} options={opNames} onChange={choose('op')} />
            </div>
            {!candidate && t.op !== 'all' && /\d[\d,]*\s*회/.test(j.name + ' ' + j.instructions) && (
              <small>작업에 적은 횟수와 조건이 맞는지 확인하세요.</small>
            )}
          </Field>
          <Question
            title="지그 상태"
            options={[['', '모든 상태'], '정상', '점검 필요', '사용 중지']}
            value={t.state}
            set={choose('state')}
          />
        </>
      )}
      {!hasSource && alarm && (
        <>
          <Question
            title="확인할 라인"
            options={[['', '전체 라인'], 'A라인', 'B라인', 'C라인']}
            value={t.line}
            set={choose('line')}
          />
          <Question
            title="알람 등급"
            options={['1', '2', '3', '4'].map((v) => [v, v + '등급 이상'])}
            value={t.level}
            set={choose('level')}
            hint="같은 설비에서 같은 알람이 다시 발생하면 별도 건으로 확인합니다."
          />
        </>
      )}
      {!hasSource && lot && (
        <>
          <Question
            title="레시피"
            value={t.recipe}
            options={[['', '전체 레시피'], 'R-01', 'R-02', 'R-03']}
            set={choose('recipe')}
          />
          <Question
            title="어떤 LOT를 고를까요?"
            value={t.side}
            options={sideNames}
            set={choose('side')}
            hint="레시피마다 정한 온도 기준을 적용합니다. 기준값과 같으면 허용 범위 안에 있습니다."
          />
        </>
      )}
      {j.skill === 'care' && (
        <>
          <Field title="보전 이력 조회 기간">
            <div className="w-num">
              <span>최근</span>
              <input
                aria-label="조회 기간"
                type="number"
                className="g-input"
                value={t.days}
                min="1"
                max="3650"
                onChange={(e) => set({ days: e.target.value }, 'days')}
              />
              <span>일</span>
            </div>
          </Field>
          <Question
            title="이력이 없는 지그는 어떻게 할까요?"
            options={{ include: '이력 0건으로 표시', review: '담당자 확인 요청' }}
            value={t.missing}
            set={choose('missing')}
          />
          <Field title="지그별로 볼 내용">
            <small>보전 횟수와 최근 보전일을 함께 표시합니다.</small>
            <CheckLine checked={t.tasks} set={(tasks) => set({ tasks })}>
              보전 유형도 함께 표시
            </CheckLine>
          </Field>
        </>
      )}
      {j.skill === 'guidance' && (
        <p className="g-help">
          <Info size={15} />
          설비와 알람 코드를 함께 조회합니다. 지침이 없으면 담당자 확인이 필요합니다.
        </p>
      )}
      {j.skill === 'follow' && (
        <Question
          title="결과를 어떻게 정리할까요?"
          options={{ detail: 'LOT별 조치 내역', recipe: '레시피별 요약과 조치 내역' }}
          value={t.display}
          set={choose('display')}
        />
      )}
      {j.definition &&
        g.catalog
          .find((a) => opRef(a) === j.definition.ref)
          ?.inputs.map((p) => (
            <Field title={p.label + (p.required ? ' (필수)' : '')} key={p.key}>
              {p.type === 'array' ? (
                <Inputs
                  label={p.label}
                  value={t.params[p.key] ?? p.value}
                  set={(v) => set({ params: { ...t.params, [p.key]: v } }, p.key)}
                />
              ) : (
                <Typed
                  type={p.type}
                  value={t.params[p.key] ?? p.value}
                  label={p.label}
                  set={(v) => set({ params: { ...t.params, [p.key]: v } }, p.key)}
                  placeholder={p.required ? '필수 입력' : '전체'}
                />
              )}
            </Field>
          ))}
      {api && <CustomFilter api={api} job={j} set={set} />}
      {!!candidate && !item.problem && (
        <div className="w-adjust">
          <small>작업 이름과 조건이 다릅니다. 현재 설정은 ‘{candidate}’입니다.</small>
          <button className="g-textlink" onClick={() => patch({ name: candidate })}>
            작업 이름에 반영
          </button>
        </div>
      )}
      <CheckLine checked={t.check} set={(check) => set({ check })}>
        결과를 직접 확인한 뒤 다음 작업 진행
      </CheckLine>
    </div>
  )
}
export function Totals({ item: s }) {
  const n = s.rows.length,
    bad = s.issues || 0,
    good = n - bad
  if (!n)
    return <div className="w-quiet">조건에 맞는 대상이 없습니다. 연결된 후속 조회를 생략합니다.</div>
  let facts = []
  if (s.job.skill === 'care') {
    const known = s.rows.filter((r) => r.vals.count != null)
    const some = known.filter((r) => r.vals.count > 0)
    facts = [
      ['이력 있음', some.length],
      ['이력 없음', known.length - some.length],
      ['미확인', n - known.length],
    ]
  } else
    facts = [
      ['확인 가능', good],
      ['확인 필요', bad],
    ]
  return (
    <div className="w-counts">
      <div className="w-meter" role="img" aria-label={facts.map(([k, n]) => k + ' ' + n).join(', ')}>
        {facts.map(
          ([k, v], i) =>
            v > 0 && (
              <i
                key={k}
                className={i === 0 ? 'a' : i === 1 && facts.length === 3 ? 'b' : 'c'}
                style={{ flex: v }}
              />
            ),
        )}
      </div>
      <div className="w-splits">
        {facts.map(([k, v], i) => (
          <span key={k}>
            <i className={i === 0 ? 'a' : i === 1 && facts.length === 3 ? 'b' : 'c'} />
            {k} <b>{v}</b>
          </span>
        ))}
      </div>
    </div>
  )
}
export function RecipeBreakdown({ item }) {
  if (item.job.skill !== 'follow' || !item.rows.length || item.job.settings.display !== 'recipe')
    return null
  const ids = [...new Set(item.rows.map((r) => r.vals.recipe))]
  return (
    <div className="w-recipes">
      <strong>레시피별 확인 현황</strong>
      {ids.map((id) => {
        const rows = item.rows.filter((r) => r.vals.recipe === id)
        return (
          <div key={id}>
            <b>{id}</b>
            <span>
              확인 {rows.filter((r) => !r.issue).length} / {rows.length}개
            </span>
          </div>
        )
      })}
    </div>
  )
}
export function Details({ item, patch }) {
  const j = item.job
  return (
    <details className="w-tech">
      <summary>
        <Settings2 size={15} />
        상세 업무 기능 설정
        <ChevronDown size={16} />
      </summary>
      {j.skill === 'care' && patch && (
        <Question
          title="조회 방식"
          options={{ each: '지그별로 조회', batch: '한 번에 조회' }}
          value={j.settings.strategy}
          set={(strategy) => patch({ settings: { ...j.settings, strategy } })}
          hint="조회 방식을 바꿔도 선정한 지그 수와 결과 기준은 유지됩니다."
        />
      )}
      <p>예상 API 호출 {item.calls}회 · 예시 응답 사용</p>
      {(item.pins || [])
        .filter((a) => item.requests.some((r) => r.name === a.name))
        .map((a) => (
          <div key={opRef(a)} className="w-api">
            <b>
              {a.name} · v{a.version}
            </b>
            <code>
              {a.method} {a.path}
            </code>
          </div>
        ))}
      {item.requests.length > 0 && (
        <details>
          <summary>요청별 입력과 응답 수</summary>
          {item.requests.map((r) => (
            <div className="w-api" key={r.key}>
              <code>{r.url}</code>
              <small>{r.failed ? '실패' : r.results.length + '행 반환'}</small>
            </div>
          ))}
        </details>
      )}
    </details>
  )
}
export function WorkPreview({ item, g, patch, large = false }) {
  const j = item.job,
    d = featureOf(j),
    t = j.settings
  if (item.problem) return <Warning>{item.problem}</Warning>
  if (item.skipped) return <p className="g-help">실행 조건을 충족하지 않아 건너뜁니다.</p>
  const choose = !j.source && !d.via && !!item.eligible
  const rows = choose ? item.eligible : item.rows
  const fields = large
    ? item.fields
    : item.fields.filter((f) =>
        (
          ({
            targets: ['jig', 'usage', 'state'],
            care: ['jig', 'count', 'latest', 'outcome'],
            signals: ['event', 'eq', 'code', 'level'],
            guidance: ['event', 'eq', 'step', 'outcome'],
            limits: ['lot', 'temp', 'min', 'max'],
            follow: ['lot', 'step', 'outcome'],
          })[j.skill] || item.fields.slice(0, 4).map((f) => f.key)
        ).includes(f.key),
      )
  return (
    <section className="w-output">
      <div className="g-flex">
        <strong>예상 결과</strong>
        <span className="w-total">
          {item.rows.length}
          {item.unitName}
          {!j.source && item.scanned != null ? ' / ' + item.scanned + item.unitName : ''}
        </span>
        <span className="grow" />
        {g && (
          <button className="g-textlink" onClick={() => g.show('table', { id: j.id })}>
            <Eye size={15} />
            전체 결과
          </button>
        )}
      </div>
      <p>{workSentence(item)}</p>
      {d.via && <Totals item={item} />}
      {item.issues > 0 && <Warning>담당자 확인이 필요한 대상이 {item.issues}건 있습니다.</Warning>}
      <RecipeBreakdown item={item} />
      {choose && rows.length > 0 && <small>체크를 해제하면 이 대상만 제외합니다.</small>}
      {!!rows.length && (
        <Table
          label="업무 결과 미리보기"
          fields={fields}
          rows={rows}
          leading={
            choose
              ? (r) => (
                  <input
                    type="checkbox"
                    aria-label={String(r.vals[j.definition?.identity || item.fields[0].key]) + ' 포함'}
                    checked={!t.omitted.includes(r.target)}
                    disabled={!!r.issue}
                    onChange={(e) =>
                      patch({
                        settings: {
                          ...t,
                          omitted: e.target.checked
                            ? t.omitted.filter((x) => x !== r.target)
                            : [...t.omitted, r.target],
                        },
                      })
                    }
                  />
                )
              : null
          }
        />
      )}
      {!rows.length && !d.via && <p className="w-quiet">조건에 맞는 대상이 없습니다.</p>}
    </section>
  )
}
export function Connect({ g, item, app }) {
  const original = item.job
  const list = businessList(g.doc.system, g.catalog, g.definitions)
  if (original.definition && !list.some((d) => d.id === original.definition.id))
    list.push(original.definition)
  const previous = g.plan.steps.slice(0, g.plan.steps.indexOf(item))
  const hint = offer(g, original)
  const initial = list.find((x) => x.id === (g.modal.skill || original.skill)) || hint
  const [draft, change] = useState(() =>
    original.kind === 'work' && (!initial || original.skill === initial.id)
      ? original
      : initial
        ? blueprint(original, initial, previous)
        : null,
  )
  function pick(id) {
    const d = list.find((x) => x.id === id)
    change(!d ? null : original.skill === id ? original : blueprint(original, d, previous))
  }
  const prospective = useMemo(() => {
    if (!draft) return null
    const doc = {
      ...g.doc,
      stages: g.doc.stages.map((s) => ({
        ...s,
        jobs: s.jobs.map((j) => (j.id === original.id ? draft : j)),
      })),
    }
    return compute(doc, g.catalog)
  }, [draft, g.doc, g.catalog])
  const preview = prospective?.steps.find((s) => s.job.id === original.id)
  const other = prospective?.steps.find(
    (s, i) => i > previous.length && s.problem && !g.plan.steps[i].problem,
  )
  const patch = (changeSet) => change((old) => ({ ...old, ...changeSet }))
  function apply() {
    if (!draft || preview?.problem) return
    g.update((d) => {
      d.stages[item.si].jobs[item.ji] = draft
    }, original.id)
    g.close()
    app.notify('업무 기능을 연결했습니다. 시험 실행으로 결과를 확인하세요.')
  }
  return (
    <>
      <div className="w-connectlead">
        <Glyph kind={draft?.workIcon || 'manual'} />
        <div>
          <small>선택한 작업 · {item.number}</small>
          <h3>{draft?.name || original.name}</h3>
        </div>
      </div>
      <div className="w-connect">
        <div className="w-set">
          <Field
            title="저장한 업무 기능 선택"
            extra={hint && hint.id === draft?.skill ? <span className="w-rec">추천</span> : null}
          >
            <Select
              label="업무 기능"
              value={draft?.skill || ''}
              options={[['', '업무 기능 선택'], ...list.map((d) => [d.id, d.name])]}
              onChange={pick}
            />
            <small>
              {draft
                ? featureOf(draft).short
                : '가장 가까운 기능을 선택하세요. 직접 수행하는 작업으로 남겨도 됩니다.'}
            </small>
          </Field>
          {draft && <Settings g={g} item={preview} patch={patch} previous={previous} />}
        </div>
        <div className="w-scope">
          {draft ? (
            <>
              <WorkPreview large item={preview} patch={patch} />
              {other && <Warning>{other.number} 작업의 연결도 다시 확인하세요.</Warning>}
              <Details item={preview} patch={patch} />
            </>
          ) : (
            <div className="w-optionlist">
              {list.map((d) => (
                <button key={d.id} onClick={() => pick(d.id)}>
                  <Glyph kind={d.icon} />
                  <span>
                    <strong>{d.name}</strong>
                    <small>{d.short}</small>
                  </span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          취소
        </button>
        <span className="grow" />
        <button className="btn primary" disabled={!draft || !!preview?.problem} onClick={apply}>
          <Check size={16} />
          기능 적용
        </button>
      </div>
    </>
  )
}
export function Connected({ item, g, patch, previous }) {
  const j = item.job
  return (
    <>
      <div className="w-linked">
        <CircleCheck size={17} />
        <strong>{j.workName}</strong>
        <button className="g-textlink" onClick={() => g.show('connect', { id: j.id })}>
          기능 변경
        </button>
      </div>
      <Settings g={g} item={item} previous={previous} patch={patch} />
      <WorkPreview item={item} g={g} patch={patch} />
      <Details item={item} patch={patch} />
      <button className="g-quiet" onClick={() => g.changeKind(item, 'manual')}>
        <Unlink size={14} />
        직접 수행으로 전환
      </button>
    </>
  )
}
