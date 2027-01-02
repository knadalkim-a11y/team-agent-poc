import { useState } from 'react'
import { AlertTriangle, Paperclip, File, Braces } from 'lucide-react'
import { Modal } from '../115-unified/dialogs'
import {
  methods,
  isFile,
  visible,
  selectedFile,
  convert,
  fromSpec,
  titleOf,
  receiveLabel,
  sendLabel,
} from './model'
import { parseSpec } from './spec'

const icons = { multi: Paperclip, json: Braces, binary: File }
function selectMode(d, mode, key) {
  if (mode === d.mode) return d
  if (d.allowed.length < 2) return convert(d, mode, key)
  const declared =
    d.allowed.includes(mode) &&
    parseSpec(d.spec).find((o) => o.mode === mode && o.method === d.method && o.url === d.url)
  if (!declared) return convert(d, mode, key)
  const target = fromSpec(declared, d.spec)
  const rows = target.rows.map((r) => {
    const before =
      mode === 'binary'
        ? selectedFile({ ...d, fileKey: key })
        : d.rows.find((v) => v.key === r.key && v.type === r.type)
    return before
      ? { ...r, files: (before.files || []).slice(0, r.array ? 3 : 1), value: before.value }
      : r
  })
  return { ...target, name: d.name, id: d.id, outputs: d.outputs, rows }
}
export function Format({ d, close, apply }) {
  const [mode, choose] = useState(d.mode),
    [key, pick] = useState(selectedFile(d)?.key)
  const options = d.rows.filter(isFile)
  const next = selectMode(d, mode, key)
  const file = selectedFile(next)
  const excluded = visible(d).filter(
    (r) =>
      !visible(next).some(
        (v) => (r.key === v.key || (mode === 'binary' && r.key === key)) && r.type === v.type,
      ),
  )
  const dropped =
    mode === 'binary' ? Math.max(0, (options.find((r) => r.key === key)?.files?.length || 0) - 1) : 0
  const outside = d.spec && !d.allowed.includes(mode)
  return (
    <Modal
      title="파일 전송 방식 변경"
      close={close}
      foot={
        <>
          <button className="btn" onClick={close}>
            취소
          </button>
          <button
            className="btn primary"
            data-confirm-format
            disabled={mode === d.mode}
            onClick={() => apply(next)}
          >
            적용
          </button>
        </>
      }
    >
      <p className="fmtIntro">전송 형식은 요청 본문 전체에 적용됩니다. API가 받는 형식을 선택하세요.</p>
      <div className="fmtList" role="radiogroup" aria-label="전송 형식">
        {Object.entries(icons).map(([m, Icon]) => (
          <label key={m} data-mode={m} className={m === mode ? 'checked' : ''}>
            <input type="radio" name="mode" checked={m === mode} onChange={() => choose(m)} />
            <span>
              <b>
                {m === 'json' ? 'JSON · Base64 전송' : methods[m].label}
                {d.allowed.includes(m) && <em>OpenAPI 명세</em>}
              </b>
              <small>{methods[m].details}</small>
              <code>{m === 'binary' ? d.binaryMime || methods.binary.mime : methods[m].mime}</code>
            </span>
            <Icon size={19} />
          </label>
        ))}
      </div>
      {mode === 'binary' && options.length > 1 && (
        <label className="binaryChoice">
          보낼 파일 항목
          <select value={key} onChange={(e) => pick(e.target.value)}>
            {options.map((r, i) => (
              <option key={i} value={r.key}>
                {r.label || r.key} ({r.key})
              </option>
            ))}
          </select>
        </label>
      )}
      {(outside || excluded.length > 0 || dropped > 0) && (
        <div className="fmtWarn" role="alert">
          <AlertTriangle size={17} />
          <div>
            {excluded.length > 0 && (
              <div>
                <b>전송에서 제외</b>{' '}
                {excluded
                  .map((r) => (r.label && r.label !== r.key ? r.label + ' (' + r.key + ')' : r.key))
                  .join(', ')}
              </div>
            )}
            {dropped > 0 && (
              <div>
                {file?.files?.[0]?.name} 한 개만 보냅니다. 나머지 {dropped}개는 제외됩니다.
              </div>
            )}
            {outside && (
              <div>불러온 명세에 없는 전송 형식입니다. 실제 API가 이 요청을 거부할 수 있습니다.</div>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
export function Execution({ d, close, toTrial }) {
  return (
    <Modal
      title="실행 화면 미리보기"
      close={close}
      foot={
        <>
          <button className="btn" onClick={close}>
            닫기
          </button>
          <button className="btn primary" onClick={toTrial}>
            시험값 설정
          </button>
        </>
      }
    >
      <div className="runDemo">
        <h3>{d.name || '이름 없는 도구'}</h3>
        {[visible(d), d.outputs].map((list, j) => (
          <section key={j}>
            <h4>{j ? '산출물' : '입력'}</h4>
            {!list.length && <p>등록된 항목이 없습니다.</p>}
            {list.map((r, i) => (
              <div key={i}>
                <span>
                  <b>
                    {r.label || r.key}
                    {r.required && ' *'}
                  </b>
                  <small>
                    {titleOf(r)} · {j ? receiveLabel(r) : sendLabel(d, r)}
                    {r.array && ' · 배열'}
                  </small>
                </span>
                <span>
                  {j
                    ? r.key
                    : isFile(r)
                      ? r.files?.map((f) => f.name).join(', ') || '파일 선택'
                      : r.value || '값 입력'}
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
    </Modal>
  )
}
