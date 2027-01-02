import './input116.css'
import { JoinEditor114 } from './JoinEditor114.jsx'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Clock3,
  Wrench,
  FileInput,
  Paperclip,
  ChevronRight,
  Eye,
  Unlink,
  Braces,
  Check,
  FileSpreadsheet,
  FileText,
  Hash,
  Type,
  CalendarDays,
  Plus,
  X,
} from 'lucide-react'
import {
  isFile,
  compatibleService,
  accepts,
  candidates,
  fieldFor,
  displayRef,
  inputText,
  sameRef,
  selectedFile114,
  reusedInput,
} from '../../domain/graph/cards114.js'
import {
  duplicateFiles,
  fixedFileCount,
  labelOf,
  readMethod,
  valueText,
} from '../../domain/connections/plan.js'
import { validateValue } from '../../domain/connections/inputs.js'
import { httpFileInputs } from '../../domain/connections/fileInputs.js'
import { ParamValue } from '../../shared/ParameterInput.jsx'
import { getAsset99, register99 } from '../../shared/fileExchange99.js'
import { FileRow } from '../../shared/dataflow/ReceivedFiles114.jsx'
import { SheetFilePreview114 } from '../../shared/dataflow/SheetFilePreview114.jsx'

export function Dialog114({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="pop114"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <strong>{title}</strong>
        <button aria-label="닫기" onClick={close}>
          <X />
        </button>
      </header>
      <div className="popbody114">{children}</div>
    </dialog>
  )
}
export function TypeIcon({ field }) {
  if (isFile(field)) {
    const Icon = field.media_type === 'application/pdf' ? FileText : FileSpreadsheet
    return <Icon className="file114" />
  }
  const Icon = { string: Type, date: CalendarDays, number: Hash, integer: Hash }[field?.type] || Braces
  return <Icon className="data114" />
}
export function inputName(op, param) {
  if (param.label || param.in !== 'file') return labelOf(param)
  return (
    httpFileInputs(op)
      .map((f) => f.label)
      .join(' + ') || labelOf(param)
  )
}

export function Catalog114(props) {
  if (!props.inline) return <CatalogChoices {...props} />
  return (
    <div className="catalog116">
      <Origin116 {...props}>연결 도구</Origin116>
      <h2>{props.step.calls.length ? '도구 변경' : '연결할 도구 선택'}</h2>
      <p>작업 하나에 도구 한 개를 연결합니다.</p>
      <CatalogChoices {...props} />
    </div>
  )
}

function CatalogChoices({ step, p, onConnect, register, inline }) {
  const [q, setQ] = useState('')
  const [op, pick] = useState(null)
  const [mapping, set] = useState([])
  const held = step.node.flow_inputs || []
  const compatible = (o, r) => o.inputs.filter((t) => accepts(p, o, t, r))
  const search = q.trim().toLowerCase()
  const ops = p.ops.flatMap((o) => {
    if (!o.selectable || !compatibleService(p, step, o) || !readMethod(o)) return []
    const inputs = o.inputs.map((t) => inputName(o, t))
    const outputs = [...(o.file_outputs || []), ...o.fields].map(labelOf)
    const terms = [o.name, o.service, o.path, o.method, ...inputs, ...outputs]
    return terms.join(' ').toLowerCase().includes(search) ? [{ o, inputs, outputs }] : []
  })
  function select(o) {
    if (!held.length) return onConnect(o)
    pick(o)
    const options = held.map((r) => compatible(o, r))
    set(
      options.map((list) =>
        list.length === 1 && options.filter((l) => l.includes(list[0])).length === 1 ? list[0].name : '',
      ),
    )
  }
  function apply() {
    const refs = Object.create(null)
    held.forEach((r, i) => {
      if (mapping[i]) (refs[mapping[i]] ||= []).push(r)
    })
    onConnect(op, refs)
  }
  if (op)
    return (
      <>
        <b>
          {op.method} · {op.name}
        </b>
        <p>이 자료를 사용할 항목을 선택하세요.</p>
        {held.map((r, i) => (
          <label key={i} className="pair114">
            {displayRef(p, r)} <ArrowRight />
            <select
              aria-label={displayRef(p, r) + ' 요청 항목'}
              value={mapping[i]}
              onChange={(e) => set(mapping.map((v, j) => (j === i ? e.target.value : v)))}
            >
              <option value="">연결 안 함</option>
              {compatible(op, r).map((t) => (
                <option
                  key={t.name}
                  value={t.name}
                  disabled={t.in !== 'file' && mapping.some((v, j) => v === t.name && j !== i)}
                >
                  {inputName(op, t)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <footer>
          <button onClick={() => pick(null)}>다시 선택</button>
          <button className="blue114" onClick={apply}>
            연결
          </button>
        </footer>
      </>
    )
  return (
    <>
      <input
        type="search"
        className="field-input"
        placeholder="API 이름, 서비스, 입력·산출물 검색"
        aria-label="API 검색"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {!ops.length && <p>연결 가능한 조회 API가 없습니다.</p>}
      {ops.map(({ o, inputs, outputs }) => (
        <button className="choice114" key={o.id + ':' + o.version} onClick={() => select(o)}>
          <span className="method114" data-method={o.method}>
            {o.method}
          </span>
          <span className="summary115">
            <b>{o.name}</b>
            <small>
              {[o.service, o.version + '판', '요청 ' + inputs.length + ' · 산출물 ' + outputs.length]
                .filter(Boolean)
                .join(' · ')}
            </small>
            {!inline && (
              <span>
                <span>{inputs.join(' · ') || '입력 없음'}</span>
                <ArrowRight aria-hidden />
                <span>{outputs.join(' · ') || '산출물 없음'}</span>
              </span>
            )}
          </span>
          {inline ? <ChevronRight /> : <Plus />}
        </button>
      ))}
      {register && (
        <button className="outline114" onClick={register}>
          <Plus /> API 등록
        </button>
      )}
    </>
  )
}

function SelectMember({ r, field, files, set }) {
  const chosen = r.selection?.by
  const named = files.filter((f) => f.named)
  const name = r.selection?.name
  return (
    <div className="member114">
      <div className="switch114">
        <button aria-pressed={!chosen} onClick={() => set()}>
          배열 전체
        </button>
        {field.has_name && (
          <button
            aria-pressed={chosen === 'name'}
            onClick={() =>
              set({
                by: 'name',
                name: files[r.selection?.index]?.named
                  ? files[r.selection.index].name
                  : named[0]?.name || '',
              })
            }
          >
            파일명
          </button>
        )}
        <button
          aria-pressed={chosen === 'position'}
          onClick={() =>
            set({
              by: 'position',
              index: Math.max(
                0,
                files.findIndex((f) => f.name === name),
              ),
            })
          }
        >
          순서
        </button>
      </div>
      {chosen === 'name' && (
        <>
          <input
            className="field-input"
            aria-label="파일명"
            value={name}
            onChange={(e) => set({ by: 'name', name: e.target.value })}
          />
          <small>다음 실행에서도 이름이 같은 파일 한 개를 찾습니다. 없거나 여러 개이면 중단합니다.</small>
        </>
      )}
      {chosen === 'position' && (
        <label>
          매번{' '}
          <input
            type="number"
            min="1"
            max="12"
            aria-label="순서"
            value={r.selection.index + 1}
            onChange={(e) => set({ by: 'position', index: Number(e.target.value) - 1 })}
          />{' '}
          번째 파일을 사용합니다.
        </label>
      )}
      {files.map((f, i) => (
        <button
          key={i}
          className="choice114"
          aria-pressed={
            chosen === 'name' ? name === f.name : chosen === 'position' && i === r.selection.index
          }
          onClick={() =>
            set(
              chosen === 'name' && f.named ? { by: 'name', name: f.name } : { by: 'position', index: i },
            )
          }
        >
          {i + 1}. {f.name}
        </button>
      ))}
    </div>
  )
}
function Origin116({ api, step, children }) {
  return (
    <div className="origin116">
      <button onClick={() => api.details(step)}>
        <span>{step.no}</span>
        <b>{step.title}</b>
      </button>
      <ChevronRight />
      {children}
    </div>
  )
}

// Keep the selected file when changing how to find it at execution time.
// Display labels of unnamed or duplicate files are never used as stable keys.
function memberRef(ref, files, index, by) {
  const file = files[index]
  const named =
    by === 'name' && file.named && files.filter((f) => f.named && f.name === file.name).length === 1
  return {
    ...ref,
    selection: named ? { by: 'name', name: file.name } : { by: 'position', index },
  }
}

function Sources116({ p, preview, lookup, unique, source, select, set, singleFile }) {
  const groups = new Map()
  for (const r of unique) {
    const step = p.byId.get(r.job_id)
    const group = step?.key || ''
    if (!groups.has(group)) groups.set(group, { step, rows: [] })
    groups.get(group).rows.push(r)
  }
  const field = source && fieldFor(p, source)
  const files = field && isFile(field) ? lookup(source)?.files?.[source.field] || [] : []
  const member = selectedFile114(files, source?.selection)
  const base = source && {
    job_id: source.job_id,
    connection_id: source.connection_id,
    field: source.field,
  }
  const by = source?.selection?.by

  function options(r, step) {
    const f = fieldFor(p, r)
    if (!f) return null
    const call = step?.calls.find((c) => c.l.id === r.connection_id)
    const answer = call && lookup(r)
    const assets = isFile(f) ? answer?.files?.[r.field] || [] : []
    const value =
      !isFile(f) && answer?.items?.length === 1 ? valueText(answer.items[0].row?.[r.field]) : ''
    const label = labelOf(f)
    function row(choice, active, title, file) {
      return (
        <div
          className={'pick116 choice4' + (active ? ' checked4' : '')}
          data-selected={active || undefined}
          key={JSON.stringify(choice)}
        >
          <button
            className="sourcePick116 sourcePick"
            aria-pressed={active}
            title={title}
            onClick={() => select(active ? source : choice)}
          >
            <TypeIcon field={f} />
            <span>{title}</span>
            {(file || value) && !f.array && title !== label && <small>{label}</small>}
            {active && (
              <small>
                <Check />
                현재
              </small>
            )}
          </button>
          {file && call && (
            <button
              aria-label={title + ' 미리보기'}
              className="eye116 inspect4"
              onClick={() => preview({ choice, active, id: file.id })}
            >
              <Eye />
            </button>
          )}
        </div>
      )
    }
    if (
      r.selection &&
      selectedFile114(assets, r.selection) &&
      unique.some((other) => !other.selection && sameRef(other, { ...r, selection: undefined }))
    )
      return null
    if (!f.array || !isFile(f) || r.selection) {
      const file = r.selection ? selectedFile114(assets, r.selection) : assets[0]
      return row(
        r,
        sameRef(r, source),
        file?.name || value || (r.label || r.selection ? displayRef(p, r) : label),
        file,
      )
    }
    return (
      <div key={JSON.stringify(r)} className="arrayChoices116">
        {singleFile && assets.length > 1 ? (
          <small>{label} 중 파일 한 개를 선택하세요.</small>
        ) : (
          row(
            r,
            sameRef(r, source),
            label + ' 전체' + (assets.length ? ' (' + assets.length + '개)' : ''),
          )
        )}
        {assets.map((file, i) =>
          row(
            memberRef(r, assets, i, f.has_name ? 'name' : 'position'),
            sameRef(r, base) && file === member,
            file.name,
            file,
          ),
        )}
      </div>
    )
  }
  return (
    <>
      {[...groups].map(([id, group]) => (
        <div className="sourceGroup116 group4" key={id}>
          <h3 className="sourceTitle116">
            {group.step ? (
              <>
                <b>{group.step.no}</b>
                {group.step.title}
              </>
            ) : (
              '직접 입력'
            )}
          </h3>
          {group.rows.map((r) => options(r, group.step))}
        </div>
      ))}
      {!groups.size && <p>연결할 수 있는 앞 작업의 산출물이 없습니다.</p>}
      {!!groups.size && (
        <p className="hint4">
          항목을 누르면 연결돼요.
          {unique.some((r) => isFile(fieldFor(p, r))) && ' 눈 아이콘으로 먼저 확인할 수 있어요.'}
        </p>
      )}
      {field?.array && isFile(field) && !member && (!files.length || by) && (
        <div className="rule116 rules4">
          <h3>다음 실행 시 사용할 파일</h3>
          {by && !!files.length && <p role="alert">현재 결과에 일치하는 파일이 없거나 여러 개입니다.</p>}
          <SelectMember
            r={source}
            field={field}
            files={[]}
            set={(selection) => set([selection ? { ...base, selection } : base])}
          />
        </div>
      )}
    </>
  )
}

function SourceLine({ field, name, origin, onOpen }) {
  return (
    <div className="src4">
      <span className="kind">
        <TypeIcon field={field} />
      </span>
      <div className="srcData4">
        <strong>{name}</strong>
        {origin ? (
          <button className="from4" type="button" onClick={onOpen}>
            <b>{origin.no}</b>
            <span>
              {origin.title} · {labelOf(field)}
            </span>
            <ChevronRight />
          </button>
        ) : (
          <small>직접 첨부</small>
        )}
      </div>
    </div>
  )
}

function LinkedSource({ api, p, lookup, source, replace }) {
  const field = fieldFor(p, source)
  const origin = p.byId.get(source.job_id)
  const call = origin?.calls.find((c) => c.l.id === source.connection_id)
  if (!field || !call) return <p role="alert">연결된 산출물을 찾을 수 없습니다. 출처를 변경하세요.</p>
  const answer = lookup(source)
  const file = isFile(field)
  const files = file ? answer?.files?.[source.field] || [] : []
  const selection = source.selection
  const member = selectedFile114(files, selection)
  const asset = field.array ? member : files[0]
  const raw = answer?.items?.length === 1 ? answer.items[0].row?.[source.field] : undefined
  const name =
    asset?.name ||
    (selection
      ? selection.by === 'name'
        ? selection.name
        : selection.index + 1 + '번째 파일'
      : file && field.array
        ? labelOf(field) + ' 전체'
        : raw != null
          ? valueText(raw)
          : labelOf(field))
  const open = (item) => api.inspect(origin, call, field, item)
  const index = files.indexOf(member)
  const named =
    member && field.has_name && memberRef(source, files, index, 'name').selection.by === 'name'
  return (
    <>
      <SourceLine {...{ field, name, origin }} onOpen={() => open(asset)} />
      {!answer ? (
        <div className="wait4">
          <Clock3 /> {origin.no} 작업을 실행하면 {file ? '파일을' : '값을'} 확인할 수 있어요.
        </div>
      ) : asset ? (
        <FilePreview
          key={asset.id}
          asset={asset}
          sourceLabel={origin.no + ' ' + origin.title}
          base64={!!field.base64}
        />
      ) : file && selection ? (
        <p role="alert">현재 결과에 일치하는 파일이 없거나 여러 개입니다.</p>
      ) : file && files.length ? (
        <div className="collection4">
          {files.map((item, i) => (
            <button key={item.id + ':' + i} onClick={() => open(item)}>
              <TypeIcon field={field} />
              {item.name}
              <Eye />
            </button>
          ))}
        </div>
      ) : file ? (
        <p>실행 결과에 이 파일이 없습니다.</p>
      ) : null}
      {file && field.array && member && (
        <section className="rules4 rule116">
          <h3>다음 실행 시 사용할 파일</h3>
          <div className="seg switch114">
            {field.has_name && (
              <button
                disabled={!named}
                aria-pressed={selection.by === 'name'}
                onClick={() => {
                  if (selection.by !== 'name') replace(memberRef(source, files, index, 'name'))
                }}
              >
                같은 파일명
              </button>
            )}
            <button
              aria-pressed={selection.by === 'position'}
              onClick={() => {
                if (selection.by !== 'position') replace(memberRef(source, files, index, 'position'))
              }}
            >
              같은 순서
            </button>
          </div>
          {selection.by === 'name' ? (
            <p>
              순서가 바뀌어도 <strong>{member.name}</strong> 파일을 사용해요.
            </p>
          ) : (
            <p>
              이름과 관계없이 <strong>{index + 1}번째 파일</strong>을 사용해요.
            </p>
          )}
          {!named && <p>파일 이름이 없거나 중복되면 순서로 선택합니다.</p>}
        </section>
      )}
      {file && field.array && !selection && <p>다음 실행에서도 이 작업의 파일을 모두 사용해요.</p>}
    </>
  )
}

// A preview is not a binding. Resolve the selected asset against the current
// upstream result again before allowing it to replace a saved reference.
function CandidatePreview({ peek, back, p, lookup, apply }) {
  const { choice, active, id } = peek
  const field = fieldFor(p, choice),
    origin = p.byId.get(choice.job_id)
  const files = field && lookup(choice)?.files?.[choice.field]
  const file = choice.selection ? selectedFile114(files, choice.selection) : files?.[0]
  return (
    <>
      <div className="title4">
        <h2>파일 확인</h2>
        <i />
        <button className="outline4" onClick={back}>
          목록으로
        </button>
      </div>
      {!origin || !file || file.id !== id ? (
        <p role="alert">결과가 변경됐습니다. 목록에서 다시 선택하세요.</p>
      ) : (
        <>
          <SourceLine field={field} origin={origin} name={file.name} onOpen={back} />
          <FilePreview
            key={file.id}
            asset={file}
            sourceLabel={origin.no + ' ' + origin.title}
            base64={!!field.base64}
          />
          <button className="blue114 use4" onClick={apply}>
            {active ? '현재 파일 유지' : '이 파일 사용'}
          </button>
        </>
      )}
    </>
  )
}

export function Mapping114(props) {
  const { inline, api, step, param, op, src, trial, initial, apply, clear, p } = props
  const [editing, edit] = useState(!!api?.detail?.pick || !!initial)
  const [peek, preview] = useState(null)
  const connected = !!src && (!src.input || src.shared || !!trial?.length)
  const picking = editing || !connected
  const back = () => preview(null)
  const cancel = () => {
    back()
    edit(false)
    if (initial || api.detail.pick) api.map(step, param)
  }
  useLayoutEffect(() => {
    if (inline && api.panel.body.current) api.panel.body.current.scrollTop = 0
  }, [editing, peek, inline])
  if (!inline) return <MappingEditor {...props} />
  if (!param)
    return (
      <div className="mapping116">
        <Origin116 {...props}>필요한 자료</Origin116>
        <div className="inputGroup116">
          <MappingEditor {...props} />
        </div>
      </div>
    )
  if (reusedInput(p, src))
    return (
      <div className="mapping116">
        <div className="title4">
          <h2>{inputName(op, param)}</h2>
        </div>
        <p>다른 작업에서 이 최초 입력을 사용 중입니다. 먼저 공유 연결을 확인하세요.</p>
        <button className="simpleLink4" onClick={api.transfers}>
          전달 목록 보기
          <ChevronRight />
        </button>
      </div>
    )
  const file = param.in === 'file',
    name = inputName(op, param)
  const refs = src?.files || (src?.result ? [src.result] : [])
  const direct = !file && !refs.length && !src?.join && !src?.table && !src?.shared
  const changeable =
    !direct ||
    canCombine(param) ||
    candidates(p, step).some((r) => accepts(p, op, param, r)) ||
    step.node.flow_inputs?.length
  const viewJson = () => api.exchange(step, 'request')
  return (
    <div className="mapping116">
      {peek ? (
        <CandidatePreview
          {...{ peek, back, p, lookup: props.lookup }}
          apply={() => (peek.active ? cancel() : apply({ refs: [peek.choice] }))}
        />
      ) : picking ? (
        <div className="picker4">
          <div className="title4">
            <h2>
              {name}
              {connected ? ' 변경' : file ? ' 선택' : ' 입력'}
            </h2>
            <i />
            {connected && (
              <button className="outline4" onClick={cancel}>
                취소
              </button>
            )}
          </div>
          <MappingEditor {...props} preview={preview} cancel={cancel} clear={null} />
        </div>
      ) : (
        <div className="selected4">
          <div className="title4">
            <h2>{name}</h2>
            <span className="tag4">{param.required ? '필수' : '선택'}</span>
            <i />
            {changeable && (
              <button className="outline4 switchSource" onClick={() => edit(true)}>
                <ArrowRightLeft />
                {file ? '파일 변경' : '출처 변경'}
              </button>
            )}
          </div>
          {refs.length ? (
            refs.map((source, i) => (
              <LinkedSource
                key={JSON.stringify(source)}
                {...{ p, api, lookup: props.lookup, source }}
                replace={(r) => apply({ refs: refs.map((old, j) => (j === i ? r : old)) })}
              />
            ))
          ) : src?.table || src?.shared ? (
            <div className="wait4">{inputText(p, src)}</div>
          ) : file ? (
            <>
              {trial.map((asset, i) => (
                <SourceLine
                  key={asset.id + ':' + i}
                  field={{ type: 'file', media_type: asset.media_type }}
                  name={asset.name}
                />
              ))}
              <p>직접 첨부한 파일은 이 탭에서만 사용해요. 게시 후에는 다시 첨부하세요.</p>
            </>
          ) : src?.join ? (
            <div className="wait4">{inputText(p, src)}</div>
          ) : (
            <div className="edit4">
              <h3>직접 입력</h3>
              <MappingEditor {...props} clear={null} directOnly />
            </div>
          )}
          {!file && (
            <section className="usage4">
              <h3>사용할 도구</h3>
              <button className="simpleLink4" onClick={() => api.apiInfo(step)}>
                <Wrench />
                {step.calls[0].title}
                <ChevronRight />
              </button>
            </section>
          )}
          <div className="under4">
            <button onClick={viewJson}>
              <FileInput />
              전송 데이터 보기
            </button>
            {clear && (
              <button className="remove4" onClick={clear}>
                <Unlink />
                {refs.length || src?.join || src?.table || src?.shared
                  ? '연결 해제'
                  : file
                    ? '첨부 해제'
                    : '입력값 지우기'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function canCombine(param) {
  return (
    param?.type === 'string' &&
    !param.prior &&
    !param.enum?.length &&
    !param.options?.length &&
    !param.format
  )
}

function MappingEditor({
  p,
  step,
  param,
  op,
  src,
  initial,
  trial,
  lookup,
  apply,
  clear,
  inline,
  preview,
  cancel,
  directOnly,
}) {
  const canJoin = canCombine(param)
  const [combine, setCombine] = useState(!!src?.join)
  const file = param?.in === 'file'
  const limit = file ? fixedFileCount(op) || (op.fileMode99 ? 1 : 3) : 1
  const [refs, set] = useState(initial ? [initial] : src?.files || (src?.result ? [src.result] : []))
  const available = candidates(p, step).filter((r) => !param || accepts(p, op, param, r))
  const defaultPrior = inline && src?.constant == null && !trial?.length && available.length > 0
  const [direct, mode] = useState(
    param ? !param.prior && !refs.length && !defaultPrior : !!initial?.label || !step.index,
  )
  const [label, setLabel] = useState(initial?.label || '')
  const [val, change] = useState((!param && initial?.constant) || (src?.constant ?? trial ?? ''))
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [multiple, setMultiple] = useState(refs.length > 1)
  const single = inline && param && !multiple
  const singleFile = file && limit === 1
  const needsMember =
    singleFile &&
    refs.some((r) => !r.selection && fieldFor(p, r)?.array && lookup(r)?.files?.[r.field]?.length > 1)
  const original = src?.files?.[0] || src?.result
  const edited = refs.length > 0 && !sameRef(refs[0], original)
  const showApply = !single || direct || edited
  const canClear = clear && (!inline || (!!src && (!src.input || trial?.length)) || (!param && initial))
  const select = (ref) => {
    if (!sameRef(ref, original)) apply({ refs: [ref] })
    else if (cancel) cancel()
    else set([ref])
  }
  const choices = [
    ...(step.node.flow_inputs || []).filter((r) => !param || accepts(p, op, param, r)),
    ...available,
  ]
  const unique = choices.filter((r, i) => choices.findIndex((t) => sameRef(t, r)) === i)
  const invalid = direct
    ? !param
      ? !label.trim() || !val.trim()
      : file
        ? !val.length
        : !!validateValue(param, val) || val === ''
    : !refs.length ||
      needsMember ||
      (file && duplicateFiles(refs)) ||
      refs.some(
        (r) =>
          r.selection &&
          (r.selection.by === 'name'
            ? !r.selection.name?.trim()
            : !Number.isInteger(r.selection.index) || r.selection.index < 0 || r.selection.index >= 12),
      )
  async function selectFiles(el) {
    wait(true)
    fail('')
    try {
      const list = [...el.files]
      if (!list.length || list.length > limit) throw Error('파일은 최대 ' + limit + '개까지 선택하세요.')
      change(await Promise.all(list.map((f) => register99(f, param.extensions, !op.fileMode99))))
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
      el.value = ''
    }
  }
  return (
    <>
      {!inline && param && (
        <p>
          <b>{inputName(op, param)}</b> · {param.type}
          {param.required ? ' · 필수' : ''}
          {file && httpFileInputs(op).some((f) => f.base64) ? ' · Base64' : ''}
        </p>
      )}
      {!directOnly && !param?.prior && (!param || unique.length || canJoin) ? (
        <div className="switch114 seg sourceTabs4">
          <button
            aria-pressed={!combine && direct}
            onClick={() => {
              setCombine(false)
              mode(true)
            }}
          >
            {file ? '직접 첨부' : '직접 입력'}
          </button>
          <button
            aria-pressed={!combine && !direct}
            onClick={() => {
              setCombine(false)
              fail('')
              mode(false)
            }}
          >
            이전 작업
          </button>
          {canJoin && (
            <button aria-pressed={combine} onClick={() => setCombine(true)}>
              조합
            </button>
          )}
        </div>
      ) : null}
      {combine ? (
        <JoinEditor114 {...{ p, step, param, lookup, src, refs, apply, clear }} value={val} />
      ) : (
        <>
          {direct ? (
            !param ? (
              <>
                <label>
                  입력 이름
                  <input maxLength={64} value={label} onChange={(e) => setLabel(e.target.value)} />
                </label>
                <label>
                  입력값
                  <input
                    value={val}
                    maxLength={1000}
                    onChange={(e) => change(e.target.value)}
                    placeholder="예) EQ-0007"
                  />
                </label>
                <small>값은 절차에 저장됩니다. API 요청 항목과 연결한 뒤 전송합니다.</small>
              </>
            ) : file ? (
              <>
                <label className="attach4">
                  <Paperclip />
                  <strong>파일 선택</strong>
                  <input
                    aria-label="파일 첨부"
                    type="file"
                    multiple={limit > 1}
                    onChange={(e) => selectFiles(e.target)}
                  />
                </label>
                {Array.isArray(val) && val.map((f) => <span key={f.id}>{f.name}</span>)}
                <small>
                  여기서 선택한 원본은 이 탭의 API 실행에만 사용합니다. 게시 후에는 다시 첨부하세요.
                </small>
              </>
            ) : (
              <>
                <ParamValue p={param} value={val} onChange={change} />
                <small>절차에 저장되므로 비밀번호나 인증 키는 입력하지 마세요.</small>
              </>
            )
          ) : single ? (
            <>
              <Sources116 {...{ p, preview, lookup, unique, select, set, singleFile }} source={refs[0]} />
              {limit > 1 && unique.length > 0 && (
                <button className="multi116" onClick={() => setMultiple(true)}>
                  <Plus /> 여러 파일 연결
                </button>
              )}
            </>
          ) : (
            <>
              {!unique.length && <p>연결할 수 있는 앞 작업의 산출물이 없습니다.</p>}
              {refs.map((r, i) => {
                const f = fieldFor(p, r)
                return (
                  <div key={i} className="selection114">
                    <div>
                      <b>{displayRef(p, r)}</b>
                      <button aria-label="선택 취소" onClick={() => set(refs.filter((_, j) => j !== i))}>
                        <X />
                      </button>
                    </div>
                    {f?.array && isFile(f) && (
                      <SelectMember
                        field={f}
                        r={r}
                        files={lookup(r)?.files?.[r.field] || []}
                        set={(selection) =>
                          set(
                            refs.map((t, j) =>
                              i !== j
                                ? t
                                : {
                                    job_id: t.job_id,
                                    connection_id: t.connection_id,
                                    field: t.field,
                                    ...(selection ? { selection } : {}),
                                  },
                            ),
                          )
                        }
                      />
                    )}
                  </div>
                )
              })}
              {file && duplicateFiles(refs) && <p role="alert">같은 파일을 두 번 연결할 수 없습니다.</p>}
              {limit > 1 && <small>최대 {limit}개까지 선택한 순서대로 보냅니다.</small>}
              {inline && multiple && refs.length <= 1 && (
                <button className="multi116" onClick={() => setMultiple(false)}>
                  한 개만 선택
                </button>
              )}
              {unique.map((r, i) => (
                <button
                  key={i}
                  className="choice114"
                  aria-pressed={refs.some((t) => sameRef(t, r))}
                  disabled={limit > 1 && refs.length >= limit && !refs.some((t) => sameRef(t, r))}
                  onClick={() =>
                    set(
                      limit === 1
                        ? [r]
                        : refs.some((t) => sameRef(t, r))
                          ? refs.filter((t) => !sameRef(t, r))
                          : [...refs, r],
                    )
                  }
                >
                  <TypeIcon field={fieldFor(p, r)} />
                  {displayRef(p, r)}
                  {refs.some((t) => sameRef(t, r)) && <Check />}
                </button>
              ))}
            </>
          )}
          {inline && direct && original && (
            <p>새 값을 적용하면 {p.byId.get(original.job_id)?.no} 작업과의 연결이 해제됩니다.</p>
          )}
          {error && <p role="alert">{error}</p>}
          {(showApply || canClear) && (
            <footer>
              {canClear && (
                <button onClick={clear}>
                  {inline && <Unlink />}
                  {inline && (src?.input || src?.constant != null || initial?.label)
                    ? '입력값 지우기'
                    : '연결 해제'}
                </button>
              )}
              {showApply && (
                <button
                  className="blue114"
                  disabled={busy || !!error || invalid}
                  onClick={() =>
                    apply(
                      direct
                        ? param
                          ? { value: val }
                          : { refs: [{ label: label.trim(), constant: val }] }
                        : { refs },
                    )
                  }
                >
                  적용
                </button>
              )}
            </footer>
          )}
        </>
      )}
    </>
  )
}

export function FilePreview({ asset, sourceLabel, base64 }) {
  if (asset.received && asset.run_id)
    return (
      <div className="receivedFiles114">
        <FileRow
          key={asset.id}
          file={asset}
          run={{ id: asset.run_id, mode: 'try' }}
          inline
          sourceLabel={sourceLabel}
          base64={base64}
        />
      </div>
    )
  return (
    <SheetFilePreview114
      key={asset.id}
      file={asset}
      localFile={getAsset99(asset)}
      sourceLabel={sourceLabel}
      base64={base64}
    />
  )
}

export function JSON114({ value }) {
  const text = typeof value === 'string' ? value : valueText(value)
  const [json, set] = useState(true)
  let data = value
  if (typeof value === 'string') {
    try {
      data = JSON.parse(value)
    } catch {
      /* A plain text response is a JSON string. */
    }
  }
  return (
    <>
      <div className="switch114">
        <button aria-pressed={json} onClick={() => set(true)}>
          JSON
        </button>
        <button aria-pressed={!json} onClick={() => set(false)}>
          텍스트
        </button>
      </div>
      <pre>{json ? JSON.stringify(data, null, 2) : text}</pre>
    </>
  )
}
