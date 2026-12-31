import { useState } from 'react'
import { ArrowDownToLine, Check, Download, Eye, FileSpreadsheet, FileText, Paperclip } from 'lucide-react'
import { decodeFile, download, ext, sizeLabel } from '../../shared/files.js'
import { SheetFilePreview114, isSheet114 } from '../../shared/dataflow/SheetFilePreview114.jsx'
import { Modal } from './PreviewControls109.jsx'
import { fileKind, pathLabel, ruleKey } from './responseFiles113.js'
import './responseFiles113.css'

function downloadFile(file) {
  download(file.name, new Blob([decodeFile(file.base64)], { type: 'application/octet-stream' }))
}

const isImage = (file) => /^image\/(png|gif|jpeg|webp)$/.test(file.media_type)
export const canView = (file) =>
  isSheet114(file) || isImage(file) || ['txt', 'log', 'json'].includes(ext(file.name))

export function Preview({ file, close, sourceLabel, base64 = file.rule?.kind === 'base64' }) {
  const [metadata, showMetadata] = useState(false)
  if (isSheet114(file)) {
    const { name, size, media_type } = file
    return (
      <Modal title="파일 미리보기" close={close}>
        <div className="sheetPreview114">
          <div className="switch114">
            <button type="button" aria-pressed={!metadata} onClick={() => showMetadata(false)}>
              미리보기
            </button>
            <button type="button" aria-pressed={metadata} onClick={() => showMetadata(true)}>
              파일 정보 JSON
            </button>
          </div>
          {metadata ? (
            <pre>{JSON.stringify({ name, size, media_type, base64: !!base64 }, null, 2)}</pre>
          ) : (
            <SheetFilePreview114 file={file} sourceLabel={sourceLabel} base64={base64} />
          )}
        </div>
      </Modal>
    )
  }
  return (
    <Modal title="파일 미리보기" close={close}>
      <div className="preview113">
        <div className="fileLine113">
          <b>{file.name}</b>
          <button type="button" onClick={() => downloadFile(file)}>
            <Download size={15} /> 다운로드
          </button>
        </div>
        {isImage(file) ? (
          <img src={'data:' + file.media_type + ';base64,' + file.base64} alt={file.name} />
        ) : (
          <pre>{new TextDecoder().decode(decodeFile(file.base64.slice(0, 64000)))}</pre>
        )}
      </div>
    </Modal>
  )
}
function Attachment({ file, open }) {
  const Icon = isSheet114(file) ? FileSpreadsheet : FileText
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
                {detected
                  ? enabled
                    ? '자동 감지 · 파일로 받기'
                    : '파일이 감지되었습니다'
                  : '파일로 받기'}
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
                    설정됨 · 해제
                  </>
                ) : (
                  <>파일로 받기</>
                )}
              </button>
            </div>
            {!enabled && rules.length >= 12 && <p>파일을 추가하려면 기존 12개 중 하나를 해제하세요.</p>}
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
