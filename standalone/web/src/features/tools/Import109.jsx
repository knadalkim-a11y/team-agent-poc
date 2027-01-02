import { useEffect, useState, useRef } from 'react'
import { ArrowRight, Check, FileUp, KeyRound } from 'lucide-react'
import { Modal, Select } from './PreviewControls109.jsx'
import { inspectText, registryDraft114, registryDraft115 } from './import109.js'
import { fileKind } from './responseFiles113.js'
const formats = {
  multi: 'multipart/form-data',
  url: 'application/x-www-form-urlencoded',
  json: 'application/json',
  text: '텍스트',
  binary: '파일 원본',
}
const kinds = { file: '파일', json: 'JSON 문자열', part: 'JSON 파트', text: '일반값' }
export function ImportDialog({ close, apply, initial, advanced, unified = false }) {
  const [text, write] = useState(initial),
    [result, show] = useState(null),
    [index, pick] = useState(''),
    [body, setBody] = useState('0'),
    [serviceChoice, chooseService] = useState(null),
    [customize, editChoice] = useState(false),
    [error, warn] = useState('')
  const file = useRef(null)
  function change(value) {
    write(value)
    show(null)
    warn('')
    chooseService(null)
    editChoice(false)
    pick('')
    setBody('0')
  }
  useEffect(() => {
    if (!text.trim()) return
    const handle = setTimeout(() => {
      try {
        const info = inspectText(text)
        show(info)
        if (info.operations.length === 1) pick('0')
      } catch (e) {
        warn(
          e instanceof RangeError || e instanceof TypeError
            ? '지원하는 OpenAPI 명세인지 확인하세요.'
            : e.message,
        )
      }
    }, 150)
    return () => clearTimeout(handle)
  }, [text])
  const op = result?.operations[index],
    data = op?.bodies[body]
  const secured = op?.headers.filter((h) => h.token) || []
  const serviceName =
    serviceChoice ?? secured.find((h) => h.name.toLowerCase() === 'authorization')?.name ?? ''
  const otherHeaders = op?.headers.filter((h) => h.name !== serviceName) || []
  const fields = data?.fields.filter((f) => f.name) || []
  async function load(f) {
    if (!f) return
    if (f.size > (7 * 1024 * 1024) / 4) {
      change('')
      warn('1.75 MB 이하의 명세 파일을 선택하세요.')
      return
    }
    try {
      change(await f.text())
    } catch {
      change('')
      warn('파일을 열 수 없습니다. JSON 또는 YAML 텍스트를 붙여 넣으세요.')
    }
  }
  function commit() {
    if (!op || !data) return
    try {
      apply((unified ? registryDraft115 : registryDraft114)(op, Number(body), serviceName))
    } catch {
      warn('선택한 요청을 구성할 수 없습니다. 요청 명세를 확인하세요.')
    }
  }
  return (
    <Modal title="OpenAPI 명세 붙여넣기" close={close}>
      <div className="specPanel">
        <div className="specLine">
          <label htmlFor="oas-input">OpenAPI 3.x · JSON / YAML</label>
          <div>
            <button type="button" className="link" onClick={() => file.current.click()}>
              <FileUp />
              파일 열기
            </button>
            <input
              type="file"
              hidden
              ref={file}
              accept=".json,.yaml,.yml"
              aria-label="명세 파일"
              onChange={(e) => {
                load(e.target.files[0])
                e.target.value = ''
              }}
            />
          </div>
        </div>
        <textarea
          id="oas-input"
          autoFocus
          spellCheck="false"
          autoComplete="off"
          placeholder="openapi와 paths가 포함된 명세서 전체를 여기에 붙여 넣으세요."
          value={text}
          onChange={(e) => change(e.target.value)}
        />
        <small>
          실제 토큰과 개인정보는 제외하세요. 적용하면 현재 요청을 교체합니다. 명세는 브라우저에서만
          읽습니다.
        </small>
        {error && <p role="alert">{error}</p>}
        {result && (
          <div className="found" aria-live="polite">
            <div className="specLine">
              <b>
                <Check />
                {result.title}
              </b>
              <small>요청 {result.operations.length}개</small>
            </div>
            {result.operations.length > 1 && (
              <Select
                title="가져올 요청"
                value={index}
                onChange={(v) => {
                  chooseService(null)
                  editChoice(false)
                  pick(v)
                  setBody('0')
                }}
              >
                <option value="">가져올 요청 선택</option>
                {result.operations.map((item, i) => (
                  <option key={item.id} value={String(i)}>
                    {item.id}
                    {item.summary !== item.id ? ' · ' + item.summary : ''}
                  </option>
                ))}
              </Select>
            )}
            {op && (
              <>
                <div className="previewUrl">
                  <b>{op.method}</b>
                  <code>{op.url}</code>
                </div>
                {op.bodies.length > 1 && (
                  <Select title="가져올 바디 형식" value={body} onChange={setBody}>
                    {op.bodies.map((b, i) => (
                      <option value={i} key={i}>
                        {formats[b.format] || '바디 없음'}
                      </option>
                    ))}
                  </Select>
                )}
                <dl>
                  {!!op.parameters.length && (
                    <>
                      <dt>파라미터</dt>
                      <dd>{op.parameters.map((p) => p.name).join(', ')}</dd>
                    </>
                  )}
                  {secured.length > 0 && (
                    <>
                      <dt>서비스 공용</dt>
                      <dd>
                        {customize ? (
                          <Select title="서비스 토큰 헤더" value={serviceName} onChange={chooseService}>
                            <option value="">없음</option>
                            {secured.map((h) => (
                              <option key={h.name} value={h.name}>
                                {h.name}
                                {h.bearer ? ' · Bearer' : ''}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <>
                            <span>
                              {serviceName || '없음'}
                              {secured.find((h) => h.name === serviceName)?.bearer ? ' · Bearer' : ''}
                            </span>
                            <button
                              type="button"
                              className="link scopeChange"
                              onClick={() => editChoice(true)}
                            >
                              변경
                            </button>
                          </>
                        )}
                      </dd>
                    </>
                  )}
                  {!!otherHeaders.length && (
                    <>
                      <dt>헤더</dt>
                      <dd>
                        {otherHeaders.map((h) => (
                          <span key={h.name}>
                            {h.token && <KeyRound size={13} />}
                            {h.name}
                            {h.token ? ' · 개인별' : ''}
                          </span>
                        ))}
                      </dd>
                    </>
                  )}
                  {data && (
                    <>
                      <dt>바디</dt>
                      <dd>{formats[data.format] || '없음'}</dd>
                    </>
                  )}
                  {!!op.registry114?.outputs.length && (
                    <>
                      <dt>응답 항목</dt>
                      <dd>
                        {op.registry114.outputs
                          .map(
                            (f) =>
                              f.label + (f.required ? ' *' : '') + (f.type === 'array' ? ' [ ]' : ''),
                          )
                          .join(', ')}
                      </dd>
                    </>
                  )}
                  {!!op.responseFiles?.length && (
                    <>
                      <dt>파일 받기</dt>
                      <dd>{[...new Set(op.responseFiles.map(fileKind))].join(', ')} · 자동 설정</dd>
                    </>
                  )}
                </dl>
                {!!fields.length && (
                  <div className="specChips">
                    {fields.map((f, i) => (
                      <span key={i}>
                        <strong>{f.name}</strong>
                        {kinds[f.type]}
                        {f.required ? ' · 필수' : ''}
                      </span>
                    ))}
                  </div>
                )}
                {op.warnings.map((w) => (
                  <small className="specWarning" key={w}>
                    {w}
                  </small>
                ))}
              </>
            )}
          </div>
        )}
      </div>
      <footer>
        <button type="button" className="link" onClick={advanced}>
          예시와 결과 열 설정
        </button>
        <button type="button" className="link" onClick={close}>
          취소
        </button>
        <button type="button" className="primary" disabled={!op || !data || !!error} onClick={commit}>
          도구에 적용
          <ArrowRight />
        </button>
      </footer>
    </Modal>
  )
}
