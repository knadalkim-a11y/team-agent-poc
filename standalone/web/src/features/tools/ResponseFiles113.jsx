import { useEffect, useState } from 'react'
import { ArrowDownToLine, Check, Download, Eye, FileSpreadsheet, FileText, Paperclip } from 'lucide-react'
import { decodeFile, download, ext, openTable, sizeLabel } from '../../shared/files.js'
import { Modal } from './PreviewControls109.jsx'
import { fileKind, pathLabel, ruleKey } from './responseFiles113.js'
import './responseFiles113.css'

function downloadFile(file) {
  download(file.name, new Blob([decodeFile(file.base64)], { type: 'application/octet-stream' }))
}

function SheetPreview({ file }) {
  const [sheet, setSheet] = useState(0)
  const [data, setData] = useState(null)
  useEffect(() => {
    let active = true
    const original = new File([decodeFile(file.base64)], file.name)
    openTable(original, { preview: true })
      .then(({ sheets }) => {
        if (active) setData(sheets)
      })
      .catch(() => {
        if (active) setData([])
      })
    return () => {
      active = false
    }
  }, [file])
  if (!data) return <p>시트를 읽고 있습니다.</p>
  if (!data.length) return <p>미리보기를 만들 수 없습니다. 다운로드한 파일에서 내용을 확인하세요.</p>
  const rows = data[sheet].rows
  return (
    <>
      <div className="sheetTabs113">
        {data.map((s, i) => (
          <button type="button" key={i} aria-pressed={sheet === i} onClick={() => setSheet(i)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="sheetTable113" tabIndex={0}>
        <table aria-label={data[sheet].name}>
          <tbody>
            {rows.slice(0, 100).map((row, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {row.slice(0, 30).map((v, j) => (
                  <td key={j}>{String(v ?? '').slice(0, 500)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small>{ext(file.name) === 'xlsx' && '처음 8개 시트에서 '}앞 100행과 30열까지 표시합니다.</small>
    </>
  )
}

const isSheet = (file) => ['xlsx', 'csv'].includes(ext(file.name))
const isImage = (file) => /^image\/(png|gif|jpeg|webp)$/.test(file.media_type)
export const canView = (file) =>
  isSheet(file) || isImage(file) || ['txt', 'log', 'json'].includes(ext(file.name))

export function Preview({ file, close }) {
  return (
    <Modal title="파일 미리보기" close={close}>
      <div className="preview113">
        <div className="fileLine113">
          <b>{file.name}</b>
          <button type="button" onClick={() => downloadFile(file)}>
            <Download size={15} /> 다운로드
          </button>
        </div>
        {isSheet(file) ? (
          <SheetPreview file={file} />
        ) : isImage(file) ? (
          <img src={'data:' + file.media_type + ';base64,' + file.base64} alt={file.name} />
        ) : (
          <pre>{new TextDecoder().decode(decodeFile(file.base64.slice(0, 64000)))}</pre>
        )}
      </div>
    </Modal>
  )
}
function Attachment({ file, open }) {
  const Icon = isSheet(file) ? FileSpreadsheet : FileText
  return (
    <div className="fileLine113">
      <Icon size={21} aria-hidden />
      <span>
        <b>{file.name}</b>
        <small>{sizeLabel(file.size)}</small>
      </span>
      {canView(file) && (
        <button
          type="button"
          aria-label={file.name + ' 미리보기'}
          title="미리보기"
          onClick={() => open(file)}
        >
          <Eye size={17} />
        </button>
      )}
      <button
        type="button"
        aria-label={file.name + ' 다운로드'}
        title="다운로드"
        onClick={() => downloadFile(file)}
      >
        <Download size={17} />
      </button>
    </div>
  )
}
export function ResponseFiles113({ rules = [], configured = [], files, received, select, locked }) {
  const [preview, open] = useState(null)
  const groups = new Map()
  for (const rule of [...configured, ...rules]) groups.set(ruleKey(rule), { rule, items: [] })
  for (const file of files) {
    const id = ruleKey(file.rule)
    if (!groups.has(id)) groups.set(id, { rule: file.rule, items: [] })
    groups.get(id).items.push(file)
  }
  if (!groups.size) return null
  return (
    <section className="recv113" aria-label="응답 파일">
      {[...groups].map(([id, { rule, items }]) => {
        const enabled = rules.some((r) => ruleKey(r) === id)
        const found = items.length > 0
        const detected = found && !items[0].declared
        return (
          <div key={id} className="rule113">
            <div className="ruleHead113">
              <ArrowDownToLine size={17} aria-hidden />
              <strong>
                {enabled ? '파일로 받기' : detected ? '파일이 감지되었습니다' : '파일로 받기'}
              </strong>
              <small>{items.length > 1 ? items.length + '개' : null}</small>
              <button
                type="button"
                disabled={locked || (!enabled && rules.length >= 12)}
                className={enabled ? 'active113' : ''}
                aria-label={enabled ? '파일 받기 해제' : '파일로 받기'}
                aria-pressed={enabled}
                onClick={() => select(rule, !enabled)}
              >
                {enabled ? (
                  <>
                    <Check size={14} />
                    설정됨
                  </>
                ) : (
                  <>파일로 받기</>
                )}
              </button>
            </div>
            {found ? (
              items.map((file, i) => <Attachment file={file} key={i} open={open} />)
            ) : received ? (
              <p>이번 응답에서 이 파일을 찾지 못했습니다.</p>
            ) : (
              <p>시험 호출로 받을 파일을 확인하세요.</p>
            )}
            <details>
              <summary>상세 설정</summary>
              <dl>
                <dt>수신 방식</dt>
                <dd>{fileKind(rule)}</dd>
                {rule.path && (
                  <>
                    <dt>파일 데이터</dt>
                    <dd>{pathLabel(rule.path)}</dd>
                  </>
                )}
                <dt>파일 이름</dt>
                <dd>
                  {rule.name_path
                    ? pathLabel(rule.name_path)
                    : rule.path
                      ? '자동 지정'
                      : '응답 헤더 또는 자동 지정'}
                </dd>
                {rule.media_type && (
                  <>
                    <dt>파일 형식</dt>
                    <dd>{rule.media_type}</dd>
                  </>
                )}
              </dl>
            </details>
          </div>
        )
      })}
      {preview && <Preview file={preview} close={() => open(null)} />}
    </section>
  )
}
export function ReceiveHint({ rules, show }) {
  if (!rules?.length) return null
  return (
    <button className="hint113" type="button" onClick={show}>
      <Paperclip size={15} />
      파일 받기 설정됨 · 응답에서 확인
    </button>
  )
}
