import { useState } from 'react'
import {
  FileSpreadsheet,
  FileText,
  FileArchive,
  Braces,
  Table2,
  FileImage,
  Eye,
  Download,
  File,
  ChevronDown,
  Maximize2,
} from 'lucide-react'
import { GridData, Button, Modal, Tiny, CopyJson } from './ui'
import { sheets, download, size } from './model'
export function Glyph({ file, small = false }) {
  const Icon =
    { xlsx: FileSpreadsheet, csv: Table2, pdf: FileText, zip: FileArchive, png: FileImage, json: Braces }[
      file.id
    ] || File
  return (
    <i className={'tile113 ' + file.id + (small ? ' mini' : '')}>
      <Icon size={small ? 17 : 21} />
      {!small && <span>{file.id.toUpperCase()}</span>}
    </i>
  )
}
export function FileLabel({ file, title, caption }) {
  return (
    <>
      <Glyph file={file} />
      <span className="filewords">
        <strong>{title || file.name}</strong>
        <small>
          {caption || file.label} · {size(file.bytes.length)}
        </small>
      </span>
    </>
  )
}
export function FileRow({ file, open, actions = true, caption, title, extra }) {
  return (
    <div className={'fileRow113 ' + file.id}>
      <FileLabel {...{ file, title, caption }} />
      {extra}
      <Tiny title={file.name + ' 미리보기'} icon={Eye} onClick={() => open({ file })} />
      {actions && <Tiny title={file.name + ' 다운로드'} icon={Download} onClick={() => download(file)} />}
    </div>
  )
}
export function FullPreview({ file, close }) {
  const id = file.id
  return (
    <Modal title="파일 미리보기" close={close} wide>
      <div className="sheetInfo">
        <FileLabel file={file} />
        <Button icon={Download} kind="primary" onClick={() => download(file)}>
          다운로드
        </Button>
      </div>
      {id === 'xlsx' || id === 'csv' ? (
        <GridData sheets={id === 'csv' ? sheets.slice(1) : sheets} />
      ) : id === 'png' || id === 'pdf' ? (
        <div className="imageWrap113">
          <img src={'data:image/png;base64,' + (file.preview || file.base64)} alt={file.name + ' 내용'} />
        </div>
      ) : id === 'zip' ? (
        <div className="zipWrap113">
          <b>압축 파일 안의 항목 {file.entries.length}개</b>
          {file.entries.map((f) => (
            <div key={f.name}>
              <File size={17} />
              {f.name}
              <small>{size(f.size)}</small>
            </div>
          ))}
        </div>
      ) : (
        <Code data={JSON.parse(new TextDecoder().decode(file.bytes))} full />
      )}
    </Modal>
  )
}
const syntax = (line) =>
  line.split(/("(?:[^"\\]|\\.)*")/g).map((s, i, a) =>
    i % 2 ? (
      <span key={i} className={a[i + 1]?.startsWith(':') ? 'key' : 'value'}>
        {s}
      </span>
    ) : (
      s
    ),
  )
export function Code({ data, full = false, marked = true }) {
  const [seen, expand] = useState([])
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2)
  return (
    <div className={'json code113 ' + (full ? 'large' : '')}>
      {text.split('\n').map((line, i) => {
        const long = line.match(/"[A-Za-z0-9+/=]{80,}"/)
        const expanded = seen.includes(i)
        const display = long && !expanded ? line.replace(long[0], long[0].slice(0, 13) + '…"') : line
        return (
          <div
            key={i}
            className={'jsonrow ' + (marked && (long || line.includes('downloadUrl')) ? 'emphasis' : '')}
          >
            <span>{i + 1}</span>
            <code>{syntax(display)}</code>
            {long && (
              <button
                className="dataHint"
                aria-expanded={expanded}
                onClick={() => expand(expanded ? seen.filter((id) => id !== i) : [...seen, i])}
              >
                {expanded ? '접기' : 'Base64'}
                <ChevronDown size={12} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
export function CodeActions({ data, title, open }) {
  return (
    <span className="codeActions113">
      {typeof data !== 'string' && <CopyJson data={data} />}
      <Tiny icon={Maximize2} title={title + ' 확대'} onClick={() => open({ data, title })} />
    </span>
  )
}
