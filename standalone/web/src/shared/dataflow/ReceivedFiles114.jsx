import { useEffect, useId, useRef, useState } from 'react'
import { Download, Eye, FileSpreadsheet, FileText } from 'lucide-react'
import { useWork } from '../WorkspaceUI.jsx'
import { decodeFile, download, sizeLabel } from '../files.js'
import { canView, Preview } from '../../features/tools/ResponseFiles113.jsx'
import { currentFiles114 } from '../../domain/graph/publishedData114.js'
import { httpFileOutputs } from '../../domain/connections/fileInputs.js'
import { SheetFilePreview114, isSheet114, isPdf116 } from './SheetFilePreview114.jsx'
import './receivedFiles114.css'

// Read one original on demand. Retain no bytes in the procedure, graph or run cache.
export function FileRow({ file, run, sourceLabel, base64, inline, detail }) {
  const { bridge } = useWork()
  const current = useRef(null)
  const description = useId()
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [preview, show] = useState(null)
  const sheet = isSheet114(file)
  const showInline = inline && (sheet || isPdf116(file))
  useEffect(() => {
    if (showInline) receive(true)
    return () => {
      current.current = null
    }
  }, [file.id, run.id, showInline])
  async function receive(view) {
    if (current.current) return
    const request = {}
    current.current = request
    warn('')
    wait(true)
    try {
      const reply = await bridge.call('files', {
        action: 'download',
        run_id: run.id,
        field_id: file.field_id,
        id: file.id,
        ...(run.mode === 'try' ? { try_window: bridge.memory.tryWindow } : {}),
      })
      if (current.current !== request) return
      if (reply.id !== file.id || reply.sha256 !== file.sha256 || reply.run_id !== run.id)
        throw Error('파일이 바뀌었습니다. 실행 결과를 다시 확인하세요.')
      if (view) show({ ...file, base64: reply.content })
      else
        download(reply.name, new Blob([decodeFile(reply.content)], { type: 'application/octet-stream' }))
    } catch (e) {
      if (current.current === request) warn(e.message || '파일을 받을 수 없습니다.')
    } finally {
      if (current.current === request) {
        current.current = null
        wait(false)
      }
    }
  }
  if (showInline) {
    if (preview) return <SheetFilePreview114 file={preview} {...{ sourceLabel, base64 }} />
    if (!error) return <small role="status">받는 중…</small>
  }
  const Icon = sheet ? FileSpreadsheet : FileText
  return (
    <div className="receivedFile114">
      <div className="fileOpen114">
        <Icon size={17} aria-hidden />
        <span>
          <strong>{file.name}</strong>
          <small id={description}>
            {busy ? '받는 중…' : [detail, sizeLabel(file.size)].filter(Boolean).join(' · ')}
          </small>
        </span>
        {canView(file) && (
          <button
            type="button"
            title={file.name + ' 미리보기'}
            disabled={busy}
            aria-label={file.name + ' 미리보기'}
            aria-describedby={description}
            onClick={() => receive(true)}
          >
            <Eye size={16} />
          </button>
        )}
      </div>
      <button
        type="button"
        title="다운로드"
        disabled={busy}
        aria-label={file.name + ' 다운로드'}
        onClick={() => receive(false)}
      >
        <Download size={16} />
      </button>
      {error && <small role="alert">{error}</small>}
      {preview && <Preview file={preview} close={() => show(null)} {...{ sourceLabel, base64 }} />}
    </div>
  )
}

// One output per response field. An array keeps its label and ordered members
// together even when two files have the same name.
export function ReceivedOutput114({ field, run }) {
  const { label, received, base64 } = field
  const grouped = field.array || received.length > 1
  const detail = [label, base64 && 'Base64 복원'].filter(Boolean).join(' · ')
  return (
    <div className="publishedOutput114 receivedOutput114" data-file data-output={field.key}>
      <div className="receivedFiles114" role="group" aria-label={label + ' 받은 파일'}>
        {grouped && (
          <div className="fileGroup114">
            <strong>{label}</strong>
            <small>
              {received.length}개{base64 && ' · Base64 복원'}
            </small>
          </div>
        )}
        {received.map((file, index) => (
          <FileRow
            key={file.id + ':' + index}
            {...{ file, run, base64 }}
            sourceLabel={label}
            detail={grouped ? null : detail}
          />
        ))}
      </div>
    </div>
  )
}

// The API inspector has no output cards. List only the same verified files.
export function ReceivedFiles114({ unit, call }) {
  const run = unit?.display?.run
  const definition = unit.p?.byId.get(call.jobKey)?.calls.find((c) => c.l.id === call.api)
  const outputs = httpFileOutputs(definition?.op)
  const groups = Object.entries(currentFiles114(call, run)).filter(
    ([key]) => definition?.l.file_outputs?.includes(key) && outputs.some((f) => f.path === key),
  )
  if (!groups.some(([, files]) => files.length)) return null
  return (
    <div className="receivedFiles114" role="group" aria-label="받은 파일">
      {groups.map(([key, files]) => {
        const field = outputs.find((f) => f.path === key)
        const sourceLabel = call.actual.file_labels?.[key] || field?.label
        return files.map((file, index) => (
          <FileRow
            key={call.actual.attempt + ':' + file.id + ':' + index}
            {...{ file, run, sourceLabel }}
            detail={sourceLabel}
            base64={field?.base64}
          />
        ))
      })}
    </div>
  )
}
