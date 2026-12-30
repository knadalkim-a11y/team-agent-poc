import { useLayoutEffect, useState } from 'react'
import { Maximize2, ShieldCheck } from 'lucide-react'
import { Code, CopyText, IconButton, Modal, Switch } from './PreviewControls109.jsx'
import { Timeout109 } from './Fields109.jsx'
import { ResultLocation109, ResultTable109 } from './Report109.jsx'
import { preview109, requestHTTP, requestJSON } from './views109.js'

function Details({ req, draft, update, locked }) {
  return (
    <div className="itemView109">
      <b>{req.method}</b>
      <code>{req.address}</code>
      <Timeout109 {...{ draft, update, locked }} />
      <h3>헤더</h3>
      {req.headers.map((h) => (
        <div key={h.name}>
          <b>
            {h.name}
            {h.owner && <small> · {h.owner}</small>}
          </b>
          <code>{h.value}</code>
        </div>
      ))}
      {req.parts.length > 0 && <h3>바디</h3>}
      {req.parts.map((p, i) => (
        <div key={i}>
          <b>{p.name || req.format}</b>
          <code>{p.value}</code>
        </div>
      ))}
    </div>
  )
}
export default function Inspector109({
  draft,
  info,
  file,
  route,
  result,
  pane,
  setPane,
  locked,
  onChange,
  update,
  issue,
}) {
  const reply = pane !== 'request'
  const received = result && !result.preview
  const table = pane === 'table'

  const [view, choose] = useState('json')
  const [big, zoom] = useState(false)
  useLayoutEffect(() => {
    if (issue?.field === 'timeout') choose('items')
  }, [issue])
  const req = preview109(draft, info, route, file, result)
  const actual = !!result?.inspection?.request
  const multi = req.format === 'multi'
  const tabs = [
    ['json', 'JSON 보기'],
    ['http', 'HTTP 원문'],
    ['items', '항목별'],
  ]
  if (['json', 'text', 'url'].includes(req.format) && req.parts.length) tabs.push(['body', '바디 원문'])
  const active = tabs.some(([id]) => id === view) ? view : 'json'
  const label = reply ? '응답' : actual ? '보낸 요청' : '보낼 요청'
  const raw =
    result?.inspection && Object.hasOwn(result.inspection, 'response')
      ? result.inspection.response
      : result?.raw
  let text = '',
    note = ''
  if (reply) {
    if (!received)
      note = result?.preview
        ? '미리보기만 실행했습니다. 서버 응답이 없습니다.'
        : '시험 호출 후 응답이 여기에 표시됩니다.'
    else {
      if (!table) text = JSON.stringify(raw, null, 2) ?? ''
      note = [result.inspection?.notice, result.emptyMessage].filter(Boolean).join(' ')
      if (!note && !table && !text) note = '응답 바디가 없습니다.'
    }
  } else if (!req.address) note = '주소를 입력하면 보낼 요청이 표시됩니다.'
  else {
    try {
      if (active === 'http') text = requestHTTP(req)
      else if (active === 'body') text = req.content
      else if (active === 'json') text = requestJSON(req)
      if (multi)
        note =
          active === 'http'
            ? '구분자는 예시입니다. 파일 내용은 생략합니다.'
            : '파일은 이름만 표시합니다. 실제 전송 형식은 multipart/form-data입니다.'
      else if (req.format === 'binary') note = '원본 파일의 내용은 표시하지 않습니다.'
      else if (active === 'http') note = '전송 형식을 보여주는 HTTP 예시입니다.'
    } catch {
      note = '요청 주소와 바디를 확인하세요.'
    }
  }
  const content = (
    <>
      {reply && received && (
        <>
          <Switch
            name="응답 보기 형식"
            items={[
              ['json', '원본 JSON'],
              ['table', '표로 보기'],
            ]}
            selected={pane}
            choose={setPane}
          />
          {result.groups.length > 1 && <ResultLocation109 {...{ result, onChange, locked }} />}
        </>
      )}
      {!reply && <Switch name="요청 보기 형식" items={tabs} selected={active} choose={choose} />}
      <div className="viewContent109" key={reply ? 'reply-' + pane : 'request-' + active}>
        {!reply && result?.preview && (
          <p>외부에 전송하지 않았습니다. 변경 요청은 업무 절차에서 승인을 거쳐 실행하세요.</p>
        )}
        {note && <p>{note}</p>}
        {table && received && !result.emptyMessage && (
          <ResultTable109 key={result.op.result_path} result={result} />
        )}
        {text && <Code text={text} />}
        {!reply && active === 'items' && req.address && <Details {...{ req, draft, update, locked }} />}
      </div>
      <footer>
        <span>
          <ShieldCheck size={15} />
          토큰 값 가림
        </span>
        {text && <CopyText name={label} text={text} />}
        {!big && (
          <IconButton label={label + ' 크게 보기'} onClick={() => zoom(true)}>
            <Maximize2 size={16} />
          </IconButton>
        )}
      </footer>
    </>
  )
  return (
    <aside className="inspector109" aria-label="요청과 응답">
      <div className="inspectorTabs109">
        <button type="button" aria-pressed={!reply} onClick={() => setPane('request')}>
          {actual ? '전송한 요청' : '보낼 요청'}
        </button>
        <button type="button" aria-pressed={reply} onClick={() => setPane(reply ? pane : 'json')}>
          응답
        </button>
        {received && (
          <div className="responseStatus109">
            {reply && !result.unmapped && <span className="sum108">{result.rows.length}건</span>}
            {result.status && <span>HTTP {result.status}</span>}
          </div>
        )}
      </div>
      {content}
      {big && (
        <Modal title={label} close={() => zoom(false)}>
          {content}
        </Modal>
      )}
    </aside>
  )
}
