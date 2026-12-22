import { useState, useMemo } from 'react'
import {
  ArrowRight,
  ArrowDown,
  ChevronRight,
  Braces,
  Link2,
  FileOutput,
  ChevronLeft,
  FileSpreadsheet,
  Play,
  FileText,
  ShieldCheck,
  CornerDownRight,
  Check,
  Download,
  Table2,
} from 'lucide-react'
import { Btn, TextBtn, IconBtn, Tip, Tag, Icon, Cap, FileList, Modal, Tabs, num } from './ui.jsx'
import { plan, response, diagnosis, displayApi, exportRows } from './model.mjs'
import { workbook, download } from './files.mjs'
import { Units, RowGrid, Status } from './table.jsx'
export function exportTable(p, t) {
  download('점검_결과표.xlsx', workbook([{ name: '점검 결과', rows: exportRows(p, t) }]))
}
export function exportReport(r) {
  download(
    '분석_보고서.txt',
    'EES Workflow · 합성 분석 보고서\n설비 ' +
      r.equipment +
      '\n\n' +
      (r.codes.length ? r.codes.map((c) => c + '  ' + diagnosis(c)[0]).join('\n') : '오류 코드 없음') +
      '\n\n시안에서 만든 연습 자료입니다. 실제 진단 결과로 사용할 수 없습니다.',
  )
}
export function ResultsGrid({ p, t, downloadable = false }) {
  const [filter, set] = useState('all'),
    [page, go] = useState(0)
  const list = t.all.filter(
    (r) => filter === 'all' || (filter === 'ok' ? r.status === 'ready' : r.status !== 'ready'),
  )
  const pages = Math.max(1, Math.ceil(list.length / 10)),
    i = Math.min(pages - 1, page)
  return (
    <div className="stack77 smGap77">
      <div className="row77 wrap77">
        <Tabs
          choices={[
            ['all', '전체 ' + t.all.length],
            ['ok', '조회 ' + t.valid.length],
            ['out', '미조회 ' + (t.all.length - t.valid.length)],
          ]}
          value={filter}
          set={(v) => {
            set(v)
            go(0)
          }}
          label="결과 필터"
        />
        <div className="fill" />
        {p.exportFile && downloadable && (
          <Btn small icon={Download} onClick={() => exportTable(p, t)}>
            엑셀 내려받기
          </Btn>
        )}
      </div>
      <div className="tabScroll77" role="region" tabIndex={0} aria-label="조회 결과가 붙은 원본 표">
        <table className="data77">
          <thead>
            <tr>
              <th>원본 행</th>
              <th>설비 ID</th>
              {t.date && <th>기준일</th>}
              <th>조회</th>
              {p.fields.map((f) => (
                <th key={f} className="newCol77">
                  {f}
                </th>
              ))}
              <th>처리 상태</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(i * 10, i * 10 + 10).map((r) => (
              <tr key={r.line} className={r.status}>
                <th scope="row">{r.line}</th>
                <td>{r.id || '—'}</td>
                {t.date && <td>{r.day || r.rawDay || '—'}</td>}
                <td>{r.call ? <span className="callNo77">{num(r.call)}</span> : '—'}</td>
                {p.fields.map((f) => (
                  <td key={f} className="newCol77">
                    {r.call ? response(r)[f] : '—'}
                  </td>
                ))}
                <td>
                  {r.call ? (
                    <span className="positive77">{r.corrected ? '수정 후 조회' : '조회 완료'}</span>
                  ) : (
                    <Status r={r} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="empty77">표시할 행이 없습니다.</div>}
      </div>
      {pages > 1 && (
        <div className="pager77">
          <IconBtn small label="결과 이전" icon={ChevronLeft} disabled={!i} onClick={() => go(i - 1)} />
          {i + 1} / {pages}
          <IconBtn
            small
            label="결과 다음"
            icon={ChevronRight}
            disabled={i === pages - 1}
            onClick={() => go(i + 1)}
          />
        </div>
      )}
      <p className="note77">
        {downloadable
          ? '엑셀로 받으면 원본 열과 이번에 보낸 값을 모두 확인할 수 있습니다.'
          : '조회 번호가 같으면 같은 요청의 결과를 나눠 쓴 행입니다.'}
      </p>
    </div>
  )
}
export function Calls({ p, t, done = false, failed = 0 }) {
  const [idx, choose] = useState(failed ? failed - 1 : 0),
    [per, setPer] = useState(0)
  const i = Math.min(idx, t.groups.length - 1),
    group = t.groups[i] || [],
    row = group[Math.min(group.length - 1, per)] || group[0]
  const status = !row || t.schemaError
  if (status) return <Tip tone="warn">{t.schemaError || t.error || '보낼 행을 선택해 주세요.'}</Tip>
  const drop = failed === i + 1
  const lines = group.map((r) => r.line)
  const batch = p.unit === 'batch'
  const notes = lines.slice(0, 5).join(' · ') + (lines.length > 5 ? ' 외 ' + (lines.length - 5) + '개' : '')
  return (
    <div className="traceBlock77">
      <div className="callBar77">
        <b>{done ? '조회 내역' : '보낼 요청'}</b>
        <span>총 {t.number}회</span>
        <div className="fill" />
        <span className="hint77">
          {batch ? '일괄 조회' : p.unit === 'unique' ? '같은 값은 한 번' : '행마다 조회'}
        </span>
      </div>
      <div className="traceShell77">
        <div className="traceNavigation77" role="group" aria-label="조회별 입력">
          {t.groups.map((g, j) => (
            <button
              type="button"
              aria-pressed={i === j}
              className={failed === j + 1 ? 'red77' : ''}
              key={j}
              onClick={() => {
                choose(j)
                setPer(0)
              }}
            >
              <span>{num(j + 1)}</span>
              <div className="stretch77">
                <b>{batch ? g.length + '행 목록' : g[0].id}</b>
                <small>{batch ? '일괄 조회' : t.date ? g[0].day : '설비 ID만 전송'}</small>
              </div>
              <small>{failed === j + 1 ? '실패' : g.length + '행'}</small>
            </button>
          ))}
        </div>
        <div className="callDetail77">
          <div className="row77 wrap77">
            <Tag tone="soft" icon={FileSpreadsheet}>
              원본 {notes}행
            </Tag>
            {group.length > 1 && (
              <span className="muted77">
                {batch ? '한 요청에 ' + group.length + '개 항목' : '같은 조건 · 결과 공유'}
              </span>
            )}
          </div>
          {batch && (
            <div className="batchPick77">
              <label>
                목록 항목{' '}
                <select
                  value={row.line}
                  onChange={(e) => setPer(group.findIndex((x) => x.line === Number(e.target.value)))}
                >
                  {group.map((o) => (
                    <option key={o.line} value={o.line}>
                      {o.line}행 · {o.id}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="pathDetail77">
            <div>
              <small>
                <FileSpreadsheet size={14} />
                원본 {row.line}행
              </small>
              <div>
                <label>{p.id}</label>
                <b>{row.original || '비어 있음'}</b>
              </div>
              {t.date && (
                <div>
                  <label>{p.date}</label>
                  <b>{row.rawDay || '비어 있음'}</b>
                </div>
              )}
            </div>
            <ArrowRight size={17} />
            <div>
              <small>
                <Braces size={14} />
                API 입력
              </small>
              <div>
                <label>설비 ID</label>
                <b>{row.id}</b>
              </div>
              {t.date && (
                <div>
                  <label>기준일</label>
                  <b>{row.day}</b>
                </div>
              )}
            </div>
            <ArrowRight size={17} />
            <div>
              <small>
                <FileOutput size={14} />
                {done ? '조회 결과' : '예상 결과'}
              </small>
              {drop ? (
                <div className="bad77">응답 지연</div>
              ) : p.fields.length ? (
                p.fields.map((f) => (
                  <div key={f}>
                    <label>{f}</label>
                    <b>{response(row)[f]}</b>
                  </div>
                ))
              ) : (
                <span>결과 열 선택 필요</span>
              )}
            </div>
          </div>
          <p className="note77">
            <CornerDownRight size={14} />
            {drop
              ? '이 요청만 다시 시도할 수 있습니다.'
              : batch
                ? '이 결과는 원본 ' + row.line + '행에 붙습니다.'
                : '결과를 원본 ' + notes + '행에 붙입니다.'}
          </p>
        </div>
      </div>
    </div>
  )
}
export function CodeResults({ r, showFile = true, done = false }) {
  return (
    <div className="stack77">
      <Cap icon={Braces}>
        오류별 조치 조회 <Tag>{r.codes.length}회</Tag>
      </Cap>
      {r.codes.length ? (
        <div className="tabScroll77">
          <table className="data77">
            <thead>
              <tr>
                <th>오류 코드</th>
                <th>원인</th>
                <th>조치 방법</th>
              </tr>
            </thead>
            <tbody>
              {r.codes.map((c) => (
                <tr key={c}>
                  <td>
                    <b>{c}</b>
                  </td>
                  <td>{diagnosis(c)[0]}</td>
                  <td>{diagnosis(c)[1]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Tip>감지한 코드가 없어 조치 조회를 건너뜁니다. 담당자에게 결과를 넘깁니다.</Tip>
      )}
      {showFile && (
        <div className="report77">
          <Icon icon={FileText} small />
          <div className="stretch77">
            <b>분석_보고서.txt</b>
            <small>1.2 로그 분석 · 반환 파일</small>
          </div>
          {done && (
            <Btn small icon={Download} onClick={() => exportReport(r)}>
              보고서 받기
            </Btn>
          )}
        </div>
      )}
    </div>
  )
}
export function RawDelivery({ p, r }) {
  return (
    <div className="rawPath77">
      <div className="stack77 smGap77">
        <Cap icon={FileText}>1.1 원본 파일</Cap>
        <FileList files={r.files} compact detail />
        <p>
          설비 ID　<b>{r.equipment || '입력 필요'}</b>
        </p>
      </div>
      <ArrowRight size={18} />
      <div className="stack77 smGap77">
        <Cap icon={Braces}>1.2 {p.rawApi}</Cap>
        <p>파일 {r.files.length}개와 설비 ID를 함께 받습니다.</p>
        <b>오류 코드 · 분석 보고서</b>
      </div>
      <ArrowRight size={18} />
      <div className="stack77 smGap77">
        <Cap icon={Braces}>2.1 조치 이력 조회</Cap>
        <p>오류 코드만 받습니다.</p>
        <b>{r.codes.join(' · ') || '받을 코드 없음'}</b>
      </div>
    </div>
  )
}
export function TraceDialog({ p, d, t, r, open, close, patch, results = false, apply, start }) {
  const [mode, set] = useState(results ? 'results' : 'calls'),
    [done, finish] = useState(false)
  const [unit, change] = useState(p.unit)
  const sheet = p.kind === 'sheet'
  const local = { ...p, unit },
    view = useMemo(() => plan(local, d), [p, d, unit])
  const blocked = sheet ? view.error : r.error
  const go = () => {
    if (unit !== p.unit) patch({ unit })
    start()
  }
  return (
    <Modal
      size="xl"
      close={close}
      title={results ? '점검 결과표 미리보기' : sheet ? '시험 조회' : '시험 분석'}
      code="78-03"
      icon={sheet ? Table2 : Braces}
      subtitle={displayApi(local) + ' · 합성 응답으로 전달 과정을 확인합니다.'}
      foot={
        <>
          {!results && unit !== p.unit ? (
            <Btn
              onClick={() => {
                patch({ unit })
                close()
              }}
              icon={Check}
            >
              조회 단위 적용
            </Btn>
          ) : (
            <Btn className="flat" onClick={close}>
              닫기
            </Btn>
          )}
          <div className="fill" />
          {done || results ? (
            <Btn primary icon={Play} onClick={go}>
              전체 절차 시험 실행
            </Btn>
          ) : blocked ? (
            <Btn
              primary
              onClick={() => open(sheet ? (view.missing.length ? 'issues' : 'grid') : 'editSource')}
            >
              입력 확인
            </Btn>
          ) : (
            <Btn
              primary
              icon={Play}
              onClick={() => {
                finish(true)
                set('results')
              }}
            >
              {sheet ? view.number + '회 시험 조회' : '원본 전송 모의 시험'}
            </Btn>
          )}
        </>
      }
    >
      <div className="stack77">
        {sheet ? (
          <>
            {!results && (
              <div className="traceHeader77">
                <div className="stretch77">
                  <b>
                    {view.valid.length}행을 {view.number}회 조회
                  </b>
                  <p>
                    {view.date ? '설비 ID와 기준일' : '설비 ID'} 기준 · 원본 {view.all.length}행 중 선별{' '}
                    {view.rows.length}행
                  </p>
                </div>
                {!done && <Units p={local} t={view} update={(o) => change(o.unit)} />}
              </div>
            )}
            {blocked ? (
              <Tip
                tone="warn"
                action={
                  <TextBtn onClick={() => open(view.missing.length ? 'issues' : 'grid')}>표 확인</TextBtn>
                }
              >
                {view.missing.length
                  ? '값을 확인할 행이 ' +
                    view.missing.length +
                    '개 있습니다. 아래에는 조회 가능한 행만 미리 표시합니다.'
                  : blocked}
              </Tip>
            ) : done ? (
              <Tip tone="green">
                시험 조회 {view.number}회 완료 · 원본 {view.valid.length}행에 결과를 연결했습니다.
              </Tip>
            ) : null}
            <Tabs
              label="조회 흐름"
              choices={[
                ['calls', '입력과 결과', Link2],
                ['results', '결과표', Table2],
                ['source', '원본', FileSpreadsheet],
              ]}
              value={mode}
              set={set}
            />
            {mode === 'calls' ? (
              <Calls p={local} t={view} done={done} />
            ) : mode === 'source' ? (
              <RowGrid p={local} t={view} d={d} readOnly />
            ) : (
              <ResultsGrid p={local} t={view} downloadable={done && local.exportFile} />
            )}
          </>
        ) : (
          <>
            <RawDelivery p={p} r={r} />
            {blocked ? (
              <Tip tone="warn">{blocked}</Tip>
            ) : (
              <Tip tone={done ? 'green' : 'soft'} icon={ShieldCheck}>
                {done ? '모의 분석을 완료했습니다.' : '분석 요청은 POST로 가정합니다.'} 이 시안에서는 파일을
                전송하지 않습니다.
              </Tip>
            )}
            <CodeResults r={r} done={done} showFile />
          </>
        )}
      </div>
    </Modal>
  )
}
export function Edges({ flow, choose, close, focus, p, t, r, open }) {
  const rows = focus ? flow.links.filter((l) => l.from === focus.from && l.to === focus.to) : flow.links
  return (
    <Modal
      title={focus ? '전달값 확인' : '작업 간 결과 전달'}
      icon={Link2}
      size="md"
      code="78-03"
      close={close}
      foot={
        <>
          <Btn onClick={close} className="flat">
            닫기
          </Btn>
          <div className="fill" />
          {p.kind !== 'proof' && (
            <Btn
              primary
              onClick={() => open(focus?.to === 'result' && p.kind === 'sheet' ? 'result' : 'trace')}
            >
              입력과 결과 대조 <ChevronRight size={15} />
            </Btn>
          )}
        </>
      }
    >
      <div className="stack77">
        {rows.map((l) => {
          const a = flow.steps.find((x) => x.key === l.from),
            b = flow.steps.find((x) => x.key === l.to)
          return (
            <div className="edgeInfo77" key={l.from}>
              <button onClick={() => choose(a.key)}>
                <Icon icon={a.icon} tone={a.tone} small />
                {a.no} {a.title}
                <ChevronRight size={16} />
              </button>
              <div>
                <ArrowDown size={16} />
                <b>{l.title}</b>
                <small>{l.more}</small>
              </div>
              <button onClick={() => choose(b.key)}>
                <Icon icon={b.icon} tone={b.tone} small />
                {b.no} {b.title}
                <ChevronRight size={16} />
              </button>
            </div>
          )
        })}
        <Tip>
          회색 화살표는 작업 순서입니다. 파란 연결선은 다음 작업이 실제로 사용하는 값이나 파일을 나타냅니다.
        </Tip>
      </div>
    </Modal>
  )
}
