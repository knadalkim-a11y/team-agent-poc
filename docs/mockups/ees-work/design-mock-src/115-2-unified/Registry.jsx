import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowDownLeft,
  Plus,
  X,
  ChevronDown,
  Info,
  Workflow,
  File,
  Type,
  Hash,
  Braces,
  List,
  RotateCcw,
  ArrowDown,
  AlertTriangle,
} from 'lucide-react'
import { types } from '../115-unified/model'
import {
  isFile,
  files,
  titleOf,
  visible,
  sendLabel,
  receiveLabel,
  formatLabel,
  fresh,
  changed,
  mime,
} from './model'

function Item({ r, index, d, output, update, remove, openFormat }) {
  const binary = !output && d.mode === 'binary'
  const name = (output ? '응답 ' : '요청 ') + (index + 1) + ' '
  const title = output ? '산출물 이름' : '표시 이름'
  const type = isFile(r) ? r.ext || '파일' : r.type
  const onType = (v) => {
    const file = files.includes(v)
    update({
      type: file ? 'file' : v,
      ext: file ? v : undefined,
      files: file && isFile(r) && v === '파일' ? r.files : [],
      value: '',
      raw: false,
      encoded: false,
      fileObject: false,
    })
  }
  const encodedFile = isFile(r) && (output ? !r.raw : d.mode === 'json')
  return (
    <div className="contractLine114">
      <div className="contractRow114">
        <input
          type="text"
          className="mono114"
          aria-label={name + '항목 키'}
          placeholder="항목 키"
          value={r.key}
          onChange={(e) => update({ key: e.target.value })}
        />
        <input
          type="text"
          aria-label={name + title}
          placeholder={title}
          value={r.label}
          onChange={(e) => update({ label: e.target.value })}
        />
        <select aria-label={name + '데이터 타입'} value={type} onChange={(e) => onType(e.target.value)}>
          {!binary &&
            Object.entries(types)
              .filter(([k]) => k !== 'file')
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          {(output || d.mode !== 'query') && (
            <optgroup label="파일">
              {Array.from(new Set([...files, ...(isFile(r) ? [type] : [])])).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </optgroup>
          )}
        </select>
        {['required', 'array'].map((field, i) => (
          <label className="flag115" key={field}>
            <input
              type="checkbox"
              aria-label={name + (i ? '배열' : '필수')}
              disabled={binary}
              checked={!!r[field]}
              onChange={(e) =>
                update({
                  [field]: e.target.checked,
                  ...(i && !e.target.checked && isFile(r) ? { files: r.files?.slice(0, 1) } : {}),
                })
              }
            />
            <span>{i ? '배열' : '필수'}</span>
          </label>
        ))}
        {isFile(r) ? (
          output ? (
            <select
              className="receive115"
              value={r.raw ? 'raw' : 'json'}
              aria-label={name + '수신 방식'}
              onChange={(e) => update({ raw: e.target.value === 'raw' })}
            >
              <option value="json">Base64 복원</option>
              <option value="raw">원본 파일</option>
            </select>
          ) : (
            <button
              type="button"
              className="fileway115"
              data-json={d.mode === 'json'}
              onClick={openFormat}
            >
              {sendLabel(d, r)}
              <ChevronDown size={13} />
            </button>
          )
        ) : (
          <span className="plain115">{output ? receiveLabel(r) : sendLabel(d, r)}</span>
        )}
        {binary ? (
          <span />
        ) : (
          <button type="button" aria-label={name + '삭제'} onClick={remove}>
            <X size={15} />
          </button>
        )}
      </div>
      {encodedFile && (
        <div className="fileShape114">
          <label>
            JSON 형식
            <select
              aria-label={name + 'JSON 형식'}
              value={r.fileObject ? 'object' : 'text'}
              onChange={(e) => update({ fileObject: e.target.value === 'object' })}
            >
              <option value="text">Base64 문자열</option>
              <option value="object">파일 객체</option>
            </select>
          </label>
          {r.fileObject ? (
            <span>name · contentType · contentBase64</span>
          ) : output ? (
            <label>
              파일명 키
              <input
                type="text"
                value={r.fileNameField || ''}
                placeholder="선택"
                onChange={(e) => update({ fileNameField: e.target.value })}
              />
            </label>
          ) : (
            <span>파일명 없이 내용만 전송</span>
          )}
        </div>
      )}
    </div>
  )
}
function Table({ d, output = false, update, change, openFormat }) {
  const rows = output ? d.outputs : visible(d)
  const field = output ? 'outputs' : 'rows'
  const Icon = output ? ArrowDownLeft : ArrowUpRight
  const title = output ? '응답 항목' : '요청 항목'
  const hasFile = rows.some(isFile)
  const binary = !output && d.mode === 'binary'
  const raw = output && rows.find((r) => r.raw)
  return (
    <section aria-label={title}>
      <header>
        <Icon size={17} />
        {title}
        <span>{rows.length}</span>
        {!output && d.method === 'POST' && (
          <button className="format115" type="button" data-format onClick={openFormat}>
            <span>전송 형식</span>
            {formatLabel(d)}
            <ChevronDown size={14} />
          </button>
        )}
        {!output && d.spec && (
          <span className="origin115" data-changed={!!changed(d)}>
            {changed(d) ? '명세와 다름' : 'OpenAPI'}
          </span>
        )}
        {!binary && (
          <button
            type="button"
            className="add115"
            onClick={() => change({ ...d, [field]: [...d[field], fresh()] })}
          >
            <Plus size={15} />
            항목 추가
          </button>
        )}
      </header>
      <div className="contractScroll114">
        {rows.length ? (
          <>
            <div className="contractRow114 contractHead114" aria-hidden="true">
              <span>항목 키</span>
              <span>{output ? '산출물 이름' : '표시 이름'}</span>
              <span>데이터 타입</span>
              <span>필수</span>
              <span>배열</span>
              <span>{output ? '수신 방식' : '전송 방식'}</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <Item
                key={i}
                r={r}
                index={i}
                d={d}
                output={output}
                openFormat={openFormat}
                update={(patch) => update(r, patch, output)}
                remove={() => change({ ...d, [field]: d[field].filter((item) => item !== r) })}
              />
            ))}
          </>
        ) : (
          <p className="emptyContract114">{title}이 없습니다.</p>
        )}
      </div>
      {raw && (rows.length > 1 || raw.array) ? (
        <p className="registryError114">
          원본 파일은 단일 항목으로만 받을 수 있습니다. 다른 응답 항목도 필요하면 Base64 복원을
          선택하세요.
        </p>
      ) : output ? (
        <p>
          {rows.some((r) => isFile(r) && !r.raw)
            ? 'Base64로 받은 파일은 복원해서 업무 절차의 산출물로 표시합니다.'
            : '응답 항목은 업무 절차의 산출물로 표시합니다.'}
        </p>
      ) : (
        <p className="transport115">
          {d.mode === 'query' ? (
            '주소의 쿼리로 보냅니다. 파일 전송은 POST에서 설정하세요.'
          ) : (
            <>
              <code>{mime(d)}</code>
              {!hasFile
                ? '파일을 보내려면 데이터 타입에서 파일 또는 XLSX를 선택하세요.'
                : binary
                  ? '파일 한 개의 원본만 보냅니다.'
                  : d.mode === 'json'
                    ? '파일을 Base64로 변환해 JSON에 담습니다.'
                    : '파일명과 원본을 다른 항목과 함께 보냅니다.'}
            </>
          )}
        </p>
      )}
    </section>
  )
}
function Work({ d }) {
  const [json, show] = useState(false)
  const ViewIcon = json ? List : Braces
  return (
    <aside className="workPreview114">
      <header>
        <Workflow size={16} />
        작업 미리보기
        <button type="button" onClick={() => show(!json)}>
          <ViewIcon size={14} />
          {json ? '항목 보기' : 'JSON 보기'}
        </button>
      </header>
      <div className="workCard114">
        <div>
          <b>{d.method}</b> {d.name || '새 도구'}
        </div>
        {[visible(d), d.outputs].map((rows, j) => (
          <section key={j}>
            <strong>
              {j ? '산출물' : 'API 요청 항목'} {rows.length}
            </strong>
            {json ? (
              <pre>
                {JSON.stringify(
                  rows.map((r) => ({
                    key: r.key,
                    label: r.label,
                    type: titleOf(r),
                    required: r.required,
                    array: r.array,
                    ...(j ? { receive: receiveLabel(r) } : { send: sendLabel(d, r) }),
                  })),
                  null,
                  2,
                )}
              </pre>
            ) : (
              rows.map((r, i) => {
                const Icon = isFile(r) ? File : r.type === 'string' ? Type : Hash
                return (
                  <div className="workRow114" data-file={isFile(r)} key={i}>
                    <Icon size={17} />
                    <div>
                      <b>
                        {r.label || r.key || '새 항목'}
                        {r.required && <em> *</em>}
                      </b>
                      <small>
                        {titleOf(r)} · {j ? receiveLabel(r) : sendLabel(d, r)}
                      </small>
                    </div>
                    <span data-array={r.array}>{r.array ? '배열' : '단일'}</span>
                  </div>
                )
              })
            )}
          </section>
        ))}
      </div>
    </aside>
  )
}
export default function Registry(props) {
  const { d, restore, toTrial } = props
  const diff = changed(d)
  const Alert = diff ? AlertTriangle : Info
  return (
    <fieldset className="registry114">
      <div className="contractTables114">
        <Table {...props} />
        <Table {...props} output />
        <p className="registryHint114" data-changed={!!diff}>
          <Alert size={16} />
          <span>
            {diff
              ? '변경한 요청을 실제 API가 지원하는지 확인하세요.'
              : d.spec
                ? '명세에서 필수·배열과 파일 형식을 읽었습니다. 아래에서 보낼 요청을 확인하세요.'
                : 'OpenAPI 명세를 불러오거나 요청·응답 항목을 직접 추가하세요.'}
          </span>
          {diff && (
            <button type="button" onClick={restore}>
              <RotateCcw size={14} />
              요청 복원
            </button>
          )}
          <button type="button" onClick={toTrial}>
            시험값 보기
            <ArrowDown size={14} />
          </button>
        </p>
      </div>
      <Work d={d} />
    </fieldset>
  )
}
