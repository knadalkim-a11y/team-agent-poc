import { useState, useId, useRef } from 'react'
import { ChevronRight, Play, CircleCheck, FileSearch, ChevronDown, CircleAlert } from 'lucide-react'
import { displayDatum, receipt } from './brief.js'
import { verdictName } from '../../domain/graph/impact.js'
import { valueRef, checkRefs } from '../../domain/reviewRefs.js'

export function BriefStrip({ brief, play, inspect }) {
  const lines = brief.lines.slice(0, 3)
  return (
    <div className="briefStrip103" aria-label="이번 실행에서 확인할 값">
      <div className="briefValues103">
        {lines.length > 0 && <strong className="briefAPI103">API 결과</strong>}
        {lines.length ? (
          lines.map((v) => {
            const full = v.name + ' · ' + v.label + ' ' + v.value
            const text = (
              <>
                <small>{v.label}</small>
                <b>{v.value}</b>
              </>
            )
            return (
              <div key={v.key}>
                {inspect ? (
                  <button
                    title={full}
                    aria-description={v.name + ' 입출력 보기'}
                    type="button"
                    onClick={(e) => inspect(e, v)}
                  >
                    {text}
                  </button>
                ) : (
                  <span title={full}>{text}</span>
                )}
              </div>
            )
          })
        ) : (
          <span>
            <small>담당자 확인</small>
            <b>{brief.info?.reason || '확인할 값을 확인하세요.'}</b>
          </span>
        )}
        {brief.lines.length > 3 && <em className="overflow104">+{brief.lines.length - 3}</em>}
      </div>
      <button type="button" className="playBrief103" onClick={play} aria-label="실행 흐름 재생">
        <Play size={15} />
        <span>흐름 재생</span>
      </button>
    </div>
  )
}
function MultiRows({ group: g, inspect }) {
  const [expanded, expand] = useState(false)
  const [page, set] = useState(0)
  const [showAll, reveal] = useState(false)
  const matched = !!g.indices?.length
  const full = showAll && matched
  const list = full ? g.allRows : g.rows
  const start = expanded ? Math.min(page, Math.floor((list.length - 1) / 6)) * 6 : 0
  const size = expanded ? 6 : 3
  const rows = list.slice(start, start + size)
  const hit = (i) => matched && (!full || g.indices.includes(start + i))
  const pos = (i) => (matched && !full ? g.indices[start + i] + 1 : start + i + 1)
  return (
    <div className="rows104">
      <div className="rowHead104">
        <b>
          {g.step.no} {g.call.title} ·{' '}
          {matched ? '조회 ' + (g.received ?? g.allRows.length) : g.rows.length}건
        </b>
        {inspect && (
          <button type="button" className="inspect103" onClick={(e) => inspect(e, g.columns[0])}>
            입출력 보기
          </button>
        )}
      </div>
      {matched && (
        <div className="focus105">
          <div>
            <strong>조건 일치 {g.rows.length}건</strong>
            {!full && g.rows.length === 1 && <span> · {pos(0)}번째 결과</span>}
            {g.received > g.allRows.length && <span> · 선별 후 {g.allRows.length}건</span>}
            {g.condition && <small>{g.condition}</small>}
          </div>
          {g.allRows.length !== g.rows.length && (
            <button
              type="button"
              aria-pressed={full}
              onClick={() => {
                reveal(!full)
                set(0)
                expand(!full)
              }}
            >
              {full
                ? '일치한 건만 보기'
                : (g.received > g.allRows.length ? '선별된 ' : '전체 ') + g.allRows.length + '건 보기'}
            </button>
          )}
        </div>
      )}
      {g.columns.length <= 3 ? (
        <table>
          <thead>
            <tr>
              {g.columns.map((c) => (
                <th scope="col" key={c.key}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} data-hit={hit(i) || undefined}>
                {g.columns.map((c, j) => (
                  <td key={c.key}>
                    {full && hit(i) && j === 0 && <small className="hit105">일치</small>}
                    {displayDatum(row, c.field)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        rows.map((row, i) => (
          <div className="rowRecord104" data-hit={hit(i) || undefined} key={i}>
            <small>
              {pos(i)}번째 결과{hit(i) ? ' · 조건 일치' : ''}
            </small>
            {g.columns.map((c) => (
              <div key={c.key}>
                <span>{c.label}</span>
                <b>{displayDatum(row, c.field)}</b>
              </div>
            ))}
          </div>
        ))
      )}
      {list.length > 3 && (!full || list.length > 6) && (
        <div className="pagers104">
          <button
            type="button"
            onClick={() => {
              set(0)
              expand(!expanded)
            }}
            hidden={full}
            aria-expanded={expanded}
          >
            {expanded ? '접기' : (matched ? '일치한 ' : '전체 ') + list.length + '건 보기'}
          </button>
          {expanded && list.length > 6 && (
            <>
              <button type="button" disabled={!start} onClick={() => set(page - 1)}>
                이전
              </button>
              <span aria-live="polite">
                {start + 1}–{start + rows.length}
              </span>
              <button type="button" disabled={start + size >= list.length} onClick={() => set(page + 1)}>
                다음
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
function Values({ group: g, inspect }) {
  if (g.reason)
    return (
      <div className="reason104" data-required={g.mustExplain || undefined}>
        <div>
          <CircleAlert size={15} />
          <b>
            {g.step.no} {g.call.title}
          </b>
        </div>
        <span>
          {g.reason}
          {g.mustExplain ? ' 직접 확인한 근거를 메모에 남기세요.' : ''}
        </span>
      </div>
    )
  if (g.allRows?.length > 1 || g.received > 1 || g.rows.length > 1)
    return <MultiRows group={g} inspect={inspect} />
  return g.columns.map((c) => {
    const value = displayDatum(g.rows[0], c.field)
    const text = (
      <>
        <span className="factTitle103">
          <b>{c.label}</b>
          <small>
            {c.no} {c.name}
          </small>
        </span>
        <strong data-absent={value === '값 없음' || undefined}>{value}</strong>
        {inspect && <ChevronRight size={15} aria-hidden />}
      </>
    )
    return inspect ? (
      <button
        key={c.key}
        className="fact103"
        type="button"
        onClick={(e) => inspect(e, c)}
        title={c.name + ' 입출력 보기'}
      >
        {text}
        <span className="visually-hidden">입출력 보기</span>
      </button>
    ) : (
      <div key={c.key} className="fact103">
        {text}
      </div>
    )
  })
}
export function BriefResults({ brief, inspect, inspectAll, preview = false }) {
  const skipped = brief.groups.filter(
    (g) =>
      g.reason &&
      !g.mustExplain &&
      g.source.whenMissing === 'skip' &&
      g.reason.includes('실행하지 않았') &&
      brief.lines.length,
  )
  const groups = brief.groups.filter((g) => !skipped.includes(g))
  return (
    <section
      className="evidence103 handoverFacts103 results104"
      aria-label="담당자가 확인할 이전 API 결과"
    >
      <div className="briefLabel103">
        <span>1</span>
        <strong>{preview ? '표시 예시' : 'API 조회 결과'}</strong>
        {inspectAll && (
          <button type="button" className="inspect103" onClick={inspectAll}>
            <FileSearch size={14} />
            전체 입출력 보기
          </button>
        )}
      </div>
      <div className="briefList103">
        {groups.map((g) => (
          <Values key={g.api} group={g} inspect={inspect} />
        ))}
      </div>
      {skipped.length > 0 && (
        <small>이번 경로에서 생략한 조회 · {skipped.map((g) => g.call.title).join(', ')}</small>
      )}
    </section>
  )
}
export function CompletedHandover({ r, trial }) {
  const done = receipt(r)
  if (!done) return null
  const { event, caption } = done
  return (
    <section className="doneBrief103" aria-label="담당자 확인 결과">
      <div>
        <CircleCheck size={18} />
        <b>
          {caption
            ? caption + (trial ? ' 연습 완료' : ' 확인 완료')
            : trial
              ? '담당자 확인 시험 완료'
              : '담당자 확인 완료'}
        </b>
      </div>
      {event.checks?.length > 0 && (
        <ul>
          {event.checks.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      )}
      {event.note && <p>{event.note}</p>}
      <small>
        {trial ? '시험 결과는 팀 실행 기록에 남지 않습니다.' : '담당자 확인을 이번 수행에 기록했습니다.'}
      </small>
    </section>
  )
}
function Basis({ brief, item }) {
  const refs = checkRefs(item)
  if (!refs.length) return null
  return (
    <span className="reasons104">
      {refs.map((ref) => {
        const k = valueRef(ref)
        const g = brief?.groups.find((group) => group.columns.some((c) => c.key === k))
        const c = g?.columns.find((c) => c.key === k)
        return (
          <small key={k} className="basis104">
            {c
              ? c.noteLabel +
                ' ' +
                (!g.rows.length
                  ? '값 없음'
                  : g.rows.length > 1
                    ? (g.indices ? '일치 ' : '') + g.rows.length + '건'
                    : displayDatum(g.rows[0], c.field))
              : '값 연결 필요'}
          </small>
        )
      })}
    </span>
  )
}
export function ReviewActions({
  brief,
  trial,
  checks,
  ids,
  check,
  verdict = 'completed',
  choose,
  note = '',
  write,
  busy,
  required,
  preview = false,
}) {
  const { node, caption } = brief
  const regular = !['unknown', 'unchecked'].includes(verdict)
  const example = regular && note && note === brief.note
  const memoId = useId()
  const body = useRef(null)
  const remaining = checks.filter((c) => !ids.includes(c.id)).length
  const memoName = regular
    ? (caption || '확인') + ' 메모'
    : verdict === 'unknown'
      ? '보류 사유'
      : '확인 불가 사유'
  const heading = caption ? caption + (trial ? ' 연습' : ' 확인') : '담당자가 확인할 일'
  const text = node.confirmation_notes || node.instructions || node.completion?.rule
  const judge = node.route?.judge
  const noteRequired = required || !regular || brief.fallback
  const [recheck, requireNewChecks] = useState(false)
  function reviseMemo(val) {
    if (regular && ids.length > 0) requireNewChecks(true)
    write(val)
  }
  function jump() {
    const root = body.current
    const target =
      (noteRequired && !note.trim() && root?.querySelector('textarea')) ||
      root?.querySelector('label.handCheck103 input:not(:checked)') ||
      root?.querySelector('label.handCheck103 input')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'center' })
  }
  return (
    <div className="actions104" ref={body}>
      <div className="briefAction103">
        <div className="briefLabel103">
          {brief.groups.length > 0 && <span>2</span>}
          <strong>{heading}</strong>
          {regular && checks.length > 0 && (
            <button
              type="button"
              className="jump104"
              aria-label={
                checks.length -
                remaining +
                '/' +
                checks.length +
                ' 확인 항목으로 이동 · ' +
                remaining +
                '개 남음'
              }
              onClick={jump}
            >
              {checks.length - remaining}/{checks.length}
              <ChevronDown size={13} />
            </button>
          )}
          {choose && (
            <span className="handChoice103">
              <select
                aria-label="담당자 판정"
                value={verdict}
                disabled={busy}
                onChange={(e) => choose(e.target.value)}
              >
                {judge ? (
                  <>
                    <option value="" disabled>
                      판정 선택
                    </option>
                    {['completed', 'action_required'].map((k) => (
                      <option key={k} value={k}>
                        {verdictName(node, k)}
                      </option>
                    ))}
                  </>
                ) : (
                  <option value="completed">{caption ? caption + '하기' : '확인 진행'}</option>
                )}
                <option value="unknown">판정 보류</option>
                <option value="unchecked">확인 불가</option>
              </select>
              <ChevronDown size={14} aria-hidden />
            </span>
          )}
        </div>
        {(!regular || text || !checks.length) && (
          <p>
            {!regular
              ? '확인을 마치지 못한 사유를 남겨 주세요.'
              : text || '위 결과를 검토한 뒤 진행하세요.'}
          </p>
        )}
      </div>
      {brief.fallback && regular && !brief.groups.some((g) => g.reason && g.mustExplain) && (
        <p className="warn104">비어 있는 결과가 있어요. 직접 확인한 근거를 메모로 남기세요.</p>
      )}
      <div className="memoBox103" data-note-first={!!(brief.draft || noteRequired)}>
        <div>
          <label htmlFor={memoId}>
            {memoName} <span>{noteRequired ? '필수' : '선택'}</span>
          </label>
          {regular &&
            (example ? (
              <span className="draft103">조회값으로 만든 초안</span>
            ) : (
              brief.note &&
              !note.trim() && (
                <button type="button" onClick={() => reviseMemo(brief.note)} disabled={busy}>
                  조회값 채우기
                </button>
              )
            ))}
        </div>
        <textarea
          id={memoId}
          aria-required={noteRequired}
          aria-label={memoName}
          value={note}
          rows={2}
          maxLength={1200}
          disabled={busy}
          onChange={(e) => reviseMemo(e.target.value)}
          placeholder={
            !regular
              ? '사유를 직접 입력하세요.'
              : brief.fallback
                ? '확인 방법과 결과를 적으세요.'
                : '확인한 내용이나 남은 일을 적으세요.'
          }
        />
        {regular && checks.length > 0 && !busy && (
          <small
            role="status"
            className={'memoFeedback105' + (recheck && remaining ? ' changed105' : '')}
          >
            {recheck && remaining
              ? '메모를 바꿨어요. 확인 항목을 다시 체크하세요.'
              : noteRequired && !note.trim()
                ? '메모를 먼저 적은 뒤 아래 항목을 확인하세요.'
                : ids.length
                  ? '메모를 수정하면 다시 확인해야 해요.'
                  : ''}
          </small>
        )}
      </div>
      {regular &&
        checks.map((c) => (
          <label className="tick84 handCheck103" key={c.id}>
            <input
              type="checkbox"
              required
              checked={ids.includes(c.id)}
              disabled={busy || (brief.draft && noteRequired && !note.trim())}
              onChange={(e) => {
                if (e.target.checked && remaining === 1) requireNewChecks(false)
                check(e.target.checked ? [...ids, c.id] : ids.filter((x) => x !== c.id))
              }}
            />
            <span>
              {c.name || '확인할 일 입력 필요'}
              <Basis brief={brief} item={c} />
            </span>
          </label>
        ))}
      {regular && trial && !preview && caption && (
        <small className="exercise104">시험에서는 위 일을 수행했다고 가정하고 체크하세요.</small>
      )}
    </div>
  )
}
