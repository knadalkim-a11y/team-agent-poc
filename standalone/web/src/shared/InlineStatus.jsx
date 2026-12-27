import { useRef, useLayoutEffect } from 'react'
import { X, GitMerge } from 'lucide-react'
import { stepsOut, project } from '../features/builder/paths.js'
export function InlineStatus({ title, close, children, footer, tag, fromGraph = false }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const last = document.activeElement
    ref.current?.focus({ preventScroll: true })
    return () => {
      if (last?.isConnected) last.focus({ preventScroll: true })
    }
  }, [])
  return (
    <aside
      className={fromGraph ? 'unitPanel84 replace83 savePanel96' : 'inspector79 side80 replace83'}
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <div className="pane79 detailCap79 head80">
        <h2 ref={ref} tabIndex={-1}>
          {title}
        </h2>
        {tag && <small>{tag}</small>}
        <button type="button" className="plain83" onClick={close} aria-label={title + ' 닫기'}>
          <X size={17} />
        </button>
      </div>
      <div className="details79 inlineBody83" tabIndex={0}>
        {children}
      </div>
      {footer && <div className="foot80 action83">{footer}</div>}
    </aside>
  )
}
const groups = [
  [
    '수행 안내',
    (n) => [
      n.name,
      n.instructions,
      n.completion?.rule,
      n.confirmation_items,
      n.confirmation_note_required,
    ],
  ],
  ['API와 전달값', (n) => [n.inputs, n.api_connections, n.local_result]],
  ['분기와 판정', (n) => [n.route, n.human_confirmation, n.deps]],
  ['작업 순서', (n) => [n.parent, n.children]],
]
export function PublicationVersion({ def, previous, flow, ops, published }) {
  const p = project(flow, ops)
  const old = previous?.nodes || {}
  const changes = []
  const routes = p.steps.filter((s) => s.node.route?.mode === 'branch')
  const merges = p.steps.filter(
    (s) =>
      new Set(
        p.steps
          .filter((j) => j.index < s.index && stepsOut(p, j.key).some((e) => e.to === s.key))
          .map((j) => j.key),
      ).size > 1,
  )
  for (const n of Object.values(def.nodes)) {
    const prior = old[n.id]
    if (n.type !== 'j' && n.type !== 't') continue
    if (!prior) changes.push(n.name + ' · 추가')
    else {
      const diffs = groups
        .filter(([label, get]) => JSON.stringify(get(n)) !== JSON.stringify(get(prior)))
        .map(([label]) => label)
      if (diffs.length) changes.push(n.name + ' · ' + diffs.join(', '))
    }
  }
  for (const n of Object.values(old)) if (!def.nodes[n.id]) changes.push(n.name + ' · 삭제')
  if (previous && def.name !== previous.name)
    changes.unshift('절차 이름 · ' + previous.name + ' → ' + def.name)
  const ends = routes.flatMap((s) =>
    stepsOut(p, s.key)
      .filter((e) => !e.to)
      .map((e) => s.no + ' ' + e.text),
  )
  return (
    <section className="diff83">
      <b>
        <GitMerge size={15} />
        {routes.length}개 분기 · {merges.length}개 합류
      </b>
      {merges.map((s) => (
        <p key={s.key}>
          {s.no} {s.title} · 선택한 경로에서 한 번 수행
        </p>
      ))}
      {!!ends.length && (
        <p className="notice83">
          다음 작업 없이 종료하는 경로
          <br />
          {ends.join(' / ')}
        </p>
      )}
      {previous && (
        <details open={!!changes.length}>
          <summary>
            게시 {published}판과 비교 · {changes.length}개 변경
          </summary>
          {changes.map((x, i) => (
            <p key={i}>{x}</p>
          ))}
          {!changes.length && <p>작업의 입력과 판정 규칙이 같습니다.</p>}
        </details>
      )}
    </section>
  )
}
