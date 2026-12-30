import { useState } from 'react'
import {
  ArrowRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Link2,
  Link2Off,
  Play,
  PencilLine,
  Braces,
  Workflow,
  Eye,
  Paperclip,
  Download,
  CornerDownRight,
  Settings2,
} from 'lucide-react'
import { Button, Select, Tiny, ViewTabs } from './ui'
import { apiNames, examples, download, size } from './model'
import { Glyph, FileRow, FileLabel } from './files'

function Node({ api, step, selected, onSelect, incoming, outgoing, plan, source, send, ran }) {
  const files = api === 0 ? incoming : outgoing
  const title = apiNames[api]
  const chosen = step === api
  return (
    <button
      className={'node113 ' + (chosen ? 'chosen' : '')}
      onClick={() => onSelect(api)}
      aria-pressed={chosen}
    >
      <span className="nodeHeader113">
        <i>
          <Braces size={18} />
        </i>
        <span>0{api + 1}</span>
        <strong>{title}</strong>
        <span className="spacer" />
        {ran ? (
          <small className="good">
            <Check size={14} />
            수행 완료
          </small>
        ) : (
          <small className="apiTag">API</small>
        )}
      </span>
      <span className="nodeBlock113">
        {api === 1 && (
          <span className={'nodeInput113 ' + (plan ? 'live' : 'empty')}>
            <span className="portLabel">
              <ArrowUpFromLine size={14} />
              입력
            </span>
            <code>{send.mode === 'binary' ? '파일' : send.key || 'file'}</code>
            <span className="spacer" />
            {plan ? (
              <span className="selectedName">
                {plan.sent.length === 1 ? plan.sent[0].label : plan.sent.length + '개 파일'}
                <CheckCircle2 size={14} />
              </span>
            ) : (
              <span>파일을 선택하세요</span>
            )}
          </span>
        )}
        <span className="nodeFiles113">
          <span className="portLabel">
            <ArrowDownToLine size={14} />
            결과
          </span>
          <span className="chips113">
            {files.map((f) => (
              <span
                key={f.id}
                className={
                  'chip113 ' +
                  (api === 0 && source === 'previous' && selected.includes(f.id) ? 'active' : '')
                }
              >
                <Glyph file={f} small />
                {f.label}
              </span>
            ))}
            {!files.length && <small>파일 받기 꺼짐</small>}
          </span>
        </span>
      </span>
    </button>
  )
}
function Canvas(props) {
  const { source, linked, plan, ran, select } = props
  const prior = source === 'previous'
  return (
    <section className="board113">
      <div className="boardHeading">
        <b>GSOP 작업 흐름</b>
        <span className="spacer" />
        <small>{ran ? '실행 결과' : linked ? '연결 적용됨' : '편집 중'}</small>
      </div>
      <div className="canvas">
        <div className="track113">
          <Node {...props} onSelect={select} api={0} />
          <div className={'line113 ' + (!linked ? 'pending' : '')}>
            {prior ? (
              <button onClick={() => select(1)}>
                <Link2 size={15} />
                {!plan
                  ? '파일 연결 대기'
                  : linked
                    ? ran
                      ? '파일 전달 완료'
                      : '파일 ' + plan.sent.length + '개 연결'
                    : '연결 미리보기'}
              </button>
            ) : (
              <span>다음 작업</span>
            )}
          </div>
          <Node {...props} onSelect={select} api={1} />
        </div>
      </div>
    </section>
  )
}
function InputFile({ file, checked, multiple, open, choose }) {
  return (
    <div className={'pickRow113 ' + (checked ? 'picked' : '')}>
      <label>
        <input
          type={multiple ? 'checkbox' : 'radio'}
          checked={checked}
          name="filechoice"
          onChange={choose}
          aria-label={file.label}
        />
        <FileLabel file={file} title={file.label} caption={file.name} />
      </label>
      <Tiny icon={Eye} title={file.name + ' 미리보기'} onClick={() => open({ file })} />
    </div>
  )
}
function Bind({
  send,
  source,
  selectSource,
  incoming,
  selected,
  chooseFile,
  goTool,
  open,
  linked,
  plan,
  apply,
  run,
  disconnect,
  reportType,
  changeReport,
  problem,
}) {
  const prior = source === 'previous'
  const candidates = prior ? incoming : [examples.xlsx, examples.csv, examples.json, examples.zip]
  return (
    <>
      <div className="scrollConfig113">
        <div className="inputTitle113">
          <h3>
            <ArrowUpFromLine size={17} />
            보낼 값
          </h3>
          <span className="spacer" />
          <span>{send.multiple ? '여러 파일 선택 가능' : '파일 1개'}</span>
        </div>
        <div className="key113">
          <Paperclip size={16} />
          <code>{send.mode === 'binary' ? '파일' : send.key || 'file'}</code>
          <em>필수</em>
          <span className="spacer" />
          <small>{send.multiple ? '파일 목록' : '파일'}</small>
        </div>
        <Select
          label="값의 출처"
          value={source}
          onChange={selectSource}
          items={[
            ['previous', '이전 작업 결과'],
            ['user', '사용자 입력'],
          ]}
        />
        <div className="fromLabel113">
          {prior ? (
            <>
              <CornerDownRight size={15} />
              01. 생산 자료 조회
              <span className="spacer" />
              <small>받은 파일 {incoming.length}개</small>
            </>
          ) : (
            <>
              실행 시 직접 첨부<small>모의 실행용 예시 선택</small>
            </>
          )}
        </div>
        <div className="fileChoices113">
          {candidates.map((f) => (
            <InputFile
              key={f.id}
              file={f}
              checked={selected.includes(f.id)}
              multiple={send.multiple}
              open={open}
              choose={() => chooseFile(f.id)}
            />
          ))}
        </div>
        {!candidates.length ? (
          <div className="unavailable113">
            <p>01번 도구에서 받을 파일을 먼저 설정하세요.</p>
            <Button onClick={() => goTool(0)}>
              생산 자료 조회 설정
              <ArrowRight size={14} />
            </Button>
          </div>
        ) : (
          <p className="lineHint113">
            {prior
              ? '실행할 때마다 01번 작업이 새로 받은 파일을 보냅니다.'
              : '실행 담당자가 파일을 첨부합니다.'}
          </p>
        )}
        {send.mode !== 'binary' && (
          <div className="fixed113">
            <code>reportType</code>
            <small>고정값</small>
            <Select
              label="보고서 유형"
              value={reportType}
              items={[['일일 보고서'], ['실적 요약']]}
              onChange={changeReport}
            />
          </div>
        )}
        {problem && (
          <div className="error">
            <CircleAlert size={16} />
            {problem}
          </div>
        )}
        {linked && plan && (
          <button className="checkWire113" onClick={() => open({ wire: true })}>
            <CheckCircle2 size={16} />
            {prior ? '파일 연결됨' : '사용자 입력 설정됨'}
            <span className="spacer" />
            전달 내용 확인 <ChevronRight size={15} />
          </button>
        )}
      </div>
      <div className="foot113">
        {linked ? (
          <>
            <Button icon={Link2Off} onClick={disconnect}>
              {prior ? '연결 해제' : '설정 변경'}
            </Button>
            <Button kind="primary" icon={Play} onClick={run}>
              모의 실행
            </Button>
          </>
        ) : (
          <Button
            kind="primary"
            icon={prior ? Link2 : Check}
            disabled={!plan || !!problem}
            onClick={apply}
          >
            {prior ? '연결 적용' : '입력 설정 적용'}
          </Button>
        )}
      </div>
    </>
  )
}
function OutputSection({ files, open, edit }) {
  return (
    <>
      <div className="inputTitle113">
        <h3>
          <ArrowDownToLine size={18} />
          받은 파일
        </h3>
        <span className="spacer" />
        <small>{files.length}개</small>
      </div>
      {files.length ? (
        <div className="fileStack113">
          {files.map((f) => (
            <div className="outputCard113" key={f.id}>
              <div className="outputName">
                <FileLabel file={f} />
              </div>
              <div className="pair">
                <Button icon={Eye} onClick={() => open({ file: f })}>
                  미리보기
                </Button>
                <Button icon={Download} onClick={() => download(f)}>
                  다운로드
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="unavailable113">
          <p>결과 파일을 받도록 설정하지 않았습니다.</p>
          <Button onClick={edit}>파일 수신 설정</Button>
        </div>
      )}
    </>
  )
}
function Output({ step, ran, open, plan, source, incoming, outgoing, select, goTool, edit }) {
  const first = step === 0
  const prior = source === 'previous'
  return (
    <>
      <div className="scrollConfig113 outputs113">
        {ran && (
          <div className="ok113">
            <CheckCircle2 size={17} />
            모의 실행 완료
            <span className="spacer" />
            HTTP 200
          </div>
        )}
        {!first && plan && (
          <>
            <div className="inputTitle113">
              <h3>
                <ArrowUpFromLine size={17} />
                전달한 파일
              </h3>
              <span className="spacer" />
              <button className="blueLink" onClick={() => open({ wire: true })}>
                전달 내용 보기
                <ChevronRight size={14} />
              </button>
            </div>
            <div className="fileStack113">
              {plan.sent.map((file) => (
                <FileRow
                  key={file.id}
                  file={file}
                  open={open}
                  caption={prior ? '01. 생산 자료 조회' : '사용자 입력'}
                  actions={false}
                />
              ))}
            </div>
            <div className="path113">
              <CornerDownRight size={15} />
              <b>{apiNames[1]}</b>
              <ChevronRight size={14} />
              <code>{plan.key}</code>
            </div>
          </>
        )}
        <OutputSection files={first ? incoming : outgoing} open={open} edit={() => goTool(step)} />
        {first && (
          <p className="lineHint113">
            {ran
              ? prior
                ? '이 결과에서 선택한 파일을 다음 작업으로 전달했습니다.'
                : '다음 작업은 사용자가 첨부한 파일을 사용했습니다.'
              : '다음 작업에서 이 파일을 입력값으로 선택할 수 있습니다.'}
          </p>
        )}
      </div>
      <div className="foot113">
        {first ? (
          <Button kind="primary" onClick={() => select(1)}>
            02. 보고서 생성{!ran ? '에 연결' : ''}
            <ArrowRight size={15} />
          </Button>
        ) : (
          <Button onClick={edit} icon={PencilLine}>
            연결 설정으로 돌아가기
          </Button>
        )}
      </div>
    </>
  )
}
export function Flow(props) {
  const { step, select, ran, goTool } = props
  const [mobile, setMobile] = useState(false)
  function changeStep(n) {
    select(n)
    setMobile(false)
  }
  const state = { ...props, select: changeStep }
  return (
    <div className={'flowPage113 ' + (mobile ? 'mobileCanvas' : '')}>
      <div className="workTitle113">
        <span className="tag113">{ran ? '실행 결과' : '절차 편집'}</span>
        <h1>일일 생산 보고서 작성</h1>
        <span className="spacer" />
        <button className="mobileOnly113" onClick={() => setMobile(!mobile)}>
          <Workflow size={15} />
          {mobile ? '작업 보기' : '흐름 보기'}
        </button>
        {ran && (
          <span className="good">
            <CheckCircle2 size={15} />2 / 2개 완료
          </span>
        )}
      </div>
      <div className="studio113">
        <aside className="outline113">
          <div className="boardHeading">
            <b>절차 구성</b>
            <span className="spacer" />
            <small>작업 2개</small>
          </div>
          {apiNames.map((n, i) => (
            <button key={n} className={step === i ? 'current' : ''} onClick={() => changeStep(i)}>
              <span>0{i + 1}</span>
              {n}
              <span className="spacer" />
              {ran ? <CheckCircle2 size={16} /> : <Braces size={16} />}
            </button>
          ))}
        </aside>
        <Canvas {...state} />
        <div className="mobileTasks113">
          <ViewTabs views={['01 생산 자료 조회', '02 보고서 생성']} active={step} select={changeStep} />
        </div>
        <section className="side113" data-new-screen="113-connect">
          <div className="sideTitle113">
            <i>
              <Braces size={19} />
            </i>
            <div>
              <small>
                {ran ? 'API 실행 결과' : 'API 설정'} · 작업 0{step + 1}
              </small>
              <h2>{apiNames[step]}</h2>
            </div>
            <span className="spacer" />
            <Tiny icon={Settings2} title="도구 설정 열기" onClick={() => goTool(step)} />
          </div>
          {step === 1 && !ran ? <Bind {...state} /> : <Output {...state} />}
        </section>
      </div>
    </div>
  )
}
