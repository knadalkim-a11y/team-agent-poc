import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Braces,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CircleAlert,
  FileCheck2,
  FileInput,
  Clock3,
  FolderInput,
  GitBranch,
  Link2,
  List,
  ListChecks,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Pencil,
  Play,
  Plus,
  Settings2,
  Unlink,
  X,
} from 'lucide-react'
import {
  canEditCard,
  cardCriterion,
  setCardContent,
  accepts,
  isFile,
  ports,
  portRef,
} from '../../domain/graph/cards114.js'
import {
  inputRefs,
  labelOf,
  makeKey,
  usedBy,
  valueText,
  fixedFileCount,
} from '../../domain/connections/plan.js'
import { reviewSources } from '../../domain/reviewRefs.js'

import { Editable } from '../../shared/Controls.jsx'
import { Catalog114, Mapping114, TypeIcon, FilePreview, JSON114, inputName } from './CardDialogs114.jsx'
import { outputValues, source116 } from './Task114.jsx'
import './inspector116.css'
import './detail116.css'

const types = {
  input: [FolderInput, '자료 설정'],
  catalog: [Braces, '도구 연결'],
  api: [Braces, '도구 상세'],
  output: [FileCheck2, '산출물 미리보기'],
  task: [Settings2, '작업 설정'],
  summary: [ListChecks, '절차 점검'],
  error: [CircleAlert, '실행 오류'],
  json: [Braces, 'JSON'],
}

function Action({ label, icon: Icon, ...props }) {
  return (
    <button type="button" className="action116" title={label} aria-label={label} {...props}>
      <Icon />
    </button>
  )
}
function Origin({ api, step, children }) {
  return (
    <div className="trace116">
      <button onClick={() => api.details(step)}>
        <b>{step.no}</b>
        {step.title}
      </button>
      <ChevronRight />
      {children}
    </div>
  )
}
function Run({ api, step }) {
  const result = api.resultFor(step)
  const stale = !result && api.records.has(makeKey(step.key, step.calls[0].l.id))
  return (
    <div className="run116 run4">
      {api.activeError(step) ? (
        <button className="error116" onClick={() => api.showError(step)}>
          <CircleAlert />
          실행 오류 보기
        </button>
      ) : result ? (
        <span className="ok116">
          <CheckCircle2 />
          {result.status === 'skipped' ? '건너뜀' : '실행 성공'}
        </span>
      ) : (
        <span>
          <Clock3 />
          {stale ? '재실행 필요' : '실행 전'}
        </span>
      )}
      <button className="blue114" disabled={api.pending} onClick={() => api.run(step)}>
        <Play />
        {result ? '다시 실행' : '실행'}
      </button>
    </div>
  )
}
function Endpoint({ op }) {
  return (
    <div className="endpoint116">
      <span className="method114" data-method={op.method}>
        {op.method}
      </span>
      <code>{op.path || op.service?.replace(' · ' + op.method + ' ', ' ') || op.name}</code>
    </div>
  )
}
function JsonPane({ api, step }) {
  const mode = api.detail.mode
  const { problem, value } = api.exchangeData(step, mode)
  return (
    <>
      <Origin api={api} step={step}>
        {step.calls[0].title}
      </Origin>
      <div className="switch114 jsonTabs116">
        {['request', 'response'].map((k) => (
          <button
            key={k}
            disabled={k === 'response' && !api.resultFor(step)}
            aria-pressed={k === mode}
            onClick={() => api.exchange(step, k)}
          >
            {k === 'request' ? '요청' : '응답'} JSON
          </button>
        ))}
      </div>
      <Endpoint op={step.calls[0].op} />
      {problem ? <p role="alert">{problem}</p> : <JSON114 value={value} />}
      <button className="row116" onClick={() => api.apiInfo(step)}>
        <Braces />
        도구 상세 보기
        <ChevronRight />
      </button>
    </>
  )
}
function Field({ field, name, description, format, onClick, required, origin, empty }) {
  return (
    <button
      className="mapping4"
      title={[name, description, format].filter(Boolean).join(' · ')}
      onClick={onClick}
    >
      <span>
        {name}
        {required && <em> *</em>}
      </span>
      <strong className={empty && required ? 'incomplete4' : undefined}>
        {origin && <b>{origin.no}</b>}
        {isFile(field) && description && !empty && <TypeIcon field={field} />}
        <span>{description || (empty ? (required ? '입력 필요' : '선택 안 함') : '값 없음')}</span>
      </strong>
      <ChevronRight />
    </button>
  )
}
const formats = {
  string: '텍스트',
  integer: '숫자',
  number: '숫자',
  date: '날짜',
  boolean: '참·거짓',
  array: '배열',
  object: 'JSON',
}
function format(f, array, receive = false) {
  return [
    array ? '배열' : '',
    f.base64
      ? receive
        ? 'Base64 복원'
        : 'Base64'
      : isFile(f)
        ? '파일'
        : f.type === 'array'
          ? ''
          : formats[f.type] || f.type,
  ]
    .filter(Boolean)
    .join(' · ')
}
function FileFields({ api, step, call }) {
  const fields = call.op.file_outputs || []
  if (!fields.length) return null
  return (
    <details className="receive116">
      <summary>받을 파일 선택</summary>
      <p>
        선택한 파일은 매 실행에서 모두 필요합니다. 다른 작업에서 사용 중인 파일은 연결을 먼저 해제하세요.
      </p>
      {fields.map((f) => {
        const selected = call.l.file_outputs || []
        const used = api.p.steps.some((s) =>
          [...(s.node.flow_inputs || []), ...s.inputs.flatMap((a) => inputRefs(a.src))].some(
            (r) => r.job_id === step.key && r.connection_id === call.l.id && r.field === f.path,
          ),
        )
        return (
          <label key={f.path}>
            <input
              type="checkbox"
              checked={selected.includes(f.path)}
              disabled={used}
              onChange={(e) =>
                api.change((d) => {
                  d.nodes[step.key].api_connections[0].file_outputs = e.target.checked
                    ? [...selected, f.path]
                    : selected.filter((path) => path !== f.path)
                })
              }
            />
            {f.label}
          </label>
        )
      })}
    </details>
  )
}
function ApiPane({ api, step }) {
  const call = step.calls[0],
    op = call.op,
    result = api.resultFor(step),
    outputs = ports(call).sort((a, b) => Number(!!isFile(b)) - Number(!!isFile(a)))
  const blocked =
    usedBy(step.node, call.l.id, api.p.steps).length > 0 ||
    step.node.route?.mode === 'branch' ||
    api.p.steps.some(
      (s) =>
        s.node.flow_inputs?.some((r) => r.job_id === step.key) ||
        reviewSources(s.node).some((r) => r.job_id === step.key && r.connection_id === call.l.id),
    )
  const trial = api.trialFor(step)
  return (
    <>
      <div className="title4">
        <h2>{call.title}</h2>
        <i />
        <button className="outline4" disabled={blocked} onClick={() => api.connect(step)}>
          <ArrowRightLeft />
          도구 변경
        </button>
      </div>
      <Run api={api} step={step} />
      <section className="toolGroup4">
        <h3>
          필요한 자료 <span>{op.inputs.length}</span>
        </h3>
        {op.inputs.map((t) => {
          const item = source116(step, api, t, trial[t.name])
          return (
            <Field
              key={t.name}
              field={t.in === 'file' ? { ...t, type: 'file' } : item.icon}
              name={item.name}
              required={t.required}
              description={item.empty ? '' : item.display}
              origin={item.origin}
              empty={item.empty}
              format={format(item.icon, item.array)}
              onClick={() => api.map(step, t)}
            />
          )
        })}
      </section>
      <section className="toolGroup4">
        <h3>
          산출물 <span>{outputs.length}</span>
        </h3>
        {outputs.map((f) => {
          const files = result?.files?.[f.key] || [],
            values = outputValues(result, f)
          const description =
            files.length > 1
              ? '파일 ' + files.length + '개'
              : files[0]?.name || (values.length > 1 ? values.length + '건' : valueText(values[0]))
          return (
            <Field
              key={f.key}
              field={f}
              name={labelOf(f)}
              description={result ? description : '실행 전'}
              empty={!result}
              format={format(f, f.array, true)}
              onClick={() => api.inspect(step, call, f, f.array ? undefined : files[0])}
            />
          )
        })}
      </section>
      <div className="under4">
        <button onClick={() => api.exchange(step, 'request')}>
          <FileInput />
          전송 데이터 보기
        </button>
        <button disabled={!result} onClick={() => api.exchange(step, 'response')}>
          <Braces />
          전체 결과 보기
        </button>
      </div>
      <details className="tech4">
        <summary>기술 정보</summary>
        <Endpoint op={op} />
        <FileFields api={api} step={step} call={call} />
        <button className="unlink116" disabled={blocked} onClick={api.disconnect}>
          <Unlink />
          연결 해제
        </button>
        {blocked && <p>다른 작업 또는 분기에서 사용 중입니다. 연결을 먼저 해제하세요.</p>}
      </details>
    </>
  )
}

function OutputPane({ api, step, field: f }) {
  const [metadata, toggle] = useState(false)
  const result = api.resultFor(step),
    call = step.calls[0],
    values = outputValues(result, f)
  const files = result?.files?.[f.key] || []
  const index = f.array ? api.detail.member : 0,
    asset = files[index],
    whole = f.array && !asset
  // Never turn a vanished selection into a reference to the whole array.
  if (f.array && index !== undefined && (!asset || asset.id !== api.detail.fileId))
    return (
      <>
        <p>이전에 선택한 파일이 현재 결과에 없습니다.</p>
        <button className="row116" onClick={() => api.inspect(step, call, f)}>
          <List />
          {labelOf(f)} 전체 보기
          <ChevronRight />
        </button>
      </>
    )
  const source = portRef(step, call, f)
  if (f.array && asset) source.selection = { by: 'position', index }
  const receivers = api.receivers(step, call, f, f.array ? index : undefined)
  const canForward = !step.node.local_result && step.node.route?.mode !== 'end'
  const targets = canForward
    ? api.p.steps.slice(step.index + 1).flatMap((to) => {
        const c = to.calls[0]
        if (to.calls.length !== 1 || !canEditCard(to.node) || !c?.op) return []
        return c.op.inputs
          .filter(
            (t) =>
              accepts(api.p, c.op, t, source) &&
              (!whole || fixedFileCount(c.op) !== 1) &&
              !api.matchesInput(to, t, step, call, f, index),
          )
          .map((t) => ({ to, t, c }))
      })
    : []
  const pick = (i) => api.inspect(step, call, f, files[i])
  const title = asset?.name || labelOf(f)
  return (
    <>
      <div className="outTag4">산출물{title !== labelOf(f) ? ' · ' + labelOf(f) : ''}</div>
      <h2>
        <TypeIcon field={f} />
        <span>{title}</span>
        {asset && files.length > 1 && (
          <div className="pager116">
            <Action
              label="이전 파일"
              icon={ChevronLeft}
              disabled={!index}
              onClick={() => pick(index - 1)}
            />
            {index + 1} / {files.length}
            <Action
              label="다음 파일"
              icon={ChevronRight}
              disabled={index === files.length - 1}
              onClick={() => pick(index + 1)}
            />
          </div>
        )}
      </h2>
      {!result ? (
        <>
          <p>이 작업을 실행하면 산출물을 확인할 수 있습니다.</p>
          <Run api={api} step={step} />
        </>
      ) : asset ? (
        <>
          {metadata ? (
            <pre>
              {JSON.stringify(
                {
                  name: asset.name,
                  size: asset.size,
                  media_type: asset.media_type || f.media_type,
                  base64: !!f.base64,
                },
                null,
                2,
              )}
            </pre>
          ) : (
            <FilePreview
              key={asset.id}
              asset={asset}
              sourceLabel={step.no + ' ' + step.title}
              base64={!!f.base64}
            />
          )}
          <div className="fileMeta116">
            <button onClick={() => toggle(!metadata)}>{metadata ? '미리보기' : '파일 정보 JSON'}</button>
          </div>
        </>
      ) : whole && files.length ? (
        files.map((file, i) => (
          <button className="row116" key={file.id + ':' + i} onClick={() => pick(i)}>
            <TypeIcon field={f} />
            {file.name}
            <ChevronRight />
          </button>
        ))
      ) : values.length ? (
        <JSON114 value={values.length === 1 ? values[0] : values} />
      ) : (
        <p>실행 결과에 이 항목이 없습니다.</p>
      )}
      {receivers.length > 0 && (
        <section className="receivedBy114">
          <h3>
            <Link2 />
            사용 중인 작업 <span>{receivers.length}</span>
          </h3>
          {receivers.map((to) => {
            const c = to.calls[0],
              params = c?.op?.inputs.filter((t) => api.matchesInput(to, t, step, call, f, index)) || []
            if (!params.length)
              return (
                <button className="row116" key={to.key} onClick={() => api.details(to)}>
                  {to.no} {to.title}
                  <ChevronRight />
                </button>
              )
            return params.map((t) => {
              const selection = inputRefs(c.l.inputs[t.name]).find(
                (r) => r.job_id === step.key && r.field === f.key && r.connection_id === call.l.id,
              )?.selection
              return (
                <button key={to.key + ':' + t.name} className="conn116" onClick={() => api.map(to, t)}>
                  <span>{to.no}</span>{' '}
                  <b>
                    {to.title}
                    <small>
                      {inputName(c.op, t)}
                      {selection &&
                        (selection.by === 'name'
                          ? ' · 파일명 일치'
                          : ' · ' + (selection.index + 1) + '번째')}
                    </small>
                  </b>
                  <ChevronRight />
                </button>
              )
            })
          })}
        </section>
      )}
      {targets.length > 0 && (
        <section>
          <h3>
            <Link2 />
            {receivers.length ? '다른 입력에 연결' : '다음 작업에 연결'}
          </h3>
          {targets.map(({ to, t, c }) => {
            const item = source116(to, api, t, api.trialFor(to)[t.name])
            return (
              <button
                key={to.key + ':' + t.name}
                className="conn116"
                onClick={() => api.deliver(to, t, source, true)}
              >
                <span>{to.no}</span>
                <b>
                  {to.title} · {item.name}
                  <small>{item.empty ? '아직 연결되지 않음' : '현재 ' + item.display}</small>
                </b>
                <strong>{item.empty ? '연결' : '교체'}</strong>
              </button>
            )
          })}
        </section>
      )}
      <section>
        {result && (
          <button className="row116" onClick={() => api.exchange(step, 'response')}>
            <Braces />
            전체 결과 보기
            <ChevronRight />
          </button>
        )}
        {f.array && asset && (
          <button className="row116" onClick={() => api.inspect(step, call, f)}>
            <List />
            {labelOf(f)} 전체 보기
            <ChevronRight />
          </button>
        )}
        {canForward && (
          <button className="row116" onClick={() => api.add({ ref: source })}>
            <Plus />이 산출물로 다음 작업 만들기
            <ChevronRight />
          </button>
        )}
      </section>
    </>
  )
}
function TaskPane({ api, step }) {
  const { node, key } = step
  const next = api.p.byId.get(node.route ? node.route.next : api.p.steps[step.index + 1]?.key)
  const call = step.calls[0]
  const classic = !canEditCard(node) || (call && !call.op)
  return (
    <>
      <div className="trace116">
        {step.no} · {api.p.stages[step.stage - 1]?.name}
      </div>
      <h2>
        <Editable value={step.title} label="작업 이름" onChange={(v) => api.rename(key, v)} />
      </h2>
      <button
        className="row116 api116"
        onClick={() => (classic ? api.advanced(step) : api.apiInfo(step))}
      >
        {classic ? (
          '기존 연결 설정'
        ) : call ? (
          <>
            <span className="method114" data-method={call.op.method}>
              {call.op.method}
            </span>
            {call.title}
          </>
        ) : (
          <>
            <Plus />
            도구 연결
          </>
        )}
        <ChevronRight />
      </button>
      <section>
        <h3>작업 내용</h3>
        <form
          key={JSON.stringify([key, node.instructions, cardCriterion(node)])}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.target)
            api.change((d) => {
              const n = d.nodes[key]
              setCardContent(n, data.get('instructions'), data.get('rule'))
            })
          }}
        >
          <label>
            수행 내용
            <textarea name="instructions" rows="3" defaultValue={node.instructions} />
          </label>
          <label>
            완료 기준
            <textarea name="rule" rows="2" defaultValue={cardCriterion(node)} />
          </label>
          <button className="outline114" type="submit">
            적용
          </button>
        </form>
      </section>
      <section>
        <h3>실행 설정</h3>
        <label className="toggle116">
          실행 후 담당자 확인
          <input
            role="switch"
            type="checkbox"
            checked={node.human_confirmation !== false}
            disabled={
              !!(
                classic ||
                node.review_source ||
                node.manual_outputs?.length ||
                node.confirmation_items?.length ||
                node.route?.judge ||
                node.confirmation_note_required
              )
            }
            onChange={(e) =>
              api.change((d) => {
                d.nodes[key].human_confirmation = e.target.checked
              })
            }
          />
        </label>
        {node.manual_outputs?.map((title) => (
          <button className="row116" key={title} onClick={() => api.output(step, title)}>
            <Pencil />
            {title} · 직접 확인
          </button>
        ))}
        {!call && !classic && (
          <button className="row116" onClick={() => api.output(step)}>
            <Plus />
            산출물 추가
          </button>
        )}
      </section>
      <section>
        <h3>다음 작업</h3>
        {node.route?.mode === 'branch' ? (
          <button className="row116" onClick={() => api.advanced(step)}>
            분기 보기
            <ChevronRight />
          </button>
        ) : next ? (
          <button className="row116" onClick={() => api.details(next)}>
            <ArrowRight />
            {next.no} {next.title}
            <ChevronRight />
          </button>
        ) : (
          !node.route?.judge &&
          step.key === api.p.steps.at(-1)?.key && (
            <button className="row116" onClick={() => api.add()}>
              <Plus />
              다음 작업 추가
            </button>
          )
        )}
        <button className="row116" onClick={() => api.advanced(step)}>
          <GitBranch />
          분기 및 상세 설정
          <ChevronRight />
        </button>
      </section>
    </>
  )
}
function Summary({ api }) {
  const steps = api.p.steps,
    missing = steps.flatMap((s) =>
      s.calls.flatMap((c) =>
        (c.op?.inputs || [])
          .filter((t) => {
            const src = c.l.inputs[t.name]
            return t.required && (!src || (src.input && !api.trialFor(s)[t.name]))
          })
          .map((t) => ({ s, t, op: c.op })),
      ),
    )
  return (
    <>
      <div className="trace116">업무 절차</div>
      <h2>{api.def.name}</h2>
      <div className="metrics116">
        {[
          ['전체 작업', steps.length],
          [
            '입력 연결',
            steps.reduce((sum, s) => sum + s.inputs.reduce((n, t) => n + inputRefs(t.src).length, 0), 0),
          ],
          [
            '실행 성공',
            steps.filter((s) => api.resultFor(s) && api.resultFor(s).status !== 'skipped').length,
          ],
        ].map(([name, count]) => (
          <div key={name}>
            {name}
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <section>
        <h3>연결 점검</h3>
        {api.issues.map((item, i) => (
          <button className="row116" key={i} onClick={() => api.advanced(api.p.byId.get(item.id))}>
            <CircleAlert />
            {item.message}
            <ChevronRight />
          </button>
        ))}
        {missing.map(({ s, t, op }, i) => (
          <button key={i} className="row116" onClick={() => api.map(s, t)}>
            <CircleAlert />
            {s.no} {inputName(op, t)} · 실행 전 값 필요
            <ChevronRight />
          </button>
        ))}
        {steps.filter(api.activeError).map((s) => (
          <button key={s.key} className="row116" onClick={() => api.showError(s)}>
            <CircleAlert />
            {s.no} {s.title} · 실행 오류
            <ChevronRight />
          </button>
        ))}
        {!missing.length && !api.issues.length && !steps.some(api.activeError) && (
          <p className="ok116">
            <CheckCircle2 />
            필수 입력이 모두 연결됐습니다.
          </p>
        )}
        <button className="row116" onClick={api.transfers}>
          <List />
          전달 목록
          <ChevronRight />
        </button>
      </section>
      <section>
        <h3>실행 상태</h3>
        {steps.map((s) => (
          <button
            key={s.key}
            className="row116"
            onClick={() => (api.activeError(s) ? api.showError(s) : api.details(s))}
          >
            <b>{s.no}</b>
            {s.title}
            <small>
              {api.activeError(s)
                ? '오류'
                : api.resultFor(s)?.status === 'skipped'
                  ? '건너뜀'
                  : api.resultFor(s)
                    ? '성공'
                    : '대기'}
            </small>
            <ChevronRight />
          </button>
        ))}
      </section>
    </>
  )
}

export function Inspector116({ api, step }) {
  const { detail, panel } = api
  const { open, small, full, expand, close } = panel
  const call = step.calls[0],
    op = call?.op
  const field = op && ports(call).find((f) => f.key === detail.field)
  const param = op?.inputs.find((t) => t.name === detail.param)
  const src = call?.l.inputs?.[detail.param],
    trial = api.trialFor(step)[detail.param]
  let kind = detail.kind || 'task'
  if (
    kind !== 'summary' &&
    (detail.key !== step.key ||
      (detail.connection && detail.connection !== call?.l.id) ||
      (kind === 'output' && !field) ||
      (kind === 'input' && detail.param && !param) ||
      (kind === 'api' && !op) ||
      (kind === 'json' && !op) ||
      (kind === 'error' && !api.activeError(step)))
  )
    kind = 'task'
  const context = ['input', 'output', 'api'].includes(kind)
  const [Icon, label] = types[kind]
  const heading =
    kind === 'json'
      ? detail.mode === 'request'
        ? '요청 JSON'
        : '응답 JSON'
      : kind === 'catalog' && call
        ? '도구 변경'
        : label
  useEffect(() => {
    if (!open) return
    const key = (e) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open]') ||
        e.target.closest('input,textarea,select,[role="menu"]')
      )
        return
      if (!full && !small && kind === 'summary') return
      // Intercept before the surrounding application's Escape shortcut navigates away.
      e.preventDefault()
      e.stopPropagation()
      if (full) expand(false)
      else if (small) close()
      else if (kind !== 'summary') panel.summary()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [full, open, small, kind, panel])
  return (
    <aside
      className={'inspector116' + (full ? ' expanded116' : '') + (context ? ' detail116' : '')}
      aria-label={heading}
      data-panel={kind}
      style={{ '--panel116': panel.width + 'px' }}
    >
      {!small && !full && (
        <div className="resize116" title="끌어서 너비 조절 · 두 번 클릭하면 기본 너비" {...panel.resize}>
          <i />
        </div>
      )}
      <header className="panelTitle116">
        {kind !== 'summary' && (
          <Action
            icon={ChevronLeft}
            label={kind === 'task' ? '절차 점검으로' : '작업 설정으로'}
            onClick={() => (kind === 'task' ? panel.summary() : api.details(step))}
          />
        )}
        <span aria-live="polite" className={context ? 'panelOrigin4' : undefined}>
          {context ? (
            <>
              <b>{step.no}</b>
              <span title={step.title}>{step.title}</span>
            </>
          ) : (
            <>
              <Icon />
              {heading}
            </>
          )}
        </span>
        <Action
          label={full ? '원래 크기로' : '패널 확대'}
          icon={full ? Minimize2 : Maximize2}
          onClick={() => expand(!full)}
        />
        <Action
          label={small ? '상세 패널 닫기' : '상세 패널 접기'}
          icon={small ? X : PanelRightClose}
          onClick={close}
        />
      </header>
      <div className="insBody116" ref={panel.body}>
        <div
          className="inner116"
          key={JSON.stringify([kind, step.key, call?.l.id, detail.field, detail.member, detail.param])}
        >
          {kind === 'catalog' && (
            <Catalog114
              inline
              api={api}
              p={api.p}
              step={step}
              register={api.register}
              onConnect={(op, mapping) => api.connectTo(step, op, mapping)}
            />
          )}
          {kind === 'input' && (
            <Mapping114
              key={JSON.stringify([src, detail.initial, detail.pick])}
              inline
              api={api}
              p={api.p}
              step={step}
              initial={detail.initial}
              param={param}
              op={op}
              src={src}
              trial={trial}
              lookup={api.lookupFor(step)}
              apply={(data) => api.bind(step, param, data, detail.initial)}
              clear={param || detail.initial ? () => api.bind(step, param, {}, detail.initial) : null}
            />
          )}
          {kind === 'summary' && <Summary api={api} />}
          {kind === 'task' && <TaskPane api={api} step={step} />}
          {kind === 'api' && <ApiPane api={api} step={step} />}
          {kind === 'output' && <OutputPane api={api} step={step} field={field} />}
          {kind === 'json' && <JsonPane api={api} step={step} />}
          {kind === 'error' && (
            <>
              <Origin api={api} step={step}>
                {call?.title}
              </Origin>
              <p role="alert">{api.failure.message}</p>
              {api.failure.data && <JSON114 value={api.failure.data} />}
              {op?.inputs.map((t) => (
                <button className="row116" key={t.name} onClick={() => api.map(step, t)}>
                  <FolderInput />
                  {inputName(op, t)} 입력 확인
                  <ChevronRight />
                </button>
              ))}
              <button className="row116" onClick={() => api.apiInfo(step)}>
                <Braces />
                도구 상세 보기
                <ChevronRight />
              </button>
              <button className="outline114" disabled={api.pending} onClick={() => api.run(step)}>
                <Play />
                다시 실행
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  )
}
