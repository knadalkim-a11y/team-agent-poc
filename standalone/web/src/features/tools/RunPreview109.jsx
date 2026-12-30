import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, ArrowRight } from 'lucide-react'
import { Modal, Code } from './PreviewControls109.jsx'
import { changeField109, fieldRows109, readJson109 } from './jsonBody109.js'
import { bodyPatch109, format109, isJson109 } from './requestBody109.js'
import { preview109, requestJSON } from './views109.js'
import { prepare109, read108, blocked108, blockText106 } from './request109.js'

const asksForPart = (item) => item.type === 'file' || (item.variable && item.source !== 'prior')

// Offer an isolated execution rehearsal. It must not reuse test files or make a bridge call.
function fieldsOf(draft, info) {
  const fields = []
  for (const p of info.entries)
    if (p.variable)
      fields.push({ label: p.label, place: 'query', key: p.key, field: p.input, type: p.input?.type })
  draft.headers.forEach((h, i) => {
    if (h.variable)
      fields.push({
        label: h.definition?.label || h.key,
        place: 'header',
        key: i,
        field: h.definition,
        type: h.definition?.type,
      })
  })
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(draft.method)) return fields
  draft.bodyItems.forEach((item, i) => {
    if (isJson109(item) && (item.value.trim() || item.links?.some((l) => l.field?.whole_body))) {
      // A null placeholder can be a required number or boolean. The schema
      // supplies its type, while the current raw document determines offsets.
      const rows = item.specRows
        ? fieldRows109(item).sort((a, b) => (a.start ?? -1) - (b.start ?? -1))
        : readJson109(item.value, item.links)
      for (const row of rows) {
        if (row.source === 'user' && (!row.absent || row.required))
          fields.push({ ...row, label: row.alias || row.label, place: 'json', key: i })
      }
    } else if (asksForPart(item))
      fields.push({ label: item.key || '바디', type: item.type, key: i, place: 'part' })
  })
  return fields
}

function Runner({ draft, route, legacy, close, fields }) {
  const [error, warn] = useState('')
  const [out, set] = useState('')
  function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const d = structuredClone(draft)
    const files = []
    try {
      // Later offsets must be replaced first to preserve whitespace and exact numeric literals.
      fields
        .map((f, i) => ({ ...f, value: data.get(String(i)) }))
        .reverse()
        .forEach((f) => {
          const { key, value } = f
          if (f.type === 'file') {
            if (!value.name || blocked108(value.name)) throw Error('파일 이름을 확인하세요.')
            files.unshift({ name: value.name, size: value.size })
            return
          }
          const omit = (f.field?.required === false || (f.contract114 && !f.required)) && !value.trim()
          if ((!omit && !value.trim()) || blocked108(value)) throw Error(blockText106)
          if (f.place === 'query') d.fills[key] = value
          else if (f.place === 'header') d.headers[key].value = value
          else if (f.place === 'part') d.bodyItems[key].value = value
          else {
            const item = d.bodyItems[key]
            if (f.type === 'integer' && !Number.isSafeInteger(Number(value)))
              throw Error('정확한 정수를 입력하세요.')
            const text = omit
              ? f.field?.whole_body
                ? ''
                : f.contract114
                  ? 'null'
                  : '""'
              : ['number', 'integer', 'boolean', 'object', 'array'].includes(f.type)
                ? value
                : JSON.stringify(value)
            if (f.absent) d.bodyItems[key] = changeField109(item, f, { raw: text })
            else item.value = item.value.slice(0, f.start) + text + item.value.slice(f.end)
          }
        })
      Object.assign(d, bodyPatch109(d.bodyItems, format109(d.bodyType), d.bodyMode))
      const selected = files.length ? files : undefined
      prepare109(d, null, route, legacy, selected)
      set(requestJSON(preview109(d, read108(d), route, selected)))
      warn('')
    } catch (err) {
      warn(err.message)
    }
  }
  return (
    <Modal title="도구 실행 미리보기" close={close}>
      {out ? (
        <>
          <div className="viewContent109">
            <p>미리보기용 요청입니다. API를 호출하지 않았습니다.</p>
            <Code text={out} />
          </div>
          <footer>
            <button type="button" className="link" onClick={() => set('')}>
              다시 입력
            </button>
            <button type="button" className="primary" onClick={close}>
              도구 등록으로
            </button>
          </footer>
        </>
      ) : (
        <form onSubmit={submit} autoComplete="off" className="specPanel">
          <small>
            실행할 때 필요한 입력을 확인합니다. 이 창의 값과 파일은 저장하거나 전송하지 않습니다.
          </small>
          {draft.bodyItems.some(
            (item) => item.source === 'prior' || item.links?.some((link) => link.source === 'prior'),
          ) && <small>이전 작업 결과에는 바디에 입력한 시험값을 사용합니다.</small>}
          {!fields.length && <p>직접 입력할 항목이 없습니다.</p>}
          {fields.map((f, i) => (
            <label key={i} className="stack109">
              {f.label}
              {f.type === 'boolean' ? (
                <select name={String(i)} required={f.field?.required !== false}>
                  <option value="">선택</option>
                  <option value="true">예</option>
                  <option value="false">아니요</option>
                </select>
              ) : (
                <input
                  name={String(i)}
                  type={
                    f.type === 'integer'
                      ? 'number'
                      : ['number', 'file'].includes(f.type)
                        ? f.type
                        : 'text'
                  }
                  step={f.type === 'number' ? 'any' : undefined}
                  placeholder={f.field?.required === false ? '선택 · 비우면 생략' : undefined}
                  required={f.field?.required !== false}
                />
              )}
            </label>
          ))}
          {error && <p role="alert">{error}</p>}
          <footer>
            <button className="link" type="button" onClick={close}>
              도구 등록으로
            </button>
            <button className="primary" type="submit">
              요청 확인
              <ArrowRight />
            </button>
          </footer>
        </form>
      )}
    </Modal>
  )
}
export default function RunPreview109({ draft, route, legacy, info, busy, report, previewHost }) {
  const [fields, show] = useState(null)
  if (
    !info ||
    !(
      info.entries.some((p) => p.variable) ||
      draft.headers.some((h) => h.variable) ||
      (['POST', 'PUT', 'PATCH', 'DELETE'].includes(draft.method) &&
        draft.bodyItems.some(
          (item) => asksForPart(item) || item.links?.some((link) => link.source === 'user'),
        ))
    )
  )
    return null
  function open() {
    try {
      show(fieldsOf(draft, info))
    } catch (e) {
      report(e.message, e.field)
    }
  }
  // Only move the trigger. The dialog belongs to the current request and keeps its editor styles.
  const trigger = (
    <button
      className={previewHost ? 'btn' : 'light108'}
      type="button"
      onClick={open}
      disabled={busy}
      aria-label="실행 화면 미리보기"
    >
      <Eye size={previewHost ? 15 : 17} aria-hidden="true" />
      <span>
        <span className="previewPrefix">실행 화면 </span>미리보기
      </span>
    </button>
  )
  return (
    <div className="runPreview109">
      {previewHost ? createPortal(trigger, previewHost) : trigger}
      {fields && <Runner {...{ draft, route, legacy, fields, close: () => show(null) }} />}
    </div>
  )
}
