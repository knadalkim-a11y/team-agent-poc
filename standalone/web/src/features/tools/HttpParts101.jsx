import { constraintHint, optionName } from '../../domain/connections/inputs.js'
import { selectResponseFields } from './discovery.js'
import { Fragment, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Code2,
  FileJson2,
  ListChecks,
  Minus,
  Plus,
  Settings2,
  Trash2,
  Braces,
  CornerDownRight,
  ArrowDownRight,
  Link2,
} from 'lucide-react'
import {
  types101,
  structured101,
  places101,
  filled101,
  valueError101,
  lessons101,
  suggest101,
  safe101,
  renameParam102,
  request101,
  definition101,
} from './http101.js'
import { valueText } from '../../domain/connections/plan.js'

const inputPlace = {
  path: '주소 안 · Path',
  query: '주소 뒤 · Query',
  body: '요청 본문 · Body',
  header: '요청 헤더 · Header',
}
// Highlight the actual field being edited, even if two fields have the same value.
export function RequestView101({ op, values, compact = false, focusField }) {
  const { url, body, headers, args } = request101(op, values)
  const [host, query] = url.split('?')
  const hasBody =
    op.body_required || op.inputs?.some((p) => p.in === 'body' && Object.hasOwn(args, p.name))
  const k = focusField?.wire_name || focusField?.name
  const template = focusField?.in === 'path' ? definition101(op) : ''
  const path = template
    ? template.split(/(\{[^{}]+\})/).map((piece, index) => {
        if (!piece.startsWith('{')) return piece
        const name = piece.slice(1, -1),
          input = op.inputs.find((p) => (p.wire_name || p.name) === name)
        const value = args[input?.name],
          part = filled101(value)
            ? encodeURIComponent(typeof value === 'object' ? JSON.stringify(value) : String(value))
            : piece
        return name === k ? <mark key={index}>{part}</mark> : part
      })
    : host
  const params = query?.split('&').map((part, index) => (
    <Fragment key={index}>
      {index ? '&' : '?'}
      {focusField?.in === 'query' && part.split('=')[0] === encodeURIComponent(k) ? (
        <mark>{part}</mark>
      ) : (
        part
      )}
    </Fragment>
  ))
  const payload = (place, obj) =>
    JSON.stringify(obj, null, 2)
      .split('\n')
      .map((line, i) => (
        <Fragment key={i}>
          {i ? '\n' : ''}
          {focusField?.in === place && line.trimStart().startsWith(JSON.stringify(k) + ':') ? (
            <mark>{line}</mark>
          ) : (
            line
          )}
        </Fragment>
      ))
  return (
    <div className={'endpoint101 ' + (compact ? 'miniReq101' : '')}>
      <div className="call101">
        <b data-method={op.method}>{op.method}</b>
        <code>
          {path}
          {query && <em>{params}</em>}
        </code>
      </div>
      {Object.keys(headers).length > 0 && (
        <div className="payload101">
          <small>Header</small>
          <pre>{payload('header', headers)}</pre>
        </div>
      )}
      {hasBody && (
        <div className="payload101">
          <small>Body</small>
          <pre>{payload('body', body)}</pre>
        </div>
      )}
    </div>
  )
}
function InputSettings101({ op, p, set, cancel, remove, save, err, editing }) {
  const place = p.in
  const where =
    place === 'path'
      ? ['path']
      : ['query', ...(['POST', 'PUT', 'PATCH', 'DELETE'].includes(op.method) ? ['body'] : []), 'header']
  const [touched, mark] = useState(false)
  return (
    <div className="settings101">
      <div className="settingsGrid101">
        <label>
          요청에 쓰는 이름
          <input
            aria-label="요청에 쓰는 이름"
            autoFocus={!editing}
            placeholder="예) eqId"
            value={p.name}
            onChange={(e) => {
              const name = e.target.value.trim()
              const hint = suggest101(name)
              set({
                ...p,
                name,
                ...(!touched && !editing
                  ? { ...hint, label: hint.label === name ? '' : hint.label }
                  : {}),
              })
            }}
          />
        </label>
        <label>
          사용자에게 보일 이름
          <input
            placeholder="예) 설비 ID"
            value={p.label}
            onChange={(e) => {
              mark(true)
              set({ ...p, label: e.target.value })
            }}
          />
        </label>
        <label>
          보내는 위치
          <select
            value={place}
            onChange={(e) => set({ ...p, in: e.target.value })}
            disabled={where.length === 1}
          >
            {where.map((k) => (
              <option key={k} value={k}>
                {inputPlace[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          값의 형식
          <select value={p.type} onChange={(e) => set({ ...p, type: e.target.value })}>
            {Object.keys(types101).map((k) => (
              <option value={k} key={k}>
                {types101[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          필수 여부
          <select
            value={p.undecided ? '' : p.required ? 'y' : 'n'}
            onChange={(e) => set({ ...p, required: e.target.value === 'y', undecided: false })}
            disabled={place === 'path'}
          >
            {p.undecided && (
              <option disabled value="">
                문서 확인 필요
              </option>
            )}
            <option value="y">필수</option>
            <option value="n">선택</option>
          </select>
        </label>
        <label>
          입력 예시
          <input
            placeholder="예) EQ-0007"
            value={p.example ?? ''}
            onChange={(e) => set({ ...p, example: e.target.value })}
          />
        </label>
        <label className="spanning101">
          어디에서 찾는 값인가요?
          <input
            placeholder="예) 설비 명판의 관리 번호를 입력하세요."
            value={p.hint || ''}
            onChange={(e) => set({ ...p, hint: e.target.value })}
          />
        </label>
      </div>
      {err && (
        <p className="httpError101" role="alert">
          {err}
        </p>
      )}
      <div className="settingBtns101">
        {editing && place !== 'path' && (
          <button type="button" className="danger101" onClick={remove}>
            <Trash2 size={14} />
            항목 삭제
          </button>
        )}
        <span />
        <button type="button" onClick={cancel}>
          취소
        </button>
        <button type="button" className="solid101" onClick={save}>
          <Check size={15} />
          {editing ? '적용' : '항목 추가'}
        </button>
      </div>
    </div>
  )
}
const simpleHint = (p) => {
  if (p.format === 'date' || p.type === 'date') return '연-월-일'
  if (p.source101 === 'doc' && (p.lessonKey102 || p.name) === 'eqId') return 'EQ- 뒤 숫자 4자리'
  if (p.source101 === 'doc' && (p.lessonKey102 || p.name) === 'line') return 'A 또는 B'
  return types101[p.type] || '문자'
}
export function ParamRows101({ op, change, attempted, focusName, edit, setEdit }) {
  const [msg, notify] = useState('')
  const items = op.inputs
  function open(i) {
    notify('')
    if (edit?.i === i) return setEdit(null)
    setEdit({
      i,
      p: items[i]
        ? { ...items[i], name: items[i].wireDraft102 ?? items[i].name }
        : {
            in: ['POST', 'PUT', 'PATCH'].includes(op.method) ? 'body' : 'query',
            name: '',
            label: '',
            hint: '',
            type: 'string',
            required: true,
            example: '',
            source101: 'manual',
          },
    })
  }
  function patch(i, p, remove = false) {
    const inputs = [...items],
      values = { ...op.values },
      original = inputs[i]
    if (remove) {
      inputs.splice(i, 1)
      delete values[original.name]
    } else {
      const name = p.name.trim()
      if (!safe101(name)) return notify('공백·인증 정보 없이 API 문서에 나온 항목 이름을 입력하세요.')
      if (inputs.some((o, j) => i !== j && o.name === name)) return notify('이미 사용 중인 이름입니다.')
      if (p.undecided) return notify('API 문서에서 필수 여부를 확인한 후 선택해 주세요.')
      if (original?.name && original.name !== name) {
        values[name] = values[original.name] ?? ''
        delete values[original.name]
      }
      inputs[i] = {
        ...p,
        name,
        label: p.label?.trim() || name,
        wire_name: original && name === original.name ? original.wire_name || name : name,
        source101:
          original?.source101 === 'doc' && name === original.name && original.type === p.type
            ? 'doc'
            : 'manual',
      }
    }
    const renamed =
      !remove && original && p.name.trim() !== original.name ? renameParam102(op, i, p.name.trim()) : op
    if (!remove) {
      const row = inputs[i]
      if (op.lesson101 && original) row.lessonKey102 = original.lessonKey102 || original.name
      if (original && original.type !== row.type) {
        delete row.constraints
        delete row.enum
        delete row.aliases
        delete row.format
      }
      if (row.in !== 'body' || row.required) delete row.required_with_body
      if (row.in !== 'body') delete row.whole_body
      delete row.wireError102
      delete row.wireDraft102
    }
    change({ ...renamed, inputs, values })
    setEdit(null)
    notify('')
  }
  const editor = edit && (
    <InputSettings101
      key={edit.i}
      p={edit.p}
      op={op}
      editing={!!items[edit.i]}
      set={(p) => {
        notify('')
        setEdit({ ...edit, p })
      }}
      save={() => patch(edit.i, edit.p)}
      err={msg}
      cancel={() => setEdit(null)}
      remove={() => patch(edit.i, null, true)}
    />
  )
  const missing = items.filter((x) => x.undecided).length
  return (
    <div className="paramZone101">
      {missing > 0 && (
        <div className="infer101">
          <CircleAlert size={15} />
          <span>
            주소나 예시만으로는 필수 여부를 알 수 없어요. <b>{missing}개 항목</b>을 문서와 대조한 뒤 필수
            또는 선택으로 지정하세요.
          </span>
        </div>
      )}
      {!items.length && !edit && (
        <p className="emptyTxt101">
          {op.url
            ? '주소에 입력 항목이 없어요. 필요한 값이 있으면 아래에서 추가하세요.'
            : '주소를 입력하면 조건이 자동으로 나뉩니다. 주소를 모르더라도 문서에 있는 항목부터 추가할 수 있어요.'}
        </p>
      )}
      {!!items.length && (
        <div className="paramHeads101">
          <span>업무에 보일 이름</span>
          <span>시험할 값</span>
          <span>API에 보낼 이름</span>
          <i />
        </div>
      )}
      {items.map((p, i) => {
        const name = p.label || p.name,
          v = op.values[p.name] ?? ''
        const error =
          (attempted || filled101(v) || p.wireError102 || !p.label?.trim()) &&
          valueError101(p, op.values[p.name], op)
        const editRow = (changeSet, stale = true) =>
          change(
            {
              ...op,
              inputs: items.map((row, index) => (index === i ? { ...row, ...changeSet } : row)),
            },
            stale,
          )
        const inSettings = edit?.i === i
        const locked = !!edit
        const setValue = (val) => change({ ...op, values: { ...op.values, [p.name]: val } })
        const sendNull = op.values[p.name] === null && p.in === 'body' && p.constraints?.nullable
        const attr = {
          disabled: !!sendNull,
          id: 'http101-param-' + i,
          'aria-label': name + ' 시험값',
          value: v,
          'aria-invalid': !!error,
          'aria-describedby': 'p101-help-' + i,
          onChange: (e) => setValue(e.target.value),
        }
        return (
          <div className="parameter101" key={i}>
            <div className="paramRow101">
              <div className="paramName101">
                <label className="mobileField102" htmlFor={'label102-' + i}>
                  업무에 보일 이름
                </label>
                <input
                  className="labelEdit102"
                  id={'label102-' + i}
                  aria-label={p.name + ' 표시 이름'}
                  maxLength={70}
                  value={p.label ?? p.name}
                  autoComplete="off"
                  placeholder="표시 이름"
                  disabled={locked}
                  aria-invalid={!String(p.label ?? p.name).trim()}
                  onChange={(e) => editRow({ label: e.target.value }, false)}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) editRow({ label: p.name }, false)
                    else if (e.target.value.trim() !== e.target.value)
                      editRow({ label: e.target.value.trim() }, false)
                  }}
                />
                <div className="meta102">
                  <select
                    className={
                      p.undecided ? 'resolve101' : 'require102 ' + (p.required ? 'important101' : '')
                    }
                    aria-label={name + ' 필수 여부'}
                    value={p.undecided ? '' : p.required ? 'y' : 'n'}
                    disabled={p.in === 'path' || locked}
                    title={
                      p.in === 'path'
                        ? '주소 안에 들어가는 값은 필수입니다'
                        : '실행할 때 꼭 필요한 값인지 지정'
                    }
                    onChange={(e) =>
                      editRow({
                        required: e.target.value === 'y',
                        required_with_body: false,
                        undecided: false,
                      })
                    }
                  >
                    {p.undecided && (
                      <option value="" disabled>
                        확인 필요
                      </option>
                    )}
                    <option value="y">필수</option>
                    <option value="n">선택</option>
                  </select>
                  {p.in === 'path' && <small>주소 안</small>}
                </div>
              </div>
              <div className="paramVal101">
                <label className="mobileField102" htmlFor={attr.id}>
                  시험할 값
                </label>
                {structured101(p) ? (
                  <textarea
                    {...attr}
                    value={typeof v === 'object' ? JSON.stringify(v, null, 2) : v}
                    autoComplete="off"
                    spellCheck={false}
                    rows={3}
                    placeholder={p.type === 'array' ? '["A", "B"]' : '{"id":"A"}'}
                    maxLength={60000}
                  />
                ) : p.enum?.length || p.type === 'boolean' ? (
                  <select {...attr} value={String(v)}>
                    <option value="">{p.required ? '값을 선택하세요' : '보내지 않음'}</option>
                    {(p.enum || [true, false]).map((x) => (
                      <option key={String(x)} value={String(x)}>
                        {p.type === 'boolean' ? (x ? '예 · true' : '아니요 · false') : optionName(p, x)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...attr}
                    autoComplete="off"
                    type={p.type === 'date' ? 'date' : 'text'}
                    placeholder={
                      p.example
                        ? '예) ' + p.example
                        : p.undecided
                          ? '시험값 입력'
                          : p.required
                            ? '값 입력'
                            : '비워 둬도 됩니다'
                    }
                    maxLength={350}
                  />
                )}
                <small>
                  {simpleHint(p)}
                  {p.in === 'body' && p.constraints?.nullable && (
                    <label className="null107">
                      <input
                        type="checkbox"
                        aria-label={name + ' null 보내기'}
                        checked={!!sendNull}
                        onChange={(e) => setValue(e.target.checked ? null : '')}
                      />
                      null 보내기
                    </label>
                  )}
                  {filled101(p.example) &&
                    (p.source101 !== 'openapi' || String(v) !== String(p.example)) && (
                      <button
                        type="button"
                        className="sample101"
                        title="예시 값 넣기"
                        onClick={() => setValue(p.example)}
                      >
                        예시{' '}
                        {typeof p.example === 'object' ? JSON.stringify(p.example) : String(p.example)}
                      </button>
                    )}
                </small>
              </div>
              <div className="keyBox102">
                <label className="mobileField102" htmlFor={'wire102-' + i}>
                  API에 보낼 이름
                </label>
                <input
                  aria-label={name + ' 요청 이름'}
                  className="wireEdit102"
                  id={'wire102-' + i}
                  disabled={locked}
                  value={p.wireDraft102 ?? p.wire_name ?? p.name}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={120}
                  aria-invalid={!!p.wireError102}
                  aria-describedby={'p101-help-' + i}
                  placeholder="요청 이름"
                  onChange={(e) => change(renameParam102(op, i, e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && p.wireError102) {
                      e.stopPropagation()
                      change(renameParam102(op, i, p.name))
                    }
                  }}
                />
                <div className="where101">
                  {places101[p.in]} <code>{inputPlace[p.in]?.split(' · ')[1]}</code>
                </div>
              </div>
              <button
                type="button"
                aria-label={name + ' 입력 설정'}
                className="settingIcon101"
                disabled={!!edit && !inSettings}
                aria-expanded={inSettings}
                title="전송 위치, 값의 형식, 입력 안내 또는 항목 삭제"
                onClick={() => open(i)}
              >
                <Settings2 size={16} />
              </button>
              <div className="valueHelp101" id={'p101-help-' + i}>
                {error ? (
                  <span className="httpError101">
                    <CircleAlert size={14} />
                    {error}
                  </span>
                ) : (
                  [p.hint || (p.undecided ? '이름과 형식도 확인해 주세요.' : ''), constraintHint(p)]
                    .filter(Boolean)
                    .join(' · ')
                )}
              </div>
            </div>
            {edit?.i === i && editor}
          </div>
        )
      })}
      {edit?.i === items.length && editor}
      {!edit && (
        <button
          type="button"
          className="link101 addParam101"
          onClick={() => open(items.length)}
          disabled={items.length >= 40}
        >
          <Plus size={15} />
          입력 항목 추가
        </button>
      )}
    </div>
  )
}
function Dataset105({ result, locked, choose }) {
  const options = result.observed.groups
    .map((g) => {
      const { fields, rows } = selectResponseFields(result.observed, g.path)
      const list = !!g.path?.includes('[]') || rows.length > 1
      const sample = fields
        .slice(0, 3)
        .map((f) => f.label + ' ' + String(valueText(rows[0]?.[f.path]) || '값 없음').slice(0, 22))
        .join(' · ')
      return { path: g.path, list, count: rows.length, sample }
    })
    .sort((a, b) => Number(b.list) - Number(a.list))
  return (
    <fieldset className="pickset105">
      <legend>어떤 결과를 작업에 남길까요?</legend>
      {options.map((g) => (
        <label key={g.path}>
          <input
            type="radio"
            name="dataset105"
            checked={g.path === result.path}
            onChange={() => choose(g.path)}
            disabled={locked}
            aria-label={(g.list ? '목록 ' : '단일 정보 ') + g.count + '건 · ' + (g.path || '최상위')}
          />
          <span>
            <strong>{g.list ? '목록 ' + g.count + '건' : '단일 정보'}</strong>
            <code>{g.path || '최상위'}</code>
            <small>{g.sample}</small>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
export function Response101({ op, result, fields, modify, pick, locked = false }) {
  const [n, at] = useState(0),
    [rename, focus] = useState(-1)
  const groups = result?.observed?.groups || [],
    rowIndex = Math.min(n, Math.max(0, (result?.rows.length || 1) - 1))
  const row = result?.rows?.[rowIndex],
    count = result?.rows?.length || 0,
    kept = fields.filter((x) => x.selected !== false)
  if (!result) {
    const guide = lessons101[op.lesson101]
    return (
      <div className="await101">
        <div className="anticipate101">
          <ArrowDownRight size={17} />
          <b>{guide ? '받을 수 있는 값' : '응답 확인'}</b>
        </div>
        {guide && (
          <div className="schema101">
            {Object.values(guide.labels).map((k) => (
              <span key={k}>{k}</span>
            ))}
          </div>
        )}
        <p>
          {guide
            ? '시험 조회하면 여기에 실제 형태의 모의 값이 표시됩니다.'
            : '시험 후 업무 절차에서 쓸 항목을 선택합니다.'}
        </p>
      </div>
    )
  }
  if (result.metadata)
    return (
      <div className="await101">
        <b>HTTP {result.status}</b> · 응답 상태를 확인했습니다.
      </div>
    )
  if (result.preview)
    return (
      <div className="await101">
        <b>요청 내용을 확인했어요.</b>
        <p>
          변경할 수 있는 요청이라 전송하지 않았습니다. 실제 전송은 절차의 변경 요청에서 승인 후
          수행합니다.
        </p>
      </div>
    )
  return (
    <div className="response101" aria-live="polite">
      <div className="responseSummary101">
        <h3>
          <Check size={17} />
          {op.practice ? (op.lesson101 ? '모의 응답' : '예시 응답') : '조회 결과'}{' '}
          {!result.pending105 && <b>{count}건</b>}
        </h3>
        {!!count && <span>{kept.length}개 항목 선택</span>}
      </div>
      {groups.length > 1 && (
        <Dataset105
          result={result}
          locked={locked}
          choose={(path) => {
            at(0)
            focus(-1)
            pick(result.observed, path)
          }}
        />
      )}
      {result.pending105 ? (
        <p>목록이 여러 개예요. 사용할 목록을 선택하면 각 항목의 값을 볼 수 있어요.</p>
      ) : count > 0 ? (
        <>
          <p>체크한 값만 작업 결과로 남습니다. 이름을 눌러 바꿀 수 있어요.</p>
          {count > 1 && (
            <div className="page101">
              <button
                type="button"
                aria-label="이전 결과"
                disabled={!rowIndex}
                onClick={() => at(rowIndex - 1)}
              >
                ‹
              </button>
              <span>
                {rowIndex + 1} / {count}
              </span>
              <button
                type="button"
                aria-label="다음 결과"
                disabled={rowIndex === count - 1}
                onClick={() => at(rowIndex + 1)}
              >
                ›
              </button>
            </div>
          )}
          <div className="resultTable101">
            {fields.map((x, i) => (
              <div key={x.path} className={'resultLine101 ' + (x.selected === false ? 'skip101' : '')}>
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={x.selected !== false}
                  aria-label={x.label + ' 작업에 남기기'}
                  onChange={(e) => modify(i, { selected: e.target.checked })}
                />
                <div>
                  {rename === i && !locked ? (
                    <input
                      className="alias101"
                      autoFocus
                      aria-label={x.path + ' 표시 이름'}
                      value={x.label}
                      onChange={(e) => modify(i, { label: e.target.value })}
                      onBlur={() => focus(-1)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') focus(-1)
                      }}
                    />
                  ) : (
                    <button
                      disabled={locked}
                      type="button"
                      title="표시 이름 수정"
                      onClick={() => focus(i)}
                    >
                      {x.label || '이름 입력'}
                    </button>
                  )}
                  <code>{x.path}</code>
                </div>
                <b>{valueText(row?.[x.path]) || '값 없음'}</b>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="zero101">
          조건에 맞는 결과가 없어요.{' '}
          {op.lesson101
            ? '설비 ID를 EQ-0007로 바꾸고 다른 조건은 비운 뒤 다시 조회해 보세요.'
            : '값이 들어 있는 응답을 넣어 주세요.'}
        </p>
      )}
      <details>
        <summary>
          <Code2 size={14} />
          응답 원문 보기
        </summary>
        <pre>{JSON.stringify(result.observed?.raw, null, 2)}</pre>
      </details>
    </div>
  )
}
