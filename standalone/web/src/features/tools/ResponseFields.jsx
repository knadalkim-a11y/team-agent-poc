import { useState } from 'react'
import { ArrowRight, CircleAlert, ListFilter } from 'lucide-react'
import { Editable, Select, Btn } from '../../shared/Controls.jsx'
import { valueText } from '../../domain/connections/plan.js'
import { fieldName } from './parameters.js'
import { metadataOnly } from '../../domain/connections/methods.js'
import { describeInputs } from './discovery.js'

export function FieldShortcuts({ catalog, firstExample, choose }) {
  const choices = catalog.apis
    .filter((op) => op.can_use && op.local && op.state === 'active' && op.method === 'GET')
    .sort((a, b) => Number(b.id === firstExample) - Number(a.id === firstExample))
    .slice(0, 4)
  return (
    <div className="shortcuts87">
      <p>
        {choices.length
          ? '내장 API에서 보낼 값과 받는 결과를 확인해 보세요.'
          : '서비스를 선택하고 요청 경로를 입력하세요. API 문서에서 시작할 수도 있습니다.'}
      </p>
      {choices.map((r) => (
        <button key={r.id} type="button" onClick={() => choose(r)} title={r.name + ' 열기'}>
          <span>
            <b>{r.name}</b>
            <code>
              <i className="verb88" data-method={r.method}>
                {r.method}
              </i>
              {r.url}
            </code>
          </span>
          <span>
            {r.inputs[0]?.label || '입력 없음'}
            <ArrowRight size={14} />
            {r.fields[0]?.label || '조회 결과'}
          </span>
        </button>
      ))}
    </div>
  )
}
export default function ResponseFields({
  form,
  result,
  patch,
  pathChange,
  readOnly,
  sheet,
  matched,
  assign,
  again,
}) {
  const [show, setShow] = useState(false)
  const { rows, args, groups } = result
  const group = groups?.find((g) => g.path === form.result_path)
  const visible = form.fields.filter((f) => !readOnly || f.selected !== false)
  const replace = (path, obj) => patch(form.fields.map((f) => (f.path === path ? { ...f, ...obj } : f)))
  const hasGaps = visible.some(
    (f) => f.selected !== false && rows.some((row) => !String(row[f.path] ?? '').trim()),
  )
  const known = Object.values(matched)
  const pending = sheet.filter((s) => !known.includes(s))
  if (metadataOnly(form) && (!rows.length || !visible.length))
    return (
      <div className="summary87" role="status">
        <span>{describeInputs(form.inputs, args)}</span>
        <ArrowRight size={16} />
        <b>응답 상태 확인 완료</b>
      </div>
    )
  return (
    <>
      <div className="summary87" role="status">
        <span>{describeInputs(form.inputs, args)}</span>
        <ArrowRight size={16} />
        <b>{rows.length}건</b>
      </div>
      {!readOnly && groups?.length > 1 && (
        <label className="wide87">
          사용할 목록
          <Select
            label="사용할 목록"
            value={form.result_path}
            options={groups.map((g) => [g.path, (g.path || '기본 정보') + ' · ' + g.count + '건'])}
            onChange={pathChange}
          />
        </label>
      )}
      {rows.length ? (
        <>
          {!readOnly && (
            <p className="hint87">업무에 쓸 열을 체크하세요. 열 이름은 눌러서 바꿀 수 있습니다.</p>
          )}
          <div className="grid87" tabIndex={0} aria-label="시험 조회 결과 표">
            <table>
              <thead>
                <tr>
                  {visible.map((f) => (
                    <th key={f.path} scope="col" className={f.selected === false ? 'omit87' : ''}>
                      <div>
                        {!readOnly && (
                          <input
                            type="checkbox"
                            aria-label={f.label + ' 사용'}
                            checked={f.selected !== false}
                            onChange={(e) => replace(f.path, { selected: e.currentTarget.checked })}
                          />
                        )}
                        {readOnly ? (
                          <span>{f.label}</span>
                        ) : (
                          <Editable
                            value={f.label}
                            label={f.label + ' 열 이름 변경'}
                            onChange={(v) => replace(f.path, { label: v || f.label })}
                          />
                        )}
                      </div>
                      {!readOnly && <small title={f.path}>{fieldName(f)}</small>}
                      {!readOnly && sheet.length > 0 && (
                        <Select
                          label={fieldName(f) + '에 연결할 표 열'}
                          value={matched[f.path] || ''}
                          options={[
                            ['', '표 열 선택'],
                            ...sheet.map((name) => [
                              name,
                              name,
                              known.includes(name) && matched[f.path] !== name,
                            ]),
                          ]}
                          onChange={(name) => {
                            assign({ ...matched, [f.path]: name })
                            replace(f.path, { label: name || fieldName(f), selected: true })
                          }}
                        />
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, show ? rows.length : 5).map((r, i) => (
                  <tr key={i}>
                    {visible.map((f) => (
                      <td key={f.path} className={f.selected === false ? 'omit87' : ''}>
                        {String(r[f.path] ?? '').trim() ? valueText(r[f.path]) : <em>값 없음</em>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 5 && (
            <Btn className="flat tinted" small onClick={() => setShow(!show)}>
              {show ? '5건만 보기' : '전체 ' + rows.length + '건 보기'}
            </Btn>
          )}
          {!readOnly && pending.length > 0 && (
            <p className="warn87">
              표에서 아직 연결하지 않은 열 · {pending.join(', ')}. 열 이름 아래에서 짝을 선택하세요.
            </p>
          )}
          {hasGaps && (
            <p className="warn87">
              <CircleAlert size={15} />빈 값은 다음 작업의 필수 입력으로 보낼 수 없습니다.
            </p>
          )}
          {!!group?.missing && (
            <p className="warn87">값이 없거나 형식이 다른 열 {group.missing}개는 제외했습니다.</p>
          )}
        </>
      ) : (
        <div className="zero87">
          <ListFilter size={21} />
          <strong>조건에 맞는 결과가 없습니다</strong>
          <p>조회는 완료됐습니다. 조건을 바꿔 다시 시험해 보세요.</p>
          {!readOnly && !visible.length && (
            <small>등록하려면 결과가 있는 조건으로 항목을 확인하세요.</small>
          )}
          {again && <Btn onClick={again}>조건 바꾸기</Btn>}
        </div>
      )}
    </>
  )
}
