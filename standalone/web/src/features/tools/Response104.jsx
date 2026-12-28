import { useRef } from 'react'
import { Plus, Trash2, Rows3, Braces } from 'lucide-react'
import { blankResult, responseDraft } from './sample104.js'

export default function Response104({
  draft,
  change,
  text,
  write,
  attempted,
  responseIssue,
  beforeAddress,
}) {
  const root = useRef(null)
  const line = draft?.items || [],
    count = line[0]?.values.length || 1
  const edit = (i, patch) =>
    change({ ...draft, items: line.map((x, j) => (i === j ? { ...x, ...patch } : x)) })
  const add = () => {
    change({ ...draft, items: [...line, blankResult(count)] })
    requestAnimationFrame(() => root.current?.querySelector('#mocklabel-' + line.length)?.focus())
  }
  const remove = (i) =>
    change({
      ...draft,
      items: line.length > 1 ? line.filter((_, j) => i !== j) : [blankResult()],
      list: line.length > 1 && draft.list,
    })
  const more = () => {
    change({ items: line.map((x) => ({ ...x, values: [...x.values, ''] })), list: true })
    requestAnimationFrame(() => root.current?.querySelector('#mockval-0-' + count)?.focus())
  }
  const drop = (j) =>
    change({
      items: line.map((x) => ({ ...x, values: x.values.filter((_, k) => k !== j) })),
      list: count > 2,
    })
  const issue = draft && attempted && responseDraft(draft)
  return (
    <section className="grid104" aria-label="받을 값 설정" ref={root}>
      <header>
        <span className="n101">3</span>
        <h3>받을 값</h3>
        <span>모의 응답{count > 1 ? ' · ' + count + '건' : ''}</span>
      </header>
      <p>
        {beforeAddress
          ? '연습용 주소(example.test)에서 쓸 가상 응답이에요.'
          : '조회하면 돌아올 항목과 가상의 값을 적어 보세요.'}{' '}
        실제 정보나 인증 키는 입력하지 마세요.
      </p>
      {draft && (
        <>
          <div className="head104" aria-hidden="true">
            <span>업무에 보일 이름</span>
            <span>{count === 1 ? '시험값' : '시험값 · 1번'}</span>
            <span>API 응답 이름</span>
            <span>형식</span>
          </div>
          {line.map((r, i) => (
            <div className="field104" key={i}>
              <label>
                <span>업무에 보일 이름</span>
                <input
                  id={'mocklabel-' + i}
                  aria-label={'결과 ' + (i + 1) + ' 표시 이름'}
                  value={r.label}
                  maxLength={70}
                  placeholder={r.key || '예) 판정'}
                  onChange={(e) => edit(i, { label: e.target.value })}
                />
              </label>
              <label>
                <span>시험값</span>
                <TestValue {...{ r, i, edit }} j={0} bad={issue?.i === i && issue.j === 0} />
              </label>
              <label>
                <span>API 응답 이름</span>
                <input
                  id={'mockkey-' + i}
                  value={r.key}
                  aria-invalid={(issue?.i === i && issue?.j == null) || undefined}
                  aria-label={'결과 ' + (i + 1) + ' API 응답 이름'}
                  placeholder="예) status"
                  spellCheck="false"
                  onChange={(e) => edit(i, { key: e.target.value })}
                />
              </label>
              <label>
                <span>형식</span>
                <select
                  aria-label={'결과 ' + (i + 1) + ' 형식'}
                  value={r.type}
                  onChange={(e) =>
                    edit(i, {
                      type: e.target.value,
                      values:
                        e.target.value === 'boolean'
                          ? r.values.map((v) => (['true', 'false'].includes(v) ? v : ''))
                          : r.values,
                    })
                  }
                >
                  <option value="string">문자</option>
                  <option value="number">숫자</option>
                  <option value="boolean">참·거짓</option>
                </select>
              </label>
              <button
                type="button"
                className="clear104"
                title="항목 삭제"
                aria-label={'결과 ' + (i + 1) + ' 삭제'}
                onClick={() => remove(i)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {Array.from({ length: count - 1 }, (_, j) => (
            <div className="record104" key={j}>
              <strong>{j + 2}번</strong>
              <div>
                {line.map((r, i) => (
                  <label key={i}>
                    <span>{r.label || r.key || '항목 ' + (i + 1)}</span>
                    <TestValue {...{ r, i, edit }} j={j + 1} bad={issue?.i === i && issue.j === j + 1} />
                  </label>
                ))}
              </div>
              <button
                type="button"
                className="clear104"
                aria-label={j + 2 + '번 시험값 삭제'}
                onClick={() => drop(j + 1)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <div className="more104">
            <button type="button" className="link101" disabled={line.length >= 100} onClick={add}>
              <Plus size={15} />
              결과 항목 추가
            </button>
            <button type="button" className="link101" disabled={count >= 20} onClick={more}>
              <Rows3 size={15} />
              여러 건으로 시험
            </button>
          </div>
          {issue?.issue && <p className="fault104">{issue.issue}</p>}
        </>
      )}
      <div className="rawResult101">
        <label>
          <span>
            <Braces size={15} />
            {!draft
              ? '응답 JSON 수정'
              : !text
                ? '또는 문서의 응답 JSON 붙여넣기'
                : '응답 JSON · 표와 함께 바뀝니다'}
          </span>
          <textarea
            aria-label="응답 JSON 예시"
            aria-invalid={!!responseIssue}
            aria-describedby={responseIssue ? 'rawIssue105' : undefined}
            rows={!draft ? 5 : 2}
            placeholder="문서의 응답이 있으면 여기에 붙여 넣으세요."
            spellCheck="false"
            value={text}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        {responseIssue && (
          <p role="alert" id="rawIssue105" className="bodyIssue105">
            {responseIssue}
          </p>
        )}
        {!draft && !responseIssue && (
          <small>
            중첩된 응답은 그대로 시험 조회한 뒤 필요한 항목을 선택할 수 있어요. 이 칸을 비우면 표로
            돌아갑니다.
          </small>
        )}
      </div>
    </section>
  )
}
function TestValue({ r, i, j, edit, bad }) {
  const props = {
    id: 'mockval-' + i + '-' + j,
    'aria-invalid': bad || undefined,
    'aria-label': '결과 ' + (i + 1) + ' 시험값' + (j ? ' ' + (j + 1) + '번' : ''),
    value: r.values[j],
    onChange: (e) => edit(i, { values: r.values.map((v, k) => (j === k ? e.target.value : v)) }),
  }
  return r.type === 'boolean' ? (
    <select {...props}>
      <option value="">선택</option>
      <option value="true">참</option>
      <option value="false">거짓</option>
    </select>
  ) : (
    <input
      {...props}
      inputMode={r.type === 'number' ? 'decimal' : 'text'}
      placeholder={r.type === 'number' ? '예) 10' : !i && !j ? '예) 대기' : '값 입력'}
    />
  )
}
