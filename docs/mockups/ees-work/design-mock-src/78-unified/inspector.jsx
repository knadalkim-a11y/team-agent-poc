import {
  Icon,
  Btn,
  TextBtn,
  Toggle,
  Select,
  Entry,
  Tag,
  Tip,
  Cap,
  FileList,
  Drop,
  IconBtn,
  icons,
} from './ui.jsx'
import { routed } from './logic78.mjs'
import { SheetControls, FilterControls, Mapping, Units, OutputFields } from './table.jsx'
import {
  ops,
  displayApi,
  trainingFiles,
  examples,
  suggestBook,
  handling,
  resetRows,
  response,
  diagnosis,
} from './model.mjs'
import {
  GitBranch,
  Braces,
  PanelRightClose,
  FileUp,
  Play,
  Info,
  ArrowRight,
  ChevronRight,
  AlertCircle,
  ShieldCheck,
  Paperclip,
  Filter,
  Link2,
  Maximize2,
  Minimize2,
  Replace,
  Eye,
  ArrowLeft,
  Table2,
  X,
  Plus,
} from 'lucide-react'
export function MultiFiles({ p, d, setD, exercise = true }) {
  const proof = p.kind === 'proof'
  const files = d.files
  const add = (files) => setD({ ...d, files })
  const available = trainingFiles(p).filter((l) => !files.some((f) => f.name === l.name))
  const exampleLabel = available[0]?.name.endsWith('.log')
    ? files.length
      ? '연습 로그 한 개 더'
      : '연습 로그 사용'
    : available[0]?.name.endsWith('.xlsx')
      ? '연습 엑셀 사용'
      : '연습 파일 사용'
  return (
    <div className="stack77 smGap77">
      {files.length > 0 && (
        <FileList files={files} detail onRemove={(i) => add(files.filter((_, j) => i !== j))} />
      )}
      {files.length < p.max && (
        <Drop
          mini={!!files.length}
          label={files.length ? '파일 추가' : proof ? '확인용 파일 선택' : '분석할 파일 선택'}
          kind={p.kind}
          max={p.max}
          existing={files}
          types={p.types}
          receive={(a) => add([...files, ...a])}
        />
      )}
      {exercise && files.length < p.max && (
        <div className="row77 wrap77">
          {available.length > 0 && (
            <TextBtn icon={Plus} onClick={() => add([...files, available[0]])}>
              {exampleLabel}
            </TextBtn>
          )}
          <div className="fill" />
          <span className="muted77">
            {files.length} / {p.max}개
          </span>
        </div>
      )}
    </div>
  )
}
function SwitchLine({ value, set, title, hint }) {
  return (
    <div className="switchLine77">
      <div className="stretch77">
        <b>{title}</b>
        {hint && <p>{hint}</p>}
      </div>
      <Toggle label={title} value={!!value} onChange={set} />
    </div>
  )
}
function InputPane({ p, d, t, r, patch, setD, open, changeUsage }) {
  const sheet = p.kind === 'sheet',
    raw = p.kind === 'raw'
  const usage = examples.find((x) => x.key === p.kind)
  return (
    <>
      <section>
        <Cap action={<TextBtn onClick={changeUsage}>방식 변경</TextBtn>}>필요한 입력</Cap>
        <div className="usage77">
          <Icon icon={icons[p.kind]} tone={p.kind} />
          <div className="stretch77">
            <b>{usage.label}</b>
            <small>
              {sheet
                ? '선택한 열만 API에 보냅니다.'
                : raw
                  ? '선택한 파일 전체를 분석 API에 보냅니다.'
                  : 'API에 보내지 않고 담당자에게 전달합니다.'}
            </small>
          </div>
        </div>
        <Entry
          label="입력 이름"
          value={p.label}
          maxLength={32}
          onChange={(label) => patch({ label })}
          placeholder="입력할 자료의 이름"
        />
      </section>
      <section>
        <Cap
          action={
            sheet && d.book ? (
              <TextBtn icon={Replace} onClick={() => open('file')}>
                교체
              </TextBtn>
            ) : null
          }
        >
          시험용 파일
        </Cap>
        {sheet ? (
          <>
            {d.book ? (
              <FileList files={[d.book]} />
            ) : (
              <Drop
                receive={(b) => {
                  setD({ ...resetRows(d), book: b })
                  patch(suggestBook(b, p))
                }}
              />
            )}
            {d.book && (
              <>
                <SheetControls p={p} d={d} t={t} update={patch} />
                <Btn className="full77" icon={Table2} onClick={() => open('grid')}>
                  원본 표 확인 · {t.all.length}행
                </Btn>
              </>
            )}
          </>
        ) : (
          <MultiFiles p={p} d={d} setD={setD} />
        )}
        <p className="note77">합성 파일만 사용하세요. 수행할 때 파일을 다시 받습니다.</p>
        {raw && (
          <Entry
            label="설비 ID"
            value={d.equipment}
            placeholder="예 · EQ-0007"
            onChange={(equipment) => setD({ ...d, equipment })}
          />
        )}
      </section>
      {sheet ? (
        <section>
          <Cap icon={Filter} action={<Tag>{t.rows.length}행</Tag>}>
            사용할 행
          </Cap>
          <FilterControls p={p} d={d} t={t} update={patch} />
          {t.error && !t.missing.length ? (
            <Tip tone="warn">{t.error}</Tip>
          ) : (
            <p className="note77">
              {t.all.length}행 중 {t.rows.length}행 선별 · {t.out.length}행 제외
            </p>
          )}
        </section>
      ) : (
        <section>
          <Cap action={raw && <TextBtn onClick={() => open('api')}>API 규격</TextBtn>}>받을 수 있는 파일</Cap>
          <FileOptions p={p} patch={patch} />
          {r.error && <Tip tone="warn">{r.error}</Tip>}
        </section>
      )}
    </>
  )
}
export function FileOptions({ p, patch }) {
  return (
    <div className="stack77 smGap77">
      <div className="fieldList77">
        {['log', 'txt', 'csv', 'xlsx'].map((t) => (
          <label key={t}>
            <input
              type="checkbox"
              checked={p.types.includes(t)}
              disabled={p.types.length === 1 && p.types[0] === t}
              onChange={() =>
                patch({ types: p.types.includes(t) ? p.types.filter((v) => v !== t) : [...p.types, t] })
              }
            />
            {t.toUpperCase()}
          </label>
        ))}
      </div>
      <div className="row77">
        <span className="note77">파일당 3 MB 이하</span>
        <div className="fill" />
        <Select
          label="파일 개수 제한"
          value={String(p.max)}
          options={['1', '2', '3'].map((x) => [x, '최대 ' + x + '개'])}
          onChange={(v) => patch({ max: Number(v) })}
        />
      </div>
    </div>
  )
}
function SheetApiPane({ p, d, t, patch, open, select }) {
  const current = t.valid[0]
  const issue = t.missing[0]
  const mode = handling.find(([key]) => key === p.unit)
  return (
    <>
      <section>
        <Cap action={<TextBtn onClick={() => open('api')}>API 변경</TextBtn>}>
          <span className="apiName77">
            <Braces size={17} />
            {displayApi(p)}
          </span>
        </Cap>
        <button className="linkRow77" onClick={() => select('input')}>
          <Link2 size={15} />
          1.1 점검표 가져오기<span>·</span>
          {p.sheet}
          <ChevronRight size={14} />
        </button>
        <Mapping p={p} t={t} update={patch} />
        {t.schemaError ? (
          <Tip tone="warn" action={<TextBtn onClick={() => open('grid')}>표 확인</TextBtn>}>
            {t.schemaError}
          </Tip>
        ) : (
          current && (
            <button className="exampleLine77" onClick={() => open('trace')}>
              <span>원본 {current.line}행</span>
              <ArrowRight size={13} />
              <b>{current.id}</b>
              {t.date && (
                <>
                  <i />
                  <b>{current.day}</b>
                </>
              )}
              <div className="fill" />
              <ChevronRight size={15} />
            </button>
          )
        )}
      </section>
      <section>
        <Cap
          action={
            <TextBtn icon={Table2} onClick={() => open('grid')}>
              원본 표
            </TextBtn>
          }
        >
          조회 단위
        </Cap>
        <div className="counts77">
          <span>
            선별 <b>{t.rows.length}행</b>
          </span>
          <ChevronRight size={13} />
          <span>
            조회 가능 <b>{t.valid.length}행</b>
          </span>
          <ChevronRight size={13} />
          <span className="blue">
            예상 <b>{t.number}회</b>
          </span>
        </div>
        <Units p={p} t={t} update={patch} />
        <p className="note77">
          {p.unit === 'unique' && t.valid.length > t.number
            ? (t.date ? '설비 ID와 기준일이 모두 같은 행' : '설비 ID가 같은 행') + '은 결과를 공유합니다.'
            : mode[2]}
        </p>
        {!t.schemaError && issue ? (
          <button type="button" className="issueBar77" onClick={() => open('issues')}>
            <AlertCircle size={15} />
            <span>
              {t.missing.length === 1
                ? '원본 ' + issue.line + '번째 줄 · ' + issue.issue
                : t.missing.length + '행 · 값 확인 필요'}
            </span>
            <span className="fill" />
            <b>확인하기</b>
            <ChevronRight size={14} />
          </button>
        ) : null}
        {!issue && t.hold.length > 0 && (
          <TextBtn onClick={() => open('issues')}>
            보류 {t.hold.length}행 확인 <ChevronRight size={14} />
          </TextBtn>
        )}
        {!issue && !t.schemaError && t.error && <Tip tone="warn">{t.error}</Tip>}
      </section>
      <section>
        <Cap action={<TextBtn onClick={() => open('trace')}>전달값 보기</TextBtn>}>가져올 결과</Cap>
        <OutputFields p={p} update={patch} />
        {routed(p) ? (
          <TextBtn icon={GitBranch} onClick={() => select('lookup', 'path')}>
            설정한 실행 조건 보기
          </TextBtn>
        ) : (
          <button className="linkRow77 onward77" onClick={() => select('result')}>
            <ArrowRight size={15} />
            2.1 점검 결과표 만들기
            <ChevronRight size={14} />
          </button>
        )}
      </section>
    </>
  )
}
function RawApiPane({ p, d, r, patch, select, open }) {
  return (
    <>
      <section>
        <Cap action={<TextBtn onClick={() => open('api')}>API 설정</TextBtn>}>
          <span className="apiName77">
            <Braces size={17} />
            {p.rawApi}
          </span>
        </Cap>
        <button className="linkRow77" onClick={() => select('input')}>
          <Link2 size={15} />
          1.1 분석할 로그 준비
          <ChevronRight size={14} />
        </button>
        <Cap>API에 넣을 값</Cap>
        <div className="kv77">
          <div>
            <small>파일</small>
            <b>
              {p.label || '설비 로그'} · 원본 {r.files.length}개
            </b>
          </div>
          <div>
            <small>설비 ID</small>
            <b>{r.equipment || '수행 시 입력'}</b>
          </div>
        </div>
        <FileList files={r.files} compact detail />
        <TextBtn icon={FileUp} onClick={() => select('input')}>
          입력 파일 및 설비 ID 변경
        </TextBtn>
      </section>
      <section>
        <Cap>전송 범위</Cap>
        {r.error ? (
          <Tip tone="warn">{r.error}</Tip>
        ) : (
          <Tip icon={Info}>
            원본 {r.files.length}개를 설비 ID와 함께 한 번에 보냅니다. 이 시안에서는 전송하지 않습니다.
          </Tip>
        )}
        <p className="note77">파일을 첨부하는 POST 요청으로 가정합니다. 시험 전 전송 대상을 확인합니다.</p>
      </section>
      <section>
        <Cap>분석 결과</Cap>
        <div className="kv77">
          <div>
            <small>오류 코드</small>
            <b>{r.codes.join(' · ') || '감지한 코드 없음'}</b>
          </div>
          <div>
            <small>반환 파일</small>
            <span>분석_보고서.txt</span>
          </div>
        </div>
        {routed(p) ? (
          <TextBtn icon={GitBranch} onClick={() => select('lookup', 'path')}>
            실행 조건과 오류 코드 전달 보기
          </TextBtn>
        ) : (
          <button className="linkRow77 onward77" onClick={() => select('result')}>
            <ArrowRight size={15} />
            오류 코드만 2.1로 전달
            <ChevronRight size={14} />
          </button>
        )}
      </section>
    </>
  )
}
function ResultPane({ p, d, t, r, patch, open, select }) {
  const sheet = p.kind === 'sheet'
  return sheet ? (
    <>
      <section>
        <Cap>원본에 붙일 결과</Cap>
        <button className="linkRow77" onClick={() => select('lookup')}>
          <Link2 size={15} />
          1.2 {ops[p.op].label} 조회
          <ChevronRight size={14} />
        </button>
        <OutputFields p={p} update={patch} />
        <Tip icon={Info}>
          같은 요청을 공유해도 결과는 각 행에 붙입니다. 제외 및 보류 상태도 원본 순서대로 남습니다.
        </Tip>
      </section>
      <section>
        <Cap
          action={
            <TextBtn icon={Eye} onClick={() => open('result')}>
              전체 보기
            </TextBtn>
          }
        >
          완성될 표
        </Cap>
        <div className="tabScroll77">
          <table className="data77">
            <thead>
              <tr>
                <th>행</th>
                <th>설비 ID</th>
                {p.fields.slice(0, 1).map((f) => (
                  <th key={f}>{f}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.all.slice(0, 5).map((v) => (
                <tr key={v.line}>
                  <td>{v.line}</td>
                  <td>{v.id || '—'}</td>
                  {p.fields.slice(0, 1).map((f) => (
                    <td key={f}>
                      {v.status === 'ready'
                        ? response(v)[f]
                        : v.status === 'out'
                          ? '조건 제외'
                          : v.status === 'hold'
                            ? '보류'
                            : '확인 필요'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SwitchLine
          title="결과표를 엑셀로 만들기"
          hint="시험을 마치면 XLSX로 내려받을 수 있습니다."
          value={p.exportFile}
          set={(exportFile) => patch({ exportFile })}
        />
      </section>
    </>
  ) : (
    <>
      <section>
        <Cap>
          <span className="apiName77">
            <Braces size={17} />
            오류별 과거 조치 조회
          </span>
        </Cap>
        <button className="linkRow77" onClick={() => select('lookup')}>
          <Link2 size={15} />
          1.2 로그 분석 · 오류 코드
          <ChevronRight size={14} />
        </button>
        <div className="kv77">
          <div>
            <small>보내는 값</small>
            <b>{r.codes.join(' · ') || '코드 없음'}</b>
          </div>
          <div>
            <small>조회 횟수</small>
            <span>오류별 한 번씩 · {r.codes.length}회</span>
          </div>
        </div>
        <Tip tone="green" icon={ShieldCheck}>
          설비 로그 원본과 분석 보고서는 이 API에 전달되지 않습니다.
        </Tip>
      </section>
      <section>
        <Cap>조치 방법 미리보기</Cap>
        {r.codes.map((k) => (
          <div className="codeLine77" key={k}>
            <b>{k}</b>
            <span>{diagnosis(k)[1]}</span>
          </div>
        ))}
        {!r.codes.length && <p className="note77">코드가 없으면 조치 조회를 건너뛰고 담당자가 확인합니다.</p>}
      </section>
      <section>
        <SwitchLine
          title="분석 보고서도 담당자에게 전달"
          value={p.sendReport}
          set={(sendReport) => patch({ sendReport })}
          hint="1.2에서 받은 파일을 검토 자료로 함께 붙입니다."
        />
      </section>
    </>
  )
}
function ReviewPane({ p, patch, open }) {
  const proof = p.kind === 'proof'
  return (
    <>
      <section>
        <Cap icon={ShieldCheck}>담당자 확인</Cap>
        <p className="note77">
          {proof
            ? '첨부한 자료를 열어 확인하고 인계합니다.'
            : '조회 결과를 확인하고 의견을 남긴 뒤 인계합니다.'}
        </p>
        <Entry
          label="확인할 내용"
          value={p.note}
          placeholder={
            proof ? '점검표의 담당자와 서명을 확인하세요.' : '누락된 항목과 조치 내용을 확인하세요.'
          }
          maxLength={120}
          onChange={(note) => patch({ note })}
        />
        <div className="kv77">
          <div>
            <small>받는 자료</small>
            <span>
              {proof
                ? p.label
                : p.kind === 'sheet'
                  ? p.exportFile
                    ? '점검 결과표.xlsx'
                    : '결과 표'
                  : '조치 이력' + (p.sendReport ? ' · 분석 보고서' : '')}
            </span>
          </div>
          <div>
            <small>확인 방식</small>
            <span>수행자 직접 확인</span>
          </div>
        </div>
      </section>
      {!proof && (
        <section>
          <SwitchLine
            title="확인할 때 증빙 파일 받기"
            value={p.attach}
            set={(attach) => patch({ attach })}
            hint="인계할 때 파일 한 개를 추가로 받습니다."
          />
        </section>
      )}
      <section>
        <Tip icon={Paperclip} tone="green">
          담당자가 확인할 자료입니다. 이 작업은 API를 호출하지 않습니다.
        </Tip>
      </section>
    </>
  )
}
export function Inspector(ctx) {
  const { p, d, t, r, flow, current, open, select, close, big, setBig, small, setD, start, patch } = ctx
  const item = flow.steps.find((s) => s.key === current) || flow.steps[0]
  const what = {
    input: '파일 입력',
    lookup: 'API 설정',
    result: p.kind === 'raw' ? 'API 설정' : '결과 설정',
    review: '작업 설정',
  }[current]
  const next = flow.steps[flow.steps.indexOf(item) + 1]
  const prev = flow.steps[flow.steps.indexOf(item) - 1]
  return (
    <aside className="inspector pane77" aria-label={what}>
      <div className="strip">
        {prev && <IconBtn label="이전 작업" icon={ArrowLeft} onClick={() => select(prev.key)} />}
        <h2>{what}</h2>
        <Tag>{item.no}</Tag>
        <div className="fill" />
        {!small && (
          <IconBtn
            label={big ? '설정 축소' : '설정 확대'}
            icon={big ? Minimize2 : Maximize2}
            onClick={() => setBig(!big)}
          />
        )}
        <IconBtn label="작업 설정 닫기" icon={small ? X : PanelRightClose} onClick={close} />
      </div>
      <div className="scroll paneScroll77" key={current}>
        <div className="paneTitle77">
          <b>{item.title}</b>
          <span>{p.kind === 'proof' ? '직접 확인' : 'EMS'}</span>
        </div>
        {['lookup', 'result'].includes(current) && (
          <div className="jumpRule78">
            <TextBtn icon={GitBranch} onClick={() => ctx.setPane('path')}>
              실행 조건
            </TextBtn>
            <span className="fill" />
            <TextBtn icon={Link2} onClick={() => ctx.setPane('data')}>
              결과 전달
            </TextBtn>
          </div>
        )}
        {current === 'input' ? (
          <InputPane {...ctx} />
        ) : current === 'lookup' ? (
          p.kind === 'sheet' ? (
            <SheetApiPane {...ctx} />
          ) : (
            <RawApiPane {...ctx} />
          )
        ) : current === 'result' ? (
          <ResultPane {...ctx} />
        ) : (
          <ReviewPane {...ctx} />
        )}
      </div>
      <div className="paneFoot77">
        <TextBtn className="oneFoot78" icon={Play} onClick={() => ctx.testOne(current)}>
          이 작업만 시험
        </TextBtn>
        <div className="fill" />
        {current === 'lookup' && (
          <Btn primary icon={Play} onClick={() => open('trace')}>
            {p.kind === 'sheet' ? '시험 조회' : '시험 분석'}
          </Btn>
        )}
        {current !== 'lookup' &&
          (next ? (
            <Btn primary onClick={() => select(next.key)}>
              {current === 'input' && next.key === 'lookup' ? 'API 연결 보기' : '다음 작업'}
              <ChevronRight size={16} />
            </Btn>
          ) : (
            <Btn primary icon={Play} onClick={start}>
              시험 실행
            </Btn>
          ))}
      </div>
    </aside>
  )
}
