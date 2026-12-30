import { useState, useRef } from 'react'
import { Paperclip, Sheet, Upload, Download, Plus, X, Check } from 'lucide-react'
import {
  openTable,
  openOriginals,
  fileLimits,
  sizeLabel,
  download,
  encodeFile,
  decodeFile,
} from './files.js'
import { sheetPlan, localTable } from './sheet.js'
import { Btn, Select } from './Controls.jsx'
import { Modal, TextBtn } from './Parts.jsx'

function RunValueGrid({ title, subtitle, children, foot }) {
  return (
    <div className="inGrid84" role="region" aria-label={title}>
      <h3>{title}</h3>
      <p>{subtitle}</p>
      {children}
      <div className="gridFoot84">{foot}</div>
    </div>
  )
}
function Grid({ book, field, apply, close, inlineGrid }) {
  const Frame = inlineGrid ? RunValueGrid : Modal
  const [sheetIndex, choose] = useState(0)
  const [cfg, set] = useState({})
  const patch = (part) => set((prev) => ({ ...prev, ...part }))
  const sheet = book.sheets[sheetIndex]
  const { labels, picks, rows, usable, unique, issue } = sheetPlan(sheet, field.columns, cfg)
  const { edits = {}, filter = '', held = [], equals = '', map = {}, header = 1 } = cfg
  const vals = [...new Set(rows.map((r) => r.original[filter] || ''))]
  const [filterMode, only] = useState('all')
  const display = rows.filter(
    (r) => filterMode === 'all' || (r.include && !r.hold && (filterMode === 'using' || !r.valid)),
  )
  const [page, show] = useState(0)
  const last = Math.max(0, Math.ceil(display.length / 30) - 1),
    at = Math.min(page, last)
  const options = [['', '열 선택'], ...labels]
  return (
    <Frame
      size="lg"
      title="표에서 값 가져오기"
      subtitle={book.name + ' · 선택한 열과 원본 행 번호만 사용합니다.'}
      icon={Sheet}
      close={close}
      quiet
      foot={
        <>
          <Btn className="flat" onClick={close}>
            취소
          </Btn>
          <span className="fill" />
          <span className={issue ? 'bad77' : 'note77'} role="status">
            {issue || '입력 조합 ' + unique + '개'}
          </span>
          <Btn primary icon={Check} onClick={() => apply(usable, localTable(rows))} disabled={!!issue}>
            {usable.length}행 사용
          </Btn>
        </>
      }
    >
      <div className="gridConfig">
        <label>
          시트
          <Select
            label="시트"
            value={sheetIndex}
            options={book.sheets.map((s, i) => [i, s.name])}
            onChange={(v) => {
              choose(+v)
              show(0)
              only('all')
              set({})
            }}
          />
        </label>
        <label>
          열 이름이 있는 행
          <Select
            label="열 이름이 있는 행"
            value={header}
            options={sheet.rows.slice(0, -1).map((_, i) => [i + 1, i + 1 + '행'])}
            onChange={(v) => {
              set({ header: +v })
              only('all')
              show(0)
            }}
          />
        </label>
        {field.columns.map((c, i) => (
          <label key={c.key}>
            {c.label}
            <Select
              label={c.label + '에 연결할 열'}
              value={picks[i]}
              options={options}
              onChange={(v) => patch({ map: { ...map, [c.key]: v }, edits: {} })}
            />
          </label>
        ))}
      </div>
      <div className="gridConfig">
        <label>
          행 선별
          <Select
            label="행 선별 기준"
            value={filter}
            options={[['', '모든 행'], ...labels]}
            onChange={(v) => {
              patch({ filter: v, equals: rows[0]?.original[v] || '' })
              show(0)
            }}
          />
        </label>
        {filter !== '' && (
          <label>
            값이 다음과 같음
            <Select
              label="선별할 값"
              value={equals}
              options={vals.map((v) => [v, v || '(빈 셀)'])}
              onChange={(v) => {
                patch({ equals: v })
                show(0)
              }}
            />
          </label>
        )}
        <label>
          표시할 행
          <Select
            label="표시할 행"
            value={filterMode}
            options={[
              ['all', '전체 ' + rows.length + '행'],
              ['using', '선택한 행'],
              ['issues', '수정 필요'],
            ]}
            onChange={(v) => {
              only(v)
              show(0)
            }}
          />
        </label>
      </div>
      {sheet.formulas?.length > 0 && (
        <p role="alert" className="bad77">
          수식 셀 {sheet.formulas.length}개를 비웠습니다. 필요한 값은 직접 확인하세요.
        </p>
      )}
      <div className="cellsWrap">
        <table className="cells78">
          <thead>
            <tr>
              <th>원본 행</th>
              {field.columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
              {filter !== '' && <th>선별 값</th>}
              <th>처리</th>
            </tr>
          </thead>
          <tbody>
            {display.slice(at * 30, at * 30 + 30).map((r) => (
              <tr key={r.line} className={!r.include || r.hold ? 'off' : !r.valid ? 'fix' : ''}>
                <td>{r.line}</td>
                {field.columns.map((c, i) => (
                  <td key={c.key}>
                    <input
                      aria-label={r.line + '행 ' + c.label}
                      value={r.raw[i]}
                      disabled={!r.include || r.hold || picks[i] === ''}
                      placeholder="값 입력"
                      onChange={(e) =>
                        patch({
                          edits: { ...edits, [r.line]: { ...edits[r.line], [c.key]: e.target.value } },
                        })
                      }
                    />
                  </td>
                ))}
                {filter !== '' && <td>{r.original[filter] || '—'}</td>}
                <td>
                  {!r.include ? (
                    '선별 제외'
                  ) : (
                    <TextBtn
                      onClick={() =>
                        patch({ held: r.hold ? held.filter((i) => i !== r.line) : [...held, r.line] })
                      }
                      aria-label={r.line + '행 ' + (r.hold ? '다시 사용' : '보류')}
                    >
                      {r.hold ? '다시 사용' : '보류'}
                    </TextBtn>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!display.length && <p className="note77">이 조건에 맞는 행이 없습니다.</p>}
      <div className="fileBar">
        <span>
          사용 {usable.length}행 · 보류 {rows.filter((r) => r.hold && r.include).length}행 · 제외{' '}
          {rows.filter((r) => !r.include).length}행
        </span>
        {last > 0 && (
          <>
            <span className="fill" />
            <Btn small disabled={!at} onClick={() => show(at - 1)}>
              이전
            </Btn>
            {at + 1}/{last + 1}
            <Btn small disabled={at === last} onClick={() => show(at + 1)}>
              다음
            </Btn>
          </>
        )}
      </div>
    </Frame>
  )
}

export function FileField({
  run,
  bridge,
  field,
  fileOperation,
  value,
  change,
  tablePreview,
  readonly = false,
  inlineGrid = false,
}) {
  const [book, set] = useState(null)
  const [pending, busy] = useState(false)
  const [problem, warn] = useState('')
  const [staged, stage] = useState(null)
  const [manual, enter] = useState(!!field.columns && !!field.trial_source)
  const input = useRef()
  const items = Array.isArray(value) ? value : []
  const table = !!field.columns
  const types = table ? ['xlsx', 'csv'] : field.extensions
  const forward =
    !table &&
    field.purpose === 'analysis' &&
    (run ? !!fileOperation && !fileOperation.fileMode99 && !fileOperation.local : types.includes('*'))
  const parts = forward && fileOperation?.request_settings?.file_parts
  const params = run
    ? {
        run_id: run.id,
        field_id: field.id,
        ...(run.mode === 'try' ? { try_window: bridge.memory.tryWindow } : {}),
      }
    : null
  async function safely(fn) {
    if (pending) return
    busy(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn(e.message || '파일을 확인하세요.')
    } finally {
      busy(false)
    }
  }
  function take(files) {
    if (!files.length) return
    safely(async () => {
      stage(null)
      if (table) {
        if (files.length !== 1) throw Error('표 파일을 하나씩 선택하세요.')
        set(await openTable(files[0]))
        return
      }
      // Replacing a file must not leave a previous selection ready to send.
      if (forward && items.length) change([])
      if (parts && files.length !== parts.length)
        throw Error('이 API에 보낼 파일을 ' + parts.length + '개 선택하세요.')
      const info = await openOriginals(files, types, field.max_files, { forward })
      if (!params) {
        change(info)
        return
      }
      stage({ info, files })
    })
  }
  function moveEarlier(i) {
    function swap(rows) {
      const next = [...rows]
      next.splice(i - 1, 2, rows[i], rows[i - 1])
      return next
    }
    stage({ info: swap(staged.info), files: swap(staged.files) })
  }
  function upload() {
    safely(async () => {
      const refs = []
      for (const file of staged.files) {
        refs.push(
          await bridge.call('files', {
            action: 'upload',
            ...params,
            expected_revision: run.revision,
            name: file.name,
            content: await encodeFile(file),
          }),
        )
      }
      change(refs)
      stage(null)
    })
  }
  function receive(id) {
    safely(async () => {
      const reply = await bridge.call('files', { action: 'download', ...params, id })
      download(reply.name, new Blob([decodeFile(reply.content)], { type: 'application/octet-stream' }))
    })
  }
  function blank(line) {
    return { line, values: Object.fromEntries(field.columns.map((c) => [c.key, ''])) }
  }
  const editRows = table && !items.length ? [blank(1)] : items
  const editValue = (row, key, value) =>
    change(
      editRows.map((r) => (r.line === row.line ? { ...r, values: { ...r.values, [key]: value } } : r)),
    )
  return (
    <div className="fileField78">
      <b>
        {field.name || field.label || '파일 선택'}
        {field.required ? ' *' : ''}
      </b>
      {!readonly && (
        <>
          {field.trial_source && (
            <p>
              앞 작업은 실행하지 않습니다. ‘{field.trial_source.name}’ 결과 대신 조회할 값을 넣으세요.
            </p>
          )}
          {manual && (
            <div>
              {editRows.map((row, i) => (
                <div className="manualRow" key={row.line}>
                  {field.columns.map((c) => (
                    <label key={c.key}>
                      {c.label}
                      {c.type === 'boolean' ? (
                        <select
                          aria-label={c.label + ' ' + (i + 1) + '행'}
                          value={String(row.values[c.key])}
                          onChange={(e) =>
                            editValue(row, c.key, e.target.value === '' ? '' : e.target.value === 'true')
                          }
                        >
                          <option value="">값 선택</option>
                          <option value="true">예</option>
                          <option value="false">아니요</option>
                        </select>
                      ) : (
                        <input
                          value={row.values[c.key]}
                          aria-label={c.label + ' ' + (i + 1) + '행'}
                          type={c.type === 'string' ? 'text' : 'number'}
                          step={c.type === 'integer' ? 1 : 'any'}
                          onChange={(e) =>
                            editValue(
                              row,
                              c.key,
                              c.type === 'string' || !e.target.value
                                ? e.target.value
                                : Number(e.target.value),
                            )
                          }
                        />
                      )}
                    </label>
                  ))}
                  {editRows.length > 1 && (
                    <button
                      type="button"
                      aria-label={i + 1 + '행 삭제'}
                      onClick={() => change(editRows.filter((v) => v.line !== row.line))}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="btn"
                disabled={editRows.length >= 500}
                onClick={() => change([...editRows, blank(editRows.at(-1).line + 1)])}
              >
                <Plus size={15} />행 추가
              </button>
            </div>
          )}
          <input
            hidden
            type="file"
            ref={input}
            aria-label={(field.name || field.label) + ' 파일 선택'}
            accept={types.includes('*') ? undefined : types.map((x) => '.' + x).join(',')}
            multiple={!table && field.max_files > 1}
            onChange={(e) => {
              take(Array.from(e.target.files))
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="dropFile78"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              take(Array.from(e.dataTransfer.files))
            }}
            disabled={pending}
            onClick={() => input.current.click()}
          >
            <Upload size={18} />
            {table
              ? '엑셀·CSV에서 값 읽기'
              : field.purpose === 'analysis'
                ? '전송할 파일 선택'
                : '확인용 파일 선택'}
            <small>{fileLimits(types)}</small>
          </button>
          {parts?.length > 1 && (
            <p>
              파일 {parts.length}개를 한 번에 선택하세요. 전송 순서 ·{' '}
              {parts.map(({ name }) => name).join(' → ')}
            </p>
          )}
          {table && field.trial_source && !manual && (
            <button type="button" className="btn" onClick={() => enter(true)}>
              직접 입력
            </button>
          )}
          {!table && (
            <p>
              {forward
                ? run
                  ? '암호화된 파일도 열지 않고 원본 그대로 보냅니다. 전송 전에 받을 API를 확인하세요.'
                  : '모의 시험에는 파일 이름과 크기만 사용합니다. 실제 파일은 전송하지 않습니다.'
                : field.purpose === 'analysis'
                  ? '실행 전 전송할 파일과 API를 확인합니다.'
                  : '담당자가 확인하는 첨부입니다. API로 전송하지 않습니다.'}
            </p>
          )}
          {staged && (
            <div className="staged78">
              {staged.info.map((f, i) =>
                forward ? (
                  <div className="fileBar" key={f.name}>
                    <Paperclip size={16} />
                    <span>
                      {parts?.length > 1 && parts[i].name + ' · '}
                      {f.name} · {sizeLabel(f.size)}
                    </span>
                    {parts?.length > 1 && i > 0 && (
                      <button
                        type="button"
                        className="btn"
                        aria-label={f.name + ' 위로 이동'}
                        disabled={pending}
                        onClick={() => moveEarlier(i)}
                      >
                        위로
                      </button>
                    )}
                  </div>
                ) : (
                  <details key={f.name}>
                    <summary>
                      {f.name} · {sizeLabel(f.size)}
                    </summary>
                    {f.preview && (
                      <small>첫 시트의 20행·50열까지만 표시합니다. 원본 전체가 첨부됩니다.</small>
                    )}
                    {f.preview === null ? (
                      <small>큰 엑셀 파일은 미리보기를 생략하고 원본을 첨부합니다.</small>
                    ) : (
                      <pre>{f.excerpt || f.preview?.[0].rows.map((r) => r.join(' · ')).join('\n')}</pre>
                    )}
                  </details>
                ),
              )}
              <p>회차에 첨부한 원본은 서버에 저장됩니다. 민감한 정보가 없는지 확인하세요.</p>
              <button type="button" className="btn" disabled={pending} onClick={upload}>
                회차에 첨부
              </button>
              <button type="button" className="btn" disabled={pending} onClick={() => stage(null)}>
                취소
              </button>
            </div>
          )}
        </>
      )}
      {pending && <p role="status">파일 확인 중…</p>}
      {problem && (
        <p role="alert" className="bad77">
          {problem}
        </p>
      )}
      {table && !!items.length && !manual && (
        <details>
          <summary>{items.length}행 선택 · 입력값 확인</summary>
          <div className="tablePreview">
            {items.map((r) => (
              <p key={r.line}>
                {r.line}행 · {Object.values(r.values).join(' · ')}
              </p>
            ))}
          </div>
        </details>
      )}
      {!table &&
        items.map((f) => (
          <div className="fileBar" key={f.id || f.name}>
            <Paperclip size={16} />
            <span>
              {f.name} · {sizeLabel(f.size)}
            </span>
            {f.id && (
              <button
                type="button"
                className="btn"
                aria-label={f.name + ' 받기'}
                onClick={() => receive(f.id)}
              >
                <Download size={15} />
              </button>
            )}
            {!readonly && (
              <button
                type="button"
                className="btn"
                aria-label={f.name + ' 제외'}
                onClick={() => change(items.filter((x) => x !== f))}
              >
                <X size={15} />
              </button>
            )}
          </div>
        ))}
      {book && (
        <div className="wb76 wb77">
          <Grid
            {...{ book, field, inlineGrid }}
            apply={(values, preview) => {
              enter(false)
              change(values)
              tablePreview?.(preview)
              set(null)
            }}
            close={() => set(null)}
          />
        </div>
      )}
    </div>
  )
}
