import { useState, useMemo } from 'react'
import {
  FileSpreadsheet,
  ArrowRight,
  Filter,
  Info,
  ChevronRight,
  Check,
  ChevronLeft,
  RefreshCw,
  Pencil,
  Undo2,
  Replace,
  X,
} from 'lucide-react'
import {
  Btn,
  IconBtn,
  Select,
  Tip,
  Cap,
  Entry,
  Tag,
  TextBtn,
  Drop,
  Modal,
  FileList,
  DemoDownload,
  cls,
  Tabs,
  SearchBox,
} from './ui.jsx'
import { book, ops, handling, suggest, suggestBook, plan, resetRows } from './model.mjs'
export function SheetControls({ p, d, t, update, template = false }) {
  const b = d.book,
    sheets = b?.sheets || []
  const tab = sheets.find((s) => s.name === p.sheet)
  const sheetNames = sheets.map((s) => [s.name, s.name])
  const headers = tab
    ? Array.from({ length: Math.max(1, Math.min(10, tab.rows.length - 1)) }, (_, j) => [
        String(j + 1),
        j + 1 + '행',
      ])
    : []
  function guess(s, h) {
    const conf = suggest(b, s, h)
    update({ ...conf, date: ops[p.op].date ? conf.date : '' }, true)
  }
  return (
    <div className="sheetInputs77">
      <label>
        <span>시트</span>
        <Select
          label="사용할 시트"
          value={tab ? p.sheet : ''}
          options={tab ? sheetNames : [['', '시트 선택'], ...sheetNames]}
          onChange={(v) => v && guess(v, 1)}
        />
      </label>
      <label>
        <span>열 이름 위치</span>
        <Select
          label="열 이름이 있는 행"
          disabled={!tab}
          value={String(p.header)}
          options={headers}
          onChange={(v) => guess(p.sheet, Number(v))}
        />
      </label>
    </div>
  )
}
export function FilterControls({ p, d, t, update }) {
  const vals = [...new Set(t.records.map((r) => t.value(r, p.filter)).filter(Boolean))]
  const keys = t.columns.map((c) => c.key)
  const change = (k) => {
    const values = [...new Set(t.records.map((r) => t.value(r, k)).filter(Boolean))]
    update({ filter: k, equals: values.includes('미완료') ? '미완료' : values[0] || '' })
  }
  return (
    <div className="filter77">
      <Select
        label="선별할 열"
        value={keys.includes(p.filter) ? p.filter : ''}
        options={[['', '모든 행 사용'], ...keys]}
        onChange={change}
      />
      {p.filter && (
        <>
          <span>=</span>
          <Select
            label="선별할 값"
            value={p.equals}
            options={vals.includes(p.equals) ? vals : [['', '값 선택'], ...vals]}
            onChange={(v) => update({ equals: v })}
          />
          <IconBtn small icon={X} label="선별 조건 지우기" onClick={() => change('')} />
        </>
      )}
    </div>
  )
}
export function Mapping({ p, t, update, compact = false }) {
  const options = t.columns.map((c) => [c.key, c.code + '　' + c.key])
  const showDate = ops[p.op].date
  const fields = [['id', '설비 ID', '열 선택'], ...(showDate ? [['date', '기준일', '보내지 않음']] : [])]
  return (
    <div className={cls('mapping77', compact && 'condensed77')}>
      <div className="mapRow77 mapLegend77">
        <span>점검표의 열</span>
        <i />
        <span>API에 넣을 값</span>
      </div>
      {fields.map(([id, label, blank]) => (
        <div key={id} className={cls('mapRow77', !p[id] && id === 'date' && 'unused77')}>
          <Select
            label={label + '에 연결할 열'}
            value={t.col(p[id]) ? p[id] : ''}
            onChange={(v) => update({ [id]: v }, true)}
            options={[
              ['', blank],
              ...options.map(([value, text]) => [
                value,
                text,
                value === (id === 'id' ? p.date : p.id) && showDate,
              ]),
            ]}
          />
          <ArrowRight size={16} />
          <span>
            {label}
            <small>{id === 'id' ? '필수' : '선택'}</small>
          </span>
        </div>
      ))}
    </div>
  )
}
export function Units({ p, t, update }) {
  return (
    <div className="units77" role="group" aria-label="조회 단위">
      {handling
        .filter(([key]) => key !== 'batch' || ops[p.op].batch)
        .map(([key, title, sub]) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === p.unit}
            onClick={() => update({ unit: key })}
            title={sub}
          >
            <span className="stretch77">{title}</span>
            <b>
              {t.counts[key]}
              <small>회</small>
            </b>
          </button>
        ))}
    </div>
  )
}
export function OutputFields({ p, update }) {
  return (
    <div className="fieldList77">
      {ops[p.op].outputs.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={p.fields.includes(k)}
            onChange={(e) =>
              update({ fields: e.target.checked ? [...p.fields, k] : p.fields.filter((v) => v !== k) })
            }
          />
          {k}
        </label>
      ))}
    </div>
  )
}
export function RowEditor({ r, d, change, t, close }) {
  const [id, setId] = useState(r.id),
    [day, setDay] = useState(d.fixes[r.line]?.day ?? (r.day || ''))
  const edit = () => {
    const copy = { ...d.fixes, [r.line]: { id: id.trim(), day } }
    change({ ...d, fixes: copy, hold: d.hold.filter((k) => k !== r.line) })
    close()
  }
  const valid = !!id.trim() && id.trim().length <= 72 && (!t.date || /^\d{4}-\d{2}-\d{2}$/.test(day))
  return (
    <Modal
      size="sm"
      title={'원본 ' + r.line + '번째 줄 확인'}
      subtitle="이번 파일에만 적용합니다. 원본은 유지됩니다."
      icon={Pencil}
      close={close}
      foot={
        <>
          <Btn className="flat" onClick={close}>
            취소
          </Btn>
          <div className="fill" />
          <Btn primary onClick={edit} icon={Check} disabled={!valid}>
            값 적용
          </Btn>
        </>
      }
    >
      <div className="stack77">
        <div className="kv77">
          {t.columns.slice(0, 7).map((c) => (
            <div key={c.key}>
              <small>{c.key}</small>
              <span>{r.vals[c.j] || '비어 있음'}</span>
            </div>
          ))}
        </div>
        <Entry label="설비 ID" value={id} onChange={setId} placeholder="설비 번호 입력" data-initial />
        {t.date && <Entry label="기준일" type="date" value={day} onChange={setDay} />}
        {r.corrected && (
          <TextBtn
            icon={Undo2}
            onClick={() => {
              const fixes = { ...d.fixes }
              delete fixes[r.line]
              change({ ...d, fixes })
              close()
            }}
          >
            원본 값으로 되돌리기
          </TextBtn>
        )}
      </div>
    </Modal>
  )
}
export function Status({ r }) {
  return r.status === 'out' ? (
    <span className="muted77">조건 제외</span>
  ) : r.status === 'issue' ? (
    <Tag tone="warn">{r.issue}</Tag>
  ) : r.status === 'hold' ? (
    <Tag tone="soft">보류</Tag>
  ) : (
    <span className="positive77">{r.corrected ? '수정됨' : '사용'}</span>
  )
}
export function RowGrid({ p, d, t, change, initial = 'all', limit = 7, readOnly = false }) {
  const [filter, setFilter] = useState(initial),
    [page, setPage] = useState(0),
    [target, setTarget] = useState(null),
    [query, setQuery] = useState('')
  const filterList = [
    ['all', '전체 ' + t.all.length],
    ['pass', '선별 ' + t.rows.length],
    ['issue', '확인 ' + (t.missing.length + t.hold.length)],
  ]
  const rows = t.all
    .filter((r) => filter === 'all' || (filter === 'pass' ? r.allowed : ['issue', 'hold'].includes(r.status)))
    .filter((r) => r.vals.join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const np = Math.max(1, Math.ceil(rows.length / limit)),
    current = Math.min(page, np - 1)
  const hold = (lines, yes) =>
    change({
      ...d,
      hold: yes ? [...new Set([...d.hold, ...lines])] : d.hold.filter((k) => !lines.includes(k)),
    })
  const fix = t.all.find((v) => v.line === target)
  const colA = t.col(p.id),
    colB = t.date && t.col(t.date)
  return (
    <div className="gridBox77">
      <div className="gridControls77 row77 wrap77">
        <Tabs
          choices={filterList}
          label="원본 행 보기"
          value={filter}
          set={(v) => {
            setPage(0)
            setFilter(v)
          }}
        />
        <div className="fill" />
        {t.all.length > limit && (
          <SearchBox
            label="표에서 찾기"
            value={query}
            onChange={(v) => {
              setQuery(v)
              setPage(0)
            }}
          />
        )}
        {!!t.missing.length && !readOnly && t.missing.length > 1 && (
          <TextBtn
            onClick={() =>
              hold(
                t.missing.map((r) => r.line),
                true,
              )
            }
          >
            오류 {t.missing.length}행 모두 보류
          </TextBtn>
        )}
      </div>
      <div className="tabScroll77" role="region" aria-label="원본 점검표" tabIndex={0}>
        <table className="data77 sourceGrid77">
          <thead>
            <tr>
              <th scope="col">행</th>
              {t.columns.map((c) => (
                <th scope="col" key={c.j} className={cls((c === colA || c === colB) && 'chosenCol77')}>
                  <span className="colRef77">{c.code}</span>
                  {c.key}
                </th>
              ))}
              <th scope="col">상태</th>
              {!readOnly && (
                <th scope="col" className="sticky77">
                  행 처리
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.slice(current * limit, (current + 1) * limit).map((r) => (
              <tr key={r.line} className={cls('record77', r.status)}>
                <th scope="row">{r.line}</th>
                {t.columns.map((c) => {
                  const replace = r.corrected && (c === colA || c === colB)
                  const v = replace ? (c === colA ? r.id : r.day) : r.vals[c.j]
                  return (
                    <td
                      data-label={c.code + ' · ' + c.key}
                      key={c.j}
                      title={v}
                      className={cls((c === colA || c === colB) && 'chosenCol77', replace && 'fixed77')}
                    >
                      {v ||
                        ((c === colA || c === colB) && r.allowed ? (
                          <span className="bad77">비어 있음</span>
                        ) : (
                          '—'
                        ))}
                    </td>
                  )
                })}
                <td className="stateCell77">
                  <Status r={r} />
                </td>
                {!readOnly && (
                  <td className="sticky77">
                    {r.allowed ? (
                      <div className="row77">
                        <TextBtn
                          aria-label={r.line + (r.status === 'ready' ? '행 값 수정' : '행 값 입력')}
                          onClick={() => setTarget(r.line)}
                        >
                          {r.status === 'ready' ? '수정' : '값 입력'}
                        </TextBtn>
                        {r.issue && (
                          <TextBtn
                            className="muted77"
                            aria-label={r.line + (r.status === 'hold' ? '행 보류 해제' : '행 보류')}
                            onClick={() => hold([r.line], r.status !== 'hold')}
                          >
                            {r.status === 'hold' ? '해제' : '보류'}
                          </TextBtn>
                        )}
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty77">
            {filter === 'issue' ? '확인이 필요한 행이 없습니다.' : '표시할 행이 없습니다.'}
          </div>
        )}
      </div>
      {np > 1 && (
        <div className="pager77">
          <IconBtn
            label="앞쪽 행"
            icon={ChevronLeft}
            small
            disabled={!current}
            onClick={() => setPage(current - 1)}
          />
          {current + 1} / {np}
          <IconBtn
            label="뒤쪽 행"
            icon={ChevronRight}
            small
            disabled={current === np - 1}
            onClick={() => setPage(current + 1)}
          />
        </div>
      )}
      {fix && <RowEditor r={fix} t={t} d={d} change={change} close={() => setTarget(null)} />}
    </div>
  )
}
export function GridDialog({ p: spec, d: data, run = false, focus = 'all', close, apply }) {
  const [p, setP] = useState(spec),
    [d, setD] = useState(data),
    [replace, toggle] = useState(!data.book || focus === 'file')
  const [filterKey, setFilterKey] = useState(0)
  const [suggestion, matchHeaders] = useState(run && data.book && !!plan(spec, data).schemaError)

  const t = useMemo(() => plan(p, d), [p, d])
  const update = (a, clear = false) => {
    setP({ ...p, ...a })
    matchHeaders(false)
    if (clear) {
      setD(resetRows(d))
      setFilterKey((k) => k + 1)
    }
  }
  const receive = (b) => {
    setP({ ...p, ...suggestBook(b, p) })
    setD({ ...resetRows(d), book: b, sample: !!b.sample })
    toggle(false)
    setFilterKey((k) => k + 1)
  }
  return (
    <Modal
      size="xl"
      title={run ? '이번 점검표 확인' : '점검표 설정'}
      icon={FileSpreadsheet}
      code={run ? '78-05' : '78-02'}
      close={close}
      quiet
      subtitle={
        run
          ? '수정한 값과 보류한 행은 이번 시험에만 적용합니다.'
          : '필요한 열과 선별 조건을 정하세요. 파일은 절차에 저장되지 않습니다.'
      }
      foot={
        <>
          <span className="footCount77">
            {d.book && !t.schemaError && (
              <>
                선별 {t.rows.length}행 <span>·</span> 조회 가능 {t.valid.length}행{' '}
                {t.hold.length > 0 && '· 보류 ' + t.hold.length + '행'}
              </>
            )}
          </span>
          <div className="fill" />
          <Btn onClick={close} className="flat">
            취소
          </Btn>
          <Btn
            primary
            icon={Check}
            onClick={() => apply(p, d)}
            disabled={!!t.schemaError || !d.book || replace}
          >
            {run ? '이번 시험에 적용' : '설정 적용'}
          </Btn>
        </>
      }
    >
      <div className="stack77">
        {replace ? (
          <>
            <Drop kind="sheet" label="엑셀 또는 CSV 선택" receive={receive} />
            <div className="row77 wrap77">
              <Btn small icon={FileSpreadsheet} onClick={() => receive(book)}>
                연습 점검표 사용
              </Btn>
              <DemoDownload />
              <div className="fill" />
              {d.book && <TextBtn onClick={() => toggle(false)}>기존 파일 유지</TextBtn>}
            </div>
            <Tip icon={Info}>
              합성 자료만 사용하세요. 브라우저 안에서 500행, 50열까지 읽습니다. 원본 전송이나 저장은 없습니다.
            </Tip>
          </>
        ) : (
          <>
            <div className="sheetHeader77">
              <div className="row77">
                <FileList files={[d.book]} compact />
                {!run && (
                  <TextBtn icon={Replace} onClick={() => toggle(true)}>
                    파일 교체
                  </TextBtn>
                )}
              </div>
              <SheetControls p={p} d={d} t={t} update={update} />
            </div>
            {suggestion && (
              <Tip
                tone="warn"
                action={
                  <TextBtn
                    icon={RefreshCw}
                    onClick={() => {
                      const guess = suggestBook(d.book, spec)
                      update(
                        {
                          ...guess,
                          date: spec.date ? guess.date : '',
                          filter: spec.filter ? guess.filter : '',
                          equals: spec.filter ? guess.equals : '',
                        },
                        true,
                      )
                      matchHeaders(false)
                    }}
                  >
                    열 다시 찾기
                  </TextBtn>
                }
              >
                절차의 시트 또는 열 이름이 다릅니다. 이번 파일의 열과 선별 조건을 확인하세요.
              </Tip>
            )}
            <div className="sheetRules77">
              <div>
                <Cap icon={Filter}>사용할 행</Cap>
                <FilterControls p={p} d={d} t={t} update={update} />
                <p className="note77">
                  {p.filter
                    ? t.all.length + '행 중 ' + t.out.length + '행은 조건에서 제외됩니다.'
                    : '표의 모든 데이터 행을 사용합니다.'}
                </p>
              </div>
              <div>
                <Mapping p={p} t={t} update={update} compact />
              </div>
            </div>
            {t.formulas?.length > 0 && (
              <Tip tone="warn">
                수식 또는 오류 셀 {t.formulas.length}개를 빈칸으로 읽었습니다. 계산 결과를 값으로 붙여 넣은
                파일을 권장합니다.
              </Tip>
            )}
            {t.unnamed > 0 && <Tip tone="warn">이름이 없는 열 {t.unnamed}개는 사용할 수 없습니다.</Tip>}
            {t.schemaError ? (
              <Tip tone="warn">{t.schemaError}</Tip>
            ) : t.missing.length ? (
              <Tip tone="warn">
                <b>
                  원본{' '}
                  {t.missing
                    .slice(0, 3)
                    .map((r) => r.line + '번째 줄')
                    .join(', ')}
                  {t.missing.length > 3 ? ' 외 ' + (t.missing.length - 3) + '행' : ''}을 확인해 주세요.
                </b>{' '}
                값을 입력하거나 보류하면 나머지 행을 조회할 수 있습니다.
              </Tip>
            ) : t.hold.length ? (
              <Tip>보류한 {t.hold.length}행은 요청에서 빼고 결과표에 표시합니다.</Tip>
            ) : t.error ? (
              <Tip tone="warn">{t.error}</Tip>
            ) : (
              <Tip tone="green">
                {t.valid.length}행을 사용할 수 있습니다. 예상 조회 {t.number}회
              </Tip>
            )}
            {!t.error?.includes('열 이름이 겹') && (
              <RowGrid
                key={filterKey}
                p={p}
                d={d}
                t={t}
                change={setD}
                initial={filterKey ? 'all' : focus === 'issue' ? 'issue' : 'all'}
              />
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
