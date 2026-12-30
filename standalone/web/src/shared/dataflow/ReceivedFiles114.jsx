import { useEffect, useRef, useState } from 'react'
import { Download, Eye, FileText } from 'lucide-react'
import { useWork } from '../WorkspaceUI.jsx'
import { decodeFile, download, sizeLabel } from '../files.js'
import { canView, Preview } from '../../features/tools/ResponseFiles113.jsx'
import './receivedFiles114.css'

// Read one original on demand. Retain no bytes in the procedure, graph or run cache.
export function FileRow({ file, run }) {
  const { bridge } = useWork()
  const current = useRef(null)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [preview, show] = useState(null)
  useEffect(
    () => () => {
      current.current = null
    },
    [file.id, run.id],
  )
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
  return (
    <div className="receivedFile114">
      <FileText size={16} aria-hidden />
      <span>
        <strong>{file.name}</strong>
        <small>{busy ? '받는 중…' : sizeLabel(file.size)}</small>
      </span>
      {canView(file) && (
        <button
          type="button"
          title="미리보기"
          disabled={busy}
          aria-label={file.name + ' 미리보기'}
          onClick={() => receive(true)}
        >
          <Eye size={16} />
        </button>
      )}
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
      {preview && <Preview file={preview} close={() => show(null)} />}
    </div>
  )
}

export function ReceivedFiles114({ unit, call }) {
  const run = unit?.display?.run
  const source = call.actual
  if (!call.open || !source?.files || !run || run.jobs?.[call.jobKey]?.current_attempt !== source.attempt)
    return null
  const files = Object.values(source.files)
    .flat()
    .filter((file) => file.run_id === run.id)
  if (!files.length) return null
  return (
    <div className="receivedFiles114" role="group" aria-label="받은 파일">
      {files.map((file, index) => (
        <FileRow key={file.id + ':' + index} {...{ file, run }} />
      ))}
    </div>
  )
}
