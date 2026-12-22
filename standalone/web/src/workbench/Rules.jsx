import {
  ArrowUp,
  ArrowDown,
  Plus,
  ChevronRight,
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
import { IconBtn, Select, Toggle, cls } from './Controls.jsx'
import { TextBtn, Cap, Tabs } from './Parts.jsx'
import {
  jobOf,
  jobName,
  policy,
  predicates,
  operators,
  multiRows,
  makeCondition,
  validatePolicy,
  targets,
  fieldsOut,
  STOP,
  writePolicy,
  disconnectPorts,
} from './paths.js'
import { typed, valueText } from '../connections/plan.js'
import { newId } from '../actions.js'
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
function Rule({ p, k, s, rule: r, index: i, write }) {
  const fields = predicates(p, k)
  const f = fields.find((t) => t.key === r.field),
    numeric = ['integer', 'number'].includes(f?.type),
    many = multiRows(p, k)
  const touched = s.rules.length > 1
  const setRules = (arr) => write({ rules: arr })
  const change = (part) => setRules(s.rules.map((a, j) => (i === j ? { ...r, ...part } : a)))
  const move = (offset) => {
    const a = [...s.rules]
    a.splice(i, 1)
    a.splice(i + offset, 0, r)
    setRules(a)
  }
  const changeField = (field) => change({ ...makeCondition(p, k, field, i), match: r.match, to: r.to })
  const name = '조건 ' + (i + 1)
  const values =
    f?.type === 'boolean'
      ? [
          ['true', '예'],
          ['false', '아니요'],
        ]
      : []
  const setOptions = values.length > 0 && ['eq', 'neq'].includes(r.op)
  return (
    <div className="ruleRow78">
      <div className="orderLine78">
        <b>{name}</b>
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
            <IconBtn small icon={ArrowUp} disabled={!i} label={name + ' 위로'} onClick={() => move(-1)} />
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
              onClick={() => setRules(s.rules.filter((_, j) => j !== i))}
            />
          </>
        )}
      </div>
      <div className="compare78">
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
        {setOptions ? (
          <Select
            label={name + ' 비교값'}
            options={values}
            value={r.value}
            onChange={(value) => change({ value: value === 'true' })}
          />
        ) : (
          <label className="compareEntry78">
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
      <div className="then78">
        <CornerDownRight size={16} />
        <Target p={p} k={k} value={r.to} label={name + ' 다음 작업'} onChange={(to) => change({ to })} />
      </div>
    </div>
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
function Success({ p, k, write, s }) {
  const options = predicates(p, k),
    multi = multiRows(p, k)
  function add() {
    const idx = s.rules.length,
      prev = s.rules.at(-1)
    let a = makeCondition(p, k, prev.field, idx)
    const f = options.find((v) => v.key === prev.field)
    const fresh = f?.values.find((v) => !s.rules.some((r) => r.field === f.key && r.value === v))
    if (fresh) a.value = fresh
    else
      a = makeCondition(
        p,
        k,
        options.find((v) => s.rules.every((r) => r.field !== v.key))?.key ?? prev.field,
        idx,
      )
    a.to = s.otherwise
    write({ rules: [...s.rules, a] })
  }
  return (
    <>
      <div className="orderHint78">
        <CheckCircle2 size={15} />
        <b>조회 성공</b>
        <span>위에서부터 처음 맞는 조건만 실행</span>
      </div>
      <div className="ruleStack78">
        {s.rules.map((rule, index) => (
          <Rule key={index} {...{ p, k, s, rule, index, write }} />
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
          조건은 경로 하나를 고릅니다. 다음 작업에는 선택한 열의 모든 결과가 넘어갑니다.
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
        ['end', '여기서 종료'],
      ]
    : [
        ['next', '다음 작업'],
        ['end', '여기서 종료'],
      ]
  const connected = fieldsOut(p, k)
  const valid = validatePolicy(p, k)
  return (
    <>
      <section className="decision78">
        <Cap>이 작업이 끝나면</Cap>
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
        <Tabs label="실행 방식" choices={modes} value={s.mode} set={(mode) => write({ mode })} />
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
        ) : s.mode === 'branch' ? (
          <Success {...{ p, k, s, write }} />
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
        {!!valid && (
          <p role="alert" className="bad77">
            {valid}
          </p>
        )}
      </section>
      {api && s.mode !== 'end' && (
        <section className="exceptions78">
          <Cap>결과가 없거나 실패하면</Cap>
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
          {!job.node.route ? (
            <p className="note77">
              등록 순서대로 진행합니다. 결과가 0건일 때 멈추려면 ‘결과 없음’에서 ‘여기서 종료’를
              선택하세요.
            </p>
          ) : s.fail === s.empty && s.fail === STOP ? (
            <p className="note77">두 경우 모두 이 작업에서 종료합니다.</p>
          ) : (
            <p className="note77">
              결과가 0건이면 조회 성공과 구분합니다. 두 경우 모두 결과값을 전달하지 않습니다.
            </p>
          )}
        </section>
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

function FileSettings({ node, field, patch }) {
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
        {['xlsx', 'csv', 'log', 'txt'].map((t) => (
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
      <label>
        파일당 3 MB 이하
        <Select
          label="첨부 가능 개수"
          options={[1, 2, 3].map((v) => [v, '최대 ' + v + '개'])}
          value={field.max_files}
          onChange={(v) => change({ max_files: Number(v) })}
        />
      </label>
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
                  : src.input
                    ? '수행 시 입력'
                    : src.result
                      ? jobName(p, src.result.job_id) +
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
          <FileSettings key={field.id} {...{ field, node, patch }} />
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
              : '전달을 끄면 연결된 입력은 수행할 때 직접 받습니다. 실행 취소로 복원할 수 있습니다.'}
        </p>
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
        {!j.outgoing.length && (
          <p className="note77">
            전달할 결과가 없습니다. 다음 작업의 API 입력에서 ‘앞 작업 결과’를 선택할 수 있습니다.
          </p>
        )}
      </section>
    </>
  )
}

export function Rules({ p, k, pane, setPane, change, select, patch, api }) {
  const s = policy(p, k)
  const write = (part) => change((d) => writePolicy(d, p, k, part))
  return (
    <div className="paneScroll77">
      {pane === 'data' ? (
        <DataPanel {...{ p, k, write, s, change, select, patch, api }} />
      ) : (
        <>
          <ControlPanel ctx={{ p, setPane }} {...{ k, write, s }} />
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
