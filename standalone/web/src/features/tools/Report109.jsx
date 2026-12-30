import { useState } from 'react'
import { Braces, CheckCircle2, ChevronsDown, Table2, Send, ChevronDown } from 'lucide-react'
import { Select109 } from './Token109.jsx'
import { wire109, project109 } from './request109.js'

export function Report109({ result: r, onChange, locked, report }) {
  const [view, set] = useState(r.preview ? 'request' : 'table')
  const [wide, expand] = useState(false)
  const { rows, raw, fields, groups, op } = r
  const visible = wide ? fields : fields.slice(0, 6)
  const count = rows.length
  function select(path) {
    try {
      onChange(project109(r, path))
    } catch (e) {
      report(e.message, 'response')
    }
  }
  return (
    <>
      <header className="reportHead108">
        <div className="count108">
          <h2>{r.preview ? '요청 미리보기' : '호출 결과'}</h2>
          {!r.preview && <span className="sum108">{count}건</span>}
          <span className="ok108">
            <CheckCircle2 size={15} aria-hidden="true" />
            {r.preview ? '전송 안 함' : r.status + (r.status === 200 ? ' OK' : '')}
          </span>
        </div>
        {!r.preview && (
          <div className="lineTools109">
            <button
              type="button"
              className="light108"
              aria-pressed={view === 'request'}
              onClick={() => set(view === 'request' ? 'table' : 'request')}
            >
              {view === 'request' ? (
                <Table2 size={16} aria-hidden="true" />
              ) : (
                <Send size={16} aria-hidden="true" />
              )}
              {view === 'request' ? '표로 보기' : '보낸 요청'}
            </button>
            <button
              type="button"
              className="light108 json108"
              aria-pressed={view === 'raw'}
              onClick={() => set(view === 'raw' ? 'table' : 'raw')}
            >
              {view === 'raw' ? (
                <Table2 size={16} aria-hidden="true" />
              ) : (
                <Braces size={17} aria-hidden="true" />
              )}
              {view === 'raw' ? '표로 보기' : '원본 JSON'}
            </button>
          </div>
        )}
      </header>
      {view === 'request' ? (
        <div className="requestWire109">
          <pre
            className="code108"
            role="region"
            aria-label={r.preview ? '전송 전 요청' : '보낸 요청 원문'}
            tabIndex={0}
          >
            {wire109(r)}
          </pre>
          <p className="hint109">
            응답 대기 {r.timeout}초{r.protected ? ' · 인증값 가림' : ''}
            {r.file && ' · 첨부 파일은 이름과 크기만 표시합니다.'}
          </p>
        </div>
      ) : view === 'raw' ? (
        <pre className="code108" tabIndex={0} role="region" aria-label="응답 원문">
          {JSON.stringify(raw, null, 2)}
        </pre>
      ) : (
        <>
          {groups.length > 1 && (
            <div className="collection109">
              <span>결과 위치</span>
              <Select109 disabled={locked} label="결과 목록" value={op.result_path} onChange={select}>
                {groups.map((g) => (
                  <option key={g.path} value={g.path}>
                    {(g.path || '응답 요약') + ' · ' + g.count + '건'}
                  </option>
                ))}
              </Select109>
            </div>
          )}
          {r.emptyMessage ? (
            <p className="hint109">{r.emptyMessage}</p>
          ) : count === 0 ? (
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
                                  (value === '정상'
                                    ? 'on108'
                                    : value === '점검 필요'
                                      ? 'warn108'
                                      : 'off108')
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
      )}
    </>
  )
}
