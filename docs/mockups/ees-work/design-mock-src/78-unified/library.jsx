import { useState } from 'react'
import {
  Braces,
  Link2,
  Check,
  ChevronRight,
  ShieldCheck,
  FileUp,
  ArrowRight,
  FileText,
  Table2,
  Plus,
  Settings2,
  Layers,
} from 'lucide-react'
import {
  Modal,
  Tip,
  Entry,
  Toggle,
  Btn,
  TextBtn,
  Icon,
  Tag,
  Cap,
  Choice,
  Drop,
  FileList,
  DemoDownload,
  icons,
  Switcher,
} from './ui.jsx'
import {
  base,
  demo,
  examples,
  ops,
  plan,
  rawPlan,
  setOperation,
  book,
  suggestBook,
  handling,
} from './model.mjs'
import { FileOptions, MultiFiles } from './inspector.jsx'
import { OutputFields, Mapping, Units } from './table.jsx'
export function ApiDialog({ p, d, close, apply, open, go, newReg }) {
  const [a, set] = useState({ ...p })
  const [detail, show] = useState(false)
  const table = a.kind === 'sheet',
    r = rawPlan(a, d),
    t = plan(a, d)
  const opsList = Object.entries(ops)
  const patch = (x) => set({ ...a, ...x })
  const valid = table
    ? a.fields.length > 0 && a.id && (!t.date || a.date !== a.id)
    : a.rawApi.trim() && /^[A-Za-z_][\w.-]{0,39}$/.test(a.rawPart)
  if (p.kind === 'proof')
    return (
      <Modal
        title="API 연결이 없는 절차"
        icon={ShieldCheck}
        close={close}
        foot={<Btn onClick={close}>닫기</Btn>}
      >
        <div className="stack77">
          <p>현재 파일은 담당자 확인에만 쓰입니다. 아래에서 API를 쓰는 절차로 이동할 수 있습니다.</p>
          <Switcher go={go} kind={p.kind} />
        </div>
      </Modal>
    )
  return (
    <Modal
      title={table ? '조회 API 연결' : '파일을 받는 API 설정'}
      icon={Braces}
      code="78-04"
      size="lg"
      close={close}
      quiet
      subtitle={
        table
          ? 'EMS의 연습용 API를 선택하고 입력과 결과를 맞춰 보세요.'
          : '파일과 설비 ID를 함께 받는 분석 API를 가정합니다.'
      }
      foot={
        <>
          <Btn className="flat" onClick={close}>
            취소
          </Btn>
          <div className="fill" />
          <Btn
            primary
            icon={Check}
            disabled={!valid}
            onClick={() => apply({ ...a, rawApi: a.rawApi.trim() })}
          >
            작업에 연결
          </Btn>
        </>
      }
    >
      <div className="apiGrid77">
        <div className="stack77">
          {table ? (
            <>
              <Cap>EMS · 조회 API</Cap>
              {opsList.map(([op, o]) => (
                <Choice
                  key={op}
                  icon={Braces}
                  active={a.op === op}
                  sub={o.outputs.join(' · ')}
                  onClick={() => set(setOperation(a, op))}
                >
                  {o.title}
                </Choice>
              ))}
              <Tip>목록 입력을 지원하는 API에서만 일괄 조회를 선택할 수 있습니다.</Tip>
            </>
          ) : (
            <>
              <Cap>파일 입력 정의</Cap>
              <Entry
                label="API 표시 이름"
                value={a.rawApi}
                maxLength={36}
                onChange={(rawApi) => patch({ rawApi })}
              />
              <FileOptions p={a} patch={patch} />
              <div className="kv77">
                <div>
                  <small>추가 입력</small>
                  <b>설비 ID · 필수</b>
                </div>
                <div>
                  <small>반환값</small>
                  <b>오류 코드 목록</b>
                </div>
                <div>
                  <small>반환 파일</small>
                  <b>분석 보고서 · TXT</b>
                </div>
              </div>
              {r.error && <Tip tone="warn">{r.error} 연결 후 1.1에서 파일을 확인하세요.</Tip>}
            </>
          )}
          <TextBtn icon={Settings2} onClick={() => show(!detail)}>
            {detail ? '전송 규격 접기' : '전송 규격 보기'}
          </TextBtn>
          {detail && (
            <div className="tech77 stack77">
              {table ? (
                <>
                  <b>{a.unit === 'batch' ? '목록 한 번 · 연습용 일괄 API' : 'GET · 합성 조회'}</b>
                  <p>equipment_id{t.date ? ' · base_date' : ''}</p>
                  <p>
                    {a.unit === 'batch'
                      ? '행별 입력에 원본 행 번호를 붙입니다.'
                      : '한 번에 한 설비를 조회합니다.'}
                  </p>
                </>
              ) : (
                <>
                  <b>POST · multipart/form-data</b>
                  <Entry
                    label="파일 필드 이름"
                    maxLength={40}
                    value={a.rawPart}
                    onChange={(rawPart) => patch({ rawPart })}
                  />
                  <p>equipment_id · 문자열</p>
                  {!valid && <p className="bad77">표시 이름과 영문 파일 필드 이름을 확인하세요.</p>}
                </>
              )}
              <p>실제 주소와 인증 정보는 받지 않습니다.</p>
            </div>
          )}
        </div>
        <div className="stack77">
          {table ? (
            <>
              <Cap icon={Link2}>1.1 점검표의 값 연결</Cap>
              <Mapping p={a} t={t} update={patch} />
              {t.schemaError && <Tip tone="warn">{t.schemaError}</Tip>}
              <Cap>조회 단위</Cap>
              <Units p={a} t={t} update={patch} />
              <p className="note77">{handling.find((x) => x[0] === a.unit)[2]}</p>
              <Cap>가져올 결과</Cap>
              <OutputFields p={a} update={patch} />
              {!a.fields.length && <p className="bad77">결과 열을 하나 이상 선택하세요.</p>}
            </>
          ) : (
            <>
              <Cap icon={Link2}>1.1에서 받을 값</Cap>
              <div className="kv77">
                <div>
                  <small>원본 파일</small>
                  <span>
                    {p.label} · {d.files.length}개
                  </span>
                </div>
                <div>
                  <small>설비 ID</small>
                  <span>{r.equipment || '수행 시 입력'}</span>
                </div>
              </div>
              <Cap>다음 작업의 사용 범위</Cap>
              <div className="connectBlock77">
                <Tag icon={Braces}>오류 코드</Tag>
                <ArrowRight size={16} />
                <b>2.1 조치 이력 조회</b>
              </div>
              <div className="connectBlock77">
                <Tag icon={FileText}>보고서</Tag>
                <ArrowRight size={16} />
                <b>{a.sendReport ? '2.2 담당자 확인' : '분석 작업에만 보관'}</b>
                <div className="fill" />
                <Toggle
                  label="분석 보고서 인계"
                  value={a.sendReport}
                  onChange={(sendReport) => patch({ sendReport })}
                />
              </div>
              <Tip icon={ShieldCheck}>
                전송 전 파일 전체와 목적지를 다시 확인합니다. 이 모의 API는 실제로 파일을 전송하지 않습니다.
              </Tip>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
export function Catalog({ kind, close, go, create }) {
  return (
    <Modal
      icon={Layers}
      title="업무 절차 목록"
      subtitle="EMS · 조건 분기와 파일을 사용하는 연습 절차"
      close={close}
      foot={
        <>
          <Btn className="flat" onClick={close}>
            닫기
          </Btn>
          <div className="fill" />
          <Btn icon={Plus} primary onClick={create}>
            새 파일로 시작
          </Btn>
        </>
      }
    >
      <Switcher kind={kind} go={go} />
    </Modal>
  )
}
export function StartDialog({ kind, close, create, replace = false }) {
  kind = kind === 'status' ? 'sheet' : kind
  const [type, set] = useState(kind),
    [work, change] = useState(base(kind)),
    [d, setD] = useState(demo(kind, true))
  const [edit, next] = useState(false)
  const sheet = type === 'sheet'
  const ready = work.title.trim() && work.label.trim() && (sheet ? !!d.book : d.files.length > 0)
  const choose = (k) => {
    if (k !== type) {
      set(k)
      change(base(k))
      setD(demo(k, true))
    }
  }
  const update = (x) => change({ ...work, ...x })
  const receive = (b) => {
    setD({ ...d, book: b, sample: !!b.sample })
    update(suggestBook(b, work))
  }
  return (
    <Modal
      size="md"
      title={edit ? '이번에 쓸 입력 정의' : replace ? '파일 사용 방식 변경' : '새 파일로 시작'}
      code="78-01"
      icon={FileUp}
      close={close}
      quiet
      subtitle={
        edit
          ? '절차에는 파일의 사용 방식만 남습니다.'
          : '무엇을 하고 싶은지 고르면 알맞은 작업 구성을 엽니다.'
      }
      foot={
        <>
          <Btn className="flat" onClick={edit ? () => next(false) : close}>
            {edit ? '이전' : '취소'}
          </Btn>
          <div className="fill" />
          {edit ? (
            <Btn
              primary
              disabled={!ready}
              onClick={() => create({ ...work, title: work.title.trim(), label: work.label.trim() }, d)}
            >
              절차 구성하기 <ChevronRight size={15} />
            </Btn>
          ) : (
            <Btn primary onClick={() => next(true)}>
              파일 선택 <ChevronRight size={15} />
            </Btn>
          )}
        </>
      }
    >
      {!edit ? (
        <div className="stack77">
          {examples
            .filter((ex) => ex.key !== 'status')
            .map((ex) => (
              <Choice
                key={ex.key}
                active={type === ex.key}
                icon={icons[ex.key]}
                tone={ex.key}
                onClick={() => choose(ex.key)}
                sub={ex.help}
              >
                {ex.label}
              </Choice>
            ))}
          <Tip>
            입력 방식에 따라 이 탭에 있는 해당 연습 절차를 새 구성으로 바꿉니다. 다른 절차의 설정은
            유지됩니다.
          </Tip>
        </div>
      ) : (
        <div className="stack77">
          <div className="twoField77">
            <Entry
              label="업무 절차 이름"
              value={work.title}
              onChange={(title) => update({ title })}
              maxLength={38}
            />
            <Entry
              label="입력 이름"
              value={work.label}
              maxLength={32}
              onChange={(label) => update({ label })}
            />
          </div>
          {sheet ? (
            <>
              {d.book && <FileList files={[d.book]} onRemove={() => setD(demo(type, true))} />}
              <Drop
                mini={!!d.book}
                receive={receive}
                label={d.book ? '다른 파일 선택' : '엑셀 또는 CSV 선택'}
              />
              <div className="row77 wrap77">
                <TextBtn icon={Plus} onClick={() => receive(book)}>
                  연습 점검표 사용
                </TextBtn>
                <div className="fill" />
                <DemoDownload />
              </div>
            </>
          ) : (
            <>
              <MultiFiles p={work} d={d} setD={setD} />
              {type === 'raw' && (
                <Entry
                  label="시험할 설비 ID"
                  placeholder="예 · EQ-0007"
                  value={d.equipment}
                  onChange={(equipment) => setD({ ...d, equipment })}
                />
              )}
            </>
          )}
          <Tip icon={ShieldCheck}>
            합성 파일만 사용하세요. 파일 내용은 이 탭에서만 읽고, 새로고침하면 초기화합니다.
          </Tip>
        </div>
      )}
    </Modal>
  )
}
export function ApiHome({ close, select, kind }) {
  return (
    <Modal
      title="API 등록"
      icon={Braces}
      code="78-04"
      subtitle="연습 절차를 열어 각 API의 입력과 결과를 살펴봅니다."
      close={close}
      foot={<Btn onClick={close}>닫기</Btn>}
    >
      <div className="stack77">
        <button className="navCard77" type="button" onClick={() => select('status')}>
          <Icon icon={Braces} />
          <span className="stretch77">
            <b>설비 상태와 알람 조회</b>
            <small>가동 상태로 경로를 정하고 설비 ID와 알람 코드를 전달합니다.</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="navCard77" type="button" onClick={() => select('sheet')}>
          <Icon icon={Table2} tone="sheet" />
          <span className="stretch77">
            <b>표에서 읽은 값으로 조회</b>
            <small>엑셀 열을 설비 ID와 기준일에 연결합니다.</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <button className="navCard77" type="button" onClick={() => select('raw')}>
          <Icon icon={FileUp} />
          <span className="stretch77">
            <b>원본 파일을 받는 API</b>
            <small>파일 종류와 개수, 추가 입력과 반환 파일을 설정합니다.</small>
          </span>
          <ChevronRight size={18} />
        </button>
        <Tip>
          해당 연습 절차를 열어 입력 규격을 살펴봅니다. 사내 API의 실제 주소와 계정은 사용하지 않습니다.
        </Tip>
      </div>
    </Modal>
  )
}
