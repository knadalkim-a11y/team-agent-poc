import {
  Maximize2,
  Minimize2,
  PanelRightClose,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Plus,
  ChevronRight,
  Braces,
  GitBranch,
  Link2,
  RotateCcw,
  CheckCircle2,
  TriangleAlert,
  Trash2,
  X,
  Play,
  ShieldCheck,
  CornerDownRight,
  Settings2,
  Ellipsis,
  Square,
} from 'lucide-react'
import { IconBtn, Btn, TextBtn, Select, Toggle, Tag, Tip, Entry, Cap, cls, Tabs } from './ui.jsx'
import {
  jobOf,
  jobsFor,
  jobName,
  predicates,
  fieldsFor,
  operators,
  multiRows,
  makeCondition,
  policy,
  setRule,
  resetStep,
  validatePolicy,
  targets,
  transferable,
  transfer,
  grouped,
  fieldsOut,
  STOP,
  nextInputHint,
  stepsOut,
  sampleInput,
  responseFor,
  codes,
} from './logic78.mjs'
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
    numeric = f?.type === 'number',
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
  const values = f?.values || []
  const setOptions = values.length > 0 && ['eq', 'neq'].includes(r.op)
  return (
    <div className="ruleRow78">
      <div className="orderLine78">
        <b>{name}</b>
        {many && r.field !== '결과 건수' && (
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
              onClick={() => setRules(s.rules.filter((a, j) => j !== i))}
            />
          </>
        )}
      </div>
      <div className="compare78">
        <Select
          label={name + ' 결과 항목'}
          value={f?.key || ''}
          options={[...(!f ? [['', '결과 선택', true]] : []), ...fields.map((x) => x.key)]}
          onChange={changeField}
        />
        <Select
          label={name + ' 비교'}
          value={r.op}
          options={operators(f)}
          onChange={(op) =>
            change({
              op,
              value:
                ['eq', 'neq'].includes(op) && values.length && !values.includes(r.value)
                  ? values[0]
                  : r.value,
            })
          }
        />
        {setOptions ? (
          <Select
            label={name + ' 비교값'}
            options={values}
            value={r.value}
            onChange={(value) => change({ value })}
          />
        ) : (
          <label className="compareEntry78">
            <input
              aria-label={name + ' 비교값'}
              type={numeric ? 'number' : 'text'}
              value={r.value}
              step={f?.key === '진동값' ? 'any' : '1'}
              maxLength={60}
              onChange={(e) => change({ value: e.target.value })}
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
        options.find((v) => s.rules.every((r) => r.field !== v.key))?.key || prev.field,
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
        <p className="note77">시안에서는 조건을 6개까지 시험할 수 있습니다.</p>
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
            value={s.empty}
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
          {s.fail === s.empty && s.fail === STOP ? (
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
function InSource({ ctx, k }) {
  const { p, patch, select } = ctx,
    x = p.kind === 'status'
  if (!x)
    return (
      <button type="button" className="api78" onClick={() => ctx.setPane('api')}>
        <Settings2 size={16} />
        {jobOf(p, k).api || '결과표'} 입력 설정
        <ChevronRight size={15} />
      </button>
    )
  if (k === 'input')
    return (
      <Entry
        label="설비 ID"
        value={p.equipment}
        onChange={(equipment) => patch({ equipment })}
        hint="절차를 시작할 때 입력합니다. 시험할 때 다른 값으로 바꿀 수 있습니다."
      />
    )
  const prev = k === 'lookup' ? 'input' : 'lookup'
  const fld = k === 'lookup' ? '설비 ID' : '알람 코드'
  const uses =
    stepsOut(p, prev).some((e) => e.to === k && !['empty', 'fail'].includes(e.kind)) &&
    transfer(p, prev, k).includes(fld)
  return (
    <>
      {uses && (
        <button type="button" className="inputFrom78" onClick={() => select(prev, 'data')}>
          <span>
            {jobName(p, prev)}
            <small>{fld}</small>
          </span>
          <ArrowRight size={16} />
          <b>{fld}</b>
        </button>
      )}
      {(!uses ||
        jobsFor(p).some((j) =>
          stepsOut(p, j.key).some(
            (e) => e.to === k && (['empty', 'fail'].includes(e.kind) || !transfer(p, j.key, k).includes(fld)),
          ),
        )) && (
        <div className="fallback78">
          <p className="note77">
            {fld}를 받지 않으면{' '}
            {k === 'lookup' ? '절차를 시작할 때 넣은 값을 씁니다.' : '아래 값을 사용합니다.'}
          </p>
          {k === 'lookup' ? (
            <Entry
              label="수행할 때 입력할 설비 ID"
              value={p.equipment}
              onChange={(equipment) => patch({ equipment })}
            />
          ) : (
            <div className="row77">
              <b>별도 알람 코드</b>
              <Select
                label="별도 알람 코드"
                value={p.code}
                options={codes}
                onChange={(code) => patch({ code })}
              />
            </div>
          )}
        </div>
      )}
    </>
  )
}
function DataPanel({ ctx, k, s, write }) {
  const { p, t, r, d, setPane, select } = ctx
  const j = jobOf(p, k),
    example = sampleInput(p, k),
    fields = fieldsFor(p, k)
  const groups = grouped(p, k).filter((g) => g.normal && g.to !== STOP)
  const row = responseFor(p, k, example, { t, r, d }).rows[0] || {}
  const report =
    p.kind === 'raw' &&
    k === 'lookup' &&
    p.sendReport &&
    groups.some((g) => g.to === 'result') &&
    grouped(p, 'result').some((g) => g.to === 'review')
  const can = [
    ...new Set([...groups.flatMap((g) => transferable(p, k, g.to)), ...(report ? ['분석 보고서'] : [])]),
  ]
  const sent = fieldsOut(p, k)
  if (report && !s.local && !s.omit.includes('분석 보고서') && !sent.includes('분석 보고서'))
    sent.push('분석 보고서')
  const toggle = (name) =>
    write({ omit: s.omit.includes(name) ? s.omit.filter((v) => v !== name) : [...s.omit, name] })
  return (
    <>
      <section>
        {j.api && (
          <div className="row77 apiTitle78">
            <Braces size={16} />
            <b>{j.api}</b>
          </div>
        )}
        <Cap>이 작업에 넣을 값</Cap>
        <InSource ctx={ctx} k={k} />
      </section>
      <section>
        <Cap action={<span className="note77">연습값</span>}>받는 결과</Cap>
        <div className="resultList78">
          {fields.map((f, i) => (
            <div key={f.key}>
              <span>{f.key}</span>
              <b>
                {row[f.key] ?? '—'}
                {row[f.key] !== undefined && f.unit ? (f.unit === 'mm/s' ? ' ' : '') + f.unit : ''}
              </b>
              <small>{sent.includes(f.key) ? '전달' : '여기서 확인'}</small>
            </div>
          ))}
        </div>
        {fields.length === 0 && <p className="note77">API 설정에서 가져올 결과 열을 고르세요.</p>}
      </section>
      <section>
        <Cap icon={Link2}>다음 작업에 보낼 결과</Cap>
        {!groups.length ? (
          <>
            <Tip>결과를 받는 다음 작업이 없습니다. 결과는 이 작업에서 확인합니다.</Tip>
            <TextBtn icon={GitBranch} onClick={() => setPane('path')}>
              실행 조건 설정
            </TextBtn>
          </>
        ) : (
          <>
            <div className="local78">
              <b>이 작업에서만 확인</b>
              <Toggle value={s.local} label="이 작업에서만 확인" onChange={(local) => write({ local })} />
            </div>
            {!s.local && !!can.length && (
              <div className="fieldChecks78">
                {can.map((name) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      aria-label={name + ' 전달'}
                      checked={!s.omit.includes(name)}
                      onChange={() => toggle(name)}
                    />
                    {name}
                  </label>
                ))}
              </div>
            )}
            <div className="toList78">
              {groups.map((g) => {
                const next = transfer(p, k, g.to)
                return (
                  <button key={g.to} type="button" onClick={() => select(g.to, 'data')}>
                    <ArrowRight size={16} />
                    <span>
                      <b>{jobName(p, g.to)}</b>
                      <small>
                        {next.length
                          ? next.join(' · ') + ' 전달'
                          : nextInputHint(p, k, g.to) || '결과 전달 없이 진행'}
                      </small>
                    </span>
                    <ChevronRight size={14} />
                  </button>
                )
              })}
            </div>
            {report && sent.includes('분석 보고서') && (
              <p className="note77">2.2 담당자 확인까지 진행하면 1.2의 분석 보고서를 직접 전달합니다.</p>
            )}
            <p className="note77">결과를 보내지 않아도 실행 조건에 맞으면 다음 작업이 시작됩니다.</p>
          </>
        )}
      </section>
    </>
  )
}
function Manual({ ctx }) {
  const { p, patch, select } = ctx
  const from = jobsFor(p).filter((j) => stepsOut(p, j.key).some((e) => e.to === 'review'))
  return (
    <>
      <section>
        <Cap icon={ShieldCheck}>담당자 확인이 필요한 경우</Cap>
        {from.length ? (
          from.map((j) => (
            <button type="button" className="toCheck78" key={j.key} onClick={() => select(j.key, 'path')}>
              <div>
                <b>{jobName(p, j.key)}</b>
                <small>
                  {stepsOut(p, j.key)
                    .filter((e) => e.to === 'review')
                    .map((e) => e.text)
                    .join(' 또는 ')}
                </small>
              </div>
              <ChevronRight size={16} />
            </button>
          ))
        ) : (
          <p className="note77">현재 연결된 경로가 없습니다.</p>
        )}
      </section>
      <section>
        <Entry
          label="담당자에게 안내할 내용"
          value={p.note}
          maxLength={120}
          onChange={(note) => patch({ note })}
          placeholder="설비 상태를 현장에서 확인해 주세요."
        />
        <div className="local78">
          <b>확인할 때 증빙 파일 받기</b>
          <Toggle
            value={p.attach}
            onChange={(attach) => patch({ attach })}
            label="확인할 때 증빙 파일 받기"
          />
        </div>
        <Tip>담당자가 확인할 때까지 기다립니다. 확인을 마치면 절차가 끝납니다.</Tip>
      </section>
    </>
  )
}
export function RuleInspector(ctx) {
  const { p, patch, current: k, close, small, big, setBig, pane, setPane, testOne, select } = ctx
  const j = jobOf(p, k),
    s = policy(p, k),
    legacy = p.kind !== 'status',
    manual = j.type === 'manual'
  const write = (a) => patch({ routes: setRule(p, k, a).routes })
  const back = jobsFor(p)[jobsFor(p).findIndex((a) => a.key === k) - 1]
  const reset = () => patch({ routes: resetStep(p, k).routes })
  const tabs = [
    ['path', '실행 조건', GitBranch],
    ['data', '입력·결과', Link2],
    ...(legacy ? [['api', j.type === 'table' ? '결과 설정' : 'API 설정', Settings2]] : []),
  ]
  return (
    <aside className="inspector pane77 rules78" aria-label="작업 설정">
      <div className="strip">
        {back && <IconBtn label="이전 작업" icon={ArrowLeft} onClick={() => select(back.key)} />}
        <h2>작업 설정</h2>
        <Tag>{j.no}</Tag>
        <div className="fill" />
        {p.routes[k] && (
          <IconBtn label="이 작업의 실행 조건과 전달값 초기화" icon={RotateCcw} onClick={reset} />
        )}
        {!small && (
          <IconBtn
            icon={big ? Minimize2 : Maximize2}
            label={big ? '설정 축소' : '설정 확대'}
            onClick={() => setBig(!big)}
          />
        )}
        <IconBtn label="작업 설정 닫기" icon={small ? X : PanelRightClose} onClick={close} />
      </div>
      <div className="paneScroll77 scroll" key={k + pane}>
        <div className="paneTitle77 ruleTitle78">
          <b>{j.title}</b>
          <span>{manual ? '담당자' : j.type === 'table' ? '결과표' : 'EMS · API'}</span>
        </div>
        {manual ? (
          <Manual ctx={ctx} />
        ) : (
          <>
            <div className="rulesTab78" role="group" aria-label="작업 설정 보기">
              {tabs.map(([v, l, Sym]) => (
                <button key={v} type="button" aria-pressed={pane === v} onClick={() => setPane(v)}>
                  <Sym size={15} />
                  {l}
                </button>
              ))}
            </div>
            {pane === 'data' ? (
              <DataPanel {...{ ctx, k, write, s }} />
            ) : (
              <ControlPanel {...{ ctx, k, write, s }} />
            )}
          </>
        )}
      </div>
      <div className="paneFoot77">
        <TextBtn className="muted77" onClick={close}>
          {small ? '흐름으로' : '닫기'}
        </TextBtn>
        <div className="fill" />
        <Btn primary icon={Play} onClick={() => testOne(k)}>
          이 작업만 시험
        </Btn>
      </div>
    </aside>
  )
}
