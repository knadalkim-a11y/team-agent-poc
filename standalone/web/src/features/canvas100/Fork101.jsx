import { sampleRows105 } from '../../domain/graph/assumptions105.js'
import { Operand105 } from '../graph/Operand105.jsx'
import { usableFields } from '../review103/result.js'
import { sourceLabel, identify } from '../../domain/graph/operands105.js'
import { useState, useRef } from 'react'
import { GitMerge, GitBranch, CornerDownRight, Trash2, Plus, ArrowRight } from 'lucide-react'
import { Field, Select, Value, Button, Callout, Intro } from '../graph/PanelParts98.jsx'
import { useFlow } from '../../shared/FlowContext.jsx'
import { predicates, operators, multiRows, selectedCall } from '../../domain/graph/routing.js'
import { typed } from '../../domain/graph/sim98.js'
import { forkRows101 } from '../../domain/graph/sheet101.js'

function ConfirmOnPath({ side, fields, enabled, change, missing }) {
  if (!fields.length) return null
  return (
    <>
      <label className="skipLine101 quickCheck105">
        <input
          type="checkbox"
          aria-label={side + ' 분기값 확인'}
          checked={enabled != null}
          onChange={(e) => change(e.target.checked ? '' : null)}
        />
        <span>
          <b>{fields.map((f) => f.label).join(' · ')}</b> 보고 담당자 확인
        </span>
      </label>
      {enabled != null && (
        <>
          <Field
            label="확인할 일"
            aria={side + ' 확인할 일'}
            placeholder="어떤 점을 확인해야 하나요?"
            value={enabled}
            change={change}
          />
          <small className="checkHint105">
            {missing ? '결과가 없으면 직접 확인한 근거를 메모해야 해요. ' : ''}다른 값도 작업에서 추가할
            수 있어요.
          </small>
        </>
      )}
    </>
  )
}

export function Fork101({ from, Frame }) {
  const { free: a, p, f, design } = useFlow()
  const item = f.byJob[from].job
  const hasApi = item.apis.length > 0
  const [by, basis] = useState(hasApi ? 'api' : 'person')
  const [api, bind] = useState(item.route.connection_id || item.apis.at(-1)?.link)
  const fields = predicates(p, from, { connection_id: api })
  const first = fields.find((x) => /상태|판정|여부|결과값/.test(x.label)) || fields[0]
  const [field, select] = useState(first.key)
  const target = fields.find((f) => f.key === field) || first
  const activeCall = selectedCall(p, from, { connection_id: api })
  const operation = activeCall?.op
  const knownStates =
    target.key === 'state' && (operation?.lesson101 === 'status' || operation?.id === 'api-ees-v1-state')
  const rawItems = activeCall ? sampleRows105(activeCall) : []
  const samples =
    target.type === 'string' && target.key
      ? [
          ...new Set(
            [
              ...(knownStates ? ['이상', '정상'] : []),
              ...(target.values || []),
              ...(Array.isArray(rawItems) ? rawItems.slice(0, 6) : [rawItems]).map(
                (row) => row?.[target.key],
              ),
            ].filter((v) => typeof v === 'string' && v.trim() && v.length <= 24),
          ),
        ].slice(0, 4)
      : []
  const [rhs, setRhs] = useState()
  const [op, test] = useState('eq')
  const [v, write] = useState(target.type === 'boolean' ? 'true' : '')
  const [yes, editYes] = useState('조치 필요'),
    [no, editNo] = useState('정상')
  const [aName, taskA] = useState(''),
    [bName, taskB] = useState(''),
    [joinName, taskJoin] = useState('')
  const [many, howMany] = useState('any')
  const next = f.byJob[item.route.next]
  const [skip, bypass] = useState(!!next),
    [join, merge] = useState(true)
  const judge = by === 'person'
  const [additional, paths] = useState([])
  const serial = useRef(0)
  const [stopAtOther, setStop] = useState(false)
  const stopOther = !judge && additional.length > 0 && skip && join && stopAtOther
  const canSplit = !judge && !rhs && op === 'eq' && target.key && target.type !== 'boolean'
  const addCase = () => {
    const id = 'path' + ++serial.current
    const value = samples.find((s) => s !== v && !additional.some((r) => r.value === s)) || ''
    paths([...additional, { id, name: '', value }])
    warn('')
    a.setEditing(true)
    requestAnimationFrame(() => jump('조건 ' + (additional.length + 2) + ' 비교값'))
  }
  function removeCase(slot) {
    paths((before) => before.filter((x) => x.id !== slot))
    setReview(({ [slot]: drop, ...rest }) => rest)
    setException((old) =>
      Object.fromEntries(Object.entries(old).map(([k, x]) => [k, x === slot ? 'keep' : x])),
    )
    warn('')
  }
  const reviseCase = (slot, patch) =>
    paths((before) => before.map((x) => (x.id === slot ? { ...x, ...patch } : x)))
  const [problem, warn] = useState('')
  const exceptionRows = useRef()
  const [reviews, setReview] = useState({ first: null, second: null })
  const chosen = usableFields(activeCall).filter(
    (f) => f.key === target.key || (rhs?.kind === 'row' && f.key === rhs.field),
  )
  const reviewFields =
    judge ||
    !target.key ||
    p.byId.get(from)?.node.local_result ||
    !chosen.some((f) => f.key === target.key)
      ? []
      : chosen
  const reference = rhs?.job_id && identify(p, from, { connection_id: api }, target, rhs)
  const displayFields = reference ? [...reviewFields, reference] : reviewFields
  function confirmOn(slot, side) {
    return (
      reviewFields.length > 0 && (
        <ConfirmOnPath
          fields={displayFields}
          side={side}
          enabled={reviews[slot]}
          missing={Object.values(exception).includes(slot)}
          change={(v) => {
            setReview((last) => ({ ...last, [slot]: v }))
            warn('')
            a.setEditing(true)
          }}
        />
      )
    )
  }
  const [exception, setException] = useState({ empty: 'keep', fail: 'keep' })
  function jump(name) {
    const el =
      name === '두 번째 경로 건너뛰기'
        ? document.querySelector('.freePanel100 [data-skip105]')
        : exceptionRows.current?.closest('form')?.querySelector('[aria-label="' + name + '"]') ||
          document.querySelector('.freePanel100 [aria-label="' + name + '"]')
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center' })
  }
  function invalid(name, text) {
    warn(text)
    jump(name)
  }
  function run() {
    if (
      !judge &&
      !rhs &&
      (!String(v).trim() ||
        (['integer', 'number'].includes(target.type) && !Number.isFinite(+v)) ||
        (target.type === 'integer' && !Number.isInteger(+v)) ||
        (!target.key && (+v < 0 || +v > 1000)))
    )
      return invalid(
        '비교값',
        target.key
          ? '조건을 판단할 비교값을 입력하거나 기준을 선택하세요.'
          : '결과 건수는 0부터 1,000까지 입력하세요.',
      )
    if (judge && (!yes.trim() || !no.trim() || yes.trim() === no.trim()))
      return invalid(
        !yes.trim() ? '첫 번째 조건' : '두 번째 조건',
        '서로 다른 두 판정 이름을 입력하세요.',
      )
    if (!aName.trim())
      return invalid('첫 번째 경로 작업', '첫 번째 경로에서 실행할 작업 이름을 입력하세요.')
    if (additional.length && !canSplit) {
      return invalid(
        '추가 조건 지우기',
        '여러 값을 나누려면 같은 항목에서 ‘같음’과 ‘직접 입력’을 선택하세요. 또는 추가 조건을 지워주세요.',
      )
    }
    const taken = new Set([typed(target, v)])
    for (const [i, path] of additional.entries()) {
      const value = typed(target, path.value)
      const label = '조건 ' + (i + 2)
      if (
        !path.value.trim() ||
        (target.type === 'number' && !Number.isFinite(value)) ||
        (target.type === 'integer' && !Number.isSafeInteger(value))
      )
        return invalid(label + ' 비교값', label + '에 다른 비교값을 입력하세요.')
      if (taken.has(value))
        return invalid(label + ' 비교값', label + ' 값이 위와 같아요. 서로 다른 값을 입력하세요.')
      taken.add(value)
      if (!path.name.trim())
        return invalid(label + ' 실행할 작업', label + '에서 실행할 작업 이름을 입력하세요.')
    }
    if (!skip && !bName.trim())
      return invalid('두 번째 경로 작업', '두 번째 작업 이름을 입력하거나 새 작업 없이 연결하세요.')
    if (join && !next && !joinName.trim())
      return invalid('합류 후 공통 작업', '합류 후 공통 작업 이름을 입력하거나 합류를 해제하세요.')
    const reviewLinks = {}
    if (reviewFields.length)
      for (const [slot, side] of [
        ['first', '첫 번째 경로'],
        ...additional.map((x, i) => [x.id, '조건 ' + (i + 2)]),
        ['second', '두 번째 경로'],
      ]) {
        if (reviews[slot] == null || (slot === 'second' && skip)) continue
        if (!reviews[slot].trim())
          return invalid(side + ' 확인할 일', '담당자가 무엇을 확인해야 하는지 적어주세요.')
        reviewLinks[slot] = {
          name: reviews[slot].trim(),
          fields: reviewFields.map((f) => f.key),
          reference: reference?.ref,
        }
      }
    const spec = {
      reviews: reviewLinks,
      additional: additional.map((x) => ({ ...x, value: typed(target, x.value) })),
      stopOther,
      by,
      api,
      yes,
      no,
      skip,
      join,
      aName,
      bName,
      joinName,
      exception: judge ? undefined : exception,
      rule: judge
        ? null
        : { field: target.key, op, ...(rhs ? { rhs } : { value: typed(target, v) }), match: many },
    }
    a.commit(
      (d) => forkRows101(d, from, spec),
      from,
      join
        ? '분기와 합류를 추가했어요. 선 위의 조건을 눌러 다른 조건도 추가할 수 있어요.'
        : '분기를 추가했어요. 선 위의 조건을 누르면 수정하거나 추가할 수 있어요.',
    )
  }
  const destination = next?.job.title || (join ? joinName || '공통 작업' : '종료')
  const compareTo = rhs
    ? sourceLabel(p, from, { connection_id: api }, target, rhs)
    : target.type === 'boolean'
      ? v === 'true'
        ? '예'
        : '아니요'
      : v.trim() || '비교값'
  const condition = judge
    ? yes
    : target.label +
      ' ' +
      {
        eq: '=',
        neq: '≠',
        lt: '<',
        lte: '≤',
        gt: '>',
        gte: '≥',
        contains: '포함',
        notContains: '미포함',
      }[op] +
      ' ' +
      compareTo
  return (
    <Frame
      title="분기 추가"
      label="분기 적용"
      submit={run}
      onEdit={() => warn('')}
      feedback={
        problem ? (
          <div role="alert" className="missing105">
            {problem}
          </div>
        ) : (
          <div className="forkSummary105" aria-label="적용할 경로">
            <button
              type="button"
              onClick={() => jump('첫 번째 경로 작업')}
              title={condition + ' → ' + aName}
            >
              <b>{condition}</b>
              <ArrowRight size={13} />
              <span>{aName.trim() || '작업 이름 입력'}</span>
            </button>
            {additional.length > 0 && (
              <button type="button" onClick={() => jump('조건 2 비교값')}>
                <b>
                  {target.label} = {additional[0].value || '비교값'}
                </b>
                <ArrowRight size={13} />
                <span>
                  {additional[0].name || '작업 이름 입력'}
                  {additional.length > 1 ? ' 외 ' + (additional.length - 1) + '개' : ''}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                jump(
                  stopOther
                    ? '그 외 처리'
                    : skip
                      ? join && !next
                        ? '합류 후 공통 작업'
                        : '두 번째 경로 건너뛰기'
                      : '두 번째 경로 작업',
                )
              }
            >
              <b>{judge ? no : '그 외'}</b>
              <ArrowRight size={13} />
              <span>
                {stopOther ? '여기서 종료' : skip ? destination : bName.trim() || '작업 이름 입력'}
              </span>
            </button>
          </div>
        )
      }
    >
      <div className="source105">
        <Intro k={from} />
        {hasApi && !judge && (
          <button
            className="exceptionJump103"
            type="button"
            onClick={() => {
              exceptionRows.current?.scrollIntoView({ block: 'nearest' })
              exceptionRows.current?.querySelector('select')?.focus({ preventScroll: true })
            }}
          >
            결과 없음 · 호출 실패 경로 <ArrowRight size={14} />
          </button>
        )}
      </div>
      {!a.editing && p.steps.some((step) => step.index > p.byId.get(from).index) && (
        <Button
          onClick={() => {
            a.dismiss()
            design.show('branch', { from })
          }}
          icon={ArrowRight}
        >
          기존 작업으로 분기 연결
        </Button>
      )}

      {hasApi ? (
        <Select
          label="무엇으로 경로를 정하나요?"
          options={[
            ['api', 'API 결과값'],
            ['person', '담당자가 직접 판정'],
          ]}
          value={by}
          change={basis}
        />
      ) : (
        <p className="forkTip101">담당자가 판정한 결과에 따라 두 경로 중 하나를 실행합니다.</p>
      )}
      {!judge && (
        <>
          {item.apis.length > 1 && (
            <Select
              label="기준 API"
              value={api}
              change={(k) => {
                bind(k)
                setReview({ first: null, second: null })
                setRhs(undefined)
                select(null)
                test('eq')
                write('')
              }}
              options={item.apis.map((a) => [a.link, a.title])}
            />
          )}
          <div className="predicate105">
            <Select
              label="기준이 되는 결과"
              value={target.key}
              options={fields.map((s) => [s.key, s.label])}
              change={(k) => {
                select(k)
                setReview({ first: null, second: null })
                setRhs(undefined)
                test('eq')
                write(fields.find((x) => x.key === k)?.type === 'boolean' ? 'true' : '')
              }}
            />
            <Select label="비교" value={op} change={test} options={operators(target)} />
          </div>
          <div className="operandPair105">
            <Operand105
              p={p}
              from={from}
              api={api}
              field={target}
              value={rhs}
              change={(ref) => {
                setRhs(ref)
                warn('')
              }}
            />

            {!rhs && (
              <Value
                label="비교값"
                aria="비교값"
                f={target}
                value={v}
                change={write}
                placeholder={
                  target.type === 'string'
                    ? samples.length
                      ? '예) ' + samples[0]
                      : '비교할 값'
                    : '예) 1'
                }
              />
            )}
          </div>
          {!rhs && !!samples.length && (
            <div className="choice102">
              <span>결과 예시</span>
              {samples.map((example) => (
                <button
                  type="button"
                  key={example}
                  aria-pressed={v === example}
                  onClick={() => {
                    write(example)
                    warn('')
                    a.setEditing(true)
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          )}
          {!rhs && op === 'eq' && v.trim() && target.type === 'string' && (
            <p className="forkTip101 matchTip102">
              {target.label} 값이 ‘{v.trim()}’와 정확히 같을 때만 첫 경로로 갑니다.
            </p>
          )}
          {multiRows(p, from, { connection_id: api }) && target.key && (
            <Select
              label="여러 결과일 때"
              value={many}
              change={howMany}
              options={[
                ['any', '한 건이라도 해당'],
                ['all', '모두 해당'],
              ]}
            />
          )}
        </>
      )}
      <div className="splitGroup101">
        <strong>
          <GitBranch size={15} />
          {judge ? '첫 번째 판정' : '조건에 맞으면'}
        </strong>
        {judge && <Field label="첫 번째 조건" value={yes} change={editYes} />}
        <Field
          label="실행할 새 작업"
          aria="첫 번째 경로 작업"
          value={aName}
          change={taskA}
          placeholder="예) 현장 상태 확인"
        />
        {confirmOn('first', '첫 번째 경로')}
      </div>
      {additional.length > 0 && !canSplit && (
        <div className="conflictCase105" role="alert">
          직접 입력한 값이 ‘같음’일 때만 값별로 나눌 수 있어요. 기존 조건으로 돌아가거나 추가 조건을
          지워주세요.
          <button
            type="button"
            aria-label="추가 조건 지우기"
            onClick={() => additional.forEach((x) => removeCase(x.id))}
          >
            추가 조건 지우기
          </button>
        </div>
      )}
      {canSplit &&
        additional.map((x, i) => {
          const label = '조건 ' + (i + 2)
          return (
            <div className="splitGroup101 extraPath105" key={x.id}>
              <strong>
                <GitBranch size={15} />
                {label}
                <button type="button" aria-label={label + ' 삭제'} onClick={() => removeCase(x.id)}>
                  <Trash2 size={16} />
                  삭제
                </button>
              </strong>
              <Value
                label={target.label + ' 값이 다음과 같으면'}
                aria={label + ' 비교값'}
                f={target}
                value={x.value}
                change={(value) => reviseCase(x.id, { value })}
                placeholder="비교값"
              />
              <Field
                label="실행할 새 작업"
                aria={label + ' 실행할 작업'}
                value={x.name}
                change={(name) => reviseCase(x.id, { name })}
                placeholder="작업 이름 입력"
              />
              {confirmOn(x.id, label)}
            </div>
          )
        })}
      {canSplit && additional.length < 5 && (
        <button type="button" className="addCase105" onClick={addCase}>
          <Plus size={15} /> {target.label}의 다른 값으로 경로 추가
        </button>
      )}
      <div className="splitGroup101">
        <strong>
          <CornerDownRight size={15} />
          {judge ? '두 번째 판정' : '그 외 값이면'}
        </strong>
        {judge && <Field label="두 번째 조건" value={no} change={editNo} />}
        <label className="skipLine101">
          <input type="checkbox" data-skip105 checked={skip} onChange={(e) => bypass(e.target.checked)} />
          {additional.length && join && !judge
            ? '새 작업 없이 진행'
            : join
              ? '새 작업 없이 합류'
              : '여기서 종료'}
        </label>
        {!!additional.length && join && skip && !judge && (
          <Select
            label="그 외 처리"
            value={stopAtOther ? 'stop' : 'join'}
            change={(v) => setStop(v === 'stop')}
            options={[
              ['join', '바로 합류'],
              ['stop', '여기서 종료'],
            ]}
          />
        )}
        {!skip && (
          <Field
            label="실행할 새 작업"
            aria="두 번째 경로 작업"
            value={bName}
            change={taskB}
            placeholder="예) 정상 상태 기록"
          />
        )}
        {!skip && confirmOn('second', '두 번째 경로')}
      </div>
      <div className="mergeGroup101">
        <strong>
          <GitMerge size={16} />
          합류
        </strong>
        {next ? (
          <p>
            기존 다음 작업인{' '}
            <b>
              {next.no} {destination}
            </b>
            에서 두 경로가 다시 만납니다.
          </p>
        ) : (
          <>
            <label className="skipLine101">
              <input type="checkbox" checked={join} onChange={(e) => merge(e.target.checked)} />두 경로가
              다시 만나는 작업 추가
            </label>
            {join && (
              <Field
                label="합류 후 공통 작업"
                value={joinName}
                change={taskJoin}
                placeholder="예) 점검 결과 인계"
              />
            )}
          </>
        )}
      </div>
      {hasApi && !judge && (
        <div className="exception103" ref={exceptionRows}>
          <strong>조회값이 없을 때</strong>
          {['empty', 'fail'].map((kind) => {
            const was = item.route[kind]
            return (
              <Select
                key={kind}
                label={kind === 'empty' ? '결과 없음' : '호출 실패'}
                value={exception[kind]}
                change={(v) => setException((prev) => ({ ...prev, [kind]: v }))}
                options={[
                  [
                    'keep',
                    was ? '기존 경로 · ' + (f.byJob[was]?.job.title || '다음 작업') : '여기서 종료',
                  ],
                  ['first', aName.trim() || '첫 번째 경로 작업'],
                  ...additional.map((x, i) => [x.id, x.name.trim() || '조건 ' + (i + 2) + ' 작업']),
                  ...(!skip || (join && !stopOther)
                    ? [['second', skip ? destination : bName.trim() || '두 번째 경로 작업']]
                    : []),
                  ...((!skip || stopOther) && join ? [['join', destination + ' · 합류']] : []),
                  ...(was ? [['stop', '여기서 종료']] : []),
                ]}
              />
            )
          })}
          <p>값이 없거나 호출에 실패해도 직접 확인할 작업으로 이어갈 수 있어요.</p>
        </div>
      )}
      {hasApi && judge && <p className="forkTip101">결과 없음과 호출 실패는 기존 경로를 유지합니다.</p>}
    </Frame>
  )
}
