import { useState } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ClipboardList,
  Layers3,
  LockKeyhole,
  RefreshCcw,
  ShieldCheck,
  Plug,
  Paperclip,
  FileUp,
} from 'lucide-react'
import { Select, Button, ViewTabs } from './ui'
import { FileRow, Glyph, Code, CodeActions } from './files'
import {
  apiNames,
  urls,
  scenarios,
  initialReceive,
  types,
  examples,
  request,
  checkSend,
  size,
} from './model'
function Block({ title, icon: Icon, badge, children, initial = false }) {
  const [shown, toggle] = useState(initial)
  return (
    <section className="surface">
      <button className="sectionTitle" aria-expanded={shown} onClick={() => toggle(!shown)}>
        <Icon size={18} />
        {title}
        <ChevronDown size={15} />
        <span className="spacer" />
        {badge}
      </button>
      {shown && children}
    </section>
  )
}
function Send({ send, change, open }) {
  const binary = send.mode === 'binary'
  const current = examples[send.sample]
  const error = checkSend(send)
  return (
    <div className="send113" data-new-screen="113-send">
      <div className="sendOptions">
        <Select
          label="파일 전송 방식"
          items={Object.entries(types)}
          value={send.mode}
          onChange={(mode) => change({ mode, multiple: mode === 'binary' ? false : send.multiple })}
        />
        {!binary && (
          <Select
            label="파일 개수"
            value={send.multiple ? 'many' : 'one'}
            items={[
              ['one', '파일 1개'],
              ['many', '여러 파일'],
            ]}
            onChange={(v) => change({ multiple: v === 'many' })}
          />
        )}
      </div>
      <div className="paramHead113">
        <b>항목 이름</b>
        <b>유형</b>
        <b>시험값</b>
      </div>
      <div className="paramLine113">
        {!binary ? (
          <input
            aria-label="파일 항목 이름"
            value={send.key}
            placeholder={send.mode === 'form' ? 'file' : 'fileData'}
            maxLength={45}
            onChange={(e) => change({ key: e.target.value })}
          />
        ) : (
          <b>요청 본문</b>
        )}
        <div className="fileType113">
          <Paperclip size={15} />
          {send.multiple ? '파일 목록' : '파일'}
          <em>필수</em>
        </div>
        <button className="fakeUpload113" onClick={() => open({ sample: true })}>
          <Glyph small file={current} />
          <span>{current.name}</span>
          <ChevronDown size={14} />
        </button>
      </div>
      {error && (
        <p className="error">
          <CircleAlert size={15} />
          {error}
        </p>
      )}
      {!binary && (
        <div className="paramLine113">
          <code>reportType</code>
          <span>고정값</span>
          <Select
            label="보고서 유형"
            value={send.reportType}
            items={[['일일 보고서'], ['실적 요약']]}
            onChange={(reportType) => change({ reportType })}
          />
        </div>
      )}
      <div className="smallnote">
        <Plug size={15} />
        시험용 예시 파일입니다. 업무 절차에서 보낼 파일을 선택하세요.
      </div>
    </div>
  )
}
function RequestSide({ api, send, change, open }) {
  return (
    <div className="leftStack">
      <Block
        title="인증"
        icon={ShieldCheck}
        badge={
          <span className="connected">
            <CheckCircle2 size={14} />
            연결됨
          </span>
        }
      >
        <div className="authGrid">
          <div>
            <small>사용 범위</small>
            <b>서비스 공용</b>
          </div>
          <div>
            <small>인증 방식</small>
            <b>Bearer Token</b>
          </div>
          <div>
            <small>서비스 토큰</small>
            <b>
              <LockKeyhole size={14} />
              ••••••••
            </b>
          </div>
        </div>
      </Block>
      <Block
        title="헤더"
        icon={ClipboardList}
        badge={
          <small>
            Content-Type ·{' '}
            {api === 0 || send.mode === 'json'
              ? 'application/json'
              : send.mode === 'binary'
                ? '파일 형식에 따라 설정'
                : 'multipart/form-data'}
          </small>
        }
      >
        <div className="subRow">
          <code>Accept</code>
          <code>*/*</code>
        </div>
      </Block>
      <Block
        title="바디"
        icon={Layers3}
        initial
        badge={
          <small>
            {api === 0 ? (
              'JSON'
            ) : (
              <span className="arrowBadge">
                <FileUp size={15} />
                파일 보내기
              </span>
            )}
          </small>
        }
      >
        {api === 1 ? (
          <Send {...{ send, change, open }} />
        ) : (
          <div className="send113">
            <div className="paramHead113">
              <b>항목 이름</b>
              <b>값의 출처</b>
              <b>시험값</b>
            </div>
            {[
              ['date', '사용자 입력', '2026-12-30'],
              ['plant', '고정값', '1공장'],
            ].map(([key, kind, value]) => (
              <div key={key} className="paramLine113">
                <code>{key}</code>
                <span>{kind}</span>
                <span>{value}</span>
              </div>
            ))}
            <div className="smallnote">
              <CheckCircle2 size={15} />이 조회 결과에서 다음 작업에 보낼 파일을 고를 수 있습니다.
            </div>
          </div>
        )}
      </Block>
    </div>
  )
}
function Receive({ config, patch, result, open }) {
  const { direct, multi, path, namePath, kind, outputs, issue } = result
  return (
    <div className="mapping" data-new-screen="113-receive">
      <div className="switchTitle">
        <div>
          <ArrowDownToLine size={18} />
          <b>파일로 받기</b>
          {config.enabled && (
            <small className="formatLabel">
              {{ binary: 'Binary', parts: 'Multipart', base64: 'Base64', url: 'URL' }[kind]}
            </small>
          )}
        </div>
        <span className="fileLimit113">파일당 최대 30 MB</span>
        <button
          className="toggle"
          role="switch"
          aria-label="파일로 받기"
          aria-checked={config.enabled}
          onClick={() => patch({ enabled: !config.enabled })}
        >
          <span />
        </button>
      </div>
      {config.enabled ? (
        <>
          {!direct ? (
            <div className="mappingFields">
              <Select
                label={kind === 'url' ? '파일 주소' : '파일 데이터'}
                value={config.badPath ? namePath : path}
                items={[[path], [namePath]]}
                onChange={(v) => patch({ badPath: v !== path })}
              />
              {multi ? (
                <div className="field">
                  <span>파일 이름</span>
                  <div className="preset113">{namePath}</div>
                </div>
              ) : (
                <Select
                  label="파일 이름"
                  value={config.custom ? 'custom' : namePath}
                  items={[[namePath], ['custom', '직접 입력']]}
                  onChange={(v) =>
                    patch({ custom: v === 'custom', name: config.name || result.raw[0].name })
                  }
                />
              )}
            </div>
          ) : (
            <p className="auto113">응답 헤더에서 파일 이름과 형식을 가져옵니다.</p>
          )}
          {config.custom && (
            <input
              aria-label="파일 이름 직접 입력"
              value={config.name}
              maxLength={70}
              onChange={(e) => patch({ name: e.target.value })}
            />
          )}
          {issue ? (
            <p className="error">
              <CircleAlert size={16} />
              {issue}
            </p>
          ) : (
            <div className="fileStack113">
              {outputs.map((file) => (
                <FileRow key={file.id} {...{ file, open }} />
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="helper">
          파일을 받으려면 이 옵션을 켜세요. 꺼 두면 이 도구의 파일을 다음 작업에 연결할 수 없습니다.
        </p>
      )}
    </div>
  )
}
function Inspector({ api, send, result, config, patch, open, busy }) {
  const [side, setSide] = useState(1)
  const [raw, setRaw] = useState(1)
  const data = side ? result.detail : request(api, send, [examples[send.sample]])
  const isText = typeof data === 'string'
  return (
    <section id="inspector" className="surface response">
      <div className="respHead">
        <ViewTabs views={['전송한 요청', '응답']} active={side} select={setSide} />
        <div className="statusline">
          {busy ? (
            '호출 중…'
          ) : (
            <>
              <span>{api === 0 ? 168 : 284} ms</span>
              <span className="good">
                <CheckCircle2 size={14} />
                HTTP 200
              </span>
            </>
          )}
        </div>
      </div>
      <div className="formatBar">
        {side && !isText ? (
          <ViewTabs views={['표로 보기', '원본 JSON']} active={raw} select={setRaw} />
        ) : (
          <b>{isText ? 'HTTP 원문' : 'JSON 원문'}</b>
        )}
        <span className="spacer" />
        <CodeActions data={data} title={side ? '응답' : '전송한 요청'} open={open} />
      </div>
      {side && !raw && !isText ? (
        <div className="tableMini113">
          {result.raw.map((f, i) => (
            <div key={f.id}>
              <code>{result.multi ? 'files[' + i + ']' : 'data'}</code>
              <b>{f.name}</b>
              <small>{size(f.bytes.length)}</small>
            </div>
          ))}
        </div>
      ) : (
        <Code data={data} marked={side && config.enabled} />
      )}
      {side ? (
        <Receive {...{ config, patch, result, open }} />
      ) : (
        <div className="smallnote requestNote">
          <ShieldCheck size={15} />
          토큰 값 가림
        </div>
      )}
    </section>
  )
}
export function Tools({ api, choose, send, change, config, patch, result, open, toFlow, problem }) {
  const [busy, call] = useState(false)
  const [round, setRound] = useState(0)
  return (
    <div className="compose tools113">
      <div className="titleRow">
        <h1>HTTP 도구 등록</h1>
        <div className="apiChoices">
          {apiNames.map((title, i) => (
            <button key={i} onClick={() => choose(i)} aria-pressed={i === api}>
              <span>0{i + 1}</span>
              {title}
            </button>
          ))}
        </div>
        <span className="spacer" />
        <Button kind="bare" icon={ArrowRight} onClick={toFlow}>
          업무 절차에서 연결
        </Button>
      </div>
      <div className="endpoint">
        <div className="address">
          <b>POST</b>
          <code>{urls[api]}</code>
        </div>
        <Button
          icon={RefreshCcw}
          disabled={busy || !!(api && checkSend(send))}
          onClick={() => {
            call(true)
            setTimeout(() => {
              call(false)
              setRound((i) => i + 1)
              document.querySelector('#inspector')?.scrollIntoView({ block: 'nearest' })
            }, 350)
          }}
        >
          {busy ? '호출 중' : '다시 호출'}
        </Button>
      </div>
      <div className="cols">
        <RequestSide key={api} {...{ api, send, change, open }} />
        <div className="rightCol113">
          <div className="sampleType113">
            <Select
              label="응답 예시"
              value={config.scenario}
              items={scenarios[api]}
              onChange={(id) => patch(initialReceive(api, id))}
            />
          </div>
          <Inspector
            key={api + '-' + round + '-' + config.scenario}
            {...{ api, send, result, config, patch, open, busy }}
          />
        </div>
      </div>
      <div className="saveRow">
        <Button
          kind="primary"
          icon={Bookmark}
          disabled={!!problem || busy}
          onClick={() => open({ save: true })}
        >
          도구로 저장
        </Button>
      </div>
    </div>
  )
}
