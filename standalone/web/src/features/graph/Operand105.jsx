import { useMemo } from 'react'
import { operandsFor } from '../../domain/graph/routing.js'
import { sourceKey } from '../../domain/graph/operands105.js'

// Show the business labels. Store an identity, never a copied sample.
export function Operand105({ p, from, api, field, value, change, label = '비교 기준' }) {
  const options = useMemo(
    () => operandsFor(p, from, { connection_id: api }, field),
    [p, from, api, field?.key, field?.type],
  )
  if (!options.length && !value) return null
  const selected = options.find((x) => x.key === sourceKey(value))
  const groups = [...new Set(options.map((x) => x.group))]
  return (
    <label className="field98 operand105">
      <span>무엇과 비교하나요?</span>
      <select
        aria-label={label}
        value={sourceKey(value)}
        onChange={(e) => change(options.find((x) => x.key === e.currentTarget.value)?.ref)}
      >
        <option value="">직접 입력</option>
        {value && !selected && (
          <option value={sourceKey(value)} disabled>
            비교 기준 다시 선택
          </option>
        )}
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {options
              .filter((x) => x.group === group)
              .map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                  {x.detail ? ' · ' + x.detail : ''}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {value && (
        <small>
          {!selected
            ? '원래 값을 사용할 수 없어요. 다시 선택하세요.'
            : value.kind === 'row'
              ? '각 행에서 두 값을 비교해요.'
              : value.kind === 'input'
                ? '실행할 때 입력한 값을 기준으로 비교해요.'
                : '이전 작업의 조회 결과가 한 건일 때 비교해요.'}
        </small>
      )}
    </label>
  )
}
