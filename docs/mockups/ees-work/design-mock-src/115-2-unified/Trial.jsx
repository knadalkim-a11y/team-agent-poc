import { useEffect, useState } from 'react'
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Eye,
  File,
  FileSpreadsheet,
  Layers,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { report, size } from '../115-unified/model'
import { mime, wire, jsonValue, queryUrl } from './model'
import './trial.css'

const origin = { user: '사용자 입력', fixed: '고정값', previous: '이전 산출물' }
const transport = { multi: '원본 첨부', json: 'Base64 문자열', binary: '파일 원본만' }
function Fold({ icon: Icon, title, count, children, initial = false, action }) {
  const [show, set] = useState(initial)
  useEffect(() => {
    if (initial) set(true)
  }, [initial])
  return (
    <section className="headersBlock109">
      <div className="headerTitle109">
        <button type="button" className="foldHeaders109" aria-expanded={show} onClick={() => set(!show)}>
          <Icon size={18} />
          {title}
          {count > 0 && <small>{count}</small>}
          <ChevronDown size={15} />
        </button>
        {action}
      </div>
      {show && <div className="headersList109">{children}</div>}
    </section>
  )
}
function fileAction(r, openFile, preview, update, d) {
  const files = (d.mode === 'binary' ? r.files?.slice(0, 1) : r.files) || []
  return (
    <div className="tval115">
      <button
        type="button"
        data-file-picker
        className="tfile115"
        onClick={() => openFile(r)}
        aria-label={r.label + ' 시험 파일 선택'}
      >
        <File size={16} />
        <strong>
          {files.length
            ? files[0].name + (files.length > 1 ? ' 외 ' + (files.length - 1) + '개' : '')
            : '시험 파일 선택'}
        </strong>
        {files.length > 0 && <span>바꾸기</span>}
      </button>
      {files.length > 0 && (
        <div className="tsub115">
          {files.length > 1 ? files.length + '개' : size(files[0])}
          {files[0].rows && (
            <button type="button" onClick={() => preview(files[0])}>
              <Eye size={14} />
              미리보기
            </button>
          )}
          <button type="button" onClick={() => update(r, { files: [] })}>
            선택 해제
          </button>
        </div>
      )}
    </div>
  )
}
function TrialField({ r, d, update, openFile, preview }) {
  const isFile = r.type === 'file'
  const valueProps = {
    'aria-label': (r.label || r.key) + ' 시험값',
    value: r.value || '',
    onChange: (e) => update(r, { value: e.target.value }),
  }
  return (
    <div className="tgrid115 tfield115">
      <div>
        <code>{d.mode === 'binary' ? '본문' : r.key || r.label}</code>
        {r.required && <small>필수</small>}
        {r.label && r.key !== r.label && <span>{r.label}</span>}
      </div>
      <span>{isFile ? transport[d.mode] : origin[r.source] || '사용자 입력'}</span>
      {isFile ? (
        fileAction(r, openFile, preview, update, d)
      ) : r.type === 'boolean' && !r.array ? (
        <select {...valueProps}>
          <option value="">선택</option>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      ) : (
        <input type="text" placeholder={r.array ? '쉼표로 구분' : '시험값 입력'} {...valueProps} />
      )}
    </div>
  )
}
function Inputs({ d, rows, openFile, update, preview, onConfig, run, tested, error }) {
  const fmt = d.mode === 'query' ? '쿼리' : mime(d)
  const hasFile = rows.some((r) => r.type === 'file')
  return (
    <fieldset className="composeInputs109 trial115">
      <Fold icon={ShieldCheck} title="인증">
        <p>예시 연결을 사용합니다. 이 목업에서는 인증 정보를 입력할 필요가 없습니다.</p>
      </Fold>
      <Fold icon={ClipboardList} title="헤더">
        <div className="tpair115">
          <code>Accept</code>
          <span>application/json</span>
        </div>
        {d.mode !== 'query' && (
          <div className="tpair115">
            <code>Content-Type</code>
            <span>{fmt}</span>
          </div>
        )}
        <p>헤더는 요청 형식에 맞춰 표시합니다.</p>
      </Fold>
      <Fold
        icon={Layers}
        title={d.mode === 'query' ? '쿼리' : '바디'}
        count={rows.length}
        initial={rows.length > 0 || !!error}
        action={
          <button type="button" className="light108" onClick={onConfig}>
            <ArrowUp size={16} />
            설정으로 이동
          </button>
        }
      >
        <div className="tformat115">
          <span>전송 형식</span> <code>{fmt}</code>
        </div>
        {rows.length ? (
          <>
            <div className="tgrid115 thead115">
              <span>항목 이름</span>
              <span>전송 방식 / 출처</span>
              <span>시험값</span>
            </div>
            {rows.map((r, i) => (
              <TrialField key={i} {...{ r, d, openFile, update, preview }} />
            ))}
          </>
        ) : (
          <p>상단 요청 항목에서 값을 추가하세요.</p>
        )}
        {hasFile && (
          <p className="tinfo115">
            {d.mode === 'json'
              ? '파일을 전송 직전에 Base64로 변환합니다.'
              : d.mode === 'binary'
                ? '파일 하나의 원본 바이트만 요청 본문에 담습니다.'
                : '파일명과 원본을 각각의 파일 항목에 담습니다.'}{' '}
            시험 파일은 저장되지 않습니다.
          </p>
        )}
      </Fold>
      {error && (
        <div role="alert" data-trial-error>
          {error}
        </div>
      )}
      <div className="tbuttons115">
        <span>예시 응답으로 시험하며 외부에 전송하지 않습니다.</span>
        <button type="button" data-trial-run className="primary108" onClick={run}>
          {tested ? <RefreshCw size={16} /> : <Play size={16} />}
          {tested ? '다시 시험' : hasFile ? '파일 시험 전송' : '시험 호출'}
        </button>
      </div>
    </fieldset>
  )
}
function example(r) {
  const value = r.type === 'string' ? '완료' : r.type === 'boolean' ? true : 2
  return r.array ? [value] : value
}
function Response({ rows, preview }) {
  return (
    <div className="titems115">
      {!rows.length && <p>등록한 응답 항목이 없습니다.</p>}
      {rows.map((r, i) =>
        r.type === 'file' ? (
          <div className="treport115" key={i}>
            <div className="tpair115">
              <code>{r.key}</code>
              <b>{r.raw ? '파일 원본' : 'Base64 복원'}</b>
            </div>
            {!r.ext || ['파일', 'XLSX'].includes(r.ext) ? (
              <button type="button" onClick={() => preview(report)} data-response-preview>
                <FileSpreadsheet size={19} />
                <span>
                  {report.name}
                  <small>XLSX · {size(report)} · 예시 파일</small>
                </span>
                <Eye size={17} />
              </button>
            ) : (
              <p>{r.ext} 파일 · 이 목업에서는 XLSX 예시만 미리 볼 수 있습니다.</p>
            )}
          </div>
        ) : (
          <div className="tpair115" key={i}>
            <code>{r.key}</code>
            <strong>{String(example(r))}</strong>
          </div>
        ),
      )}
      <p>시험용 예시입니다. 실제 API 결과와 다를 수 있습니다.</p>
    </div>
  )
}
function Request({ rows, d }) {
  return (
    <div className="titems115">
      {!d.url && <p>주소를 입력하면 보낼 요청이 표시됩니다.</p>}
      {d.url && (
        <>
          <div className="tpair115">
            <code>{d.method}</code>
            <span>{d.mode === 'query' ? queryUrl(d) : d.url}</span>
          </div>
          {d.mode !== 'query' && (
            <div className="tpair115">
              <code>Content-Type</code>
              <span>{mime(d)}</span>
            </div>
          )}
          {rows.map((r, i) =>
            r.type === 'file' ? (
              <div className="trequest115" key={i}>
                <div className="tpair115">
                  <code>{d.mode === 'binary' ? '본문' : r.key}</code>
                  <b>{r.fileObject && d.mode === 'json' ? 'Base64 파일 객체' : transport[d.mode]}</b>
                </div>
                {!r.files?.length ? (
                  <span>시험 파일 미선택</span>
                ) : (
                  (d.mode === 'binary' ? r.files.slice(0, 1) : r.files).map((f, j) => (
                    <div key={j} className="tfileline115">
                      <File size={16} />
                      <div>
                        <strong>{f.name}</strong>
                        <small>
                          {size(f)}
                          {d.mode === 'json'
                            ? ' → ' + f.data.length.toLocaleString('ko-KR') + '자'
                            : d.mode === 'binary'
                              ? ' · 파일명 제외'
                              : ' · 파일명 포함'}
                        </small>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="tpair115" key={i}>
                <code>{r.key}</code>
                <span>{r.value || '시험값 미입력'}</span>
              </div>
            ),
          )}
          {d.mode === 'binary' && <p>표시된 이름은 확인용이며 파일 이름은 본문에서 제외됩니다.</p>}
        </>
      )}
    </div>
  )
}
function rawJSON(rows, reply, full) {
  const entries = rows.map((r) => {
    if (!reply) return [r.key, jsonValue(r, full)]
    if (r.type !== 'file') return [r.key, r.encoded ? jsonValue({ ...r, value: '완료' }) : example(r)]
    let value = r.raw ? '[파일 원본]' : full ? report.data : report.data.slice(0, 26) + '…'
    if (r.fileObject)
      value = {
        name: report.name,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        contentBase64: value,
      }
    return [r.key, r.array ? [value] : value]
  })
  if (reply)
    for (const r of rows) {
      if (
        r.type === 'file' &&
        !r.fileObject &&
        !r.raw &&
        r.fileNameField &&
        !entries.some(([key]) => key === r.fileNameField)
      )
        entries.push([r.fileNameField, r.array ? [report.name] : report.name])
    }
  return JSON.stringify(
    entries.length === 1 && entries[0][0] === '$' ? entries[0][1] : Object.fromEntries(entries),
    null,
    2,
  )
}
function Inspector({ d, rows, preview, tested, runId }) {
  const [reply, setReply] = useState(false),
    [tab, choose] = useState('fields'),
    [full, expand] = useState(false)
  const switchTo = (flag) => {
    setReply(flag)
    choose('fields')
    expand(false)
  }
  useEffect(() => {
    switchTo(!!tested)
  }, [tested, d.mode, runId])
  const actual = reply && tested
  const active = actual ? d.outputs : rows
  const show64 = active.some(
    (r) => r.type === 'file' && (actual ? !r.raw : d.mode === 'json' && r.files?.length),
  )
  const tabs = [
    ['fields', '항목별'],
    ...((actual ? !active.some((r) => r.raw) : d.mode === 'json') ? [['json', 'JSON 보기']] : []),
    ...(!actual ? [['http', 'HTTP 원문']] : []),
  ]
  const mode = tabs.some(([key]) => key === tab) ? tab : 'fields'
  return (
    <section className="inspector109 trial115" data-trial-inspector>
      <div className="ttabs115">
        <button type="button" aria-pressed={!reply} onClick={() => switchTo(false)}>
          {tested ? '전송한 요청' : '보낼 요청'}
        </button>
        <button type="button" aria-pressed={reply} onClick={() => switchTo(true)}>
          응답
        </button>
        {tested && (
          <span>
            <CheckCircle2 size={14} />
            200 OK · 예시
          </span>
        )}
      </div>
      {reply && !tested ? (
        <div className="titems115">
          <p>시험 호출 후 응답을 확인하세요.</p>
        </div>
      ) : (
        <>
          <div className="tmodes115">
            {tabs.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={mode === key}
                onClick={() => {
                  choose(key)
                  expand(false)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="tcontent115">
            {mode === 'fields' ? (
              actual ? (
                <Response rows={active} preview={preview} />
              ) : (
                <Request rows={rows} d={d} />
              )
            ) : (
              <>
                {show64 && (
                  <button className="tshow115" type="button" onClick={() => expand(!full)}>
                    Base64 {full ? '접기' : '전체 보기'}
                  </button>
                )}
                <pre>{mode === 'http' ? wire(d, full) : rawJSON(active, actual, full)}</pre>
              </>
            )}
          </div>
        </>
      )}
      <footer>
        <span>
          <ShieldCheck size={15} />
          외부 전송 없음
        </span>
      </footer>
    </section>
  )
}
export default function Trial(props) {
  const [runId, bump] = useState(0)
  const run = () => {
    props.run()
    bump((current) => current + 1)
  }
  return (
    <>
      <h2 id="trial115" className="trialHead114" data-trial-title>
        시험값 및 호출 설정
      </h2>
      <Inputs {...props} run={run} />
      <Inspector {...props} runId={runId} />
    </>
  )
}
