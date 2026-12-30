import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  CheckCircle2,
  Play,
  Workflow,
  RotateCcw,
  ShieldCheck,
  SquareTerminal,
  ClipboardCheck,
} from 'lucide-react'
import logo from '@app/logo.svg'
import '@app/app/theme.css'
import '@app/app/shell.css'
import '../112-unified/screen.css'
import './screen.css'
import { Modal, Button, Tiny } from './ui'
import { Tools } from './Tools'
import { Flow } from './Flow'
import { FullPreview, FileRow, FileLabel, Code } from './files'
import {
  initialSend,
  initialReceive,
  checkSend,
  examples,
  receive,
  transfer,
  apiNames,
  types,
} from './model'

const scrollStart = () => {
  document.getElementById('root').scrollTop = 0
  document.querySelector('.scrollConfig113')?.scrollTo(0, 0)
}
function Mast({ stage, goTool, goFlow, results, reset }) {
  return (
    <header className="mast mast113">
      <div className="identity">
        <img src={logo} alt="" />
        EES Workflow
      </div>
      <nav className="nav113" aria-label="시안 화면">
        {['도구 등록', '업무 절차', '실행 결과'].map((title, i) => {
          const Icon = [SquareTerminal, Workflow, ClipboardCheck][i]
          return (
            <button
              key={i}
              aria-current={i === stage ? 'page' : undefined}
              onClick={[() => goTool(), goFlow, results][i]}
            >
              <Icon size={17} />
              {title}
            </button>
          )
        })}
      </nav>
      <span className="spacer" />
      <span className="stamp">
        <b>113</b> 시안 · 저장·실행 안 됨
      </span>
      <Tiny icon={RotateCcw} title="예시 초기화" onClick={reset} />
    </header>
  )
}
function Wire({ plan, open, isRun, close, received, finish }) {
  return (
    <Modal title={isRun ? '모의 실행' : '전달 내용 확인'} close={close}>
      <div className="dialogForm wire113">
        <div className="wireStep113">
          <b>{plan.source === 'previous' ? '01. 생산 자료 조회' : '사용자 입력'}</b>
          <ArrowRight size={16} />
          <b>02. 보고서 생성</b>
        </div>
        {plan.sent.map((file) => (
          <FileRow actions={false} key={file.id} {...{ file, open }} />
        ))}
        <dl>
          {plan.source === 'previous' && (
            <div>
              <dt>받은 방식</dt>
              <dd>
                {
                  {
                    base64: 'JSON · Base64',
                    binary: 'Binary · 파일 원본',
                    url: '다운로드 URL',
                    parts: 'multipart/mixed',
                  }[received.kind]
                }
              </dd>
            </div>
          )}
          <div>
            <dt>받는 서비스</dt>
            <dd>report.example.com</dd>
          </div>
          <div>
            <dt>파일 항목</dt>
            <dd>{plan.key}</dd>
          </div>
          <div>
            <dt>전송 방식</dt>
            <dd>{types[plan.mode]}</dd>
          </div>
        </dl>
        <details>
          <summary>요청 원문 보기</summary>
          <Code data={plan.detail} />
        </details>
        <p className="smallnote">
          <ShieldCheck size={15} />
          시안의 예시 파일만 사용하며 외부로 전송하지 않습니다.
        </p>
      </div>
      <div className="dialogFoot">
        <Button onClick={close}>{isRun ? '취소' : '닫기'}</Button>
        {isRun && (
          <Button kind="primary" icon={Play} onClick={finish}>
            실행 결과 보기
          </Button>
        )}
      </div>
    </Modal>
  )
}
function App() {
  const [stage, setStage] = useState(0)
  const [api, choose] = useState(1)
  const [send, sender] = useState(initialSend)
  const [cfg, config] = useState([initialReceive(0), initialReceive(1)])
  const [source, setSource] = useState('previous')
  const [selected, setSelected] = useState(['xlsx'])
  const [linked, link] = useState(false)
  const [ran, showRun] = useState(false)
  const [step, select] = useState(1)
  const [modal, open] = useState(null)
  const [reportType, setReport] = useState(send.reportType)
  const [version, remount] = useState(1)
  const results = cfg.map((c, i) => receive(i, c))
  const [incoming, outgoing] = results.map((r) => r.outputs)
  const plan = transfer(send, incoming, source, selected, reportType)
  const problem = checkSend(send) || results[0].issue || results[1].issue
  const close = () => open(null)
  function clearLink() {
    link(false)
    showRun(false)
  }
  function change(data) {
    sender({ ...send, ...data })
    if (data.reportType) setReport(data.reportType)
    if (data.multiple === false) setSelected(selected.slice(0, 1))
    if (!data.sample) clearLink()
  }
  function patch(data) {
    const next = { ...cfg[api], ...data }
    config(cfg.map((v, i) => (api === i ? next : v)))
    if (!api && source === 'previous') {
      const nextFiles = receive(api, next).outputs.map((f) => f.id)
      const valid = selected.filter((id) => nextFiles.includes(id))
      setSelected(valid.length ? valid : nextFiles.slice(0, 1))
    }
    clearLink()
  }
  function selectSource(next) {
    setSource(next)
    setSelected(next === 'previous' ? incoming.slice(0, 1).map((f) => f.id) : [send.sample])
    clearLink()
  }
  function chooseFile(id) {
    setSelected(
      send.multiple
        ? selected.includes(id)
          ? selected.filter((k) => k !== id)
          : [...selected, id]
        : [id],
    )
    clearLink()
  }
  function go(n) {
    close()
    setStage(n)
    scrollStart()
  }
  function goTool(i = api) {
    choose(i)
    go(0)
  }
  function goFlow() {
    if (problem) {
      open({ issue: true })
      return
    }
    select(1)
    go(1)
  }
  function reset() {
    sender(initialSend)
    config([initialReceive(0), initialReceive(1)])
    setSource('previous')
    setSelected(['xlsx'])
    setReport(initialSend.reportType)
    clearLink()
    select(1)
    remount((v) => v + 1)
    goTool(1)
  }
  const run = () => {
    if (linked && plan) open({ wire: true, isRun: true })
    else open({ notLinked: true })
  }
  function finish() {
    showRun(true)
    select(1)
    go(2)
  }
  const shared = { send, open, goTool, plan, linked, source, step, select, selected, problem }
  return (
    <div className="prototype demo113">
      <Mast
        stage={stage}
        goTool={goTool}
        goFlow={goFlow}
        results={() => (ran ? finish() : run())}
        reset={() => open({ reset: true })}
      />
      {stage === 0 ? (
        <Tools
          key={version}
          api={api}
          choose={choose}
          send={send}
          change={change}
          config={cfg[api]}
          patch={patch}
          result={results[api]}
          open={open}
          toFlow={goFlow}
          problem={api ? checkSend(send) || results[1].issue : results[0].issue}
        />
      ) : (
        <Flow
          key={stage}
          {...shared}
          incoming={incoming}
          outgoing={outgoing}
          ran={stage === 2}
          selectSource={selectSource}
          chooseFile={chooseFile}
          apply={() => {
            link(true)
            showRun(false)
          }}
          disconnect={() => {
            clearLink()
            setSelected([])
          }}
          run={run}
          edit={goFlow}
          reportType={reportType}
          changeReport={(v) => {
            setReport(v)
            clearLink()
          }}
        />
      )}
      {modal?.file && <FullPreview file={modal.file} close={() => open(modal.back || null)} />}
      {modal?.data && (
        <Modal title={modal.title} close={close} wide>
          <Code data={modal.data} full />
        </Modal>
      )}
      {modal?.sample && (
        <Modal title="시험 파일 선택" close={close}>
          <div className="dialogForm">
            <p className="helper">도구 등록에서만 쓸 예시 파일입니다.</p>
            {[examples.xlsx, examples.csv, examples.zip, examples.json].map((f) => (
              <button
                key={f.id}
                className="sampleButton113"
                onClick={() => {
                  change({ sample: f.id })
                  close()
                }}
              >
                <FileLabel file={f} />
                {send.sample === f.id && <CheckCircle2 size={16} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal?.wire && plan && (
        <Wire
          plan={plan}
          close={close}
          received={results[0]}
          isRun={modal.isRun}
          open={(value) => open({ ...value, back: modal })}
          finish={finish}
        />
      )}
      {modal?.notLinked && (
        <Modal title="파일 연결이 필요합니다" close={close}>
          <div className="dialogForm">
            업무 절차에서 보고서 생성에 사용할 파일을 선택하고 연결을 적용하세요.
          </div>
          <div className="dialogFoot">
            <Button onClick={close}>닫기</Button>
            <Button kind="primary" onClick={goFlow}>
              업무 절차에서 연결
            </Button>
          </div>
        </Modal>
      )}
      {modal?.issue && (
        <Modal title="도구 설정 확인" close={close}>
          <div className="dialogForm">{problem}</div>
          <div className="dialogFoot">
            <Button kind="primary" onClick={() => goTool(checkSend(send) || results[1].issue ? 1 : 0)}>
              도구 설정 보기
            </Button>
          </div>
        </Modal>
      )}
      {modal?.save && (
        <Modal title="도구로 저장" close={close}>
          <div className="dialogForm">
            <h3>{apiNames[api]}</h3>
            <p>
              {api === 1 && <>파일 {send.multiple ? '여러 개' : '1개'} 전송 · </>}받는 파일{' '}
              {results[api].outputs.length}개
            </p>
            <p className="helper">시안에서는 이 설정을 업무 절차 예시에 적용합니다.</p>
          </div>
          <div className="dialogFoot">
            <Button onClick={close}>닫기</Button>
            <Button kind="primary" onClick={goFlow}>
              업무 절차에서 연결
              <ArrowRight size={16} />
            </Button>
          </div>
        </Modal>
      )}
      {modal?.reset && (
        <Modal title="예시 초기화" close={close}>
          <div className="dialogForm">파일 설정과 연결을 처음 상태로 되돌릴까요?</div>
          <div className="dialogFoot">
            <Button onClick={close}>취소</Button>
            <Button kind="primary" onClick={reset}>
              초기화
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
