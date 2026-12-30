import { useState } from 'react'
import { ArrowUp, ArrowDown, Plus, X } from 'lucide-react'
import { candidates, displayRef, fieldFor } from '../../domain/graph/cards114.js'
import { canJoinField, joinSeparators } from '../../domain/connections/plan.js'
import { joinedValue } from '../../domain/connections/preview.js'

const separatorLabels = ['가운뎃점', '쉼표', '공백', '줄 바꿈', '없음']
const normalize = (ref) =>
  'constant' in ref
    ? { constant: ref.constant }
    : { job_id: ref.job_id, connection_id: ref.connection_id, field: ref.field }
const keyFor = (ref) => JSON.stringify(normalize(ref))
const labelFor = (p, r) => ('constant' in r ? r.constant : displayRef(p, r))
export function JoinEditor114({ p, step, param, lookup, src, refs, value, apply, clear }) {
  const [parts, set] = useState(
    () =>
      src?.join ||
      (refs.length && refs) ||
      (typeof value === 'string' && value.trim() ? [{ constant: value }] : []),
  )
  const [separator, delimit] = useState(src?.separator ?? ' · ')
  const [text, edit] = useState('')
  const choices = [...(step.node.flow_inputs || []), ...candidates(p, step)].filter((ref) => {
    const f = fieldFor(p, ref)
    return canJoinField(f)
  })
  const selected = parts.map(keyFor)
  const full = parts.length >= 8
  const add = (r) => {
    if (!full && !selected.includes(keyFor(r))) set([...parts, r])
  }
  const move = (i, delta) => {
    const next = [...parts]
    next.splice(i + delta, 0, ...next.splice(i, 1))
    set(next)
  }
  let preview
  try {
    preview = joinedValue(param, { join: parts.map(normalize), separator }, lookup)
  } catch (error) {
    preview = error.message
  }
  return (
    <>
      <small>위에서부터 한 문자열로 합칩니다. 이전 산출물은 한 건일 때만 보냅니다.</small>
      {parts.map((r, i) => (
        <div className="line114" key={keyFor(r)}>
          <b>
            {i + 1}. {labelFor(p, r)}
          </b>
          <span className="space114" />
          <button aria-label={i + 1 + '번 위로'} disabled={i === 0} onClick={() => move(i, -1)}>
            <ArrowUp />
          </button>
          <button
            aria-label={i + 1 + '번 아래로'}
            disabled={i === parts.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown />
          </button>
          <button aria-label={i + 1 + '번 삭제'} onClick={() => set(parts.filter((_, j) => i !== j))}>
            <X />
          </button>
        </div>
      ))}
      <label>
        구분자
        <select value={separator} onChange={(e) => delimit(e.target.value)}>
          {joinSeparators.map((v, i) => (
            <option key={v} value={v}>
              {separatorLabels[i]}
            </option>
          ))}
        </select>
      </label>
      {!!parts.length && <pre aria-label="조합 미리보기">{preview}</pre>}
      <div className="line114">
        <input
          aria-label="조합할 텍스트"
          placeholder="직접 입력"
          maxLength={1000}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          className="outline114"
          disabled={full || !text.trim() || selected.includes(keyFor({ constant: text }))}
          onClick={() => {
            add({ constant: text })
            edit('')
          }}
        >
          <Plus />
          추가
        </button>
      </div>
      {choices
        .filter((r, i) => choices.findIndex((t) => keyFor(t) === keyFor(r)) === i)
        .map((r) => (
          <button
            key={keyFor(r)}
            className="choice114"
            disabled={full || selected.includes(keyFor(r))}
            onClick={() => add(r)}
          >
            <Plus />
            {displayRef(p, r)}
          </button>
        ))}
      <footer>
        {clear && <button onClick={clear}>연결 해제</button>}
        <button
          className="blue114"
          disabled={!parts.length || !!text.trim()}
          onClick={() =>
            apply({ join: parts.map(normalize), separator, refs: parts.filter((r) => r.label) })
          }
        >
          적용
        </button>
      </footer>
    </>
  )
}
