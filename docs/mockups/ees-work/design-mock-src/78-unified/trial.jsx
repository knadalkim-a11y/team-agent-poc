import { useState, useMemo, useRef, useEffect } from 'react'
import {
  Check,
  Download,
  Play,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  RotateCcw,
  ClipboardCheck,
  FileSpreadsheet,
  Braces,
  AlertCircle,
  History,
  ArrowLeft,
  FileUp,
  RefreshCw,
  Paperclip,
  LockKeyhole,
  UserRoundCheck,
  LoaderCircle,
  Table2,
} from 'lucide-react'
import {
  Btn,
  TextBtn,
  Entry,
  Tag,
  Cap,
  Icon,
  Modal,
  Tip,
  FileList,
  Drop,
  DemoDownload,
  cls,
  icons,
} from './ui.jsx'
import { demo, plan, rawPlan, book, examples, trainingFiles, ops, logSamples, displayApi } from './model.mjs'
import { Calls, RawDelivery, CodeResults, ResultsGrid, exportTable, exportReport } from './trace.jsx'
import { GridDialog } from './table.jsx'
import { MultiFiles } from './inspector.jsx'
import { RouteTrial, RuleAudit, Scope } from './TestRun.jsx'
import { routed, scopeOf } from './logic78.mjs'
export function RunWizard({
  p: source,
  d: author,
  close,
  record,
  kind,
  editTask,
  start,
  trialPick,
  syncPick,
  startScope,
  current,
}) {
  const fresh = () => demo(kind, true)
  const [page, show] = useState(0),
    [p, setP] = useState(source),
    [d, setD] = useState(fresh),
    [review, edit] = useState(''),
    [failed, fail] = useState(0),
    [inject, simulate] = useState(false),
    [confirmed, confirm] = useState(false),
    [approve, accept] = useState(false),
    [pending, busy] = useState(false),
    [retryCount, retry] = useState(0),
    [remapped, flag] = useState(false),
    [tab, setTab] = useState('results')
  const [done, complete] = useState(null)
  const timer = useRef(null)
  const ref = useRef(null)
  const t = useMemo(() => plan(p, d), [p, d]),
    r = rawPlan(p, d)
  const sheet = kind === 'sheet',
    raw = kind === 'raw',
    proof = kind === 'proof'
  const steps = proof
    ? ['파일 준비', '담당자 확인', '인계 완료']
    : ['파일 준비', '요청 확인', '결과 확인', '인계 완료']
  const end = steps.length - 1
  const has = sheet ? !!d.book : !!d.files.length
  const reviewPage = page === end - 1
  const calls = sheet ? t.number : raw ? 1 + r.codes.length : 0
  const error = sheet ? t.error : r.error
  function step(i) {
    show(i)
    confirm(false)
    accept(false)
    setTab('results')
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (ref.current) {
      ref.current.closest('.winBody77').scrollTop = 0
      ref.current.focus({ preventScroll: true })
    }
  }, [page, failed])
  function prepare(b) {
    const asCsv = b.name.toLowerCase().endsWith('.csv')
    const temp = { ...source, sheet: asCsv ? 'CSV' : source.sheet }
    const check = plan(temp, { ...fresh(), book: b })
    const mismatch = !!check.schemaError
    setP(temp)
    flag(mismatch)
    setD({ ...fresh(), book: b, sample: !!b.sample })
    if (mismatch) edit('all')
  }
  function loadDemo() {
    if (sheet) prepare(book)
    else setD({ ...demo(kind), files: trainingFiles(p).slice(0, 1) })
  }
  function loadAuthor() {
    if (sheet) prepare(author.book)
    else setD({ ...fresh(), files: author.files, equipment: author.equipment, sample: author.sample })
  }
  function execute(again = false) {
    if (pending || error || (raw && !approve && !again)) return
    busy(true)
    timer.current = setTimeout(() => {
      busy(false)
      if (again) {
        fail(0)
        retry(1)
        setTab('results')
      } else {
        fail(inject ? Math.min(2, t.number) : 0)
        step(2)
      }
    }, 430)
  }
  function rewind() {
    clearTimeout(timer.current)
    busy(false)
    fail(0)
    simulate(false)
    retry(0)
    setTab('results')
    setD((prev) => ({ ...prev, evidence: [], comment: '' }))
    step(0)
  }
  function reset() {
    rewind()
    flag(false)
    setP(source)
    setD(fresh())
    complete(null)
  }
  function finish() {
    const time = new Date()
    const audit = {
      id: time.getTime(),
      title: p.title,
      kind,
      when: time.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
      calls,
      retry: retryCount,
      fileCount: sheet ? 1 : d.files.length,
      evidence: d.evidence.length,
      api: proof ? '받은 파일만 확인' : displayApi(p),
      rows: sheet ? t.all.length : null,
      used: sheet ? t.valid.length : null,
      held: sheet ? t.hold.map((o) => o.line) : [],
      excluded: sheet ? t.out.length : 0,
      corrected: sheet ? t.valid.filter((v) => v.corrected).length : 0,
      codes: raw ? r.codes.length : 0,
      comment: !!d.comment.trim(),
      shared: raw && p.sendReport,
    }
    record(audit)
    complete(audit)
    step(end)
  }
  const canFinish = confirmed && (!p.attach || d.evidence.length === 1)
  const visible = sheet ? t.valid.slice(0, 3) : []
  const sampleDifferent = sheet
    ? author.book && !author.book.sample
    : author.files.length && !author.files.every((f) => f.sample)
  const prep = page === 0
  if (page === 2 && routed(p))
    return (
      <RouteTrial
        {...{ p, d, close, record, editTask, start, trialPick, rewind, syncPick }}
        fileReady
        initialFailed={inject}
      />
    )
  return (
    <Modal
      title={p.title}
      icon={Play}
      size="xl"
      code={'78-05'}
      close={close}
      quiet
      subtitle="시험 실행 · 이 탭에서만 계산하며 실제 저장이나 전송은 없습니다."
      bodyClass="trialBody77"
      foot={
        <>
          {page < end && (
            <Btn
              className="flat"
              disabled={pending}
              onClick={prep ? close : rewind}
              icon={prep ? ArrowLeft : RotateCcw}
            >
              {prep ? '편집으로' : '입력 다시 선택'}
            </Btn>
          )}
          {page === end && (
            <Btn icon={RotateCcw} onClick={reset}>
              다시 시험
            </Btn>
          )}
          <div className="fill" />
          {prep ? (
            <Btn primary disabled={!!error || !has || remapped} onClick={() => step(1)}>
              {proof ? '담당자 확인' : '요청 확인'}
              <ChevronRight size={16} />
            </Btn>
          ) : page === end ? (
            <Btn primary onClick={close} icon={Check}>
              편집으로 돌아가기
            </Btn>
          ) : reviewPage ? (
            failed ? (
              <Btn primary icon={RefreshCw} disabled={pending} onClick={() => execute(true)}>
                {pending ? '다시 조회 중…' : '실패한 1회만 재시도'}
              </Btn>
            ) : (
              <Btn primary icon={Check} disabled={!canFinish} onClick={finish}>
                확인 후 인계
              </Btn>
            )
          ) : (
            <Btn
              primary
              onClick={() => execute()}
              disabled={pending || !!error || (raw && !approve)}
              icon={pending ? LoaderCircle : Play}
            >
              {pending
                ? '모의 응답 확인 중…'
                : routed(p)
                  ? '실행 조건과 응답 확인'
                  : sheet
                    ? t.number + '회 시험 조회'
                    : '분석 및 조치 조회'}
            </Btn>
          )}
        </>
      }
    >
      {prep && (
        <div className="runBody78 fileScope78">
          <Scope
            p={p}
            pick={{ kind: 'all', key: current }}
            scope={scopeOf(p, 'all', current)}
            change={(a) => {
              if (a.kind !== 'all') startScope(a.kind, a.key)
            }}
          />
        </div>
      )}
      <ol className="runSteps77" aria-label="시험 순서">
        {steps.map((s, i) => (
          <li
            key={i}
            aria-current={i === page ? 'step' : undefined}
            className={cls(i < page && 'past77', page === i && 'now77')}
          >
            <i>{i < page ? <Check size={13} /> : i + 1}</i>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div ref={ref} tabIndex={-1} className="runContent77">
        {prep ? (
          <div className="runSetup77">
            <div className="stack77">
              <Cap icon={icons[kind]}>이번 수행에 쓸 {p.label || '파일'}</Cap>
              {sheet ? (
                <>
                  {d.book && (
                    <FileList
                      files={[d.book]}
                      onRemove={() => {
                        setD(fresh())
                        setP(source)
                        flag(false)
                      }}
                    />
                  )}
                  <Drop
                    kind="sheet"
                    label={d.book ? '다른 점검표 선택' : '엑셀 또는 CSV 선택'}
                    mini={!!d.book}
                    receive={prepare}
                  />
                </>
              ) : (
                <MultiFiles p={p} d={d} setD={setD} exercise={has} />
              )}
              {raw && (
                <Entry
                  label="설비 ID"
                  value={d.equipment}
                  onChange={(equipment) => setD({ ...d, equipment })}
                  placeholder="예 · EQ-0007"
                />
              )}
              {!has && (
                <div className="row77 wrap77">
                  <Btn icon={FileUp} onClick={loadDemo}>
                    연습 파일로 채우기
                  </Btn>
                  {!!sampleDifferent && <TextBtn onClick={loadAuthor}>편집 때 고른 파일 사용</TextBtn>}
                </div>
              )}
              <p className="note77">
                합성 자료로 시험하세요. 절차에 파일이 저장되지 않으며, 창을 닫으면 이번 수행의 입력은
                사라집니다.
              </p>
              {!has && (sheet || (raw && p.types.includes('log')) || (proof && p.types.includes('xlsx'))) && (
                <DemoDownload kind={kind} />
              )}
            </div>
            <div className="stack77 ruleSide77">
              {!has ? (
                <>
                  <Cap icon={ClipboardCheck}>절차에서 정한 입력</Cap>
                  <div className="kv77">
                    <div>
                      <small>사용 방식</small>
                      <b>{examples.find((x) => x.key === kind).label}</b>
                    </div>
                    <div>
                      <small>파일 형식</small>
                      <span>{sheet ? 'XLSX · CSV' : p.types.join(' · ').toUpperCase()}</span>
                    </div>
                    {sheet ? (
                      <>
                        <div>
                          <small>시트</small>
                          <span>
                            {p.sheet} · {p.header}행이 열 이름
                          </span>
                        </div>
                        <div>
                          <small>읽을 열</small>
                          <span>
                            {[p.id, ops[p.op].date && p.date].filter(Boolean).join(' · ') || '직접 연결'}
                          </span>
                        </div>
                        <div>
                          <small>사용할 행</small>
                          <span>{p.filter ? p.filter + ' = ' + p.equals : '모든 행'}</span>
                        </div>
                      </>
                    ) : (
                      <div>
                        <small>파일 수</small>
                        <span>최대 {p.max}개</span>
                      </div>
                    )}
                    <div>
                      <small>받는 곳</small>
                      <span>{proof ? '담당자' : displayApi(p)}</span>
                    </div>
                  </div>
                  <Tip icon={ShieldCheck}>
                    {sheet
                      ? '선택한 열의 값만 조회에 씁니다. 원본 파일은 전달되지 않습니다.'
                      : raw
                        ? '원본 전체를 분석 API로 전달하는 설정입니다. 다음 화면에서 범위를 확인합니다.'
                        : '첨부 자료는 담당자에게만 표시합니다. API 호출은 없습니다.'}
                  </Tip>
                </>
              ) : sheet ? (
                <>
                  <Cap
                    icon={CheckCircle2}
                    action={
                      <TextBtn icon={Table2} onClick={() => edit('all')}>
                        전체 표
                      </TextBtn>
                    }
                  >
                    파일 확인
                  </Cap>
                  <div className="statLine77">
                    <div>
                      <small>원본</small>
                      <b>{t.all.length}행</b>
                    </div>
                    <ChevronRight size={15} />
                    <div>
                      <small>선별</small>
                      <b>{t.rows.length}행</b>
                    </div>
                    <ChevronRight size={15} />
                    <div>
                      <small>조회 가능</small>
                      <b>{t.valid.length}행</b>
                    </div>
                  </div>
                  {remapped || t.schemaError ? (
                    <Tip tone="warn">
                      절차의 시트 또는 열 이름과 다릅니다. 이번에 쓸 열을 직접 골라 주세요.
                    </Tip>
                  ) : t.missing.length ? (
                    <Tip tone="warn">
                      <b>
                        원본 {t.missing[0].line}번째 줄 · {t.missing[0].issue}
                      </b>
                      {t.missing.length > 1 ? ' 외 ' + (t.missing.length - 1) + '행' : ''}
                      <br />
                      값을 직접 채우거나 보류한 뒤 진행하세요.
                    </Tip>
                  ) : error ? (
                    <Tip tone="warn">{error}</Tip>
                  ) : (
                    <Tip tone="green">
                      {t.number}회 조회할 수 있습니다.{' '}
                      {t.hold.length ? '보류한 ' + t.hold.length + '행은 결과표에 남습니다.' : ''}
                    </Tip>
                  )}
                  <Btn
                    icon={t.missing.length ? AlertCircle : FileSpreadsheet}
                    onClick={() => edit(t.missing.length ? 'issue' : 'all')}
                  >
                    {remapped
                      ? '시트와 열 맞추기'
                      : t.missing.length
                        ? '확인할 ' + t.missing.length + '행 처리'
                        : '사용할 행과 값 확인'}
                  </Btn>
                </>
              ) : (
                <>
                  <Cap icon={CheckCircle2}>파일 확인</Cap>
                  {error ? (
                    <Tip tone="warn">{error}</Tip>
                  ) : (
                    <Tip tone="green">{r.files.length}개 파일을 사용할 수 있습니다.</Tip>
                  )}
                  <div className="kv77">
                    <div>
                      <small>받는 곳</small>
                      <b>{displayApi(p)}</b>
                    </div>
                    <div>
                      <small>전송 범위</small>
                      <span>{raw ? '원본 전체 · 설비 ID' : '담당자 확인용 · API 전송 없음'}</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : page === end ? (
          <div className="finished77 stack77">
            <div className="successBadge77">
              <Check size={26} />
            </div>
            <h3>인계까지 시험을 마쳤습니다</h3>
            <p>모의 기록은 이 탭의 실행 기록에서 다시 볼 수 있습니다.</p>
            {done && <Audit a={done} />}
            {sheet && p.exportFile && (
              <Btn onClick={() => exportTable(p, t)} icon={Download}>
                점검 결과표 내려받기
              </Btn>
            )}
            {raw && p.sendReport && (
              <Btn onClick={() => exportReport(r)} icon={Download}>
                분석 보고서 내려받기
              </Btn>
            )}
          </div>
        ) : !reviewPage ? (
          <div className="stack77">
            {sheet ? (
              <>
                <Cap icon={Braces} action={<Tag>{t.number}회</Tag>}>
                  {displayApi(p)}
                </Cap>
                <Calls p={p} t={t} />
                <div className="row77 wrap77">
                  <span className="note77">원본 파일 전체를 보내지 않습니다. 선택한 열의 값만 씁니다.</span>
                  <div className="fill" />
                  <label className="simulate77">
                    <input
                      type="checkbox"
                      disabled={pending}
                      checked={inject}
                      onChange={(e) => simulate(e.target.checked)}
                    />
                    {routed(p) ? '조회 작업 실패해 보기' : '요청 1건 실패해 보기'}
                  </label>
                </div>
              </>
            ) : (
              <>
                <Cap icon={Braces}>어디에 무엇을 보낼까요?</Cap>
                <RawDelivery p={p} r={r} />
                <Tip tone="warn">
                  원본 전체가 분석 API에 전달되는 POST 요청입니다. 본 시안에서는 연습 결과만 계산합니다.
                </Tip>
                <label className="tick77">
                  <input
                    type="checkbox"
                    checked={approve}
                    onChange={(e) => accept(e.target.checked)}
                    disabled={pending}
                  />
                  원본 {r.files.length}개와 설비 ID를 받을 분석 API를 확인했습니다.
                </label>
              </>
            )}
          </div>
        ) : (
          <div className="stack77">
            {sheet ? (
              <>
                {failed ? (
                  <Tip tone="warn">
                    <b>
                      {t.number}회 중 {failed}번 조회 응답 지연
                    </b>{' '}
                    ·{' '}
                    {t.groups[failed - 1]
                      .map((r) => r.line)
                      .slice(0, 8)
                      .join(' · ')}
                    행에 연결할 결과가 없습니다. 성공한 조회는 유지합니다.
                  </Tip>
                ) : (
                  <div className="row77 wrap77">
                    <Tag tone="green" icon={CheckCircle2}>
                      조회 {calls}회 완료
                    </Tag>
                    <span className="note77">
                      {retryCount ? '실패 1회 재시도 성공 · ' : ''}결과 연결 {t.valid.length}행 · 보류{' '}
                      {t.hold.length}행
                    </span>
                    <div className="fill" />
                    <TextBtn onClick={() => setTab(tab === 'results' ? 'calls' : 'results')}>
                      {tab === 'results' ? '조회별 입력 보기' : '결과표 보기'}
                    </TextBtn>
                  </div>
                )}
                {failed || tab === 'calls' ? (
                  <Calls key={failed} p={p} t={t} done failed={failed} />
                ) : (
                  <ResultsGrid p={p} t={t} downloadable={p.exportFile} />
                )}
              </>
            ) : raw ? (
              <CodeResults r={r} showFile={p.sendReport} done />
            ) : (
              <>
                <Cap icon={Paperclip}>담당자 확인용 파일</Cap>
                <FileList files={r.files} detail />
                <Tip icon={ShieldCheck}>이 파일은 API에 보내지 않습니다.</Tip>
              </>
            )}
            {!failed && (
              <div className="approval77 stack77">
                <Cap icon={UserRoundCheck}>담당자 확인</Cap>
                {p.attach && (
                  <div className="stack77 smGap77">
                    {d.evidence.length ? (
                      <FileList files={d.evidence} onRemove={() => setD({ ...d, evidence: [] })} />
                    ) : (
                      <>
                        <Drop
                          mini
                          kind="proof"
                          label="인계할 증빙 파일 추가"
                          max={1}
                          receive={(evidence) => setD({ ...d, evidence })}
                        />
                        <TextBtn icon={Paperclip} onClick={() => setD({ ...d, evidence: [logSamples[1]] })}>
                          연습 증빙 사용
                        </TextBtn>
                      </>
                    )}
                    <p className="note77">증빙 파일 1개가 필요합니다. API에는 전달되지 않습니다.</p>
                  </div>
                )}
                <Entry
                  label="인계 메모 (선택)"
                  placeholder="다음 담당자가 알아야 할 내용을 적으세요."
                  maxLength={180}
                  value={d.comment}
                  onChange={(comment) => setD({ ...d, comment })}
                />
                <label className="tick77">
                  <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />
                  {p.note ||
                    (proof
                      ? '첨부된 점검표를 확인했습니다.'
                      : sheet
                        ? '조회 결과와 미조회 행을 확인했습니다.'
                        : '분석 결과와 조치 방법을 확인했습니다.')}
                </label>
              </div>
            )}
          </div>
        )}
      </div>
      {review && (
        <GridDialog
          p={p}
          d={d}
          focus={review}
          run
          close={() => edit('')}
          apply={(a, b) => {
            setP(a)
            setD(b)
            flag(false)
            edit('')
          }}
        />
      )}
    </Modal>
  )
}
function Audit({ a }) {
  if (a.routed) return <RuleAudit a={a} />
  return (
    <div className="kv77 audit77">
      <div>
        <small>업무 절차</small>
        <b>{a.title}</b>
      </div>
      <div>
        <small>입력</small>
        <span>
          파일 {a.fileCount}개{a.evidence ? ' · 확인 증빙 ' + a.evidence + '개' : ''}
        </span>
      </div>
      <div>
        <small>받는 곳</small>
        <span>{a.api}</span>
      </div>
      {a.kind === 'sheet' && (
        <>
          <div>
            <small>원본 {a.rows}행</small>
            <span>
              연결 {a.used} · 조건 제외 {a.excluded} · 보류 {a.held.length}
            </span>
          </div>
          {a.held.length > 0 && (
            <div>
              <small>보류 행</small>
              <span>{a.held.join(' · ')}</span>
            </div>
          )}
          {a.corrected > 0 && (
            <div>
              <small>수정 후 조회</small>
              <span>{a.corrected}행</span>
            </div>
          )}
        </>
      )}
      {a.kind === 'raw' && (
        <div>
          <small>후속 작업</small>
          <span>
            오류 코드 {a.codes}개 조회{a.shared ? ' · 보고서 인계' : ''}
          </span>
        </div>
      )}
      <div>
        <small>모의 호출</small>
        <b>
          {a.calls + a.retry}회{a.retry ? ' · 재시도 1회 포함' : ''}
        </b>
      </div>
      <div>
        <small>담당자</small>
        <span>확인 완료{a.comment ? ' · 메모 작성' : ''}</span>
      </div>
    </div>
  )
}
export function Records({ items, close, start }) {
  const [index, set] = useState(0)
  return (
    <Modal
      title="실행 기록"
      icon={History}
      code="78-06"
      subtitle="이 탭에서 마친 최근 시험을 표시합니다. 새로고침하면 사라집니다."
      close={close}
      size={items.length ? 'lg' : 'md'}
      foot={
        <>
          <Btn className="flat" onClick={close}>
            닫기
          </Btn>
          <div className="fill" />
          <Btn primary icon={Play} onClick={start}>
            시험 실행
          </Btn>
        </>
      }
    >
      {items.length ? (
        <div className="stack77">
          <div className="auditSplit77">
            <div className="auditList77">
              {items.map((a, i) => (
                <button type="button" key={a.id} aria-pressed={index === i} onClick={() => set(i)}>
                  <b>{a.title}</b>
                  <small>
                    {a.when} · {a.routed ? a.scope + ' · ' + a.status : '인계 완료'}
                  </small>
                </button>
              ))}
            </div>
            <Audit a={items[index]} />
          </div>
          <Tip icon={LockKeyhole}>
            실행 기록에는 파일 이름과 내용, 입력한 값, 메모 본문이 남지 않습니다. 새로고침하면 기록이
            초기화됩니다.
          </Tip>
        </div>
      ) : (
        <div className="emptyState77">
          <Icon icon={ClipboardCheck} />
          <b>아직 마친 시험이 없습니다</b>
          <p>파일을 선택하고 담당자 확인까지 마치면 여기에서 처리 내역을 볼 수 있습니다.</p>
        </div>
      )}
    </Modal>
  )
}
