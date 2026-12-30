import { useRef, useState } from 'react'
import { maxDocumentSize, previewDocument } from './openapi.js'
import { methodDetail } from '../../domain/connections/methods.js'
import {
  ChevronRight,
  Table2,
  FileJson,
  FileUp,
  Plus,
  Trash2,
  PenLine,
  Search,
  SlidersHorizontal,
  Info,
} from 'lucide-react'
import { Btn, Select, Editable, IconBtn, cls } from '../../shared/Controls.jsx'
import { types, columnsFromTable } from '../../domain/connections/inputs.js'
import { readMethod, typed } from '../../domain/connections/plan.js'
import { useConfirmation } from '../../shared/Confirmation'

export function SheetInput({ open, back, locks, inline = false }) {
  const confirm = useConfirmation()
  const priorDirty = useRef(locks.dirty)
  async function cancel() {
    if (
      (text || path) &&
      !(await confirm('등록 방법으로 돌아갈까요?', '붙여넣은 표와 입력한 위치가 사라집니다.', '돌아가기'))
    )
      return
    locks.dirty = priorDirty.current
    back()
  }
  const [text, write] = useState('')
  const [path, setPath] = useState('')
  let columns = [],
    issue = ''
  if (text) {
    try {
      columns = columnsFromTable(text)
    } catch (e) {
      issue = e.message
    }
  }
  return (
    <section className="live-intake live-table">
      <div className="intake-lead">
        <Table2 size={23} />
        <h2>결과 표에서 시작</h2>
      </div>
      <p>
        첫 줄에 열 이름을 적은 표를 복사해 붙여넣으세요. 열 이름만 사용합니다. 셀 값은 저장하지 않습니다.
      </p>
      <label>
        열 이름과 시험용 행
        <textarea
          autoFocus
          className="field-input"
          aria-label="열 이름과 시험용 행"
          rows={5}
          value={text}
          spellCheck={false}
          placeholder={'설비 ID\t점검 수\nEQ-01\t3\nEQ-02\t7'}
          onChange={(e) => {
            locks.dirty = priorDirty.current || !!(e.target.value || path)
            write(e.target.value)
          }}
        />
      </label>
      {issue && <p role="alert">{issue}</p>}
      {columns.length > 0 && (
        <>
          <div className="sheet-columns">
            {columns.map((c) => (
              <span key={c.label}>
                <b>{c.label}</b>
                {types[c.type]}
              </span>
            ))}
          </div>
          <label>
            목록이 담긴 위치
            <input
              className="field-input"
              aria-label="목록이 담긴 위치"
              value={path}
              onChange={(e) => {
                locks.dirty = priorDirty.current || !!(text || e.target.value)
                setPath(e.target.value)
              }}
              placeholder="예: items · 응답 자체가 목록이면 비워 두세요."
            />
          </label>
          <p>
            {inline
              ? '시험 조회한 뒤 가져온 열을 응답과 직접 맞출 수 있습니다.'
              : '다음 화면에서 각 열을 실제 응답의 항목 이름과 맞추세요. 등록하려면 서비스에 시험 조회해야 합니다.'}
          </p>
        </>
      )}
      <div className="save-op">
        <Btn onClick={cancel}>돌아가기</Btn>
        <Btn
          primary
          onClick={() => open({ fields: columns, result_path: path.trim() })}
          disabled={!columns.length}
        >
          입력과 결과 설정
        </Btn>
      </div>
    </section>
  )
}

export function DocumentPicker({
  open,
  request,
  submit,
  service,
  locks,
  children,
  inline,
  initialDoc,
  onDoc,
  onSource,
}) {
  const [sheet, table] = useState(false)
  const file = useRef()
  const [doc, setDoc] = useState(initialDoc || null)
  const [query, search] = useState('')
  const [selected, choose] = useState(
    initialDoc?.operations.find((o) => !o.error && o.method === 'GET')?.key ||
      initialDoc?.operations[0]?.key ||
      '',
  )
  async function parse(input) {
    if (!input) return
    let source
    try {
      if (input.size > maxDocumentSize)
        throw Error('1.75 MB 이내의 문서를 선택하세요. 큰 문서는 필요한 API만 남겨 주세요.')
      source = await input.text()
      if (!source.trim() || source.includes('\uFFFD'))
        throw Error('빈 파일이거나 문자를 읽을 수 없습니다. UTF-8 JSON 또는 YAML 문서를 선택하세요.')
    } catch (error) {
      const message =
        error instanceof DOMException ? '파일을 읽을 수 없습니다. 다시 열어 주세요.' : error.message
      if (onSource) return onSource('', message)
      throw Error(message)
    }
    if (onSource) return onSource(source)
    const result = await previewDocument(source, submit, service)
    const ops = result.operations
    if (inline) return onDoc({ ...result, operations: ops })
    setDoc({ ...result, operations: ops })
    choose(ops.find((o) => !o.error && o.method === 'GET')?.key || ops[0].key)
    search('')
  }
  const rows =
    doc?.operations.filter((o) =>
      [o.key, o.name, o.purpose].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    ) || []
  const entry = rows.find((r) => r.key === selected) || rows[0]
  const upload = (
    <>
      <input
        hidden
        ref={file}
        type="file"
        aria-label="OpenAPI 문서 선택"
        accept=".json,.yaml,.yml"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          request.run(() => parse(f))
        }}
      />
      <Btn
        icon={FileUp}
        primary={!inline && !doc}
        title="인증값을 제외한 OpenAPI 3 JSON 또는 YAML"
        onClick={() => file.current.click()}
      >
        {doc ? '다른 문서 열기' : 'API 문서 열기'}
      </Btn>
    </>
  )
  if (inline) return upload
  if (sheet) return <SheetInput open={open} locks={locks} back={() => table(false)} />
  if (!doc)
    return (
      <>
        {children}
        <section className="intake live-intake">
          <div className="intake-lead">
            <FileJson size={25} />
            <h2>어떤 API를 등록할까요?</h2>
          </div>
          <p>시스템 담당자가 제공한 OpenAPI 3 문서를 열면 조회 조건과 받을 항목을 가져옵니다.</p>
          <div className="live-source">
            {upload}
            <small>JSON 또는 YAML · 인증값을 제거한 문서</small>
          </div>
          <div className="live-path">
            <div>
              <h3>서비스와 요청 경로를 알고 있어요</h3>
              <p>입력값을 정하고 실제 응답에서 가져올 항목을 선택합니다.</p>
            </div>
            <Btn icon={PenLine} onClick={() => open()}>
              직접 설정
            </Btn>
          </div>
          <div className="live-path">
            <div>
              <h3>어떤 결과를 받을지 표로 정리해 두었어요</h3>
              <p>열 이름과 시험용 행을 붙여넣고 결과 항목을 설정합니다.</p>
            </div>
            <Btn icon={Table2} onClick={() => table(true)}>
              표 붙여넣기
            </Btn>
          </div>
          <small>
            문서를 열어도 사내 API를 호출하지 않습니다. 허용한 서비스에만 시험 요청을 보냅니다.
          </small>
        </section>
      </>
    )
  return (
    <div className="reg-content">
      <section className="definition">
        <div className="def-top">
          <h2>{doc.service_name}</h2>
          <span className="fill" />
          {upload}
        </div>
        <div className="live-search">
          <Search size={16} />
          <input
            aria-label="문서에서 API 검색"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="이름, 용도 또는 경로 검색"
          />
        </div>
        <div className="live-directory">
          {rows.map((o) => (
            <button key={o.key} aria-pressed={entry === o} onClick={() => choose(o.key)}>
              <span className="live-verb" data-method={o.method}>
                {o.method}
              </span>
              <span>
                <strong>{o.name}</strong>
                <code>{o.source_path || o.url}</code>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!rows.length && <p>해당하는 API가 없습니다.</p>}
        </div>
      </section>
      {entry && (
        <section className="reg-preview">
          <h2>{entry.name}</h2>
          {entry.error ? (
            <p className="lookup-warn">{entry.error}</p>
          ) : (
            <>
              <p className="input-note">{entry.purpose}</p>
              <p className="docMethod88">
                <b>{entry.method}</b> · {methodDetail({ ...entry, service_id: service })}
              </p>
              <div className="doc-request">
                <h3>보낼 값</h3>
                {entry.inputs.map((f) => (
                  <div key={f.name} className="doc-param">
                    <b>{f.label}</b>
                    <code>{f.name}</code>
                    <small>{f.required ? '필수' : '선택'}</small>
                  </div>
                ))}
                {!entry.inputs.length && <p>입력 없음</p>}
              </div>
              <div className="doc-request">
                <h3>문서에 나온 결과 항목</h3>
                <p>
                  {entry.fields.map((f) => f.label).join(' · ') ||
                    (readMethod({ ...entry, service_id: service })
                      ? '시험 조회로 응답에서 항목을 찾을 수 있습니다.'
                      : '문서에 결과 항목이 없습니다.')}
                </p>
              </div>
              {!readMethod({ ...entry, service_id: service }) && (
                <p className="lookup-warn">데이터가 바뀔 수 있어 보내는 내용만 미리 확인합니다.</p>
              )}
              <div className="save-op">
                <Btn primary onClick={() => open(entry)}>
                  입력과 결과 설정 <ChevronRight size={16} />
                </Btn>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  )
}

const positions = [
  ['query', '조회 조건'],
  ['path', '경로'],
  ['header', '일반 헤더'],
  ['body', 'JSON 본문'],
]
const options = Object.entries(types)

function Parameter({ p, i, edit, remove, read, file }) {
  const name = p.label || p.name
  const [modify, setModify] = useState(!p.name)
  const original = p.enum || []
  if (p.in === 'file')
    return (
      <div className="request-line">
        <b>원본 파일 · 필수</b>
        <label>
          파일 전송 이름
          <input
            className="field-input"
            aria-label="파일 전송 이름"
            placeholder="file"
            maxLength={80}
            value={p.wire_name ?? p.name}
            onChange={(e) => edit({ name: e.target.value, wire_name: e.target.value })}
          />
        </label>
      </div>
    )
  return (
    <div className="request-line">
      <Editable
        value={name}
        placeholder="입력 이름"
        label={(name || '입력 ' + (i + 1)) + ' 입력 이름 변경'}
        onChange={(label) => edit({ label: label || p.name })}
      />
      <code>{p.wire_name || p.name}</code>
      <span className="fill" />
      <span>{original.length ? '목록 선택' : p.format === 'date' ? '날짜 선택' : types[p.type]}</span>
      <small>{p.required ? '필수' : '선택'}</small>
      <IconBtn
        small
        icon={SlidersHorizontal}
        label={'입력 ' + (i + 1) + ' 설정'}
        aria-expanded={modify}
        onClick={() => setModify(!modify)}
      />
      {modify && (
        <div className="live-fields">
          <label>
            전송 항목 이름
            <input
              className="field-input"
              aria-label={'입력 ' + (i + 1) + ' 전송 이름'}
              value={p.wire_name ?? p.name}
              placeholder={file ? 'category' : 'plantCd'}
              onChange={(e) => edit({ name: e.target.value, wire_name: e.target.value })}
            />
          </label>
          <label>
            전송 위치
            <Select
              label={'입력 ' + (i + 1) + ' 위치'}
              options={file ? [['body', '폼 본문']] : read ? positions.slice(0, 3) : positions}
              value={p.in}
              onChange={(v) =>
                edit({ in: v, required: v === 'path' || p.required, whole_body: undefined })
              }
            />
          </label>
          <label>
            형식
            <Select
              label={'입력 ' + (i + 1) + ' 형식'}
              options={[
                ...(file ? options.filter(([v]) => v !== 'array' && v !== 'object') : options),
                ['date', '날짜'],
              ]}
              value={p.format === 'date' ? 'date' : p.type}
              onChange={(v) =>
                edit({
                  type: v === 'date' ? 'string' : v,
                  format: v === 'date' ? 'date' : undefined,
                  enum: [],
                  aliases: [],
                })
              }
            />
          </label>
          <label className="live-tick">
            <input
              type="checkbox"
              disabled={p.in === 'path'}
              checked={p.required}
              onChange={(e) => edit({ required: e.target.checked })}
            />
            필수 입력
          </label>
          <label className="wide">
            입력 안내
            <input
              className="field-input"
              value={p.hint || ''}
              maxLength={1024}
              placeholder="어떤 값을 넣어야 하나요?"
              onChange={(e) => edit({ hint: e.target.value })}
            />
          </label>
          {['string', 'number', 'integer'].includes(p.type) && (
            <label className="wide">
              선택할 코드 (한 줄에 하나)
              <textarea
                className="field-input"
                key={p.type}
                rows={2}
                defaultValue={original.join('\n')}
                onBlur={(e) => {
                  const values = e.target.value
                    .split(/\r?\n/)
                    .map((x) => x.trim())
                    .filter(Boolean)
                    .map((x) => typed(x, p.type))
                  if (JSON.stringify(values) !== JSON.stringify(original))
                    edit({
                      enum: values,
                      aliases: (p.aliases || []).filter((x) => values.includes(x.value)),
                    })
                }}
              />
            </label>
          )}
          <Btn className="flat danger" icon={Trash2} small onClick={remove}>
            입력 삭제
          </Btn>
        </div>
      )}
      {original.length > 0 && (
        <details className="code-names">
          <summary>선택값 이름</summary>
          <div>
            {original.map((v) => (
              <label key={String(v)}>
                <code>{String(v)}</code>
                <input
                  className="field-input"
                  maxLength={180}
                  aria-label={name + ' ' + String(v) + ' 표시 이름'}
                  placeholder="표시 이름 (선택)"
                  value={p.aliases?.find((a) => a.value === v)?.text || ''}
                  onChange={(e) =>
                    edit({
                      aliases: [
                        ...(p.aliases || []).filter((a) => a.value !== v),
                        { value: v, text: e.target.value },
                      ],
                    })
                  }
                />
              </label>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

export function Parameters({ op, patch }) {
  const file = op.inputs.some((p) => p.in === 'file')
  const read = ['GET', 'HEAD', 'OPTIONS'].includes(op.method) && !file
  return (
    <div className="request-def">
      <div className="horizontal">
        <h3>보낼 값</h3>
        <span className="fill" />
        <Btn
          small
          className="flat tinted"
          icon={Plus}
          onClick={() =>
            patch({
              inputs: [
                ...op.inputs,
                { name: '', label: '', type: 'string', in: read ? 'query' : 'body', required: true },
              ],
            })
          }
        >
          입력 추가
        </Btn>
      </div>
      {!op.inputs.length && <p>별도 입력이 없습니다. 필요한 조건만 추가하세요.</p>}
      {file && (
        <p className="input-note">
          API 문서의 파일 항목 이름을 적으세요. 파일만 받는 API라면 다른 입력은 필요 없어요.
        </p>
      )}
      {op.inputs.map((p, i) => (
        <Parameter
          key={i}
          {...{ p, i, read, file }}
          edit={(v) => patch({ inputs: op.inputs.map((x, j) => (j === i ? { ...p, ...v } : x)) })}
          remove={() => patch({ inputs: op.inputs.filter((_, j) => j !== i) })}
        />
      ))}
    </div>
  )
}

export function Columns({ op, patch, groups, selectGroup, discover }) {
  const file = op.inputs.some((p) => p.in === 'file')
  const edit = (i, v) => patch({ fields: op.fields.map((x, j) => (j === i ? { ...x, ...v } : x)) })
  const [manual, configure] = useState(() => !op.name && !!op.fields.length)
  return (
    <>
      <div className="data-row">
        <h3>{file ? '받을 결과 · 선택' : '문서에 나온 결과 항목'}</h3>
        <span className="fill" />
        {op.method === 'GET' && (
          <Btn small className="flat tinted" onClick={discover}>
            응답에서 찾기
          </Btn>
        )}
        <IconBtn
          small
          icon={SlidersHorizontal}
          label="결과 경로 설정"
          aria-expanded={manual}
          onClick={() => configure(!manual)}
        />
      </div>
      {groups.length > 1 && (
        <label className="group-pick">
          결과로 쓸 목록
          <Select
            label="결과로 쓸 목록"
            options={groups.map((g) => [g.path, (g.path || '최상위') + ' · ' + g.count + '건'])}
            value={op.result_path}
            onChange={selectGroup}
          />
        </label>
      )}
      {manual && (
        <label className="group-pick">
          결과 경로
          <input
            aria-label="결과 경로"
            className="field-input"
            value={op.result_path}
            onChange={(e) => patch({ result_path: e.target.value })}
            placeholder="items[] 또는 비워 두기"
          />
        </label>
      )}
      {op.fields.length > 0 ? (
        <div className="def-grid reply-grid">
          {op.fields.map((f, i) => (
            <div className={cls('reply-line', (manual || f.manual) && 'live-edit')} key={i}>
              <label className="reply-check">
                <input
                  type="checkbox"
                  aria-label={(f.label || f.path) + ' 결과에 포함'}
                  checked={f.selected !== false}
                  onChange={(e) => edit(i, { selected: e.target.checked })}
                />
              </label>
              <Editable
                value={f.label || f.path}
                label={(f.label || f.path || '결과 ' + (i + 1)) + ' 이름 변경'}
                maxLength={180}
                placeholder="항목 이름"
                onChange={(label) => edit(i, { label })}
              />
              {manual || f.manual ? (
                <>
                  <input
                    className="field-input"
                    aria-label={'결과 ' + (i + 1) + ' 경로'}
                    placeholder={file ? 'status' : 'eqId'}
                    value={f.path}
                    onChange={(e) =>
                      edit(i, { path: e.target.value, root_value: e.target.value === '$' })
                    }
                  />
                  <Select
                    label={'결과 ' + (i + 1) + ' 형식'}
                    options={options}
                    value={f.type}
                    onChange={(type) => edit(i, { type })}
                  />
                  <IconBtn
                    small
                    icon={Trash2}
                    label={'결과 ' + (i + 1) + ' 삭제'}
                    onClick={() => patch({ fields: op.fields.filter((_, j) => i !== j) })}
                  />
                </>
              ) : (
                <span title={f.path}>{types[f.type]}</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="input-note">
          {op.method === 'GET'
            ? '시험값을 입력하고 응답에서 항목을 찾거나, 직접 추가하세요.'
            : '돌려받을 항목을 알고 있으면 추가하세요.'}
        </p>
      )}
      <div className="horizontal live-unit">
        <span>표 한 줄의 의미</span>
        <Editable
          value={op.unit || ''}
          label="표 한 줄의 의미 변경"
          placeholder={file ? '항목, 문서 등' : '설비, 보전 기록 등'}
          maxLength={40}
          onChange={(unit) => patch({ unit })}
        />
        <span className="fill" />
        <Btn
          small
          className="flat"
          icon={Plus}
          onClick={() =>
            patch({ fields: [...op.fields, { label: '', path: '', type: 'string', manual: true }] })
          }
        >
          결과 추가
        </Btn>
      </div>
      <p className="reg-info">
        <Info size={15} />
        입력은 서비스에 보내고 선택한 결과만 작업에서 사용합니다.
      </p>
    </>
  )
}
