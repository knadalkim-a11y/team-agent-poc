import { Operand105 } from '../graph/Operand105.jsx'
import { reviewSources } from '../../domain/reviewRefs.js'
import { DeliveryTargets } from './Delivery.jsx'
import { useState, useRef, useLayoutEffect } from 'react'
import { GroupTitle } from '../../shared/PanelSections.jsx'
import {
  ArrowUp,
  ArrowDown,
  Plus,
  ChevronRight,
  ChevronDown,
  GitBranch,
  Link2,
  RotateCcw,
  CheckCircle2,
  TriangleAlert,
  Trash2,
  CornerDownRight,
  Settings2,
  Ellipsis,
  Square,
  ArrowRight,
  FileSpreadsheet,
  Paperclip,
} from 'lucide-react'
import { IconBtn, Select, Toggle, cls } from '../../shared/Controls.jsx'
import { TextBtn, Cap } from '../../shared/Parts.jsx'
import { fileLimits, fileReceiver } from '../../shared/files.js'
import {
  jobOf,
  jobName,
  conditionLabel,
  policy,
  predicates,
  operators,
  multiRows,
  makeCondition,
  validatePolicy,
  invalidRule,
  targets,
  fieldsOut,
  STOP,
  writePolicy,
  disconnectPorts,
} from '../../domain/graph/routing.js'
import { fixedFileCount, typed, valueText } from '../../domain/connections/plan.js'
import { newId } from '../../domain/graph/actions.js'
function Target({ p, k, value, onChange, label, exception = false }) {
  return (
    <Select
      label={label}
      className={cls('routeSelect78', value === STOP && 'endSelect78')}
      value={value}
      options={targets(p, k, exception ? 'exception' : 'ok')}
      onChange={onChange}
    />
  )
}
const rowsGroup = [
  ['any', '한 건이라도'],
  ['all', '모든 결과가'],
]
function Rule({ p, k, s, rule: r, index: i, write, opened, focusItem, issue }) {
  const fields = predicates(p, k)
  const f = fields.find((t) => t.key === r.field),
    numeric = ['integer', 'number'].includes(f?.type),
    many = multiRows(p, k)
  const touched = s.rules.length > 1
  const setRules = (arr) => write({ rules: arr })
  const change = (part) =>
    setRules(
      s.rules.map((a, j) =>
        i === j
          ? {
              ...r,
              ...(['field', 'op', 'value', 'rhs', 'match'].some((v) => v in part) ? { caption: '' } : {}),
              ...part,
            }
          : a,
      ),
    )
  const move = (offset) => {
    const a = [...s.rules]
    a.splice(i, 1)
    a.splice(i + offset, 0, r)
    focusItem(i + offset)
    setRules(a)
  }
  const changeField = (field) =>
    change({ ...makeCondition(p, k, field, i), rhs: undefined, match: r.match, to: r.to })
  const name = '조건 ' + (i + 1)
  const values =
    f?.type === 'boolean'
      ? [
          ['true', '예'],
          ['false', '아니요'],
        ]
      : []
  const setOptions = values.length > 0 && ['eq', 'neq'].includes(r.op)
  const ref = useRef(null)
  const raw = conditionLabel({ ...r, caption: '' }, p, k)
  const dest = jobName(p, r.to)
  useLayoutEffect(() => {
    if (opened) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [opened])
  return (
    <details className={cls('rule85', issue && 'invalid105')} open={opened}>
      <summary
        ref={ref}
        aria-description={name + ' 편집'}
        aria-expanded={opened}
        onClick={(e) => {
          e.preventDefault()
          focusItem(opened ? -1 : i)
        }}
      >
        <span className="seqNum85">{i + 1}</span>
        <span>
          <b>{r.caption?.trim() || raw}</b>
          {r.caption?.trim() && r.caption.trim() !== raw && <small>{raw}</small>}
          <span className="routeTarget85">
            <CornerDownRight size={14} aria-hidden="true" />
            {dest}
          </span>
          {!opened && issue && <small className="fieldIssue105">{issue}</small>}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="ruleRow78">
        <div className="orderLine78">
          <b>비교 조건</b>
          {many && r.field !== '' && (
            <Select
              className="allAny78"
              label={name + ' 적용 범위'}
              options={rowsGroup}
              value={r.match}
              onChange={(match) => change({ match })}
            />
          )}
          <div className="fill" />
          {touched && (
            <>
              <IconBtn
                small
                icon={ArrowUp}
                disabled={!i}
                label={name + ' 위로'}
                onClick={() => move(-1)}
              />
              <IconBtn
                small
                icon={ArrowDown}
                disabled={i === s.rules.length - 1}
                label={name + ' 아래로'}
                onClick={() => move(1)}
              />
              <IconBtn
                small
                icon={Trash2}
                label={name + ' 삭제'}
                onClick={() => {
                  focusItem(Math.min(i, s.rules.length - 2))
                  setRules(s.rules.filter((_, j) => j !== i))
                }}
              />
            </>
          )}
        </div>
        <div className={'compare78' + (r.rhs ? ' dynamic105' : '')}>
          <Select
            label={name + ' 결과 항목'}
            value={f?.key ?? '__missing__'}
            options={[
              ...(!f ? [['__missing__', '결과 선택', true]] : []),
              ...fields.map((x) => [x.key, x.label]),
            ]}
            onChange={changeField}
          />
          <Select
            label={name + ' 비교'}
            value={r.op}
            options={operators(f)}
            onChange={(op) => change({ op })}
          />
          {r.rhs ? null : setOptions ? (
            <Select
              label={name + ' 비교값'}
              options={values}
              value={r.value}
              onChange={(value) => change({ value: value === 'true' })}
            />
          ) : (
            <label className={f?.unit ? 'compareEntry78 withUnit78' : 'compareEntry78'}>
              <input
                aria-label={name + ' 비교값'}
                type={numeric ? 'number' : 'text'}
                value={r.value}
                step={f?.type === 'number' ? 'any' : '1'}
                maxLength={240}
                onChange={(e) => change({ value: typed(e.target.value, f?.type || 'string') })}
                placeholder={numeric ? '숫자' : '비교값'}
              />
              {f?.unit && <small>{f.unit}</small>}
            </label>
          )}
        </div>
        <Operand105
          p={p}
          from={k}
          api={s.connection_id}
          field={f}
          value={r.rhs}
          label={name + ' 비교 기준'}
          change={(rhs) => change({ rhs, value: rhs ? undefined : f?.type === 'boolean' ? true : '' })}
        />
        {issue && opened && (
          <p className="fieldIssue105" role="alert">
            {issue}
          </p>
        )}
        <div className="then78">
          <b>다음 작업</b>
          <Target
            p={p}
            k={k}
            value={r.to}
            label={name + ' 다음 작업'}
            onChange={(to) => change({ to })}
          />
        </div>
        <label className="caption82">
          경로 이름 <small>선택</small>
          <input
            value={r.caption || ''}
            placeholder="비우면 조건을 그대로 표시합니다"
            maxLength={48}
            onChange={(e) => change({ caption: e.target.value })}
          />
        </label>
        {many && r.field && r.to && <ScopeChoice {...{ p, k, s, r, i, change }} />}
      </div>
    </details>
  )
}
function NextRow({ label, title, icon: Sym, style = 'ok', ...props }) {
  return (
    <div className={cls('nextRow78', style)}>
      <span>
        {Sym && <Sym size={15} />}
        {title}
      </span>
      <Target {...props} label={label || title + ' 시 다음 작업'} />
    </div>
  )
}
function Success({ p, k, write, s, initialIndex, invalid }) {
  const options = predicates(p, k),
    multi = multiRows(p, k)
  const [indexOpen, focusItem] = useState(() => initialIndex ?? (s.rules.length === 1 || multi ? 0 : -1))
  function add() {
    const idx = s.rules.length,
      prev = s.rules.at(-1)
    const f = options.find((v) => v.key === prev.field)
    const fresh = f?.values?.find((v) => !s.rules.some((r) => r.field === f.key && r.value === v))
    const a = {
      ...prev,
      rhs: undefined,
      caption: '',
      value: fresh ?? (f?.type === 'boolean' ? !prev.value : ''),
    }
    a.to = s.otherwise
    focusItem(idx)
    write({ rules: [...s.rules, a] })
  }
  return (
    <>
      <GroupTitle meta="위에서 처음 맞는 경로로 이동">조회 성공</GroupTitle>
      <div className="ruleStack78">
        {s.rules.map((rule, index) => (
          <Rule
            key={index}
            opened={indexOpen === index}
            issue={invalid?.index === index ? invalid.message : null}
            {...{ p, k, s, rule, index, write, focusItem }}
          />
        ))}
      </div>
      {s.rules.length < 6 ? (
        <TextBtn icon={Plus} className="addRule78" onClick={add}>
          조건 추가
        </TextBtn>
      ) : (
        <p className="note77">조건은 6개까지 추가할 수 있습니다.</p>
      )}
      <NextRow
        title="그 외 결과"
        label="그 외 결과 다음 작업"
        icon={CornerDownRight}
        p={p}
        k={k}
        value={s.otherwise}
        onChange={(otherwise) => write({ otherwise })}
      />
      {multi && (
        <p className="note77">
          위에서 선택한 범위는 해당 경로의 연결된 입력에만 적용됩니다. 원본 결과는 이 작업에 남습니다.
        </p>
      )}
    </>
  )
}
function ControlPanel({ ctx, k, write, s }) {
  const { p, setPane } = ctx
  const job = jobOf(p, k),
    api = job.type === 'api'
  const modes = api
    ? [
        ['next', '다음 작업'],
        ['branch', '조건 분기'],
        ['judge', '판정 분기'],
        ['end', '여기서 종료'],
      ]
    : [
        ['next', '다음 작업'],
        ['judge', '판정 분기'],
        ['end', '여기서 종료'],
      ]
  const connected = [
    ...fieldsOut(p, k),
    ...p.steps
      .filter((j) => reviewSources(j.node).some((r) => r.job_id === k))
      .map((j) => j.no + ' ' + j.title + ' · 담당자 확인'),
  ]
  const valid = validatePolicy(p, k)
  const invalid = valid && s.mode === 'branch' && !s.judge && invalidRule(p, k, s)
  return (
    <>
      <section className="decision78">
        <Cap>실행 방식</Cap>
        {s.mode !== 'end' && job.calls.length > 1 && (
          <label className="pickSource">
            판단할 API
            <Select
              label="판단할 API"
              options={job.calls.map((c, i) => [c.l.id, i + 1 + '. ' + c.title])}
              value={s.connection_id}
              onChange={(connection_id) => write({ connection_id })}
            />
          </label>
        )}
        <Select
          className="mode83"
          label="실행 방식"
          options={modes.map(([id]) => [
            id,
            {
              next: '다음 작업으로 이동',
              branch: '조건 분기 · 조회 결과로 결정',
              judge: '판정 분기 · 담당자가 결정',
              end: '여기서 종료',
            }[id],
          ])}
          value={s.judge ? 'judge' : s.mode}
          onChange={(mode) => write({ mode })}
        />
        {s.mode === 'end' ? (
          <div className="noNext78">
            <Square size={15} />
            <div>
              <b>여기서 절차를 마칩니다.</b>
              <p>
                결과는 이 작업에서 확인할 수 있습니다. {api ? '결과가 없거나 호출이 실패해도 ' : ''}다음
                작업을 실행하지 않습니다.
              </p>
            </div>
          </div>
        ) : s.judge ? (
          <VerdictRule {...{ p, k, s, write }} />
        ) : s.mode === 'branch' ? (
          <Success key={k} invalid={invalid} initialIndex={ctx.initialIndex} {...{ p, k, s, write }} />
        ) : (
          <NextRow
            title={api ? '조회 성공' : '완료'}
            label="성공 시 다음 작업"
            icon={CheckCircle2}
            p={p}
            k={k}
            value={s.next}
            onChange={(next) => write({ next })}
          />
        )}
        {api && s.mode === 'end' && (
          <label className="valid83">
            <input
              type="checkbox"
              checked={s.emptyMode === 'valid'}
              onChange={(e) => write({ mode: 'end', emptyMode: e.target.checked ? 'valid' : 'jump' })}
            />
            0건도 업무상 유효한 결과로 인정
          </label>
        )}
        {!!valid && valid !== invalid?.message && (
          <p role="alert" className="bad77">
            {valid}
          </p>
        )}
      </section>
      {api && s.mode !== 'end' && !s.judge && (
        <details className="exceptions78 exceptions85" key={k}>
          <summary>
            <span>
              <b>결과 없음 · 호출 실패</b>
              {s.fail === (job.node.route ? s.empty : s.next) ? (
                <span>모두 {jobName(p, s.fail)}</span>
              ) : (
                <>
                  <span>결과 없음 · {jobName(p, job.node.route ? s.empty : s.next)}</span>
                  <span>호출 실패 · {jobName(p, s.fail)}</span>
                </>
              )}
              {s.emptyMode === 'valid' && <small>0건도 유효한 결과로 처리</small>}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="exceptionBody85">
            <label className="valid83">
              <input
                type="checkbox"
                checked={s.emptyMode === 'valid'}
                onChange={(e) => write({ emptyMode: e.target.checked ? 'valid' : 'jump' })}
              />
              0건도 업무상 유효한 결과로 인정
            </label>
            <NextRow
              p={p}
              k={k}
              title="결과 없음"
              label="결과 없음 시 다음 작업"
              icon={Ellipsis}
              style="zero"
              value={job.node.route ? s.empty : s.next}
              exception
              onChange={(empty) => write({ empty })}
            />
            <NextRow
              p={p}
              k={k}
              title="호출 실패"
              label="호출 실패 시 다음 작업"
              icon={TriangleAlert}
              style="failure"
              value={s.fail}
              exception
              onChange={(fail) => write({ fail })}
            />
            {s.emptyMode === 'valid' ? (
              <p className="note77">
                예를 들어 활성 알람이 0건인 경우입니다. ‘결과 없음’ 경로로 이동하고 성공으로 기록합니다.
              </p>
            ) : !job.node.route ? (
              <p className="note77">
                0건과 호출 실패의 다음 작업을 정하세요. 확인할 방법이 없다면 미확인으로 남길 수 있습니다.
              </p>
            ) : s.fail === s.empty && s.fail === STOP ? (
              <p className="note77">두 경로 모두 이 작업에서 종료합니다.</p>
            ) : (
              <p className="note77">두 경로 모두 결과값을 전달하지 않습니다.</p>
            )}
          </div>
        </details>
      )}
      {s.mode !== 'end' && (
        <button type="button" className="passSummary78" onClick={() => setPane('data')}>
          <Link2 size={16} />
          <b>전달할 결과</b>
          <span>{connected.length ? connected.join(' · ') : '이 작업에서만 확인'}</span>
          <ChevronRight size={15} />
        </button>
      )}
    </>
  )
}

export function RuleTabs({ pane, setPane, api }) {
  return (
    <div className="rulesTab78" role="group" aria-label="작업 설정 보기">
      {[
        ['path', '실행 조건', GitBranch],
        ['data', '입력·결과', Link2],
        ['api', api ? 'API 설정' : '작업 설정', Settings2],
      ].map(([id, label, Sym]) => (
        <button type="button" key={id} aria-pressed={pane === id} onClick={() => setPane(id)}>
          <Sym size={15} />
          {label}
        </button>
      ))}
    </div>
  )
}

const attachmentTypes = ['xlsx', 'csv', 'log', 'txt']
function FileSettings({ node, field, patch, calls = [] }) {
  const receiver = fileReceiver(field, calls)
  const count = fixedFileCount(receiver?.op)
  const legacy = !!receiver?.op?.fileMode99
  const external = !!receiver && !legacy && !receiver.op.local
  const anyType = field.extensions.includes('*')
  const change = (updates) =>
    patch({ inputs: (node.inputs || []).map((f) => (f.id === field.id ? { ...f, ...updates } : f)) })
  return (
    <div className="attachSetup">
      <label>
        입력 이름
        <input
          aria-label="파일 입력 이름"
          className="field-input"
          maxLength={80}
          value={field.name || ''}
          onChange={(e) => change({ name: e.target.value })}
        />
      </label>
      <div className="fileTypes">
        {external && (
          <label>
            <input
              type="checkbox"
              checked={anyType}
              onChange={(e) => change({ extensions: e.target.checked ? ['*'] : attachmentTypes })}
            />
            모든 파일 형식
          </label>
        )}
        {!anyType &&
          (legacy ? ['xlsx', 'csv'] : attachmentTypes).map((t) => (
            <label key={t}>
              <input
                type="checkbox"
                checked={field.extensions.includes(t)}
                disabled={field.extensions.length === 1 && field.extensions.includes(t)}
                onChange={(e) =>
                  change({
                    extensions: e.target.checked
                      ? [...field.extensions, t]
                      : field.extensions.filter((v) => v !== t),
                  })
                }
              />
              {t.toUpperCase()}
            </label>
          ))}
      </div>
      {count ? (
        <small>
          {fileLimits(field.extensions)} · API 지정 {count}개
        </small>
      ) : (
        <label>
          {fileLimits(field.extensions)}
          <Select
            label="첨부 가능 개수"
            options={(legacy ? [1] : [1, 2, 3]).map((v) => [v, '최대 ' + v + '개'])}
            value={field.max_files}
            onChange={(v) => change({ max_files: Number(v) })}
          />
        </label>
      )}
    </div>
  )
}

function DataPanel({ p, k, write, s, change, select, patch, api }) {
  const j = jobOf(p, k),
    node = j.node
  const proof = node.inputs?.find((f) => f.purpose === 'evidence' && f.type === 'files')
  const files = node.inputs?.filter((f) => f.type === 'files' && f.purpose === 'analysis') || []
  if (!j.calls.length)
    return (
      <section className="io78">
        <Cap icon={Paperclip}>담당자 확인</Cap>
        <div className="ioRow">
          <b>확인용 파일 첨부</b>
          <Toggle
            label="확인용 파일 첨부"
            value={!!proof}
            onChange={(on) =>
              patch({
                inputs: on
                  ? [
                      ...(node.inputs || []),
                      {
                        id: newId('file'),
                        name: '확인할 파일',
                        type: 'files',
                        purpose: 'evidence',
                        scope: 'run',
                        extensions: ['xlsx', 'csv', 'log', 'txt'],
                        required: true,
                        max_files: 3,
                      },
                    ]
                  : node.inputs.filter((f) => f.id !== proof.id),
              })
            }
          />
        </div>
        <p className="note77">이 회차의 담당자가 파일을 확인합니다. API로 전송하지 않습니다.</p>
        {proof && <FileSettings field={proof} node={node} patch={patch} />}
        <TextBtn icon={Settings2} onClick={() => api()}>
          수행 내용과 확인 항목 설정
        </TextBtn>
      </section>
    )
  return (
    <>
      <section className="io78">
        <Cap>이 작업에 넣는 값</Cap>
        {j.inputs.map(({ name, label, link, src, f }) => (
          <button
            key={link.id + ':' + name}
            type="button"
            className="ioRow source78"
            onClick={() => api(link.id)}
          >
            <b>{label}</b>
            <span>
              {f?.in === 'file'
                ? '원본 파일'
                : src.table
                  ? '엑셀·CSV 열'
                  : src.shared
                    ? '처음 입력한 ' + src.shared.label + ' 사용'
                    : src.input
                      ? '수행 시 입력'
                      : src.result
                        ? (src.result.job_id === j.key
                            ? '앞 API · ' +
                              (j.calls.find((c) => c.l.id === src.result.connection_id)?.title ||
                                '조회 결과')
                            : jobName(p, src.result.job_id)) +
                          ' · ' +
                          (jobOf(p, src.result.job_id)
                            ?.calls.find((c) => c.l.id === src.result.connection_id)
                            ?.fields.find((x) => x.path === src.result.field)?.label || src.result.field)
                        : valueText(src.constant)}
              <ChevronRight size={15} />
            </span>
          </button>
        ))}
        {!j.inputs.length && <p className="note77">입력 없이 조회합니다.</p>}
        {files.map((field) => (
          <FileSettings key={field.id} calls={j.calls} {...{ field, node, patch }} />
        ))}
        <TextBtn icon={FileSpreadsheet} onClick={() => api()}>
          API 입력과 파일 열 설정
        </TextBtn>
      </section>
      <section className="io78">
        <Cap>이 작업에서 받는 결과</Cap>
        {j.calls.map((c) => (
          <div className="ioCall" key={c.l.id}>
            <small>{c.title}</small>
            <div>
              {c.fields.map((f) => (
                <span key={f.key}>{f.label}</span>
              ))}
            </div>
          </div>
        ))}
      </section>
      <section className="io78">
        <Cap>다음 작업에서 쓰는 값</Cap>
        {j.outgoing.map((item) => (
          <div className="ioRow" key={item.to + item.link.id + item.name}>
            <button type="button" className="ioTarget" onClick={() => select(item.to, item.link.id)}>
              <b>{item.field}</b>
              <ArrowRight size={14} />
              <span>
                {jobName(p, item.to)} · {item.label}
              </span>
            </button>
            <IconBtn
              small
              icon={Trash2}
              label={item.field + ' 전달 해제'}
              onClick={() => change((d) => disconnectPorts(d, p, k, item))}
            />
          </div>
        ))}
        <DeliveryTargets p={p} from={k} select={select} />
        {!j.outgoing.length &&
          !p.steps.some((x) => reviewSources(x.node).some((r) => r.job_id === k)) && (
            <p className="note77">
              전달할 결과가 없습니다. API 결과에서 전달할 항목과 받을 작업을 고르세요.
            </p>
          )}
        <div className="ioRow">
          <b>이 작업에서만 확인</b>
          <Toggle
            label="이 작업에서만 확인"
            disabled={s.mode === 'end'}
            value={s.local || s.mode === 'end'}
            onChange={(local) => write({ local })}
          />
        </div>
        <p className="note77">
          {s.mode === 'end'
            ? '여기서 절차가 끝납니다. 실행 조건에서 다음 작업을 지정하면 결과를 전달할 수 있습니다.'
            : s.local
              ? '다음 작업은 별도의 입력을 사용합니다. 실행 순서는 유지됩니다.'
              : '켜면 이 결과의 전달을 해제합니다. 다음 API 입력은 직접 받으며 담당자에게도 표시하지 않습니다. 실행 취소로 되돌릴 수 있습니다.'}
        </p>
      </section>
    </>
  )
}

export function Rules({ p, k, pane, setPane, change, select, patch, api, initialIndex }) {
  const s = policy(p, k)
  const write = (part) => change((d) => writePolicy(d, p, k, part))
  return (
    <div className="paneScroll77">
      {pane === 'data' ? (
        <DataPanel {...{ p, k, write, s, change, select, patch, api }} />
      ) : (
        <>
          <ControlPanel ctx={{ p, setPane, initialIndex }} {...{ k, write, s }} />
          {jobOf(p, k).node.route && (
            <TextBtn icon={RotateCcw} onClick={() => write(null)}>
              등록 순서로 복원
            </TextBtn>
          )}
        </>
      )}
    </div>
  )
}
import { sampleScope, countHint } from '../../domain/graph/impact.js'
function ScopeChoice({ p, k, s, r, i, change }) {
  const c = jobOf(p, k).calls.find((v) => v.l.id === s.connection_id)
  const j = jobOf(p, r.to)
  const target = j?.calls.find((call) =>
    Object.values(call.l.inputs).some(
      (v) => v.result?.job_id === k && v.result?.connection_id === s.connection_id,
    ),
  )
  const hint = sampleScope(c, r, target?.l)
  return (
    <div className="scope82">
      <div className="scopeTitle82">
        <Link2 size={14} />
        다음 작업에 보낼 범위
      </div>
      <div role="group" aria-label={'조건 ' + (i + 1) + ' 전달 범위'} className="seg82">
        {[
          [false, '전체 결과'],
          [true, '조건 일치만'],
        ].map(([only, label]) => (
          <button
            type="button"
            key={label}
            aria-pressed={!!r.onlyMatches === only}
            onClick={() => change({ onlyMatches: only })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="scopeNote82" role="status">
        {target
          ? hint
            ? '예시 · ' + countHint(hint)
            : r.onlyMatches
              ? '조건에 맞는 행의 값만 넘깁니다.'
              : '선별된 결과 전체를 넘깁니다.'
          : '도착 작업에 이 API의 결과를 입력으로 연결하면 적용됩니다.'}
      </p>
    </div>
  )
}
function VerdictRule({ p, k, s, write }) {
  const r = s.rules[0],
    set = (part) => write({ rules: [{ ...r, ...part }] })
  return (
    <div className="humanPaths82">
      <GroupTitle meta="판정별로 다음 작업 선택">담당자 판정</GroupTitle>
      {[
        [r.caption || '', '조치 필요', (value) => set({ caption: value }), r.to, (to) => set({ to })],
        [
          s.otherCaption || '',
          '정상',
          (otherCaption) => write({ otherCaption }),
          s.otherwise,
          (otherwise) => write({ otherwise }),
        ],
      ].map(([label, base, fn, to, choose], i) => (
        <div key={i} className="judgeRow82">
          <span>{i ? '일반 경로' : '조치 경로'}</span>
          <input
            aria-label={base + ' 판정 이름'}
            placeholder={base}
            value={label}
            onChange={(e) => fn(e.target.value)}
            maxLength={22}
          />
          <Target {...{ p, k }} value={to} label={base + ' 판정 시 다음 작업'} onChange={choose} />
        </div>
      ))}
      <p className="hold82">
        ‘판정 보류’를 선택하면 이 작업에서 멈추고 다음 담당자가 이어받을 수 있습니다.
      </p>
      {jobOf(p, k).calls.length > 0 && (
        <>
          <label className="zero83">
            조회 결과가 0건이면
            <Select
              label="판정 시 결과 없음 처리"
              value={s.emptyMode || 'verify'}
              onChange={(emptyMode) => write({ emptyMode })}
              options={[
                ['verify', '담당자가 확인 근거를 기록'],
                ['jump', '별도 경로로 이동 또는 미확인으로 종료'],
                ['valid', '0건도 유효한 근거로 사용'],
              ]}
            />
          </label>
          {s.emptyMode === 'jump' && (
            <NextRow
              title="결과 없음"
              label="결과 없음 시 다음 작업"
              icon={Ellipsis}
              style="zero"
              p={p}
              k={k}
              value={s.empty || ''}
              exception
              onChange={(empty) => write({ empty })}
            />
          )}
          <NextRow
            p={p}
            k={k}
            title="호출 실패"
            label="호출 실패 시 다음 작업"
            icon={TriangleAlert}
            style="failure"
            value={s.fail}
            exception
            onChange={(fail) => write({ fail })}
          />
        </>
      )}
    </div>
  )
}
