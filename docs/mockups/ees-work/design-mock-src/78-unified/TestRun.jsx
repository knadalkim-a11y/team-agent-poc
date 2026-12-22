import { useState, useRef, useLayoutEffect, useMemo } from 'react'
import {
  Play,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  Workflow,
  Layers,
  Box,
  GitBranch,
  ChevronRight,
  Square,
  CircleCheck,
  TriangleAlert,
  Link2,
  Unlink,
  FileUp,
  FileSpreadsheet,
  Download,
  ShieldCheck,
  Settings2,
  Clock,
  RefreshCw,
  History,
  ChevronDown,
} from 'lucide-react'
import { Modal, Btn, TextBtn, Tag, Tip, Cap, Entry, Select, Tabs, Drop, FileList, cls } from './ui.jsx'
import {
  sampleInput,
  jobsFor,
  jobOf,
  jobName,
  firstApi,
  descriptors,
  validatePolicy,
  readyTrace,
  scopeOf,
  samplesFor,
  STOP,
  codes,
  auditFrom,
  nextInputHint,
} from './logic78.mjs'
import { demo, plan, rawPlan, ops, book, trainingFiles, diagnosis, suggestBook, resetRows } from './model.mjs'
import { MultiFiles } from './inspector.jsx'
import { GridDialog } from './table.jsx'
import { exportTable, ResultsGrid, exportReport } from './trace.jsx'

const labels = { manual: '확인 대기', fail: '호출 실패', empty: '결과 없음', ok: '성공' }
const scNames = { all: '전체 절차', stage: '이 단계만', job: '이 작업만' }
const scopeChoices = [
  ['all', scNames.all, Workflow],
  ['stage', scNames.stage, Layers],
  ['job', scNames.job, Box],
]
const scopeButton = { all: '전체 절차 시험', stage: '이 단계만 시험', job: '이 작업만 시험' }
const entryStatus = (a, done) => (a.answer.state === 'manual' && done ? '확인 완료' : labels[a.answer.state])
const stageName = (p, job) =>
  job.stage +
  '단계 · ' +
  (p.kind === 'status'
    ? job.stage === 1
      ? '가동 상태 확인'
      : '이상 대응 및 확인'
    : p.kind === 'raw'
      ? job.stage === 1
        ? '설비 이상 분석'
        : '조치 검토 및 인계'
      : p.kind === 'proof'
        ? job.stage === 1
          ? '점검 자료 준비'
          : '담당자 검토'
        : job.stage === 1
          ? '점검 대상 확인'
          : '결과 취합 및 인계')
const defaultForms = (p, pick, fail) =>
  Object.fromEntries(
    jobsFor(p).map((j) => [
      j.key,
      sampleInput(p, j.key, j.key === firstApi(p) ? (fail ? 'fail' : pick.scenario) : null),
    ]),
  )
const scalar = (n) => (n === null || n === undefined || n === '' ? '—' : String(n))
const fieldText = (a) => a.answer.rows.length + '건'
export function Scope({ p, pick, change, scope }) {
  const jobs = jobsFor(p)

  const stages = jobs.filter((j, i) => !i || j.stage !== jobs[i - 1].stage)
  return (
    <div className="scopeBar78">
      <b>시험 범위</b>
      <Tabs
        label="시험 범위"
        choices={scopeChoices}
        value={pick.kind}
        set={(kind) => change({ ...pick, kind })}
      />
      <div className="fill" />
      {scope.kind === 'all' ? (
        <span className="scopeName78">{p.title}</span>
      ) : scope.kind === 'job' ? (
        <Select
          label="시험할 작업"
          value={scope.entry}
          options={jobs.map((j) => [j.key, jobName(p, j.key)])}
          onChange={(key) => change({ ...pick, key })}
        />
      ) : (
        <Select
          label="시험할 단계"
          value={scope.entry}
          options={stages.map((j) => [j.key, stageName(p, j)])}
          onChange={(key) => change({ ...pick, key })}
        />
      )}
    </div>
  )
}
function ValuePick({ label, options, value, onChange }) {
  return (
    <div className="pickValue78">
      <b>{label}</b>
      <Select label={label} value={value} options={options} onChange={onChange} />
    </div>
  )
}
function Simulate({ p, k, form: a, update, child = false, needsCode = false, usedCode }) {
  const x = p.kind === 'status',
    job = jobOf(p, k)
  if (job.type !== 'api') return null
  const change = (scenario) => {
    const fresh = sampleInput(p, k, scenario)
    update(k, {
      scenario,
      ...(x && k === 'input' && !['fail', 'empty'].includes(scenario)
        ? { state: fresh.state, vibration: fresh.vibration }
        : {}),
    })
  }
  const ok = !['fail', 'empty'].includes(a.scenario)
  return (
    <div className="responseForm78">
      <div className="row77 wrap77">
        <b>{child ? job.no + ' ' + job.title + ' 응답' : '모의 응답'}</b>
      </div>
      <Tabs label={job.no + ' 모의 응답'} value={a.scenario} choices={samplesFor(p, k)} set={change} />
      {ok && x && k === 'input' && (
        <div className="parameterPair78">
          <div className="valueRead78">
            <b>가동 상태</b>
            <span>{a.state}</span>
          </div>
          <Entry
            label="진동값 (mm/s)"
            type="number"
            min="0"
            step="any"
            value={a.vibration}
            onChange={(vibration) => update(k, { vibration })}
          />
        </div>
      )}
      {ok && x && k === 'lookup' && (
        <div className="parameterPair78 triples78">
          <ValuePick
            label="알람 코드"
            options={codes}
            value={a.code}
            onChange={(code) => update(k, { code })}
          />
          <ValuePick
            label="심각도"
            options={['경고', '주의', '관심']}
            value={a.importance}
            onChange={(importance) => update(k, { importance })}
          />
          <Entry
            label="발생 횟수"
            type="number"
            min="1"
            max="100"
            value={a.count}
            onChange={(count) => update(k, { count })}
          />
        </div>
      )}
      {ok && x && k === 'result' && (
        <div className="parameterPair78">
          <div className="valueRead78">
            <b>조치 방법</b>
            <span>{diagnosis((usedCode || a.code).trim().toUpperCase())[1]}</span>
          </div>
          <ValuePick
            label="담당반"
            options={['보전 1반', '보전 2반', '설비기술반']}
            value={a.team}
            onChange={(team) => update(k, { team })}
          />
        </div>
      )}
      {!ok && (
        <p className="note77">
          {a.scenario === 'fail'
            ? '호출이 실패해 결과값을 받을 수 없는 상황입니다.'
            : '조회는 성공했지만 해당하는 결과가 0건입니다.'}
        </p>
      )}
    </div>
  )
}
function EntryValues({ ctx, k }) {
  const { p, scope, forms, update, trace } = ctx
  const job = jobOf(p, k),
    a = forms[k]
  const x = p.kind === 'status',
    raw = p.kind === 'raw',
    sheet = p.kind === 'sheet'
  const fromOutside = k === scope.entry && k !== 'input'
  const prev = trace.steps[trace.steps.findIndex((b) => b.key === k) - 1]
  const has = prev?.decision.fields || []
  const fallback = has.length === 0 && !fromOutside
  const label = fromOutside
    ? '앞 작업 대신 넣을 값'
    : fallback && k !== 'input'
      ? '별도로 넣을 값'
      : '이번 시험에 넣을 값'
  const enterEquip = (x && ['input', 'lookup'].includes(k)) || (sheet && k === 'lookup')
  if (job.type === 'manual' || job.type === 'table' || job.type === 'input' || (raw && k === 'lookup'))
    return null
  if (!fromOutside && k !== 'input' && !fallback) return null
  if (x && k === 'lookup' && scope.entry === 'input') return null
  return (
    <section className="entryForm78">
      <Cap
        action={
          <TextBtn
            icon={RotateCcw}
            onClick={() => {
              const value = sampleInput({ ...p, equipment: 'EQ-0007', code: 'E104' }, k)
              update(
                k,
                k === 'result'
                  ? { code: value.code, multiline: value.multiline }
                  : { equipment: value.equipment, day: value.day },
              )
            }}
          >
            연습값 사용
          </TextBtn>
        }
      >
        {label}
      </Cap>
      {fromOutside && (
        <p className="note77">
          앞 작업을 실행하지 않습니다.{' '}
          {k === 'lookup'
            ? sheet
              ? '점검표의 한 행을 직접 입력하세요.'
              : '설비 ID를 직접 바꿔 보세요.'
            : raw
              ? '오류 코드를 쉼표로 구분해 입력하세요.'
              : '알람 코드를 직접 바꿔 보세요.'}
        </p>
      )}
      {enterEquip ? (
        <div className={cls(sheet && p.date && ops[p.op].date && 'parameterPair78')}>
          <Entry label="설비 ID" value={a.equipment} onChange={(equipment) => update(k, { equipment })} />
          {sheet && p.date && ops[p.op].date && (
            <Entry label="기준일" type="date" value={a.day} onChange={(day) => update(k, { day })} />
          )}
        </div>
      ) : raw ? (
        <Entry
          label="오류 코드"
          value={a.multiline}
          maxLength={255}
          onChange={(multiline) => update(k, { multiline })}
        />
      ) : (
        <Entry
          label={fromOutside ? '알람 코드' : '별도 알람 코드'}
          value={a.code}
          maxLength={32}
          onChange={(code) => update(k, { code })}
        />
      )}
    </section>
  )
}
function FileSetup({ ctx }) {
  const { p, d, setD, selectBook, editTable, t, r, scope, approve, accept, authorized, fileNeeded } = ctx
  if (!fileNeeded) return null
  const sheet = p.kind === 'sheet',
    raw = p.kind === 'raw',
    has = sheet ? !!d.book : d.files.length > 0
  const needApproval = raw && scope.keys.includes('lookup')
  return (
    <section className="trialFile78">
      <Cap
        icon={FileUp}
        action={
          !authorized && (
            <TextBtn
              onClick={() => {
                if (sheet) selectBook(book)
                else setD({ ...demo(p.kind), files: trainingFiles(p).slice(0, 1) })
              }}
            >
              연습 파일 사용
            </TextBtn>
          )
        }
      >
        이번 시험에 쓸 파일
      </Cap>
      {sheet ? (
        <>
          {has && <FileList files={[d.book]} onRemove={authorized ? null : () => setD(demo(p.kind, true))} />}
          {!authorized && (
            <Drop receive={selectBook} mini={has} label={has ? '점검표 변경' : '점검표 선택'} />
          )}
          {has && (
            <div className="row77 wrap77">
              <span className="note77">
                원본 {t.all.length}행 · 조회 가능 {t.valid.length}행
              </span>
              <div className="fill" />
              <TextBtn onClick={editTable}>행과 열 확인</TextBtn>
            </div>
          )}
          {scope.entry === 'result' && (
            <p className="note77">앞 API를 호출하지 않고 각 행의 연습 결과를 사용합니다.</p>
          )}
        </>
      ) : authorized ? (
        <FileList files={d.files} detail />
      ) : (
        <>
          <MultiFiles p={p} d={d} setD={setD} exercise={false} />
          {raw && (
            <Entry label="설비 ID" value={d.equipment} onChange={(equipment) => setD({ ...d, equipment })} />
          )}
        </>
      )}
      {needApproval && !authorized && (
        <label className="tick77">
          <input type="checkbox" checked={approve} onChange={(e) => accept(e.target.checked)} />
          원본 {r.files.length}개와 설비 ID를 받을 분석 API를 확인했습니다.
        </label>
      )}
      <p className="note77">합성 자료만 사용하세요. 파일은 이 탭에서만 읽습니다.</p>
    </section>
  )
}
function FlowSelection({ ctx }) {
  const { p, scope, forms, update, trace, fileNeeded, approve, authorized, problem, editTask } = ctx
  const row = trace.steps[0]
  const job = jobOf(p, row.key)
  const api = trace.steps.filter((a) => jobOf(p, a.key).type === 'api')
  const active = api[0]
  const secondary = api.slice(1)
  const fallback = trace.steps
    .slice(1)
    .find(
      (a) =>
        a.key === 'result' &&
        a.answer.columns &&
        (p.kind === 'status' || p.kind === 'raw') &&
        !trace.steps[trace.steps.indexOf(a) - 1]?.decision.fields.length,
    )
  return (
    <div className="trialInputs78">
      <FileSetup ctx={ctx} />
      {!fileNeeded && job.type === 'manual' && (
        <div className="reviewOnly78">
          <ShieldCheck size={23} />
          <b>{jobName(p, row.key)}</b>
          <p>
            이전 작업의 결과는 가져오지 않습니다. 시험을 시작하면 담당자의 확인 과정을 따로 진행할 수
            있습니다.
          </p>
          {p.attach && <Tip icon={FileUp}>담당자가 확인할 때 연습용 증빙 파일이 필요합니다.</Tip>}
        </div>
      )}
      {!fileNeeded && job.type === 'api' && <EntryValues ctx={ctx} k={row.key} />}
      {active && (
        <Simulate
          p={p}
          k={active.key}
          form={forms[active.key]}
          update={update}
          usedCode={active.answer.columns['알람 코드']}
        />
      )}
      {fallback && <EntryValues ctx={ctx} k={fallback.key} />}
      {!!secondary.length && (
        <details className="moreMocks78">
          <summary>
            이어지는 API 응답 설정 <span>{secondary.length}개</span>
            <ChevronDown size={15} />
          </summary>
          {secondary.map((a) => (
            <Simulate
              key={a.key}
              p={p}
              k={a.key}
              form={forms[a.key]}
              update={update}
              child
              usedCode={a.answer.columns['알람 코드']}
            />
          ))}
        </details>
      )}
      {problem && (
        <div role="alert" className="badTrial78">
          <TriangleAlert size={16} />
          <span>{problem.message}</span>
          {problem.edit && <TextBtn onClick={() => editTask(problem.edit, 'path')}>조건 수정</TextBtn>}
        </div>
      )}
    </div>
  )
}
function StepSummary({ p, a, preview, outside, manual }) {
  const dest = a.decision.to
  if (a.answer.state === 'manual')
    return <span>{manual ? '확인을 마쳐 종료합니다.' : '담당자 확인 후 종료'}</span>
  if (a.decision.blocked) return <span>조건 확인 필요</span>
  const reason =
    dest === STOP ? (a.decision.id === 'stop' ? '여기서 종료' : a.decision.text + ' → 종료') : a.decision.text
  return (
    <span>
      {reason}
      {a.decision.fields.length > 0 && (
        <span className="edgeField78">
          <Link2 size={12} />
          {a.decision.fields.join(' · ')} {outside ? '전달 예정' : '전달'}
        </span>
      )}
      {dest !== STOP && a.decision.fields.length === 0 && (
        <span className="edgeField78 neutral78">
          <Unlink size={12} />
          {nextInputHint(p, a.key, dest) || '결과 전달 없음'}
        </span>
      )}
    </span>
  )
}
function Timeline({ ctx, preview = false }) {
  const { p, trace, scope, problem, index, showStep, confirmed } = ctx
  const outside = trace.outside,
    last = trace.steps.at(-1)
  const unrun = scope.keys.filter((key) => trace.steps.every((s) => s.key !== key))
  return (
    <div className={cls('timeline78', preview && 'preview78')}>
      <Cap
        icon={preview ? RouteIcon : History}
        action={!problem && <span className="note77">작업 {trace.steps.length}개</span>}
      >
        {preview ? '예상 경로' : '시험한 작업'}
      </Cap>
      {problem && preview ? (
        <p className="hint78 blockedHint78">입력과 설정을 확인하면 예상 경로가 표시됩니다.</p>
      ) : (
        <>
          <ol className="steps78" aria-label={preview ? '예상 경로' : '시험한 작업 목록'}>
            {trace.steps.map((a, i) => {
              const manual = a.answer.state === 'manual' && confirmed
              const Body = preview ? 'div' : 'button'
              return (
                <li
                  key={a.key}
                  className={cls(
                    'traceMark78',
                    manual ? 'ok' : a.answer.state,
                    !preview && index === i && 'chosen78',
                  )}
                >
                  <Body
                    {...(preview
                      ? {}
                      : { type: 'button', 'aria-pressed': index === i, onClick: () => showStep(i) })}
                  >
                    <span className="dot78">
                      {preview ? (
                        i + 1
                      ) : manual ? (
                        <Check size={13} />
                      ) : a.answer.state === 'fail' ? (
                        <TriangleAlert size={13} />
                      ) : a.answer.state === 'manual' ? (
                        <Clock size={14} />
                      ) : (
                        <Check size={14} />
                      )}
                    </span>
                    <span className="timelineText78">
                      <b>{jobName(p, a.key)}</b>
                      <small>
                        <StepSummary
                          p={p}
                          a={a}
                          manual={manual}
                          preview={preview}
                          outside={outside && a === last}
                        />
                      </small>
                    </span>
                    {!preview && <ChevronRight size={15} />}
                  </Body>
                </li>
              )
            })}
            {outside && (
              <li className="outside78">
                <div>
                  <span className="dot78">
                    <ArrowRight size={14} />
                  </span>
                  <span className="timelineText78">
                    <b>{jobName(p, trace.next)}</b>
                    <small>다음 예정 · 시험 범위 밖</small>
                  </span>
                </div>
              </li>
            )}
          </ol>
          {scope.kind === 'job' ? (
            <p className="scopeHint78">
              선택한 작업 한 개만 {preview ? '시험합니다.' : '시험했습니다.'} 앞뒤 작업은 실행하지{' '}
              {preview ? '않습니다.' : '않았습니다.'}
            </p>
          ) : scope.kind === 'stage' ? (
            <p className="scopeHint78">
              {scope.title} 안에서만 진행합니다. {outside ? '다음 단계는 실행하지 않습니다.' : ''}
            </p>
          ) : null}
          {!preview && !!unrun.length && (
            <div className="skips78">
              <b>경로에서 제외</b>
              {unrun.map((k) => (
                <small key={k}>{jobName(p, k)}</small>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
function RouteIcon(props) {
  return <GitBranch {...props} />
}

function Values({ row }) {
  const cells = Object.entries(row || {})
  if (!cells.length) return null
  return (
    <dl className="values78">
      {cells.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            {scalar(value)}
            {name === '진동값' ? ' mm/s' : name === '발생 횟수' ? '회' : ''}
          </dd>
        </div>
      ))}
    </dl>
  )
}
function ManualBlock({ ctx, item }) {
  const { p, trace, forms, note, writeNote, approveManual, checked, confirmed, proof, addProof, scope, d } =
    ctx
  const prev = trace.steps.at(-2)
  return (
    <section className="manualStep78">
      {prev && (
        <div className="prior78">
          <b>{jobName(p, prev.key)}</b>
          <span>{prev.decision.text}</span>
          <p>{prev.decision.explain}</p>
        </div>
      )}
      {p.kind === 'proof' && scope.kind !== 'job' && d.files.length > 0 && (
        <FileList detail files={d.files} />
      )}
      {item.answer.direct && <p className="note77">{item.answer.direct}에서 보고서를 직접 전달받았습니다.</p>}
      {confirmed ? (
        <Tip icon={CheckCircle2} tone="green">
          담당자 확인 완료{proof.length ? ' · 증빙 1개' : ''}
          {note.trim() ? ' · 메모 작성' : ''}
        </Tip>
      ) : (
        <>
          <p>{p.note || '결과와 처리 경로를 확인해 주세요.'}</p>
          <Entry
            label="확인 메모 (선택)"
            value={note}
            maxLength={180}
            onChange={writeNote}
            placeholder="필요한 조치를 남겨 주세요."
          />
          {p.attach &&
            (proof.length ? (
              <FileList files={proof} detail onRemove={() => addProof([])} />
            ) : (
              <Drop label="확인 증빙 첨부" kind="proof" max={1} receive={addProof} mini />
            ))}
          <label className="tick77">
            <input type="checkbox" checked={checked} onChange={(e) => approveManual(e.target.checked)} />
            확인할 내용을 검토했습니다.
          </label>
        </>
      )}
    </section>
  )
}
function ResultValues({ ctx, a }) {
  const { p, t, r, trace, scope } = ctx
  const { answer, key: k } = a
  const rows = answer.rows
  const [expanded, show] = useState(false)
  const sheetDownload = p.kind === 'sheet' && k === 'result'
  const rawDownload = p.kind === 'raw' && k === 'lookup' && answer.state === 'ok'
  const asSheet = {
    ...p,
    fields:
      scope.entry === 'result'
        ? p.fields
        : trace.steps.find((v) => v.key === 'lookup')?.decision.fields || [],
  }
  if (answer.state === 'manual') return null
  if (answer.state === 'fail' || answer.state === 'empty')
    return (
      <Tip tone={answer.state === 'fail' ? 'warn' : 'soft'}>
        {answer.state === 'fail'
          ? '응답을 받지 못했습니다. 결과값이 없습니다.'
          : '0건 · 조회는 성공했지만 일치하는 항목이 없습니다.'}
      </Tip>
    )
  return (
    <section className="answer78">
      <Cap
        action={
          sheetDownload && p.exportFile ? (
            <TextBtn icon={Download} onClick={() => exportTable(asSheet, t)}>
              점검 결과표 내려받기
            </TextBtn>
          ) : rawDownload ? (
            <TextBtn icon={Download} onClick={() => exportReport(r)}>
              보고서 받기
            </TextBtn>
          ) : (
            <span className="note77">{rows.length}건</span>
          )
        }
      >
        이 작업의 결과
      </Cap>
      {rows.length === 1 ? (
        <Values row={rows[0]} />
      ) : rows.length > 1 ? (
        <div className="tabScroll77" role="region" tabIndex={0} aria-label="작업 결과 행">
          <table className="data77">
            <thead>
              <tr>
                {Object.keys(rows[0]).map((a) => (
                  <th key={a}>{a}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((row, i) => (
                <tr key={i}>
                  {Object.values(row).map((v, j) => (
                    <td key={j}>{scalar(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="note77">표시할 값이 없습니다.</p>
      )}
      {rows.length > 100 && <small>처음 100행을 표시합니다.</small>}
      {sheetDownload && (
        <>
          <TextBtn icon={FileSpreadsheet} onClick={() => show(!expanded)}>
            {expanded ? '결과표 접기' : '결과표 보기'}
          </TextBtn>
          {expanded && <ResultsGrid p={asSheet} t={t} />}
        </>
      )}
    </section>
  )
}
function Detail({ ctx }) {
  const { p, trace, scope, index, confirmed, showStep, editTask, retry, waiting } = ctx
  const a = trace.steps[index] || trace.steps[0]
  const { key: k, answer, decision: v } = a
  const manual = answer.state === 'manual'
  const preview = trace.outside && a === trace.steps.at(-1)
  const output = v.to !== STOP
  const previous = trace.steps[index - 1]
  const special = jobOf(p, k)
  return (
    <div className="detail78">
      <div className="detailHeading78">
        <b>{jobName(p, k)}</b>
        <span className={cls('status78', manual && confirmed ? 'ok' : answer.state)}>
          {entryStatus(a, confirmed)}
        </span>
        <div className="fill" />
        {!manual && (
          <TextBtn icon={Settings2} onClick={() => editTask(k, special.type === 'input' ? 'api' : 'path')}>
            작업 설정
          </TextBtn>
        )}
      </div>
      {Object.keys(answer.columns).length > 0 && (
        <section>
          <Cap action={answer.calls > 0 && <span className="note77">모의 호출 {answer.calls}회</span>}>
            {manual ? '전달받은 값' : special.type === 'input' ? '파일 입력' : '입력값'}
          </Cap>
          <Values row={answer.columns} />
          {previous && (
            <p className="note77">
              {previous.decision.fields.length
                ? previous.decision.fields.join(' · ') + ' · ' + jobName(p, previous.key) + '에서 전달'
                : nextInputHint(p, previous.key, k) || '이전 작업에서 전달한 결과가 없습니다.'}
            </p>
          )}
          {scope.entry === k && k !== 'input' && special.type === 'api' && (
            <p className="note77">이전 작업을 호출하지 않고 이번 시험의 입력값을 사용했습니다.</p>
          )}
        </section>
      )}
      {manual ? (
        <ManualBlock ctx={ctx} item={a} />
      ) : (
        <>
          <ResultValues key={k} ctx={ctx} a={a} />
          <div className={cls('verdict78', !output && 'lastVerdict78')}>
            <div className="row77 wrap77">
              {output ? <GitBranch size={16} /> : <Square size={13} fill="currentColor" />}
              <b>{preview ? '다음 예정' : output ? '다음 작업' : '여기서 종료'}</b>
              {output && (
                <>
                  <ArrowRight size={15} />
                  <b>{jobName(p, v.to)}</b>
                </>
              )}
            </div>
            <p>{v.explain}</p>
            {v.id !== 'stop' && (
              <p className="matched78">
                {v.text}
                {output && v.fields.length
                  ? ' · ' + v.fields.join(' · ') + (preview ? ' 전달 예정' : ' 전달')
                  : output
                    ? ' · 결과 전달 없음'
                    : ' · 다음 작업 없음'}
              </p>
            )}
            {preview && <p>시험 범위 밖이므로 다음 작업을 실행하거나 값을 전달하지 않았습니다.</p>}
            {output && !preview && (
              <TextBtn onClick={() => showStep(index + 1)}>
                다음 작업에서 확인
                <ChevronRight size={14} />
              </TextBtn>
            )}
          </div>
          {answer.state === 'fail' && (
            <TextBtn icon={RefreshCw} onClick={() => retry(k)}>
              실패한 작업만 다시 시험
            </TextBtn>
          )}
        </>
      )}
    </div>
  )
}
function TestResult({ ctx }) {
  const { trace, scope, p, confirmed, waiting, index, showStep } = ctx
  const failed = trace.steps.some((a) => a.answer.state === 'fail')
  return (
    <>
      <div className={cls('runStats78', waiting ? 'wait' : failed ? 'fail' : 'done')} role="status">
        {waiting ? <Clock size={17} /> : failed ? <TriangleAlert size={17} /> : <CircleCheck size={18} />}
        <b>
          {waiting
            ? '담당자 확인 대기'
            : failed
              ? confirmed
                ? '실패 후 확인 완료'
                : '호출 실패'
              : '시험 완료'}
        </b>
        <span>
          {scope.title} · 작업 {trace.steps.length}개 · 모의 호출 {trace.calls}회
        </span>
        {waiting && index !== trace.steps.length - 1 && (
          <TextBtn onClick={() => showStep(trace.steps.length - 1)}>확인하러 가기</TextBtn>
        )}
      </div>
      <div className="resultSplit78">
        <Timeline ctx={ctx} />
        <Detail ctx={ctx} />
      </div>
    </>
  )
}
function validation(p, d, t, r, forms, scope, trace, fileNeeded, authorized, approve) {
  if (fileNeeded) {
    if (p.kind === 'sheet' && t.error) return { message: t.error }
    if (p.kind !== 'sheet' && r.error) return { message: r.error }
    if (p.kind === 'raw' && scope.keys.includes('lookup') && !authorized && !approve)
      return { message: '원본을 받을 API를 먼저 확인하세요.' }
  }
  for (const [i, a] of trace.steps.entries()) {
    const k = a.key
    const issue = validatePolicy(p, k)
    if (issue) return { message: issue, edit: k }
    const f = forms[k]
    const input = { ...f }
    if (k === 'lookup' && p.kind === 'status') input.equipment = a.answer.columns['설비 ID']
    if (k === 'result' && p.kind === 'status') input.code = a.answer.columns['알람 코드']
    if (k === 'result' && p.kind === 'raw') input.multiline = a.answer.columns['오류 코드']
    if (k === 'lookup' && p.kind === 'sheet' && k !== scope.entry) continue
    const dataError = descriptors(p, k, input)
    if (dataError) return { message: jobOf(p, k).no + ' ' + dataError }
  }
  return null
}
export function RouteTrial({
  p: source,
  d: author,
  trialPick = { kind: 'all', key: 'input' },
  close,
  record,
  editTask,
  start,
  syncPick,
  fileReady = false,
  rewind,
  initialFailed = false,
}) {
  const [p, setP] = useState(source),
    [d, put] = useState(author)
  const [pick, pickScope] = useState(trialPick)
  const [forms, setForms] = useState(() => defaultForms(source, pick, initialFailed))
  const [grid, viewGrid] = useState(false),
    [approve, accept] = useState(fileReady)
  const [report, showReport] = useState(null),
    [index, showStep] = useState(0)
  const [proof, addProof] = useState([]),
    [note, writeNote] = useState('')
  const [checked, approveManual] = useState(false),
    [confirmed, mark] = useState(false)
  const [authorized, allow] = useState(fileReady)
  const scope = scopeOf(p, pick.kind, pick.key)
  const t = useMemo(() => plan(p, d), [p, d]),
    r = useMemo(() => rawPlan(p, d), [p, d])
  const fileNeeded =
    p.kind !== 'status' &&
    (scope.entry === 'input' ||
      (p.kind === 'sheet' && scope.entry === 'result') ||
      (p.kind === 'raw' && scope.entry === 'lookup'))
  const trace = report || readyTrace(p, d, forms, scope)
  const problem = validation(p, d, t, r, forms, scope, trace, fileNeeded, authorized, approve)
  const waiting = !!report && trace.steps.at(-1)?.answer.state === 'manual' && !confirmed
  const canFinish = checked && (!p.attach || proof.length === 1)
  const guard = useRef(false),
    top = useRef(null)
  function save(manual) {
    if (guard.current) return
    guard.current = true
    record({
      ...auditFrom(p, scope, trace, manual),
      comment: manual && !!note.trim(),
      evidence: manual ? proof.length : 0,
    })
  }
  function perform() {
    if (problem || report) return
    const manual = trace.steps.at(-1)?.answer.state === 'manual'
    showReport(trace)
    showStep(manual ? trace.steps.length - 1 : 0)
    if (!manual) save(false)
  }
  function finish() {
    if (!canFinish || !waiting) return
    save(true)
    mark(true)
  }
  function reset() {
    showReport(null)
    showStep(0)
    addProof([])
    writeNote('')
    approveManual(false)
    mark(false)
    guard.current = false
  }
  function change(next) {
    if (next.kind === 'all' && p.kind !== 'status' && !fileReady) {
      start()
      return
    }
    if (next.kind === 'job' && next.key !== pick.key && p.kind === 'status' && next.key === 'lookup')
      setForms((f) => ({ ...f, lookup: { ...f.lookup, equipment: f.input.equipment || p.equipment } }))
    syncPick?.(next)
    pickScope(next)
  }
  function setD(value) {
    allow(false)
    accept(false)
    put(value)
  }
  function selectBook(b) {
    const nd = { ...resetRows(d), book: b }
    const spec = b.sample
      ? { ...source, sheet: b.sheets.some((w) => w.name === source.sheet) ? source.sheet : b.sheets[0].name }
      : { ...p, ...suggestBook(b, p) }
    setP(spec)
    setD(nd)
    if (plan(spec, nd).schemaError) viewGrid(true)
  }
  function update(k, patch) {
    setForms((f) => ({ ...f, [k]: { ...f[k], ...patch } }))
  }
  function retry(k) {
    const a = trace.steps.find((a) => a.key === k)
    reset()
    const newForm = sampleInput(p, k)
    if (a.answer.columns['설비 ID']) newForm.equipment = String(a.answer.columns['설비 ID'])
    if (a.answer.columns['알람 코드']) newForm.code = a.answer.columns['알람 코드']
    if (a.answer.columns['오류 코드']) newForm.multiline = a.answer.columns['오류 코드']
    update(k, newForm)
    syncPick?.({ kind: 'job', key: k })
    pickScope({ kind: 'job', key: k })
  }
  useLayoutEffect(() => {
    const node = top.current?.closest('.winBody77')
    if (!node) return
    node.scrollTop = 0
    if (report) top.current.focus({ preventScroll: true })
  }, [!!report, scope.entry, scope.kind])
  const ctx = {
    p,
    d,
    t,
    r,
    scope,
    forms,
    update,
    trace,
    problem,
    editTask,
    index,
    showStep,
    confirmed,
    checked,
    approveManual,
    note,
    writeNote,
    proof,
    addProof,
    waiting,
    fileNeeded,
    setD,
    selectBook,
    editTable: () => viewGrid(true),
    approve,
    accept,
    authorized,
    retry,
  }
  return (
    <Modal
      title={report ? '시험 결과' : '시험 실행'}
      subtitle={
        report
          ? '이 탭에서 계산한 모의 결과입니다. 실제 API를 호출하지 않았습니다.'
          : '입력값과 모의 응답으로 경로를 확인합니다. 실제 데이터는 전송하지 않습니다.'
      }
      icon={report ? History : Play}
      code="78-05"
      bodyClass="runBody78"
      size="lg"
      quiet
      close={close}
      foot={
        <>
          {report ? (
            <Btn icon={RotateCcw} onClick={reset}>
              다시 시험
            </Btn>
          ) : (
            <Btn className="flat" icon={ArrowLeft} onClick={close}>
              편집으로
            </Btn>
          )}
          {rewind && !report && <TextBtn onClick={rewind}>파일 다시 선택</TextBtn>}
          <div className="fill" />
          {!report && !problem && <span className="estimate78">모의 호출 {trace.calls}회 예상</span>}
          {!report ? (
            <Btn primary icon={Play} disabled={!!problem} onClick={perform}>
              {scopeButton[scope.kind]}
            </Btn>
          ) : waiting ? (
            index !== trace.steps.length - 1 ? (
              <Btn primary icon={ShieldCheck} onClick={() => showStep(trace.steps.length - 1)}>
                담당자 확인
              </Btn>
            ) : (
              <Btn primary icon={Check} disabled={!canFinish} onClick={finish}>
                확인 완료
              </Btn>
            )
          ) : (
            <Btn primary icon={Check} onClick={close}>
              편집으로 돌아가기
            </Btn>
          )}
        </>
      }
    >
      <div className="runRoot78" tabIndex={-1} ref={top}>
        {!report ? (
          <>
            <Scope {...{ p, pick, scope, change }} />
            <div className="setupSplit78">
              <FlowSelection ctx={ctx} />
              <Timeline ctx={ctx} preview />
            </div>
          </>
        ) : (
          <TestResult ctx={ctx} />
        )}
      </div>
      {grid && (
        <GridDialog
          p={p}
          d={d}
          run
          close={() => viewGrid(false)}
          apply={(a, b) => {
            setP(a)
            setD(b)
            viewGrid(false)
          }}
        />
      )}
    </Modal>
  )
}
export function RuleAudit({ a }) {
  return (
    <div className="audit78">
      <div className="row77 wrap77">
        <b>{a.title}</b>
        <Tag>{a.scope}</Tag>
      </div>
      <p>
        {a.status} · 작업 {a.steps.length}개 · 모의 호출 {a.calls}회
      </p>
      <ol>
        {a.steps.map((s, i) => (
          <li key={i}>
            <b>{s.title}</b>
            <small>
              {s.state === 'manual' ? '확인 완료' : labels[s.state]}
              {s.delivered ? ' · 결과 ' + s.delivered + '개 전달' : ''}
            </small>
          </li>
        ))}
      </ol>
      {a.outside && <p className="note77">시험 범위 밖 · {a.steps.at(-1).to} 실행 안 함</p>}
      {!!a.evidence && <p>증빙 {a.evidence}개 확인</p>}
    </div>
  )
}
