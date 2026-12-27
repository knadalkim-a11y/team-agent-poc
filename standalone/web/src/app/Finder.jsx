import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Braces, ClipboardList, History, ListChecks, PlayCircle, Search } from 'lucide-react'
import { useWork, Modal } from '../shared/WorkspaceUI.jsx'
import { categories, closed, statusName } from '../features/procedures/model.js'

const normalize = (text) => text.normalize('NFC').trim().toLocaleLowerCase('ko').replace(/\s+/g, '')

export default function Finder({ close }) {
  const { data, guide, tools, record, resume } = useWork()
  const [query, type] = useState('')
  const [index, focus] = useState(0)
  const available = useMemo(() => {
    const entries = []
    for (const procedure of data.workflows) {
      const info = procedure.system_id + ' · ' + categories[procedure.category]
      entries.push({ type: '절차', icon: ClipboardList, name: procedure.name, info, procedure })
      for (const job of procedure.jobs) {
        entries.push({
          type: '작업',
          icon: ListChecks,
          name: job.name,
          info: procedure.name + ' · ' + job.no,
          extra: [job.op?.name, job.op?.path, procedure.system_id].join(' '),
          procedure,
          job,
        })
      }
    }
    for (const api of data.tools)
      entries.push({
        type: 'API',
        icon: Braces,
        name: api.name,
        info: api.service + ' · ' + api.method + ' ' + api.path,
        api,
      })
    for (const run of data.runs)
      entries.push({
        type: closed(run) ? '기록' : '진행 중',
        icon: closed(run) ? History : PlayCircle,
        name: run.name,
        info: [run.system_id, run.factory_name, statusName(run.status), run.id.slice(0, 8)]
          .filter(Boolean)
          .join(' · '),
        extra: run.id,
        run,
      })
    return entries.map((entry) => ({
      ...entry,
      label: normalize(entry.name),
      text: normalize([entry.type, entry.name, entry.info, entry.extra].join(' ')),
    }))
  }, [data])
  const results = useMemo(() => {
    const term = normalize(query)
    if (!term) return available.filter((item) => !item.job).slice(0, 30)
    const matches = available.filter((item) => item.text.includes(term))
    const rank = (item) =>
      item.label === term ? 0 : item.label.startsWith(term) ? 1 : item.label.includes(term) ? 2 : 3
    return matches.sort((a, b) => rank(a) - rank(b)).slice(0, 80)
  }, [available, query])
  const current = Math.min(index, Math.max(results.length - 1, 0))
  const open = (entry) => {
    if (!entry) return
    close()
    if (entry.run && !closed(entry.run)) resume(entry.run)
    else if (entry.run) record(entry.run.id)
    else if (entry.api) tools(entry.api)
    else guide(entry.procedure, entry.job)
  }
  useEffect(() => {
    document.getElementById('found-' + current)?.scrollIntoView({ block: 'nearest' })
  }, [current, query])
  function keys(e) {
    if (e.nativeEvent.isComposing || !results.length) return
    if (e.key === 'Enter') open(results[current])
    else if (e.key === 'ArrowDown') focus((current + 1) % results.length)
    else if (e.key === 'ArrowUp') focus((current + results.length - 1) % results.length)
    else return
    e.preventDefault()
  }
  return (
    <Modal title="전체 검색" close={close} className="finder">
      <div className="findInput">
        <Search size={17} />
        <input
          autoFocus
          role="combobox"
          aria-label="절차, 작업, API, 실행 기록 검색"
          placeholder="절차, 작업, API, 실행 기록 검색"
          aria-expanded="true"
          aria-controls="found-items"
          aria-activedescendant={results.length ? 'found-' + current : undefined}
          autoComplete="off"
          value={query}
          onChange={(e) => {
            type(e.target.value)
            focus(0)
          }}
          onKeyDown={keys}
        />
      </div>
      <div id="found-items" role="listbox" aria-label="검색 결과">
        {results.map(({ type, icon: Icon, name, info }, i) => (
          <button
            key={i}
            id={'found-' + i}
            role="option"
            aria-selected={i === current}
            tabIndex={-1}
            className="findRow"
            onClick={() => open(results[i])}
          >
            <Icon size={17} />
            <span>
              <strong>{name}</strong>
              <small>{info}</small>
            </span>
            <small>{type}</small>
            <ArrowRight size={15} />
          </button>
        ))}
      </div>
      {!results.length && (
        <div className="findEmpty" role="status">
          {query
            ? '일치하는 항목이 없습니다.'
            : '열람할 수 있는 업무가 등록되면 이곳에서 검색할 수 있습니다.'}
        </div>
      )}
      <footer>
        <kbd>↑</kbd>
        <kbd>↓</kbd> 이동 <kbd>Enter</kbd> 열기 <kbd>Esc</kbd> 닫기
      </footer>
    </Modal>
  )
}
