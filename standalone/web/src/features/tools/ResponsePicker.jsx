import React, { useMemo, useState } from 'react'
import { Braces, Check, ListTree } from 'lucide-react'
import { Field } from '../../shared/ActionUI.jsx'
import { responseOptions, mappedColumns } from '../../domain/connections/responseFields.js'

export default function Response({ sample, change, form, apply }) {
  const [target, select] = useState(form.result_path || '')
  const [omitted, setOmitted] = useState([])
  const analysis = useMemo(() => {
    try {
      return { options: responseOptions(sample) }
    } catch (err) {
      return { error: err.message, options: [] }
    }
  }, [sample])
  const selected = analysis.options.find((o) => o.path === target) || analysis.options[0]
  const chosen = selected?.columns.filter((col) => !omitted.includes(col.path))
  const cols = chosen ? mappedColumns(chosen, form.fields) : []
  const same =
    selected &&
    selected.path === form.result_path &&
    JSON.stringify(cols) ===
      JSON.stringify(
        form.fields.map(({ path, label, type, root_value }) => ({
          path,
          label,
          type,
          ...(root_value ? { root_value } : {}),
        })),
      )
  return (
    <details className="aDetails u71-sample" open={!form.fields.length || undefined}>
      <summary>
        <span>
          <ListTree size={16} /> 예시 응답에서 결과 찾기
        </span>
      </summary>
      <p>
        민감한 정보를 지운 예시를 붙여넣고 한 건으로 읽을 목록을 고르세요. 선택한 항목의 이름은 아래에서
        바꿀 수 있습니다.
      </p>
      <Field
        label="예시 응답 JSON"
        rows={4}
        value={sample}
        change={(v) => {
          change(v)
          setOmitted([])
          select(null)
        }}
      />
      {analysis.error && <p role="alert">{analysis.error}</p>}
      {selected && (
        <>
          <Field
            label="한 건의 기준"
            value={selected.path}
            change={(v) => {
              select(v)
              setOmitted([])
            }}
            options={analysis.options.map((o) => [
              o.path,
              (o.path || '응답 전체') + ' · ' + o.count + '건',
            ])}
          />
          <div className="u71-sample-list" role="group" aria-label="결과로 쓸 항목">
            {selected.columns.map((c) => (
              <label key={c.path}>
                <input
                  type="checkbox"
                  checked={!omitted.includes(c.path)}
                  onChange={(e) =>
                    setOmitted(
                      e.target.checked ? omitted.filter((p) => p !== c.path) : [...omitted, c.path],
                    )
                  }
                />
                <span>
                  {c.label}
                  <small>{c.path}</small>
                </span>
                <span>{c.sample}</span>
              </label>
            ))}
          </div>
          {!!selected.missing && <p>값이 없거나 형식이 다른 항목 {selected.missing}개는 제외했습니다.</p>}
          {cols.length > 100 && <p>한 번에 연결할 결과를 100개 이내로 선택하세요.</p>}
          <button
            type="button"
            className="btn"
            disabled={!cols.length || cols.length > 100 || same}
            onClick={() => apply({ fields: cols, result_path: selected.path })}
          >
            {same ? <Check size={15} /> : <Braces size={15} />}
            {same
              ? '결과 항목 반영됨'
              : form.fields.length
                ? '선택한 ' + cols.length + '개로 결과 교체'
                : '결과 ' + cols.length + '개 적용'}
          </button>
        </>
      )}
    </details>
  )
}
