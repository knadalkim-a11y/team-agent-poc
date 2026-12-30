import { useState } from 'react'
import { FilePlus2, Trash2 } from 'lucide-react'
import { fileFormats } from '../../domain/connections/fileInputs.js'
import { addJsonFile114, format109 } from './bodyDraft109.js'
import { fileKind, pathLabel, ruleFromField114 } from './responseFiles113.js'
import './fileFields114.css'

const initial = {
  key: '',
  nameKey: '',
  mediaType: 'application/octet-stream',
  array: false,
  kind: 'base64',
  fileObject: true,
  required: true,
}

function FileField({ response, apply, close }) {
  const [field, set] = useState(initial)
  const [error, warn] = useState('')
  const { key, nameKey, mediaType, kind, fileObject, array, required } = field
  const side = response ? '응답' : '요청'
  const json = kind === 'base64'
  const change = (patch) => {
    set({ ...field, ...patch })
    warn('')
  }
  function save() {
    try {
      apply({ ...field, key: key.trim(), nameKey: nameKey.trim() })
      close()
    } catch (e) {
      warn(e.message)
    }
  }
  return (
    <div
      className="fileForm114"
      role="group"
      aria-label={side + ' 파일 설정'}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
          e.preventDefault()
          if (!e.nativeEvent.isComposing) save()
        }
      }}
    >
      {json && (
        <label>
          항목 키
          <input
            autoComplete="off"
            maxLength={120}
            aria-label={side + ' 파일 항목 키'}
            value={key}
            onChange={(e) => change({ key: e.target.value })}
            placeholder={response ? '예) report 또는 data.report' : '예) file'}
          />
        </label>
      )}
      {kind !== 'multipart' && (
        <label>
          파일 형식
          <select
            aria-label={side + ' 파일 형식'}
            value={mediaType}
            onChange={(e) => change({ mediaType: e.target.value })}
          >
            {Object.entries(fileFormats).map(([mime, label]) => (
              <option key={mime} value={mime}>
                {label === '파일' ? '형식 미지정' : label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="wide114">
        {side} 형식
        <select
          aria-label={side + ' 파일 전송 형식'}
          value={json && fileObject ? 'object' : kind}
          onChange={(e) =>
            change({
              kind: e.target.value === 'object' ? 'base64' : e.target.value,
              fileObject: e.target.value === 'object',
            })
          }
        >
          <option value="object">JSON · Base64와 파일 이름, 형식</option>
          <option value="base64">JSON · Base64 문자열</option>
          {response && <option value="binary">파일 원본</option>}
          {response && <option value="multipart">multipart/mixed</option>}
        </select>
      </label>
      {response && json && !fileObject && !array && key !== '$' && (
        <label className="wide114">
          파일 이름 키 (선택)
          <input
            autoComplete="off"
            value={nameKey}
            placeholder="예) fileName"
            maxLength={120}
            onChange={(e) => change({ nameKey: e.target.value })}
          />
        </label>
      )}
      {json && (
        <div className="flags114 wide114">
          {!response && (
            <label>
              <input
                type="checkbox"
                checked={required}
                onChange={(e) => change({ required: e.target.checked })}
              />
              필수
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={array}
              onChange={(e) => change({ array: e.target.checked })}
            />
            배열
          </label>
        </div>
      )}
      {json && (
        <small className="wide114">
          {fileObject
            ? 'name, contentType, contentBase64 항목을 사용합니다.'
            : '파일 내용을 Base64 문자열로 처리합니다.'}
          {response
            ? ' 응답 전체를 지정하려면 키에 $를 입력하세요.'
            : ' 선택 항목은 등록 전에 뺄 수 있습니다. 등록한 파일 칸은 실행할 때 모두 채워야 합니다.'}
        </small>
      )}
      {error && (
        <small className="wide114 bodyWarning109" role="alert">
          {error}
        </small>
      )}
      <div className="wide114 fileActions114">
        <button type="button" onClick={close}>
          취소
        </button>
        <button type="button" className="primary109" onClick={save}>
          항목 추가
        </button>
      </div>
    </div>
  )
}

export function FileFields114({ draft, update, attach }) {
  const [which, choose] = useState('')
  const rules = draft.responseFiles || []
  const format = format109(draft.bodyType)
  const upload =
    draft.method === 'POST' && ['json', 'none'].includes(format) && !draft.bodyItems[0]?.legacy
  const receive = draft.method !== 'HEAD'
  if (!upload && !receive) return null
  function addRequest(field) {
    const patch = addJsonFile114(draft, field)
    if (draft.bodyType !== 'jsonfile') attach(undefined)
    update(patch)
  }
  function changeRules(responseFiles) {
    update({ responseFiles, offeredFiles: responseFiles })
  }
  function addResponse(field) {
    const rule = ruleFromField114(field)
    if (
      rules.some(
        (r) =>
          r.kind === rule.kind &&
          JSON.stringify(r.path) === JSON.stringify(rule.path) &&
          (r.kind === 'base64' || r.media_type === rule.media_type),
      )
    )
      throw Error('이미 등록한 응답 위치입니다.')
    changeRules([...rules, rule])
  }
  const close = () => choose('')
  return (
    <section className="fileFields114" aria-label="파일 송수신">
      <h2>파일 송수신</h2>
      {upload && (
        <button
          type="button"
          aria-expanded={which === 'request'}
          onClick={() => choose(which === 'request' ? '' : 'request')}
        >
          <FilePlus2 size={16} />
          요청 파일 추가
        </button>
      )}
      {receive && (
        <button
          type="button"
          disabled={rules.length >= 12}
          aria-expanded={which === 'response'}
          onClick={() => choose(which === 'response' ? '' : 'response')}
        >
          <FilePlus2 size={16} />
          응답 파일 추가
        </button>
      )}
      {which === 'request' && upload && <FileField key="request" apply={addRequest} close={close} />}
      {which === 'response' && receive && (
        <FileField key="response" response apply={addResponse} close={close} />
      )}
      {rules.map((rule, i) => (
        <div key={i} className="rule114">
          <b>응답</b>
          <span>
            {rule.path ? pathLabel(rule.path) : rule.media_type}
            <small>
              {fileKind(rule)}
              {rule.path?.includes('*') && ' · 배열'}
              {rule.kind === 'base64' &&
                rule.media_type &&
                ' · ' + (fileFormats[rule.media_type] || rule.media_type)}
            </small>
          </span>
          <button
            type="button"
            aria-label={'응답 파일 ' + (i + 1) + ' 삭제'}
            onClick={() => changeRules(rules.filter((_, index) => index !== i))}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
    </section>
  )
}
