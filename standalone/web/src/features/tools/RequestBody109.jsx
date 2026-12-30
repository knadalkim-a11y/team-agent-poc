import { Plus, X } from 'lucide-react'
import { Body109 } from './Fields109.jsx'
import { Select109 } from './Token109.jsx'
import { parts109, withFile109, withJson109 } from './requestBody109.js'
import { blocked108, blockText106 } from './safe109.js'
import { sizeLabel } from '../../shared/files.js'
import './requestBody109.css'

const emptyRow = { key: '', value: '' }
function FormRows({ draft, update, report }) {
  const { form } = draft
  function change(index, patch) {
    if (blocked108(patch.value)) return report(blockText106, 'parts')
    update({ form: form.map((row, i) => (i === index ? { ...row, ...patch } : row)) })
  }
  return (
    <div className="body108 body109">
      <div className="line109">
        <strong>폼 항목 {draft.bodyType === 'multipart' && <small>선택</small>}</strong>
        <button
          type="button"
          className="light108"
          disabled={form.length >= 40}
          onClick={() => update({ form: [...form, emptyRow] })}
        >
          <Plus size={16} aria-hidden="true" /> 폼 항목 추가
        </button>
      </div>
      {form.map(({ key, value, variable }, i) => (
        <div className="formPair109" key={i}>
          <input
            aria-label={'폼 이름 ' + (i + 1)}
            placeholder="이름"
            maxLength={80}
            spellCheck={false}
            value={key}
            onChange={(e) => change(i, { key: e.target.value })}
          />
          <input
            aria-label={'폼 값 ' + (i + 1)}
            placeholder={variable ? '이번 시험에 쓸 값' : '값'}
            maxLength={4096}
            value={value}
            onChange={(e) => change(i, { value: e.target.value })}
          />
          <Select109
            label={'폼 사용 방식 ' + (i + 1)}
            value={variable ? 'variable' : 'fixed'}
            onChange={(mode) => change(i, { variable: mode === 'variable' })}
          >
            <option value="fixed">항상 이 값 사용</option>
            <option value="variable">작업에서 지정</option>
          </Select109>
          <button
            type="button"
            className="light108 mini109"
            aria-label={'폼 항목 삭제 ' + (i + 1)}
            onClick={() => update({ form: form.filter((_, j) => i !== j) })}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
      {form.length > 0 && (
        <small>같은 이름을 여러 번 쓸 수 있어요. 인증값은 토큰 등록에 입력하세요.</small>
      )}
    </div>
  )
}

function FileParts({ draft, file, update }) {
  const binary = draft.bodyType === 'binary'
  const parts = parts109(draft, binary ? 1 : file?.length || draft.moreFiles.length + 1)
  function change(index, value) {
    if (!index) update('name' in value ? { fileKey: value.name } : { fileType: value.content_type })
    else
      update({
        moreFiles: parts.slice(1).map((part, i) => (i + 1 === index ? { ...part, ...value } : part)),
      })
  }
  return (
    <div className="body108 body109">
      {parts.map((part, i) => {
        const suffix = i === 0 ? '' : ' ' + (i + 1)
        return (
          <div className="uploadPart109" key={i}>
            <div>{file?.[i]?.name || (binary ? '원본 파일' : '파일 ' + (i + 1))}</div>
            {!binary && (
              <label className="stack109">
                파일 전송 이름
                <input
                  aria-label={'파일 전송 이름' + suffix}
                  maxLength={80}
                  spellCheck={false}
                  value={part.name}
                  onChange={(e) => change(i, { name: e.target.value })}
                />
              </label>
            )}
            <label className="stack109">
              파일 Content-Type
              <input
                aria-label={'파일 Content-Type' + suffix}
                maxLength={128}
                spellCheck={false}
                value={part.content_type}
                onChange={(e) => change(i, { content_type: e.target.value })}
              />
            </label>
          </div>
        )
      })}
      <small>
        {binary
          ? '파일 하나를 본문으로 보냅니다. JSON과 폼 항목은 보내지 않아요.'
          : '파일을 함께 선택하면 각각 이름과 형식을 지정할 수 있어요. 같은 이름을 반복해도 됩니다.'}
      </small>
    </div>
  )
}

export function FileNotice109({ draft, file, reorder }) {
  if (!file)
    return draft.bodyType === 'binary'
      ? '시험할 파일 1개를 첨부하세요. 최대 30 MB입니다.'
      : '시험할 파일 1~3개를 첨부하세요. 파일당 최대 30 MB, 합계 60 MB입니다.'
  const parts = parts109(draft, file.length)
  return (
    <>
      {file.map((f, i) => (
        <div key={f.name}>
          <b>{f.name}</b> · {sizeLabel(f.size)}
          <small>{draft.bodyType === 'binary' ? draft.fileType : parts[i].name}</small>
          {i > 0 && (
            <button
              type="button"
              className="light108"
              onClick={() => reorder(i)}
              aria-label={f.name + ' 위로 이동'}
            >
              위로
            </button>
          )}
        </div>
      ))}
      {draft.bodyType === 'multipart' && draft.body.trim() && <div>JSON · {draft.jsonKey}</div>}
      {draft.bodyType === 'multipart' && draft.form.some((f) => f.key) && (
        <div>
          폼 ·{' '}
          {draft.form
            .map((f) => f.key)
            .filter(Boolean)
            .join(', ')}
        </div>
      )}
    </>
  )
}

export default function RequestBody109({ draft, info, file, lockedFile, update, report, issue }) {
  const kind = draft.bodyType
  function select(bodyType) {
    const patch = { bodyType }
    if ((bodyType === 'urlencoded' || bodyType === 'fields') && draft.form.length === 0)
      patch.form = [emptyRow]
    update(patch)
  }
  return (
    <>
      <div className="inline108" data-focus="parts" tabIndex={-1}>
        <strong>본문 형식</strong>
        <Select109 label="요청 본문 형식" value={kind} onChange={select}>
          {!lockedFile && <option value="json">JSON</option>}
          {draft.method === 'POST' && <option value="multipart">파일과 폼 · multipart/form-data</option>}
          {!lockedFile && <option value="fields">폼만 · multipart/form-data</option>}
          {!lockedFile && <option value="urlencoded">폼 · x-www-form-urlencoded</option>}
          {!lockedFile && <option value="text">텍스트 · Raw</option>}
          {draft.method === 'POST' && <option value="binary">파일 원본 · Binary</option>}
        </Select109>
      </div>
      {withFile109(kind) && <FileParts {...{ draft, file, update }} />}
      {['multipart', 'fields', 'urlencoded'].includes(kind) && (
        <FormRows {...{ draft, update, report }} />
      )}
      {kind === 'text' && (
        <div className="body108 body109">
          <label className="stack109">
            본문 Content-Type
            <input
              aria-label="본문 Content-Type"
              spellCheck={false}
              maxLength={128}
              value={draft.textType}
              onChange={(e) => update({ textType: e.target.value })}
            />
          </label>
          <textarea
            className="codeField109"
            rows={4}
            aria-label="요청 본문 텍스트"
            maxLength={64000}
            placeholder="전송할 텍스트"
            spellCheck={false}
            value={draft.text}
            onChange={(e) =>
              blocked108(e.target.value)
                ? report(blockText106, 'parts')
                : update({ text: e.target.value })
            }
          />
          <small>텍스트, XML, GraphQL, YAML을 UTF-8로 보냅니다. 본문은 도구에 저장돼요.</small>
        </div>
      )}
      {withJson109(kind) && <Body109 {...{ draft, info, issue, report, update }} />}
      {kind === 'multipart' && !!draft.body.trim() && (
        <div className="parts109">
          <label>
            JSON 전송 이름
            <input
              aria-label="JSON 전송 이름"
              maxLength={80}
              spellCheck={false}
              value={draft.jsonKey}
              onChange={(e) => update({ jsonKey: e.target.value })}
            />
          </label>
          <small>파일과 함께 application/json으로 보냅니다.</small>
        </div>
      )}
    </>
  )
}
