import { reviewSources } from '../../domain/reviewRefs.js'
import { applyPreview105, previewConflict105 } from '../../domain/graph/assumptions105.js'
import { reviewBrief } from '../review103/brief.js'
import { BriefResults, ReviewActions } from '../review103/Brief.jsx'
import { runnableGroups100 } from '../../domain/graph/free100.js'
import { Field99, Transfer99 } from '../../shared/Inputs99.jsx'
import { fileParam99, isFileCall99, exchange99 } from '../../shared/fileExchange99.js'
import { BookmarkPlus } from 'lucide-react'
import { CriteriaEditor, ExpectedDecisions } from './CriteriaEditor.jsx'
import { proposeCriterion, decisionLabel } from '../../domain/simulation/criteria.js'
import { RequestRows } from '../../shared/dataflow/Trace.jsx'
import { RunTarget } from '../../shared/RunTarget.jsx'
import { PanelHeading } from '../../shared/PanelSections.jsx'
import { trialBoard, trialStatus } from '../../domain/simulation/trialBoard.js'
import { InlineStatus } from '../../shared/InlineStatus.jsx'
import { verdictName } from '../../domain/graph/impact.js'
import { useState, useMemo, useRef, useLayoutEffect } from 'react'
import {
  Link2,
  Play,
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  GitBranch,
  History,
  ShieldCheck,
  Plus,
  X,
  TriangleAlert,
} from 'lucide-react'
import { Btn, IconBtn, Select, cls } from '../../shared/Controls.jsx'
import { Cap, TextBtn } from '../../shared/Parts.jsx'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { downloadResults } from '../../shared/sheet.js'
import { FileField } from '../../shared/FileField.jsx'
import { makeKey } from '../../domain/connections/plan.js'
import { graphChecks } from '../../domain/graph/actions.js'
import {
  sampleOutput,
  updateTrialForms,
  formsFor,
  rehearse,
  recap,
} from '../../domain/simulation/rehearsal.js'
import { boundary, entryFields } from '../../domain/graph/requestPlan.js'
import { jobOf, jobName } from '../../domain/graph/routing.js'
import { valueText } from '../../domain/connections/plan.js'

const kinds = [
  ['all', '전체 절차'],
  ['stage', '이 단계만'],
  ['job', '이 작업만'],
]
const states = [
  ['ok', '조회 성공'],
  ['empty', '결과 없음'],
  ['fail', '호출 실패'],
]
function Scope({ p, scope, change }) {
  const runnable = runnableGroups100(p)
  if (scope.kind === 'api')
    return (
      <div className="scopeBar78 single81">
        <b>이 API만 조회</b>
        <Select
          label="시험할 API"
          value={scope.connectionId}
          options={jobOf(p, scope.id).calls.map((call, i) => [call.l.id, i + 1 + '. ' + call.title])}
          onChange={(connectionId) => change({ connectionId })}
        />
      </div>
    )
  return (
    <div className="scopeBar78">
      <b>시험 범위</b>
      <Select
        className="range83"
        label="시험 범위"
        options={kinds.filter(([k]) => k !== 'stage' || runnable.length > 0)}
        value={scope.kind}
        onChange={(kind) =>
          change({
            kind,
            ...(kind === 'stage'
              ? { key: (runnable.find((s) => s.keys.includes(scope.entry)) || runnable[0])?.keys[0] }
              : {}),
          })
        }
      />
      <div className="fill" />
      {scope.kind === 'job' ? (
        <Select
          label="시험할 작업"
          value={scope.entry}
          options={p.steps.map((j) => [j.key, jobName(p, j.key)])}
          onChange={(key) => change({ key })}
        />
      ) : scope.kind === 'stage' ? (
        <Select
          label="시험할 단계"
          value={scope.entry}
          options={runnable.map((s) => [s.keys[0], s.name])}
          onChange={(key) => change({ key })}
        />
      ) : (
        <span className="scopeName78">{p.steps.length}개 작업</span>
      )}
    </div>
  )
}
// Pagination is only a rendering choice. Every row still participates in
// selection, routing and evidence. Actions refer to the original row index.
function RowWindow105({ rows, limit = 5, label, children }) {
  const [page, move] = useState(0)
  const count = Math.ceil(rows.length / limit)
  const current = Math.min(page, Math.max(0, count - 1))
  const start = current * limit
  return (
    <>
      {count > 1 && (
        <div className="rowWindow105">
          <b>전체 {rows.length}건</b>
          <Select
            label={label}
            value={String(current)}
            options={Array.from({ length: count }, (_, i) => [
              String(i),
              i * limit + 1 + '–' + Math.min(rows.length, (i + 1) * limit) + '행',
            ])}
            onChange={(v) => move(Number(v))}
          />
        </div>
      )}
      {rows.slice(start, start + limit).map((r, i) => children(r, start + i))}
    </>
  )
}
function Inputs({ p, scope, job, form, update, prior, observed }) {
  const fields = entryFields(p, job, scope)
  const empty = fields.filter(
    (f) =>
      !f.columns &&
      f.type !== 'files' &&
      f.in !== 'file' &&
      (form.values[f.id] == null || form.values[f.id] === '') &&
      ((f.example !== '' && f.example != null) || (f.sample !== '' && f.sample != null)),
  )
  function fillEmpty() {
    const values = { ...form.values }
    for (const f of empty) values[f.id] = f.example == null || f.example === '' ? f.sample : f.example
    update({ values })
  }
  return (
    <>
      {!!fields.length && (
        <section className="entryForm78">
          <Cap
            action={
              empty.length ? (
                <TextBtn icon={Plus} onClick={fillEmpty}>
                  빈칸에 연습값 넣기
                </TextBtn>
              ) : null
            }
          >
            {fields.some((f) => f.origin)
              ? scope.kind === 'api'
                ? '앞 API 대신 넣을 값'
                : '앞 작업 대신 넣을 값'
              : '시험에 넣을 값'}
          </Cap>
          {fields.some((f) => f.origin) && (
            <p className="note77">
              {scope.kind === 'api'
                ? '같은 작업의 다른 API도 호출하지 않습니다. 필요한 값만 넣으세요.'
                : '앞 작업을 실행하지 않고 여기서 입력한 값을 씁니다.'}
            </p>
          )}
          {fields.map((f) => {
            const value = form.values[f.id],
              change = (v) => update({ values: { ...form.values, [f.id]: v } })
            const equipmentCall = job.calls.find(
              (c) => c.op?.id === 'api-ees-v1-state' && c.l.inputs.device?.input === f.id,
            )
            const observedCall = observed?.calls.find((c) => c.evidence.id === equipmentCall?.l.id)
            const observedState = observedCall
              ? observedCall.failed
                ? 'EQ-FAIL'
                : !observedCall.rows.length
                  ? 'EQ-EMPTY'
                  : observedCall.rows[0]?.state === '정상'
                    ? 'EQ-0001'
                    : 'EQ-0007'
              : value
            if (
              fileParam99(f) &&
              job.calls.some((c) => isFileCall99(c.op) && (f.origin || c.l.inputs.files?.input === f.id))
            ) {
              const recipient =
                job.calls.find((c) => Object.values(c.l.inputs).some((x) => x.input === f.id)) ||
                job.calls.find((c) => isFileCall99(c.op))
              return (
                <Field99
                  key={f.id}
                  field={f}
                  value={value}
                  onChange={change}
                  receiver={recipient?.title}
                />
              )
            }
            if (f.columns || fileParam99(f))
              return (
                <FileField
                  key={f.id}
                  field={f}
                  value={value}
                  change={change}
                  tablePreview={(rows) => update({ previews: { ...form.previews, [f.id]: rows } })}
                />
              )
            return (
              <div key={f.id} className="pickValue78">
                <b>{f.name}</b>
                {f.httpInput101 && (
                  <div className="inputHint101">
                    <span>
                      {f.required ? '필수' : '선택'} · {f.wire_name} {f.hint}
                    </span>
                    {f.sampleSet101?.map(([id, text]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={value === id}
                        onClick={() => change(id)}
                      >
                        {id} · {text}
                      </button>
                    ))}
                  </div>
                )}
                {job.calls.some(
                  (c) => c.op?.id === 'api-ees-v1-state' && c.l.inputs.device?.input === f.id,
                ) && (
                  <div className="cases83" role="group" aria-label="설비 조회 조건">
                    {[
                      ['EQ-0001', '정상'],
                      ['EQ-0007', '이상'],
                      ['EQ-EMPTY', '결과 없음'],
                      ['EQ-FAIL', '호출 실패'],
                    ].map(([id, caption]) => (
                      <button
                        type="button"
                        key={id}
                        aria-pressed={observedState === id}
                        onClick={() =>
                          update({
                            values: { ...form.values, [f.id]: id },
                            calls: {
                              ...form.calls,
                              [equipmentCall.l.id]: sampleOutput(p, job, equipmentCall),
                            },
                          })
                        }
                      >
                        {caption}
                      </button>
                    ))}
                  </div>
                )}
                <ParamValue
                  p={{
                    ...f,
                    type: { text: 'string', list: 'array', json_object: 'object' }[f.type] || f.type,
                  }}
                  value={value}
                  onChange={change}
                  label={f.name}
                />
              </div>
            )
          })}
        </section>
      )}
      {job.calls.map((c) => {
        const a = form.calls[c.l.id]
        if (isFileCall99(c.op))
          return (
            <div className="probe99" key={c.l.id}>
              <b>{c.title} · POST</b>
              <p>
                시험을 누르면{' '}
                {Object.values(c.l.inputs).some((s) => s.result && s.result.field === 'report')
                  ? '앞에서 받은 파일'
                  : '첨부한 파일'}
                로 모의 API를 호출해요.
              </p>
              <small>응답 · {c.fields.map((f) => f.label).join(' · ')}</small>
            </div>
          )
        const previous = prior?.get(makeKey(job.key, c.l.id))
        const usePrevious = previous && previous.requests?.length === 1 && previous.items.length <= 500
        const outcome = observed?.calls.find((x) => x.evidence.id === c.l.id)
        const sample = sampleOutput(p, job, c, scope)
        const origin =
          a.source === 'saved96'
            ? '저장한 모의 응답'
            : a.source === 'fixture'
              ? c.op?.lesson101
                ? '입력에 따른 모의 응답'
                : c.op?.http101
                  ? '고정 응답 예시'
                  : '등록한 예시 응답'
              : a.source === 'pinned'
                ? '고정한 시험 조회 결과'
                : a.fromPreview105
                  ? '경로 미리보기에서 가져온 값'
                  : '직접 설정한 가정값'
        const write = (part) =>
          update({ calls: { ...form.calls, [c.l.id]: { ...a, fromPreview105: false, ...part } } })
        return (
          <section className="responseForm78" key={c.l.id}>
            <div className="trialSource83">
              <strong>{c.title}</strong>
              <Select
                label={c.title + ' 시험 자료'}
                value={a.source || 'fixture'}
                options={[
                  ...(sample.source === 'fixture'
                    ? [
                        [
                          'fixture',
                          c.op?.lesson101
                            ? '입력에 따른 모의 응답'
                            : c.op?.http101
                              ? '고정 응답 예시'
                              : '등록한 예시 응답',
                        ],
                      ]
                    : []),
                  ...(a.batches96 ? [['saved96', '저장한 모의 응답']] : []),
                  ...(usePrevious ? [['pinned', '최근 시험 조회값 고정']] : []),
                  ['custom', '가정값 직접 설정'],
                ]}
                onChange={(source) => {
                  let next
                  if (source === 'pinned')
                    next = {
                      source,
                      rows: previous.items.map((x) => x.row),
                      state: previous.items.length ? 'ok' : 'empty',
                    }
                  else if (source === 'fixture' || a.source === 'pinned') next = { ...sample, source }
                  else if (source === 'saved96') next = { ...a, source, state: 'ok' }
                  else
                    next = {
                      source,
                      state: outcome?.failed
                        ? 'fail'
                        : outcome?.batches96?.[0]?.rows?.length || outcome?.rows.length
                          ? 'ok'
                          : 'empty',
                      rows: outcome?.batches96?.[0]?.rows?.length
                        ? outcome.batches96[0].rows
                        : outcome?.rows?.length
                          ? outcome.rows
                          : a.rows.length
                            ? a.rows
                            : [{}],
                    }
                  update({ calls: { ...form.calls, [c.l.id]: next } })
                }}
              />
              {outcome && (
                <p className={a.source === 'custom' ? 'assumption83' : ''}>
                  {origin} · {outcome.failed ? '호출 실패' : outcome.rows.length + '건'}
                  {outcome.rows[0] && (
                    <small>
                      {c.fields
                        .slice(0, 4)
                        .map((f) => f.label + ' ' + valueText(outcome.rows[0][f.path]))
                        .join(' · ')}
                    </small>
                  )}
                  {a.source === 'saved96' ? (
                    <small>이 조건으로 저장한 응답입니다. 입력을 바꾸면 새 시험 자료를 사용합니다.</small>
                  ) : (
                    (a.source !== 'fixture' || (c.op?.http101 && !c.op.lesson101)) && (
                      <small>입력값을 바꿔도 이 응답은 고정됩니다.</small>
                    )
                  )}
                </p>
              )}
            </div>
            {a.source === 'custom' && (
              <>
                <div className="row77 wrap77">
                  <b>모의 응답{job.calls.length > 1 ? ' · ' + c.title : ''}</b>
                  {a.state === 'ok' && a.rows.length < 20 && (
                    <TextBtn
                      icon={Plus}
                      onClick={() => write({ rows: [...a.rows, { ...a.rows.at(-1) }] })}
                    >
                      응답 행 추가
                    </TextBtn>
                  )}
                </div>
                <Select
                  label={c.title + ' 모의 응답'}
                  options={states}
                  value={a.state}
                  onChange={(state) => write({ state })}
                />
                {a.state === 'ok' && (
                  <>
                    <RowWindow105 rows={a.rows} label={c.title + ' 가정값 행 범위'}>
                      {(row, i) => (
                        <div
                          key={i}
                          className={cls('parameterPair78', c.fields.length === 3 && 'triples78')}
                        >
                          {c.fields.map((f) => (
                            <div key={f.key} className="pickValue78">
                              <b>{f.label}</b>
                              <ParamValue
                                p={{ ...f, name: f.key }}
                                label={f.label + ' 모의 결과 ' + (i + 1) + '행'}
                                value={row[f.key]}
                                onChange={(v) =>
                                  write({
                                    rows: a.rows.map((r, n) => (n === i ? { ...r, [f.key]: v } : r)),
                                  })
                                }
                              />
                            </div>
                          ))}
                          {a.rows.length > 1 && (
                            <IconBtn
                              icon={X}
                              small
                              label={i + 1 + '행 삭제'}
                              onClick={() => write({ rows: a.rows.filter((_, n) => n !== i) })}
                            />
                          )}
                        </div>
                      )}
                    </RowWindow105>
                  </>
                )}
              </>
            )}
          </section>
        )
      })}
      {!job.calls.length && (
        <p className="note77">{job.node.instructions || '담당자가 직접 처리할 작업입니다.'}</p>
      )}
    </>
  )
}
function Timeline({ p, scope, trace, preview, index, select }) {
  const Body = preview ? 'div' : 'button'
  return (
    <div className={cls('timeline78', preview && 'preview78')}>
      <Cap
        icon={preview ? GitBranch : History}
        action={<span className="note77">작업 {trace.steps.length}개</span>}
      >
        {preview ? '예상 경로' : '시험한 작업'}
      </Cap>
      <ol className="steps78" aria-label={preview ? '예상 경로' : '시험한 작업 목록'}>
        {trace.steps.map((item, i) => (
          <li
            key={item.key}
            className={cls(
              'traceMark78',
              item.state === 'empty' ? 'noRows78' : item.state,
              !preview && index === i && 'chosen78',
            )}
          >
            <Body
              {...(preview
                ? {}
                : { type: 'button', 'aria-pressed': index === i, onClick: () => select(i) })}
            >
              <span className="dot78">
                {preview ? (
                  i + 1
                ) : item.state === 'fail' ? (
                  <TriangleAlert size={13} />
                ) : (
                  <Check size={14} />
                )}
              </span>
              <span className="timelineText78">
                <b>{jobName(p, item.key)}</b>
                <small>
                  {trace.waiting === item.key
                    ? '담당자 확인 대기'
                    : item.state === 'fail'
                      ? '호출 실패'
                      : item.state === 'empty'
                        ? '결과 없음'
                        : item.edge?.text || '입력 확인'}
                  {item.fields?.length > 0 && (
                    <em>
                      <Link2 size={13} aria-hidden="true" />
                      {item.fields.join(' · ')}{' '}
                      {preview || trace.outside === item.edge.to ? '전달 예정' : '전달'}
                    </em>
                  )}
                </small>
              </span>
            </Body>
          </li>
        ))}
        {!!trace.outside && (
          <li className="traceMark78 pending78">
            <div>
              <span className="dot78">
                <ArrowRight size={14} />
              </span>
              <span className="timelineText78">
                <b>{jobName(p, trace.outside)}</b>
                <small>다음 예정 · 시험 범위 밖</small>
              </span>
            </div>
          </li>
        )}
      </ol>
      {trace.issue && (
        <p className="bad77" role="alert">
          {trace.issue}
        </p>
      )}
      <p className="scopeHint78">
        {scope.kind === 'api'
          ? '선택한 API만 시험합니다. 작업을 완료하거나 다음 작업으로 넘어가지 않습니다.'
          : scope.kind === 'job'
            ? '선택한 작업 한 개만 시험합니다. 앞뒤 작업은 실행하지 않습니다.'
            : scope.kind === 'stage'
              ? '선택한 단계 안에서만 진행합니다.'
              : '조건에 맞는 경로 하나만 진행합니다.'}
      </p>
    </div>
  )
}
function Values({ row, fields }) {
  return (
    <dl className="values78">
      {Object.entries(row).map(([key, v]) => (
        <div key={key}>
          <dt>{fields?.find((f) => f.key === key || f.name === key)?.label || key}</dt>
          <dd>
            {Array.isArray(v) && v.some((x) => x?.name) ? v.map((x) => x.name).join(' · ') : valueText(v)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
function Detail({ p, item, note, write, marked, mark, form, trace, select }) {
  const j = jobOf(p, item.key)
  const brief = reviewBrief(p, item.key, { trace })
  const previousIndex = trace.steps.indexOf(item) - 1
  const previous = trace.steps[previousIndex]
  const canInspectPrevious =
    item.wait &&
    previous?.calls.length > 0 &&
    previous.edge?.to === item.key &&
    !jobOf(p, previous.key)?.node.local_result
  return (
    <div className="detail78">
      <h3>{jobName(p, item.key)}</h3>
      {brief ? (
        <BriefResults
          brief={brief}
          inspect={(e, v) => select(trace.steps.findIndex((t) => t.key === v.job))}
        />
      ) : (
        canInspectPrevious && (
          <TextBtn onClick={() => select(previousIndex)}>
            {jobName(p, previous.key)} · {previous.edge.text} · 입출력 보기
          </TextBtn>
        )
      )}
      {item.calls.map((c, i) => (
        <section key={i} className="simEvidence">
          <Cap>
            {c.title} · 모의 호출 {c.inputs.length}회
          </Cap>
          {c.inputs.length > 1 ? (
            <RequestRows call={c.evidence} />
          ) : (
            <>
              <b>사용한 입력</b>
              {c.inputs.map((r, n) => (
                <Values key={n} row={r} fields={c.op.inputs} />
              ))}
              <b>
                {c.failed
                  ? '호출 실패'
                  : c.evidence?.received > c.rows.length
                    ? '조회 ' + c.evidence.received + '건 · 선별 후 ' + c.rows.length + '건'
                    : '받은 결과 · ' + c.rows.length + '건'}
              </b>
              <RowWindow105 rows={c.rows} limit={10} label={c.title + ' 받은 결과 행 범위'}>
                {(r, n) => (
                  <div key={n}>
                    {c.rows.length > 1 && <small>{n + 1}번째 결과</small>}
                    <Values row={r} fields={c.fields} />
                  </div>
                )}
              </RowWindow105>
            </>
          )}
        </section>
      ))}
      {item.calls.length > 0 && (
        <TextBtn
          onClick={() =>
            downloadResults(
              item.calls.map((c) => c.evidence),
              j.node,
              form.values,
              form.previews,
              true,
            )
          }
        >
          모의 결과 엑셀로 받기
        </TextBtn>
      )}
      {item.wait && (
        <div className="manualStep78">
          {(!brief || item.checked) && (
            <Cap icon={ShieldCheck}>
              {item.edge?.text === '확인 불가'
                ? '미점검 · 확인 불가'
                : item.checked
                  ? '확인 완료'
                  : '담당자 확인'}
            </Cap>
          )}
          {j.node.route?.judge && !item.checked && (
            <p className="verdictHint82">아래에서 판정을 골라 해당 경로를 시험하세요.</p>
          )}
          {brief ? (
            <ReviewActions
              brief={brief}
              trial
              checks={graphChecks(j.node)}
              ids={marked}
              check={mark}
              note={note ?? brief.note}
              write={write}
              busy={!!item.checked}
              required={item.proofRequired}
            />
          ) : (
            <>
              {item.proofRequired && !item.checked && (
                <div className="sourceGap105">
                  {previous?.state === 'fail'
                    ? '이전 API 호출이 실패했어요. '
                    : previous?.state === 'empty'
                      ? '이전 API의 결과가 없어요. '
                      : ''}
                  직접 확인한 근거를 메모해야 진행할 수 있어요.
                </div>
              )}
              <p>
                {j.node.confirmation_notes ||
                  j.node.instructions ||
                  (!item.proofRequired && '결과를 확인한 후 진행하세요.')}
              </p>
              {graphChecks(j.node).map((check) => (
                <label className="check78" key={check.id}>
                  <input
                    type="checkbox"
                    disabled={item.checked}
                    checked={marked.includes(check.id)}
                    onChange={(e) =>
                      mark(
                        e.target.checked ? [...marked, check.id] : marked.filter((t) => t !== check.id),
                      )
                    }
                  />
                  {check.name || check.title || check.label || check.id}
                </label>
              ))}
              <label className="note86" htmlFor="memo-trial86">
                확인 메모 {item.proofRequired ? '(필수)' : '(선택)'}
              </label>

              <textarea
                className="field-input"
                id="memo-trial86"
                aria-label="시험 확인 의견"
                placeholder={
                  item.proofRequired
                    ? '확인 근거나 인계 내용을 적어 주세요.'
                    : '확인한 내용을 적어 주세요.'
                }
                value={note || ''}
                onChange={(e) => write(e.target.value)}
                disabled={item.checked}
              />
            </>
          )}
          {!item.checked && (
            <small className="memo83">확인할 수 없으면 사유를 적고 ‘확인 불가’를 선택하세요.</small>
          )}
        </div>
      )}
      <div className="simRoute">
        <b>
          {item.state === 'fail'
            ? '호출 실패'
            : item.state === 'empty'
              ? '결과 없음'
              : item.wait && !item.checked
                ? '확인 후'
                : item.edge?.text}
        </b>
        {item.edge?.kind !== 'wait' &&
          (item.edge?.kind !== 'end' ||
            ['fail', 'empty'].includes(item.state) ||
            (item.wait && !item.checked)) && (
            <>
              <ArrowRight size={15} />
              {jobName(p, item.edge?.to)}
            </>
          )}
      </div>
      {!!item.scope && item.fields?.length > 0 && (
        <p className="note77">
          조건 일치 {item.scope.matching}건 · {item.scope.only ? '일치만' : '전체'} {item.scope.sent}건
          전달
        </p>
      )}
      {!!item.fields?.length && <p className="note77">전달할 결과 · {item.fields.join(' · ')}</p>}
    </div>
  )
}

function InlineTrial({ title, target, subtitle, close, foot, children, context }) {
  return (
    <aside
      className="inspector79 side80 trial81 inspector85 scope96"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <PanelHeading
        tag={title}
        title={target || title}
        meta="모의 시험"
        close={close}
        closeLabel="시험 창 닫기"
      />
      {context && <RunTarget trial fields={context.fields} values={context.values} />}
      <div className="runBody78 scroll" key={title}>
        {subtitle && <p className="hint81">{subtitle}</p>}
        {children}
      </div>
      <div className="winFoot77">{foot}</div>
    </aside>
  )
}
export function Trial({
  p,
  initial,
  close,
  real,
  errors,
  remember,
  selected,
  onTrace,
  sandbox,
  prior,
  inputTrial105,
  reviewTrial,
  saveCriterion,
  backToCriteria,
  criteriaDirty,
  criterionSource,
}) {
  const [running99, run99] = useState(false)
  const [warning99, warn99] = useState('')
  const [transfers99, received99] = useState([])
  const [criteriaDraft, setCriteriaDraft] = useState(null)
  const [criteriaError, setCriteriaError] = useState('')
  const [trialChanged, setTrialChanged] = useState(false)
  const [assumedDecisions, setAssumedDecisions] = useState(initial.seed96?.approved || {})
  const [pick, setPick] = useState(() => {
    const { preview105, ...pick } = initial
    return pick
  })
  // A valid in-memory rehearsal can seed this rehearsal only. Never write
  // trial values onto the definition, a publication or a run.
  function newForms105(pick, carry) {
    const initialValues = formsFor(p, pick)
    for (const job of p.steps) {
      const form = initialValues[job.key]
      if (!form) continue
      for (const c of job.calls) {
        const temp = inputTrial105?.get(makeKey(job.key, c.l.id))
        const priorValues =
          prior?.get(makeKey(job.key, c.l.id))?.trial ??
          (temp?.id === c.op?.id && temp?.version === c.op?.version ? temp?.trial : null)
        if (!priorValues) continue
        for (const [name, src] of Object.entries(c.l.inputs || {})) {
          if (!src.input || src.shared || src.table || !Object.hasOwn(form.values, src.input)) continue
          const field = c.op?.inputs.find((p) => p.name === name)
          if (field && field.in !== 'file' && Object.hasOwn(priorValues, name)) {
            form.values[src.input] = structuredClone(priorValues[name])
            ;(form.privateInputs ??= []).push(src.input)
          }
        }
      }
    }
    if (carry)
      for (const [key, form] of Object.entries(initialValues)) {
        const before = carry[key]
        if (!before) continue
        for (const id of Object.keys(form.values))
          if (Object.hasOwn(before.values, id)) form.values[id] = before.values[id]
        for (const [id, a] of Object.entries(before.calls)) {
          if (form.calls[id] && a.source === 'custom' && !a.batches99) form.calls[id] = a
        }
      }
    return initialValues
  }
  const [forms, set] = useState(
    () => initial.seed96?.forms || applyPreview105(p, newForms105(initial), initial.preview105),
  )
  const [report, show] = useState(false)
  const [approved, approve] = useState(initial.seed96?.approved || {})
  const [notes, write] = useState({})
  const [ticks, tick] = useState({})
  const [index, select] = useState(0)
  const top = useRef(null)
  const scope = useMemo(() => boundary(p, pick), [p, pick])
  const trace = useMemo(() => rehearse(p, pick, forms, approved), [p, pick, forms, approved])
  const missingPrior =
    scope.kind === 'job' &&
    scope.list.some(
      (j) =>
        reviewSources(j.node).some((r) => !scope.keys.has(r.job_id)) ||
        j.node.route?.rules?.some((r) => r.rhs?.job_id && !scope.keys.has(r.rhs.job_id)),
    )
  const conflict = scope.kind === 'all' && previewConflict105(p, trace, initial.preview105)
  const requested = pick.scenario && trace.steps.find((i) => i.key === pick.key)
  const different = requested?.edge && requested.edge.id !== pick.scenario
  const step = trace.steps[index] || trace.steps[0]
  const waiting = trace.waiting
  const error = errors.find((e) => !e.id || scope.keys.has(e.id))?.message || trace.issue
  const reusingTrial = !!initial.seed96 && !trialChanged
  const privateTrial = trace.pinned || trace.steps.some((t) => forms[t.key]?.privateInputs)
  function replacePrivateValues() {
    const examples = formsFor(p, pick)
    let next = forms
    for (const job of scope.list) {
      const form = next[job.key]
      const pinned = Object.keys(form.calls).filter((id) => form.calls[id].source === 'pinned')
      if (!form.privateInputs && !pinned.length) continue
      // Preserve unrelated manual assumptions and edited response rows.
      const clean = { privateInputs: false, previews: {} }
      if (form.privateInputs) {
        clean.values = { ...form.values }
        for (const field of form.privateInputs) clean.values[field] = examples[job.key].values[field]
      }
      if (pinned.length) {
        clean.calls = { ...form.calls }
        for (const id of pinned) clean.calls[id] = examples[job.key].calls[id]
      }
      next = updateTrialForms(p, scope, next, job, clean)
    }
    reset()
    set(next)
    setTrialChanged(true)
    setAssumedDecisions({})
    approve({})
  }
  function proposeCheck() {
    try {
      const proposal = proposeCriterion(p, pick, forms, approved, trace)
      setCriteriaError('')
      setCriteriaDraft(proposal)
    } catch (e) {
      setCriteriaError(e.message)
    }
  }
  function change(part) {
    setTrialChanged(true)
    setAssumedDecisions({})
    setCriteriaError('')
    const next = { ...pick, scenario: '', ...part }
    setPick(next)
    set(newForms105(next, forms))
    approve({})
    write({})
    tick({})
    select(0)
  }
  function reset() {
    warn99('')
    received99([])
    setCriteriaError('')
    approve(assumedDecisions)
    write({})
    tick({})
    select(0)
    show(false)
  }
  async function complete(which) {
    if (running99) return
    let revised = forms
    let current = rehearse(p, pick, forms, which)
    const results = []
    // Only the explicitly requested mock trial can consume the file. Recompute
    // after each response so a branch, a filter or a repeat uses the new data.
    if (scope.list.some((job) => job.calls.some((c) => isFileCall99(c.op)))) {
      run99(true)
      warn99('')
      try {
        for (const job of scope.list)
          for (const c of job.calls) {
            if (!isFileCall99(c.op)) continue
            const item = current.steps
              .find((s) => s.key === job.key)
              ?.calls?.find((a) => a.evidence.id === c.l.id)
            if (!item?.inputs?.length) continue
            const batches99 = []
            const records = []
            for (const values of item.inputs) {
              const { row, transfer } = await exchange99(c.op, values)
              batches99.push({ rows: [row] })
              records.push({ transfer99: transfer })
            }
            const before = revised[job.key]
            const answer = { ...before.calls[c.l.id], batches99 }
            revised = {
              ...revised,
              [job.key]: { ...before, calls: { ...before.calls, [c.l.id]: answer } },
            }
            results.push({ name: c.title, requests: records })
            current = rehearse(p, pick, revised, which)
          }
        received99(results)
        set(revised)
      } catch (e) {
        warn99(e.message || '파일을 다시 확인하세요.')
        return
      } finally {
        run99(false)
      }
    }
    approve(which)
    if (current.issue) {
      show(false)
      return
    }
    select(current.waiting ? current.steps.length - 1 : 0)
    show(true)
    if (!current.waiting) remember(recap(p, scope, current))
  }
  useLayoutEffect(() => {
    // Wait for the graph and inspector to commit the same trace. A synchronous
    // scroll here forces layout for the outgoing graph before onTrace runs.
    const container = top.current?.parentElement
    if (!container) return
    const frame = requestAnimationFrame(() => container.scrollTo(0, 0))
    return () => cancelAnimationFrame(frame)
  }, [report, index])
  const label = scope.kind === 'api' ? '이 API만' : kinds.find((x) => x[0] === scope.kind)[1]
  const status = trialStatus(p, trace)
  const person = jobOf(p, waiting)?.node
  const decisionBrief = waiting && reviewBrief(p, waiting, { trace })
  const checkedNote = waiting ? (notes[waiting] ?? decisionBrief?.note ?? '') : ''
  const ask =
    person &&
    (((trace.steps.at(-1)?.proofRequired || decisionBrief?.fallback) && !checkedNote.trim()) ||
      graphChecks(person).some((check) => !ticks[waiting]?.includes(check.id)))
  const update = (job, patch) => {
    warn99('')
    // Never carry a human answer into a different path.
    setTrialChanged(true)
    if (Object.keys(assumedDecisions).length) {
      const keep = Object.fromEntries(
        Object.entries(assumedDecisions).filter(([key]) => p.byId.get(key)?.index < job.index),
      )
      setAssumedDecisions(keep)
      approve(keep)
    }
    setCriteriaError('')
    set((prev) => updateTrialForms(p, scope, prev, job, patch))
  }
  const setAssumedDecision = (job, v) => {
    setTrialChanged(true)
    const assumptions = Object.fromEntries(
      Object.entries(assumedDecisions).filter(([key]) => p.byId.get(key)?.index < job.index),
    )
    if (v) assumptions[job.key] = v
    setAssumedDecisions(assumptions)
    approve(assumptions)
  }
  useLayoutEffect(() => {
    if (!report || !selected) return
    const i = trace.steps.findIndex((step) => step.key === selected.key)
    if (i >= 0) select(i)
  }, [selected])
  useLayoutEffect(() => {
    if (report && waiting && top.current?.parentElement) top.current.parentElement.scrollTop = 0
  }, [report, waiting, step?.key])
  useLayoutEffect(() => {
    onTrace?.(trialBoard(p, scope, trace, report, step, label))
  }, [report, trace, scope, step])
  if (criteriaDraft)
    return (
      <CriteriaEditor
        p={p}
        initial={criteriaDraft}
        dirty={criteriaDirty}
        from={criterionSource}
        save={saveCriterion}
        cancel={() => setCriteriaDraft(null)}
      />
    )
  const assigned = report && step && jobOf(p, step.key)?.node?.context_input
  const target = assigned && scope.list.find((j) => j.key === assigned.job_id)
  return (
    <InlineTrial
      title={report ? '시험 결과' : '시험 실행'}
      target={scope.title}
      context={
        report &&
        scope.list[0] &&
        (target
          ? {
              fields: entryFields(p, target, scope).filter((f) => f.id === assigned.input),
              values: forms[target.key]?.values || {},
            }
          : {
              fields: entryFields(p, scope.list[0], scope),
              values: forms[scope.list[0].key]?.values || {},
            })
      }
      subtitle={
        report
          ? ''
          : reusingTrial
            ? '가정한 입력과 응답으로 한 번 시험합니다.'
            : initial.add96
              ? '상황을 정해 시험한 뒤, 결과에서 지킬 기준을 선택하세요.'
              : '한 번 실행해 보고, 다음에도 지킬 기준을 결과에서 선택하세요.'
      }
      icon={report ? History : Play}
      size="lg"
      bodyClass="runBody78"
      quiet
      close={close}
      foot={
        <>
          {report ? (
            <Btn icon={RotateCcw} onClick={reset}>
              다시 시험
            </Btn>
          ) : (
            <Btn className="flat" onClick={initial.return96 ? backToCriteria : close}>
              {initial.return96 ? '비교 결과로' : '편집으로'}
            </Btn>
          )}
          <span className="fill" />
          {!report && (
            <>
              <span className="estimate78">모의 호출 {trace.calls}회 예상</span>
              <Btn primary icon={Play} disabled={!!error || running99} onClick={() => complete(approved)}>
                {label} 시험
              </Btn>
            </>
          )}
          {report &&
            (waiting ? (
              step.key === waiting ? (
                <>
                  {person?.route?.judge ? (
                    <>
                      {['completed', 'action_required'].map((v, i) => (
                        <Btn
                          key={v}
                          primary={!i}
                          icon={Check}
                          onClick={() => complete({ ...approved, [waiting]: v })}
                          disabled={!!ask}
                        >
                          {verdictName(person, v)}
                        </Btn>
                      ))}
                    </>
                  ) : (
                    <Btn
                      primary
                      icon={Check}
                      onClick={() => complete({ ...approved, [waiting]: true })}
                      disabled={!!ask}
                    >
                      확인 완료
                    </Btn>
                  )}
                  <Btn
                    disabled={!notes[waiting]?.trim() || notes[waiting] === decisionBrief?.note}
                    title="확인할 수 없다면 사유를 적고 종료하세요"
                    onClick={() => complete({ ...approved, [waiting]: 'unchecked' })}
                  >
                    확인 불가
                  </Btn>
                </>
              ) : (
                <Btn primary icon={ShieldCheck} onClick={() => select(trace.steps.length - 1)}>
                  담당자 확인으로 돌아가기
                </Btn>
              )
            ) : (
              <>
                <Btn icon={ArrowLeft} onClick={close}>
                  편집으로 돌아가기
                </Btn>
                {scope.kind === 'all' && !sandbox && (
                  <Btn primary icon={Check} onClick={reviewTrial}>
                    게시 검토
                  </Btn>
                )}
              </>
            ))}
        </>
      }
    >
      <div className="runRoot78" ref={top}>
        {!report ? (
          <>
            <Scope {...{ p, scope, change }} />
            {missingPrior && (
              <div className="prior105">
                <strong>이 작업만 시험하면 이전 조회값이 없어요.</strong>
                <button type="button" onClick={() => change({ kind: 'all', key: p.steps[0].key })}>
                  이전 조회부터 시험하기 <ArrowRight size={15} />
                </button>
              </div>
            )}
            {initial.preview105 && !trialChanged && !conflict && (
              <div className="linkScope96 previewNotice105">
                <span>경로 미리보기의 가정값을 가져왔어요. 확인 작업에서는 직접 판단하세요.</span>
              </div>
            )}
            {conflict && (
              <div role="status" className="linkScope96 previewNotice105 mismatched_rows">
                <b>{conflict.message}</b>
                <span>
                  {conflict.name}
                  {conflict.expected ? ' · ' + conflict.expected + ' → ' + conflict.current : ''}
                </span>
                <small>시험은 현재 입력과 응답을 기준으로 진행해요.</small>
              </div>
            )}
            {reusingTrial && (
              <div className="linkScope96">
                <span>시뮬레이션에서 가져온 상황</span>
                <b>{initial.seed96.title}</b>
                {Object.keys(assumedDecisions).length > 0 && (
                  <small>담당자 판단도 가정합니다. 실제 확인은 기록되지 않습니다.</small>
                )}
              </div>
            )}
            <div className="setupSplit78">
              <div className="trialInputs78">
                {trace.steps.map(({ key }, i) => {
                  const job = scope.kind === 'api' ? scope.list[0] : jobOf(p, key)
                  const inputs = (
                    <Inputs
                      prior={prior}
                      observed={trace.steps[i]}
                      {...{
                        p,
                        job,
                        scope,
                        form: forms[key],
                        update: (part) => update(job, part),
                      }}
                    />
                  )
                  if (!job.calls.length && !job.node.inputs?.length && trace.steps[i].wait) return null
                  return i ? (
                    <details
                      className="moreMocks78"
                      key={key}
                      open={!!trace.issue && i === trace.steps.length - 1}
                    >
                      <summary>
                        {jobName(p, key)} · {job.calls.length ? '입력과 모의 응답' : '담당자 확인'}
                      </summary>
                      {inputs}
                    </details>
                  ) : (
                    <div className="trialInputsFirst" key={key}>
                      {inputs}
                    </div>
                  )
                })}
                {scope.kind !== 'api' && trace.steps.some((s) => s.wait) && (
                  <div className="people96">
                    <div>
                      <b>담당자 확인 가정</b>
                      <span>선택</span>
                    </div>
                    {trace.steps
                      .filter((t) => t.wait)
                      .map((t) => (
                        <ExpectedDecisions
                          key={t.key}
                          job={p.byId.get(t.key)}
                          value={assumedDecisions[t.key]}
                          change={(v) => setAssumedDecision(p.byId.get(t.key), v)}
                        />
                      ))}
                    <small>
                      {Object.keys(assumedDecisions).length
                        ? '가정한 판단은 시험에서만 사용합니다.'
                        : '확인 전에는 해당 작업에서 멈춥니다.'}
                    </small>
                  </div>
                )}
                {different && (
                  <p className="bad77" role="status">
                    현재 모의 응답은 선택한 경로와 다릅니다. 예상 경로를 보며 응답과 조건 순서를
                    확인하세요. 결과가 0건이면 ‘결과 없음’으로 진행합니다.
                  </p>
                )}
                {warning99 && (
                  <p role="alert" className="bad77">
                    {warning99}
                  </p>
                )}
                {!!error && error !== trace.issue && (
                  <p className="bad77" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <Timeline {...{ p, scope, trace }} preview />
            </div>
            {!sandbox && (
              <details className="draftWalk83">
                <summary>등록한 API로 직접 시험하려면</summary>
                <p>
                  저장한 초안에서 선택한 범위만 시험합니다. 실제 API를 호출하며 팀의 실행 기록에는 남지
                  않습니다.
                </p>
                <Btn
                  disabled={!!errors.length}
                  onClick={() =>
                    real(
                      scope.kind === 'all'
                        ? undefined
                        : {
                            kind: scope.kind,
                            id: scope.id,
                            ...(scope.kind === 'api' ? { connection_id: scope.connectionId } : {}),
                          },
                    )
                  }
                >
                  실제 조회 준비
                </Btn>
              </details>
            )}
          </>
        ) : (
          <>
            <div
              className={cls(
                'runStats78',
                waiting
                  ? 'wait'
                  : status === '시험 완료' || status === '대체 확인 완료'
                    ? 'done'
                    : 'fail',
              )}
              role="status"
            >
              <b>{status}</b>
              <small>
                {transfers99.length
                  ? '파일 송수신 시험'
                  : trace.assumption
                    ? '가정값 포함'
                    : trace.pinned
                      ? '고정 응답 포함'
                      : '등록한 예시 응답'}
              </small>
              <span>
                {scope.title} · 작업 {trace.steps.length}개 · 모의 호출 {trace.calls}회
              </span>
            </div>
            {saveCriterion && (
              <div className="saveTrial96">
                {privateTrial ? (
                  <>
                    <button type="button" onClick={replacePrivateValues}>
                      <RotateCcw size={16} />
                      연습값으로 다시 시험
                    </button>
                    <small>
                      최근 시험 조회의 입력과 응답은 공유하지 않습니다. 연습값으로 바꾸고 담당자 확인을
                      다시 정하세요.
                    </small>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={proposeCheck}>
                      <BookmarkPlus size={16} />
                      검증 기준 만들기
                    </button>
                    <small>
                      {waiting
                        ? '현재 확인 대기까지 저장할 수 있어요.'
                        : '절차를 바꾼 뒤 같은 상황으로 비교합니다.'}
                    </small>
                  </>
                )}
                {criteriaError && (
                  <p className="error96" role="alert">
                    {criteriaError}
                  </p>
                )}
              </div>
            )}
            {Object.keys(assumedDecisions).length > 0 && (
              <div className="assumed96">
                {trace.steps
                  .filter((t) => t.wait && t.checked && assumedDecisions[t.key])
                  .map((t) => (
                    <span key={t.key}>
                      {p.byId.get(t.key).no} {decisionLabel(p.byId.get(t.key), assumedDecisions[t.key])}{' '}
                      가정
                    </span>
                  ))}
              </div>
            )}
            <div className={cls('resultSplit78', waiting && 'manualSplit103')}>
              <Transfer99 calls={transfers99} />
              <Timeline {...{ p, scope, trace, index, select }} />
              <Detail
                select={select}
                trace={trace}
                p={p}
                item={step}
                form={forms[step.key]}
                marked={ticks[step.key] || []}
                mark={(v) => tick({ ...ticks, [step.key]: v })}
                note={notes[step.key]}
                write={(v) => {
                  write({ ...notes, [step.key]: v })
                  if (step.key === waiting && decisionBrief) tick({ ...ticks, [step.key]: [] })
                }}
              />
            </div>
          </>
        )}
      </div>
    </InlineTrial>
  )
}

export function TrialHistory({ items, close, start }) {
  const status = { ok: '성공', manual: '확인', empty: '결과 없음', fail: '호출 실패' }
  return (
    <InlineStatus
      icon={History}
      title="시험 기록"
      close={close}
      tag="이 탭에만 기록"
      footer={
        <>
          <Btn className="flat" onClick={close}>
            닫기
          </Btn>
          <span className="fill" />
          <Btn primary icon={Play} onClick={start}>
            시험 실행
          </Btn>
        </>
      }
    >
      {!items.length && <p className="note77">아직 이 절차에서 마친 모의 시험이 없습니다.</p>}
      {items.map((item, i) => (
        <section className="trialLine78" key={i}>
          <Cap action={<span className="note77">{item.at}</span>}>{item.scope}</Cap>
          <p>
            {item.source}
            {item.incomplete
              ? ' · ' + (item.endLabel || '미확인') + ' 종료'
              : item.recovered
                ? ' · 대체 확인'
                : ''}{' '}
            · 작업 {item.tasks.length}개 · 모의 호출 {item.calls}회 · 결과 전달 {item.transferred}개
          </p>
          <div>
            {item.tasks.map((task) => (
              <span key={task.no}>
                {task.no} {status[task.state]}
                {task.checked && task.state !== 'manual' ? ' · 확인 완료' : ''}
                {task.to ? ' → ' : task.outside ? ' · 다음 작업은 시험 범위 밖' : ''}
              </span>
            ))}
          </div>
        </section>
      ))}
      <p className="note77">파일 이름, 입력값, 응답 내용과 확인 의견은 기록에 남기지 않습니다.</p>
    </InlineStatus>
  )
}
