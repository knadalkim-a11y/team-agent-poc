import { ScanLine, Link2, MessageSquareText, ChevronDown } from 'lucide-react'
import { gapText, shortValue, readSourceRows, runTarget } from '../features/execution/fields.js'
export function RunTarget({ run, fields, values, trial }) {
  const item = runTarget(run, fields, values)
  if (!item) return null
  return (
    <div className="ref86" role="group" aria-label="이번 수행 대상">
      <ScanLine size={16} aria-hidden="true" />
      <span>{item.name}</span>
      <strong title={item.value}>{item.value}</strong>
      {trial !== undefined && <span className="kind86">{trial ? '시험' : '수행'}</span>}
    </div>
  )
}
export function AssignedValue({ run, source, item, rows: given, title }) {
  if (!source) return null
  const { restricted, rows } = given ? { rows: given } : readSourceRows(run, source, item)
  const from = title || run?.definition?.nodes[source.job_id]?.name || '이전 작업'
  if (!restricted && !rows?.length)
    return (
      <section className="received86 missing86" aria-label="전달 결과 없음">
        <Link2 size={15} />
        <span>
          <b>{source.label || '조회 결과'}</b>{' '}
          {source.whenMissing === 'skip' ? '· 이 경로에서는 생략합니다.' : gapText(source)}
        </span>
      </section>
    )
  return (
    <section className="received86" aria-label="담당자에게 전달된 결과">
      <div className="miniHead86">
        <Link2 size={15} />
        {from}에서 받은 값
      </div>
      {restricted ? (
        <p>이 계정에서 볼 수 없는 원본입니다.</p>
      ) : !rows?.length ? (
        <p>{gapText(source)}</p>
      ) : (
        <>
          <div className="got86">
            <span>{source.label || source.field}</span>
            <b>{shortValue(rows[0]?.[source.field])}</b>
          </div>
          {rows.length > 1 && (
            <details>
              <summary>
                전체 {rows.length}건 보기
                <ChevronDown size={15} />
              </summary>
              <ol>
                {rows.map((row, i) => (
                  <li key={i}>{shortValue(row[source.field])}</li>
                ))}
              </ol>
            </details>
          )}
        </>
      )}
    </section>
  )
}
