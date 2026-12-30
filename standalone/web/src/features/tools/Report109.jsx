import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Select109 } from './Token109.jsx'
import { project109 } from './request109.js'

export function ResultLocation109({ result, onChange, locked }) {
  const [problem, setProblem] = useState('')
  function select(path) {
    try {
      onChange(project109(result, path))
      setProblem('')
    } catch (error) {
      setProblem(error.message)
    }
  }
  return (
    <>
      <div className="collection109">
        <span>결과 위치</span>
        <Select109 disabled={locked} label="결과 목록" value={result.op.result_path} onChange={select}>
          {result.groups.map((g) => (
            <option key={g.path} value={g.path}>
              {(g.path || '최상위') + ' · ' + g.count + '건'}
            </option>
          ))}
        </Select109>
      </div>
      {problem && (
        <p role="alert" className="problem108">
          {problem}
        </p>
      )}
    </>
  )
}

export function ResultTable109({ result: { rows, fields, op } }) {
  const [wide, expand] = useState(false)
  const visible = wide ? fields : fields.slice(0, 6)
  return (
    <>
      {!rows.length ? (
        <div className="none108">
          <strong>조건에 맞는 결과가 없어요.</strong>
          <span>조회 조건을 바꾸고 다시 호출하세요.</span>
        </div>
      ) : (
        <div className="table108" role="region" aria-label="조회 결과 표" tabIndex={0}>
          <table aria-label="조회 결과">
            <thead>
              <tr>
                {visible.map((f) => (
                  <th
                    key={f.path}
                    scope="col"
                    className={['number', 'integer'].includes(f.type) ? 'num108' : ''}
                    title={f.path}
                  >
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {visible.map((f) => {
                    const value = row[f.path] ?? '—',
                      tail = f.path.split('.').at(-1)
                    return (
                      <td
                        key={f.path}
                        className={
                          /id$/i.test(tail)
                            ? 'id108'
                            : ['number', 'integer'].includes(f.type)
                              ? 'num108'
                              : ''
                        }
                      >
                        <span className="colname108">{f.label}</span>
                        {tail === 'state' && ['정상', '점검 필요', '가동 중지'].includes(value) ? (
                          <span
                            className={
                              'state108 ' +
                              (value === '정상' ? 'on108' : value === '점검 필요' ? 'warn108' : 'off108')
                            }
                          >
                            <i />
                            {value}
                          </span>
                        ) : (
                          <span>{String(value)}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {fields.length > 6 && (
        <button
          className="light108 reveal109"
          type="button"
          aria-expanded={wide}
          onClick={() => expand(!wide)}
        >
          <ChevronDown size={16} aria-hidden="true" />
          {wide ? '처음 6개 열만 보기' : fields.length - 6 + '개 열 더 보기'}
        </button>
      )}
      {op.request_settings?.matrix && (
        <p className="footNote109">
          열 이름과 각 행의 값을 순서대로 맞췄어요. <code>columns</code> · <code>rows</code>
        </p>
      )}
    </>
  )
}
