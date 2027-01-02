import { useRef } from 'react'
import { Eye, Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react'
import { fileFormats } from '../../domain/connections/fileInputs.js'
import { decodeFile, download } from '../../shared/files.js'
import { canView } from './ResponseFiles113.jsx'
import { Text115 } from './Field115.jsx'
import { types114, source114 } from './registry114.js'
import { trialResult } from './editor115.js'

export function Details({ r, d, out, update, remove, done }) {
  const id = (out ? '응답 ' : '요청 ') + r.key
  const path = r.entry?.type === 'path'
  const types = {
    ...types114,
    ...(r.file || (!r.entry && (out || d.method === 'POST')) ? fileFormats : {}),
  }
  const json = r.file && !r.locked && r.base64
  return (
    <div
      className="u3-details"
      onKeyDown={(e) => {
        if (e.key === 'Escape') done()
      }}
    >
      <div className="u3-config">
        <label>
          항목 키
          <Text115
            data-itemkey
            aria-label={id + ' 항목 키'}
            value={r.key}
            disabled={r.locked || r.fixedKey}
            commit={(key) => update({ key: key.trim() })}
          />
        </label>
        <label>
          데이터 타입
          <select
            value={r.type}
            aria-label={id + ' 데이터 타입'}
            disabled={r.locked}
            onChange={(e) => {
              const type = e.target.value,
                file = Object.hasOwn(fileFormats, type)
              update({ type, file, fileObject: file && !!r.fileObject, base64: file })
            }}
          >
            {!Object.hasOwn(types, r.type) && <option>{r.type}</option>}
            {Object.entries(types).map(([v, k]) => (
              <option key={v} value={v}>
                {k}
              </option>
            ))}
          </select>
        </label>
        {json && (
          <label>
            JSON 형식
            <select
              aria-label={id + ' JSON 형식'}
              value={r.fileObject ? 'object' : 'bytes'}
              onChange={(e) => update({ fileObject: e.target.value === 'object', nameKey: '' })}
            >
              <option value="bytes">Base64 문자열</option>
              <option value="object">파일 객체</option>
            </select>
          </label>
        )}
        {json && out && !r.fileObject && !r.array && r.key !== '$' && (
          <label>
            파일명 키
            <Text115
              aria-label={id + ' 파일명 키'}
              value={r.nameKey}
              placeholder="선택"
              commit={(nameKey) => update({ nameKey })}
            />
          </label>
        )}
      </div>
      <div className="u3-flags">
        {['required', 'array', 'base64'].map((k, i) => {
          const title = ['필수', '배열', 'Base64'][i]
          return (
            <label key={k}>
              <input
                type="checkbox"
                aria-label={id + ' ' + title}
                disabled={r.locked || path || (k === 'base64' && (r.file || r.type !== 'string'))}
                checked={!!r[k]}
                onChange={(e) => update({ [k]: e.target.checked })}
              />
              {title}
            </label>
          )
        })}
        <i />
        {r.locked || r.fixedKey ? (
          <button onClick={() => d.advanced()}>상세 설정</button>
        ) : (
          <button className="u3-delete" aria-label={id + ' 항목 삭제'} onClick={remove}>
            <Trash2 size={14} />
            삭제
          </button>
        )}
        <button className="u3-close" onClick={done}>
          완료
        </button>
      </div>
    </div>
  )
}

function FileInput({ r, d }) {
  const field = useRef(null)
  const { index, files } = d.slot(r)
  const name = files
    .filter(Boolean)
    .map((f) => f.name)
    .join(', ')
  const choose = (files) => d.pick(r, index, [...files])
  return (
    <div className="u3-files">
      <input
        type="file"
        aria-label={'시험 파일 선택 ' + (index + 1)}
        ref={field}
        hidden
        multiple={d.mode !== 'binary'}
        onChange={(e) => {
          choose(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        data-file-picker
        className="u3-picker"
        title={name || '시험 파일 선택'}
        aria-label={(name || '파일 선택') + ' · ' + (r.label || r.key) + ' 시험 파일 선택'}
        onClick={() => field.current.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          choose(e.dataTransfer.files)
        }}
      >
        <Upload size={15} />
        <span>{name || '파일 선택'}</span>
      </button>
      {files[0] && (
        <button
          className="u3-eye"
          title="시험 파일 확인"
          aria-label="시험 파일 확인"
          onClick={() => d.viewUpload(files[0])}
        >
          <Eye size={16} />
        </button>
      )}
    </div>
  )
}
export function Value({ r, d, out, tested, update, open }) {
  if (out) {
    if (!tested || tested.preview) return <span className="u3-null">—</span>
    if (r.file)
      return r.received?.length ? (
        <div className="files115">
          {r.received.map((f, i) => {
            const view = canView(f)
            return (
              <button
                key={i}
                className="u3-report"
                title={f.name}
                aria-label={f.name + (view ? ' 미리보기' : ' 다운로드')}
                onClick={() =>
                  view ? open({ preview: f }) : download(f.name, new Blob([decodeFile(f.base64)]))
                }
              >
                <FileSpreadsheet size={16} />
                <span>{f.name}</span>
                {view ? <Eye size={16} /> : <Download size={16} />}
              </button>
            )
          })}
        </div>
      ) : (
        <span className="u3-null">—</span>
      )
    const value = trialResult(tested, r)
    return value ? (
      <button className="u3-result" title={value} onClick={() => d.raw(true)}>
        {value}
      </button>
    ) : (
      <span className="u3-null">—</span>
    )
  }
  if (r.file) return <FileInput {...{ r, d }} />
  const fixed = source114(r) === 'fixed'
  const label = (fixed ? r.key : r.label || r.key) + (fixed ? ' 고정값' : ' 시험값')
  if (r.value === undefined)
    return (
      <button className="u3-close" onClick={d.advanced}>
        상세 입력
      </button>
    )
  if (r.type === 'boolean' && !r.array)
    return (
      <select aria-label={label} value={r.value} onChange={(e) => update({ value: e.target.value })}>
        <option value="">선택</option>
        <option value="true">참</option>
        <option value="false">거짓</option>
      </select>
    )
  return (
    <Text115
      aria-label={label}
      placeholder={r.array ? 'JSON 배열' : fixed ? '고정값 입력' : '시험값 입력'}
      value={String(r.value ?? '')}
      commit={(value) => update({ value })}
    />
  )
}
