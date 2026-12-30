import { useState } from 'react'
import { highlight } from './PreviewControls109.jsx'
import { Braces, Copy, Link2, Maximize2 } from 'lucide-react'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import { Select109 } from './Token109.jsx'
import { blocked108, blockText106 } from './safe109.js'
import { readJson109, links109, editJson109, indentParams } from './jsonBody109.js'

function Connections({ rows, change }) {
  if (!rows.length) return <small>JSON 원문에 항목을 입력하면 여기에 표시됩니다.</small>
  return (
    <div className="bodyLinks109">
      {rows.map((row) => {
        const patch = (values) => change(links109(rows.map((r) => (r === row ? { ...r, ...values } : r))))
        return (
          <div key={row.id} className="binding109">
            <code title={row.label}>{row.label}</code>
            {row.type === 'null' ? (
              <span>항상 같은 값</span>
            ) : (
              <Select109
                label={row.label + ' 값의 출처'}
                value={row.source}
                onChange={(source) => patch({ source })}
              >
                <option value="fixed">항상 같은 값</option>
                <option value="user">실행 시 입력</option>
                <option value="prior">이전 작업 결과</option>
              </Select109>
            )}
            {row.source === 'fixed' ? (
              <code title={row.raw}>{row.raw}</code>
            ) : (
              <input
                aria-label={row.label + ' 표시 이름'}
                maxLength={180}
                placeholder={row.source === 'prior' ? '연결할 항목 이름' : row.label}
                value={row.alias || ''}
                autoComplete="off"
                onChange={(e) => patch({ alias: e.target.value })}
              />
            )}
          </div>
        )
      })}
      {rows.some((r) => r.source === 'user') && (
        <small>실행 시 입력할 항목에는 사용자에게 보여 줄 이름을 적을 수 있습니다.</small>
      )}
      {rows.some((r) => r.source === 'prior') && (
        <small>
          시험 호출에는 원문의 값을 씁니다. 도구를 절차에 연결할 때 이전 작업의 실제 결과를 선택하세요.
        </small>
      )}
    </div>
  )
}

export default function JsonPanel109({ field, change, report, grouped, label }) {
  const [wide, enlarge] = useState(false)
  const [mapping, map] = useState(false)
  const [warning, warn] = useState('')
  const [copied, copy] = useState(false)
  const limit = grouped && !field.legacy ? 4096 : 64000
  const text = field.value
  let rows = [],
    issue = ''
  try {
    rows = readJson109(text, field.links)
  } catch (e) {
    issue = e.message
  }
  function edit(value) {
    if (blocked108(value)) return report(blockText106, 'body')
    copy(false)
    warn('')
    change(editJson109(field, value))
  }
  function pretty() {
    if (issue) return warn(issue)
    const next = indentParams(text)
    if (next.length > limit)
      return warn('들여쓰기 후 ' + limit.toLocaleString('ko-KR') + '자를 넘어 원문을 유지했습니다.')
    edit(next)
  }
  const editor = (expanded) => (
    <div className="jsonEditWrap109">
      {text.length < 16000 && (
        <pre aria-hidden="true">
          {text.split('\n').map((line, i) => (
            <span key={i}>
              {highlight(line)}
              {'\n'}
            </span>
          ))}
        </pre>
      )}
      <textarea
        className="jsonRaw109"
        wrap="off"
        onFocus={(e) => {
          if (text.trim() === '{}') e.currentTarget.select()
        }}
        onScroll={(e) => {
          const area = e.currentTarget
          const pre = area.previousElementSibling
          if (pre) {
            pre.scrollTop = area.scrollTop
            pre.scrollLeft = area.scrollLeft
          }
        }}
        data-focus="body"
        rows={expanded ? 20 : grouped ? 6 : 9}
        aria-label={expanded ? '확대한 JSON 원문' : label}
        spellCheck={false}
        placeholder="JSON 예시를 붙여 넣으세요"
        value={text}
        onChange={(e) => edit(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
      />
    </div>
  )
  const total = rows.filter((r) => r.source !== 'fixed').length
  const prettyButton = (
    <button type="button" onClick={pretty}>
      <Braces size={15} />
      들여쓰기
    </button>
  )
  return (
    <div className="jsonEditor109">
      <div className="jsonTools109">
        <button
          type="button"
          aria-pressed={!mapping}
          onClick={() => {
            map(false)
            warn('')
          }}
        >
          JSON 원문
        </button>
        <button
          type="button"
          aria-pressed={mapping}
          onClick={() => {
            if (issue) return warn(issue)
            map(true)
            warn('')
          }}
        >
          <Link2 size={15} />값 연결{total ? ' ' + total : ''}
        </button>
        {!mapping && (
          <div>
            {prettyButton}
            <button type="button" aria-label="JSON 확대" title="JSON 확대" onClick={() => enlarge(true)}>
              <Maximize2 size={16} />
            </button>
          </div>
        )}
      </div>
      {mapping && !issue ? (
        <Connections rows={rows} change={(links) => change({ ...field, links })} />
      ) : (
        editor(false)
      )}
      {rows.some((r) => r.missing) && (
        <small>연결 항목의 시험값은 저장되지 않습니다. JSON 원문에서 값을 다시 입력하세요.</small>
      )}
      {!!warning && (
        <small className="bodyWarning109" role="alert">
          {warning}
        </small>
      )}
      {wide && (
        <Modal
          title={(field.key ? field.key + ' · ' : '') + 'JSON 원문'}
          close={() => enlarge(false)}
          large
          className="bodyModal109"
        >
          {editor(true)}
          {(warning || issue) && <small className="bodyWarning109">{warning || issue}</small>}
          <div className="bodyActions109">
            {prettyButton}
            {!issue && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text)
                    copy(true)
                  } catch {
                    warn('본문을 선택해 직접 복사하세요.')
                  }
                }}
              >
                <Copy size={15} />
                {copied ? '복사됨' : 'JSON 복사'}
              </button>
            )}
            <button type="button" className="primary109" onClick={() => enlarge(false)}>
              완료
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
