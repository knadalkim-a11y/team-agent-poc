import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  UserRound,
  LockKeyhole,
  Type,
  ListPlus,
  Eye,
  SlidersHorizontal,
  ClipboardList,
  ClipboardPaste,
  Undo2,
  Plus,
  Braces,
  Maximize2,
  KeyRound,
  Trash2,
  FileText,
  Upload,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  ArrowLeft,
  ArrowRight,
  Link2,
  FilePlus2,
  FileCode2,
  ShieldCheck,
  TextCursorInput,
  Pencil,
  Settings2,
  Layers3,
  Inbox,
  RotateCcw,
  Check,
} from 'lucide-react'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/noto-sans-kr/wght.css'
import logo from '@app/logo.svg'
import { Select, Modal, IconButton, Code, CopyText, JsonEditor } from '../109-3-unified/ui.jsx'
import { indentParams } from '../109-3-unified/paramDraft.js'
import { choicesFor } from '../109-3-unified/jsonBindings3.mjs'
import {
  isMime,
  fromSpec,
  renameHeader,
  personalTypes,
  schemes,
  changeTarget,
  enterHeaderValue,
  changeSource,
  addItem,
  formatFor,
  removeItem,
  setFormat,
  kinds,
  isJson,
  newHeader,
  draft,
  active,
  group,
  body,
  bindings,
  updateJSON,
  inputList,
  compile,
  echo,
} from './dual6.mjs'
import { ImportDialog } from './ImportDialog.jsx'
import { TokenDialog } from './TokenDialog.jsx'
import { requestJSON, requestHTTP } from './views6.mjs'
import '../109-3-unified/screen.css'
import '../109-4-unified/screen.css'
import '../109-5-unified/screen.css'
import './screen.css'

const labels = {
  multi: 'multipart/form-data',
  json: 'application/json',
  url: 'application/x-www-form-urlencoded',
  text: 'text/plain',
  binary: 'application/octet-stream',
  none: '없음',
}
const sources = { fixed: '항상 같은 값', user: '실행 시 입력' }
const options = (obj) =>
  Object.entries(obj).map(([k, v]) => (
    <option key={k} value={k}>
      {v}
    </option>
  ))
function Problem({ error }) {
  return error ? <p role="alert">{error}</p> : null
}
function Block({ title, children, tools, count, Icon }) {
  const [open, set] = useState(true)
  return (
    <section className="paper block" aria-label={title}>
      <header>
        <h2>
          <button
            onClick={() => set(!open)}
            aria-expanded={open}
            aria-label={title + (open ? ' 접기' : ' 펼치기')}
          >
            <Icon />
            {title}
            {count != null && <span className="counter">{count}</span>}
            {open ? <ChevronDown /> : <ChevronRight />}
          </button>
        </h2>
        {open && tools}
      </header>
      <div className="inside" hidden={!open}>
        {children}
      </div>
    </section>
  )
}
function RowActions({ name, remove }) {
  return (
    <IconButton label={name + ' 삭제'} onClick={remove}>
      <Trash2 />
    </IconButton>
  )
}
function Authentication({ d, patch, errors, checked }) {
  const [edit, show] = useState(false)
  const service = d.service,
    ready = !!service?.value
  const action = ready ? '서비스 토큰 변경' : '서비스 토큰 등록'
  return (
    <Block
      title="인증"
      Icon={ShieldCheck}
      tools={
        ready ? (
          <span className="flag linked">
            <CircleCheck />
            연결됨
          </span>
        ) : service ? (
          <small>{service.optional ? '선택 사항' : '연결 필요'}</small>
        ) : (
          <button className="add" onClick={() => show(true)}>
            <Plus />
            서비스 토큰 등록
          </button>
        )
      }
    >
      {service ? (
        <div className="serviceRow">
          <div>
            <span>사용 범위</span>
            <strong className="serviceType">
              <ShieldCheck />
              서비스 공용
            </strong>
          </div>
          <div>
            <span>인증 방식</span>
            <strong>{schemes[service.scheme]}</strong>
            {service.scheme === 'api' && <small>{service.name}</small>}
          </div>
          <div className="serviceSecret">
            <span>서비스 토큰</span>
            <button
              className={'box manageToken' + (ready ? '' : ' waiting')}
              aria-label={action}
              onClick={() => show(true)}
            >
              {ready ? (
                <>
                  <LockKeyhole />
                  <span className="dots">••••••••</span>
                  <b>변경</b>
                </>
              ) : (
                <>
                  <KeyRound />
                  토큰 등록
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <p className="emptyHeader">서비스 토큰이 필요한 API라면 여기에 등록하세요.</p>
      )}
      {service && <Problem error={checked && errors[service.id]} />}
      {edit && (
        <TokenDialog
          d={d}
          base
          close={() => show(false)}
          apply={(v) => {
            patch(v)
            show(false)
          }}
        />
      )}
    </Block>
  )
}

function Headers({ d, change, errors, checked }) {
  const [dialog, edit] = useState(null)
  const rows = d.headers
  function add() {
    const row = newHeader()
    change([...rows, row])
    requestAnimationFrame(() => document.getElementById('header-' + row.id)?.focus())
  }
  return (
    <Block
      title="헤더"
      count={rows.length || null}
      Icon={ClipboardList}
      tools={
        <div className="headerTools">
          <button className="add authPlus" onClick={() => edit({})}>
            <UserRound />
            개인 토큰 추가
          </button>
          <button className="add" onClick={add}>
            <Plus />
            헤더 추가
          </button>
        </div>
      }
    >
      {!rows.length ? (
        <p className="emptyHeader">개인 포털 토큰이나 추가로 보낼 헤더를 설정하세요.</p>
      ) : (
        <>
          <div className="row labels">
            <span>헤더 이름</span>
            <span>입력 방식</span>
            <span>값</span>
          </div>
          {rows.map((f, i) => {
            const n = '헤더 ' + (i + 1),
              token = f.source === 'token',
              user = f.source === 'user'
            const update = (next) => change(rows.map((h) => (h === f ? next : h)))
            const error = errors[f.id]
            const locked = f.declared && !f.optional
            return (
              <div className="unit" key={f.id}>
                <div className="row">
                  <input
                    id={'header-' + f.id}
                    autoComplete="off"
                    spellCheck="false"
                    aria-label={n + ' 이름'}
                    readOnly={!!f.declared}
                    placeholder={token ? '인증 헤더 이름' : '예) Accept-Language'}
                    value={f.name}
                    onChange={(e) => update(renameHeader(d, f, e.target.value))}
                  />
                  {isMime(f.name) ? (
                    <>
                      <span className="rowKind">
                        <Link2 />
                        바디와 연동
                      </span>
                      <span className="linkedMime">
                        {active(d) === 'none' ? '바디 없음' : labels[active(d)]}
                      </span>
                    </>
                  ) : token ? (
                    <>
                      <span className="rowKind privateType">
                        <UserRound />
                        개인별
                      </span>
                      <button
                        className={'box manageToken' + (f.value ? '' : ' waiting')}
                        aria-label={n + (f.value ? ' 개인 토큰 변경' : ' 개인 토큰 등록')}
                        onClick={() => edit({ row: f })}
                      >
                        {f.value ? (
                          <>
                            <LockKeyhole />
                            <span>{personalTypes[f.value]}</span>
                            <b>변경</b>
                          </>
                        ) : (
                          <>
                            <KeyRound />
                            개인 토큰 등록
                          </>
                        )}
                      </button>
                    </>
                  ) : (
                    <>
                      <Select
                        title={n + ' 입력 방식'}
                        value={f.source}
                        onChange={(v) => update(changeSource(f, v))}
                      >
                        {options(sources)}
                      </Select>
                      <input
                        aria-label={n + ' 값'}
                        placeholder={user ? '시험 호출용 값' : f.optional ? '선택 입력' : '항상 보낼 값'}
                        autoComplete="off"
                        spellCheck="false"
                        value={f.value}
                        onChange={(e) => update(enterHeaderValue(f, e.target.value))}
                      />
                    </>
                  )}
                  {locked ? (
                    <span className="requiredHeader">필수</span>
                  ) : (
                    <RowActions name={n} remove={() => change(rows.filter((h) => h !== f))} />
                  )}
                </div>
                {user && (
                  <p className="rowNote">
                    실행할 때마다 사용자에게 묻습니다. 여기 넣은 값은 시험 호출에만 씁니다.
                  </p>
                )}
                {token && !f.value && !checked && !f.optional && !error?.includes('이미') && (
                  <p className="rowNote">이 헤더에는 실행할 사람의 개인 토큰이 필요합니다.</p>
                )}
                <Problem
                  error={
                    checked || (f.name && (f.value || !/값을 입력|토큰을 등록/.test(error))) ? error : ''
                  }
                />
              </div>
            )
          })}
        </>
      )}
      {dialog && (
        <TokenDialog
          d={d}
          row={dialog.row}
          close={() => edit(null)}
          apply={(v) => {
            change(v.headers)
            edit(null)
          }}
        />
      )}
    </Block>
  )
}

function FilePick({ name, file, choose, user = false }) {
  const [error, warn] = useState('')
  const ref = useRef()
  const files = (list) => {
    if (list.length > 1) return warn('한 항목에 파일 한 개를 선택하세요.')
    warn('')
    if (list[0]) choose(list[0].name)
  }
  return (
    <div className="pick">
      <input
        aria-label={name + ' 파일 선택'}
        hidden
        type="file"
        ref={ref}
        onChange={(e) => {
          files(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        className="box pickBtn"
        onClick={() => ref.current.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          files(e.dataTransfer.files)
        }}
      >
        {file ? <FileText /> : <Upload />}
        <span>{file || (user ? '파일 선택' : '시험 파일 선택')}</span>
        {file && <b>바꾸기</b>}
      </button>
      <Problem error={error} />
      {user && !file && (
        <button type="button" className="link" onClick={() => choose('sample.pdf')}>
          예시 파일 사용
        </button>
      )}
    </div>
  )
}

function Connections({ model, update }) {
  return (
    <div className="bindingList">
      {model.rows.length === 0 ? (
        <small>JSON 원문에 항목을 입력하면 여기에서 값을 연결할 수 있습니다.</small>
      ) : (
        model.rows.map((r) => {
          const patch = (v) => update(model.rows.map((row) => (row === r ? { ...r, ...v } : row)))
          return (
            <div key={r.id} className="binding">
              <code title={r.label}>{r.label}</code>
              {r.type === 'null' ? (
                <span>항상 같은 값</span>
              ) : (
                <Select
                  title={r.label + ' 값의 출처'}
                  value={r.source}
                  onChange={(v) => patch({ source: v })}
                >
                  <option value="fixed">항상 같은 값</option>
                  <option value="user">실행 시 입력</option>
                  <option value="prior">이전 작업 결과</option>
                </Select>
              )}
              {r.source === 'prior' ? (
                <Select
                  title={r.label + ' 이전 작업 결과'}
                  value={r.link}
                  onChange={(link) => patch({ link })}
                >
                  {choicesFor(r).map((c) => (
                    <option value={c.id} key={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              ) : r.source === 'user' ? (
                <input
                  aria-label={r.label + ' 표시 이름'}
                  placeholder={r.label}
                  value={r.alias || ''}
                  onChange={(e) => patch({ alias: e.target.value })}
                />
              ) : (
                <code title={String(r.value)}>{JSON.stringify(r.value)}</code>
              )}
            </div>
          )
        })
      )}
      {model.rows.some((r) => r.source === 'user') && (
        <small>실행 시 입력을 선택하면 마지막 칸에 사용자에게 보여 줄 이름을 적을 수 있습니다.</small>
      )}
    </div>
  )
}

function JSONInput({ f, update, inline = false }) {
  const [wide, enlarge] = useState(false),
    [mapping, map] = useState(false),
    [warning, warn] = useState('')
  let model,
    issue = ''
  try {
    model = bindings(f)
  } catch (e) {
    issue = e.message.includes('등록한 토큰')
      ? '인증 정보는 헤더의 ‘인증 추가’에서 연결하세요.'
      : e.message
  }
  const total = model?.rows.filter((r) => r.source !== 'fixed').length
  function edit(value) {
    update(updateJSON(f, value))
    warn('')
  }
  function pretty() {
    if (issue) return warn(issue)
    const text = indentParams(f.value)
    if (text.length > 4096) return warn('들여쓰기 후 4,096자를 넘어 원문을 유지했습니다.')
    edit(text)
  }
  const editor = (expanded = false) => (
    <JsonEditor expanded={expanded} value={f.value} onChange={(e) => edit(e.target.value)} />
  )
  return (
    <div className={'jsonArea' + (inline ? ' inline' : '')}>
      <div className="jsonTools">
        <div className="tabs">
          <button aria-pressed={!mapping} onClick={() => map(false)}>
            JSON 원문
          </button>
          <button
            aria-pressed={mapping}
            onClick={() => {
              if (issue) return warn(issue)
              map(true)
            }}
          >
            <Link2 />값 연결{total ? ' ' + total : ''}
          </button>
        </div>
        {!mapping && (
          <div className="actions">
            <button className="link" onClick={pretty}>
              <Braces />
              들여쓰기
            </button>
            <IconButton label="JSON 확대" onClick={() => enlarge(true)}>
              <Maximize2 />
            </IconButton>
          </div>
        )}
      </div>
      {mapping && model ? (
        <Connections model={model} update={(rows) => update({ ...f, rows })} />
      ) : (
        editor()
      )}
      <Problem error={warning} />
      {wide && (
        <Modal title={(f.name ? f.name + ' · ' : '') + 'JSON 원문'} close={() => enlarge(false)}>
          <div className="large">{editor(true)}</div>
          <Problem error={warning || issue} />
          <footer>
            <button className="link" onClick={pretty}>
              <Braces />
              들여쓰기
            </button>
            {!issue && <CopyText name="JSON" text={f.value} />}
            <button className="primary" onClick={() => enlarge(false)}>
              완료
            </button>
          </footer>
        </Modal>
      )}
    </div>
  )
}

function PlainInput({ name, f, update, big = false }) {
  const [open, toggle] = useState(false)
  const user = f.source === 'user',
    Tag = big ? 'textarea' : 'input'
  return (
    <div className="literal">
      <div className="inlineText">
        <Tag
          aria-label={name + ' 값'}
          placeholder={user ? '실행 전 시험값' : '값 입력'}
          value={f.value}
          onChange={(e) => update({ ...f, value: e.target.value })}
        />
        <IconButton label={name + ' 값의 출처'} onClick={() => toggle(!open)}>
          {user ? <TextCursorInput className="blue" /> : <Settings2 />}
        </IconButton>
      </div>
      {open && (
        <div className="choice">
          <Select
            title={name + ' 출처 선택'}
            value={f.source}
            onChange={(source) => {
              update(changeSource(f, source))
              toggle(false)
            }}
          >
            <option value="fixed">항상 같은 값</option>
            <option value="user">실행 시 입력</option>
          </Select>
        </div>
      )}
    </div>
  )
}

function FormRow({ f, n, change, remove, issue, checked, allowFile }) {
  const [edit, toggle] = useState(() => isJson(f.type) && !f.value)
  const json = isJson(f.type)
  function setType(type) {
    change({ ...f, type })
  }
  const total = f.rows.filter((r) => r.source !== 'fixed').length
  const name = '항목 ' + n
  return (
    <div className="unit">
      <div className={'row' + (allowFile ? '' : ' narrow')}>
        <input
          id={'field-' + f.id}
          aria-label={name + ' 이름'}
          placeholder={
            json
              ? '예) params'
              : f.type === 'file'
                ? '예) file'
                : allowFile
                  ? '예) timeoutSeconds'
                  : '필드명'
          }
          value={f.name}
          autoComplete="off"
          spellCheck="false"
          onChange={(e) => change({ ...f, name: e.target.value })}
        />
        {allowFile &&
          (json ? (
            <Select title={name + ' 형식'} value={f.type} onChange={setType}>
              {options({ json: kinds.json, part: kinds.part })}
            </Select>
          ) : (
            <span className="rowKind">
              {f.type === 'file' ? <FileText /> : <Type />}
              {f.type === 'file' ? '파일' : '일반값'}
            </span>
          ))}
        {f.type === 'file' ? (
          <FilePick name={name} file={f.value} choose={(value) => change({ ...f, value })} />
        ) : json ? (
          <button
            className={'box jsonTrigger' + (edit ? ' active' : '')}
            aria-expanded={edit}
            aria-label={(f.name || name) + ' JSON 편집'}
            onClick={() => toggle(!edit)}
          >
            <Braces />
            <span>
              {f.value.trim() === '{}' || !f.value.trim()
                ? 'JSON 입력'
                : total
                  ? total + '개 연결됨'
                  : f.value.trim().replace(/\s+/g, ' ')}
            </span>
            {edit ? <ChevronDown /> : <Pencil />}
          </button>
        ) : (
          <PlainInput name={name} f={f} update={change} />
        )}
        <RowActions name={name} remove={remove} />
      </div>
      {json && !f.name.trim() && !!f.value && (
        <p className="rowNote">명세서에서 JSON을 받는 항목의 이름을 입력하세요.</p>
      )}
      {json && edit && (
        <>
          <p className="jsonTip">
            {f.type === 'json'
              ? 'JSON을 그대로 붙여 넣으세요. 보낼 때 문자열로 변환합니다.'
              : '이 항목을 application/json 형식으로 보냅니다.'}
          </p>
          <JSONInput inline f={f} update={change} />
        </>
      )}
      <Problem error={checked || (f.name && f.value) ? issue : ''} />
    </div>
  )
}

const types = {
  multi: '파일이나 여러 항목을 함께 보내기',
  json: 'JSON 하나 보내기',
  url: '이름과 값으로 된 폼 보내기',
  text: '텍스트 그대로 보내기',
  binary: '파일 원본만 보내기',
  none: '바디 없이 보내기',
}
function FormatDialog({ d, apply, close }) {
  const [next, pick] = useState(d.format)
  return (
    <Modal title="전송 형식 변경" close={close}>
      <div className="formatPanel">
        <p>명세서에 지정된 Content-Type이 있다면 같은 형식을 선택하세요.</p>
        {Object.entries(types).map(([key, title]) => (
          <label className="typeRadio" key={key}>
            <input
              type="radio"
              name="format"
              value={key}
              checked={key === next}
              onChange={() => pick(key)}
            />
            <span>
              {title}
              <small>
                {labels[key]}
                {d.specType === key ? ' · OpenAPI 명세' : ''}
              </small>
            </span>
          </label>
        ))}
        <p>형식별로 작성한 내용은 이 화면에 남아 있습니다. 선택한 형식의 내용만 보냅니다.</p>
      </div>
      <footer>
        <button className="link" onClick={close}>
          취소
        </button>
        <button className="primary" onClick={() => apply(setFormat(d, next))}>
          적용
        </button>
      </footer>
    </Modal>
  )
}
const additions = [
  ['file', '파일 추가', Upload],
  ['json', 'JSON 추가', Braces],
  ['text', '일반값 추가', Type],
]

function Body({ d, patch, errors, checked }) {
  const [dialog, open] = useState('')
  const format = active(d),
    rows = body(d),
    solo = rows[0],
    key = group(d)
  const isList = format === 'multi' || format === 'url'
  const list = (items) => patch({ [key]: items })
  const remove = (f) => patch(removeItem(d, f.id))
  const close = () => open('')
  const apply = (next) => {
    patch(next)
    close()
  }
  function add(type) {
    const next = addItem(d, type)
    apply(next)
    requestAnimationFrame(() => {
      const f = next[next.format === 'url' ? 'urlform' : next.format].at(-1)
      const input =
        document.getElementById('field-' + f.id) ||
        document.querySelector('div:not([hidden]) > main.workspace .rawInput')
      input?.focus()
      if (f.name) input?.select()
    })
  }
  function prepare(type) {
    if (d.mode !== 'auto' && formatFor(d, type) !== format) open(type)
    else add(type)
  }
  if (d.method === 'GET') return null
  const origin = d.mode === 'spec' ? 'OpenAPI 명세' : d.mode === 'auto' ? '자동' : '직접 지정'
  return (
    <Block title="바디" count={rows.length || null} Icon={Layers3}>
      {!rows.length && (
        <p className="startText">
          보낼 항목을 추가하세요. 파일과 JSON, 일반값을 한 번에 보낼 수 있습니다.
        </p>
      )}
      {isList && rows.length > 0 && (
        <>
          <div className={'row labels' + (format === 'url' ? ' narrow' : '')}>
            <span>항목 이름</span>
            {format === 'multi' && <span>데이터 형식</span>}
            <span>값</span>
          </div>
          {rows.map((f, i) => (
            <FormRow
              f={f}
              n={i + 1}
              key={f.id}
              allowFile={format === 'multi'}
              change={(v) => list(rows.map((r) => (r === f ? v : r)))}
              remove={() => remove(f)}
              issue={errors[f.id]}
              checked={checked}
            />
          ))}
        </>
      )}
      {solo && !isList && (
        <div className="singleEntry">
          <div className="soloTop">
            <strong>
              {
                { json: '명세서의 JSON 예시를 붙여 넣으세요.', binary: '파일 원본', text: '텍스트' }[
                  format
                ]
              }
            </strong>
            <RowActions name="바디 항목" remove={() => remove(solo)} />
          </div>
          {format === 'json' && <JSONInput key={solo.id} f={solo} update={(f) => list([f])} />}
          {format === 'binary' && (
            <FilePick name="파일 원본" file={solo.value} choose={(value) => list([{ ...solo, value }])} />
          )}
          {format === 'text' && <PlainInput big name="바디" f={solo} update={(f) => list([f])} />}
          <Problem error={(checked || solo.value) && errors[solo.id]} />
        </div>
      )}
      {rows.some((f) => f.type === 'file') && (
        <p className="rowNote fileHint">
          시험 파일은 이름만 표시합니다. 실행할 때는 사용자가 파일을 선택합니다.
        </p>
      )}
      <Problem error={checked && errors.body} />
      <div className={'addItems' + (!rows.length ? ' start' : '')}>
        {additions.map(([type, label, Icon]) => (
          <button key={type} className="outline" onClick={() => prepare(type)}>
            <Icon />
            {label}
            <Plus className="plus" />
          </button>
        ))}
      </div>
      <div className="formatLine">
        <span>전송 형식</span>
        <div aria-live="polite">
          {format === 'none' ? '바디 없음' : labels[format]}
          {(format !== 'none' || d.mode !== 'auto') && <b>{origin}</b>}
        </div>
        <button className="link" aria-label="전송 형식 변경" onClick={() => open('format')}>
          변경
        </button>
      </div>
      {dialog === 'format' ? (
        <FormatDialog d={d} close={close} apply={apply} />
      ) : (
        dialog && (
          <Modal title="전송 형식 확인" close={close}>
            <div className="switchPanel">
              <p>
                현재 {d.mode === 'spec' ? 'OpenAPI 명세에서 가져온' : '직접 지정한'} 형식은{' '}
                <strong>{labels[format]}</strong>입니다.
              </p>
              <p>
                이 항목을 추가하면 <strong>{labels[formatFor(d, dialog)]}</strong> 형식으로 바뀝니다.
                API가 이 형식을 받는지 확인하세요.
              </p>
            </div>
            <footer>
              <button className="link" onClick={close}>
                취소
              </button>
              <button className="primary" onClick={() => add(dialog)}>
                형식 변경 후 추가
              </button>
            </footer>
          </Modal>
        )
      )}
    </Block>
  )
}

function Outgoing({ request }) {
  const { headers, parts, format, content, address, method, pending = [] } = request
  if (!address && !headers.length && !parts.length && !pending.length)
    return (
      <div className="empty">
        <FileCode2 />
        <b>보낼 요청 미리보기</b>
        <small>입력한 주소와 헤더, 바디가 여기에 표시됩니다.</small>
      </div>
    )
  return (
    <div className="outgoing">
      {address && (
        <div className="previewUrl">
          <b>{method}</b>
          <code>{address}</code>
        </div>
      )}
      <h3>헤더</h3>
      <div className="pieces">
        {headers.length ? (
          headers.map((f) => (
            <div key={f.name} className="piece">
              <code>{f.name}</code>
              <span>
                {f.value}
                {f.auto && <b className="auto">자동</b>}
                {f.owner && (
                  <b className={'owner ' + f.owner}>{f.owner === 'service' ? '서비스 공용' : '개인별'}</b>
                )}
              </span>
            </div>
          ))
        ) : (
          <small>없음</small>
        )}
      </div>
      {format !== 'none' && !!parts.length && (
        <>
          <h3>바디</h3>
          {format === 'multi' ? (
            <div className="pieces">
              {parts.map((f, i) => (
                <div className="piece" key={i}>
                  <code>{f.name}</code>
                  <div>
                    {isJson(f.type) ? (
                      <>
                        <small>{kinds[f.type]}</small>
                        <Code text={f.value} />
                      </>
                    ) : (
                      <span>
                        {f.type === 'file' && <FileText size={15} />}
                        {f.value}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            content && <Code text={content} />
          )}
        </>
      )}
      <Missing request={request} />
    </div>
  )
}
function Missing({ request }) {
  const pending = request.pending ?? []
  if (pending.length)
    return (
      <div className="pending">
        <strong>시험 호출 전에 필요한 항목</strong>
        {pending.map(({ label, action }, i) => (
          <div key={i}>
            <code>{label}</code>
            <span>{action}</span>
          </div>
        ))}
      </div>
    )
  return Object.keys(request.errors).length ? (
    <p className="hint caution">입력이 끝난 항목만 표시합니다.</p>
  ) : null
}
const views = { json: 'JSON 보기', http: 'HTTP 원문', fields: '항목별' }
const viewNames = { json: '요청 JSON', http: 'HTTP 원문', body: '바디 원문', fields: '보낼 요청' }
function RequestView({ request, text, mode }) {
  if (mode === 'fields') return <Outgoing request={request} />
  if (!text)
    return (
      <div className="empty">
        <FileCode2 />
        <b>보낼 요청 미리보기</b>
        <small>
          {mode === 'http'
            ? '요청 주소를 입력하면 HTTP 예시가 표시됩니다.'
            : '입력한 주소와 헤더, 바디가 여기에 표시됩니다.'}
        </small>
        <Missing request={request} />
      </div>
    )
  const hint =
    mode === 'http'
      ? request.format === 'multi'
        ? 'HTTP 전송 예시입니다. 파일 내용과 일부 자동 헤더는 생략합니다.'
        : 'HTTP 전송 예시입니다. 일부 자동 헤더는 생략합니다.'
      : mode === 'body'
        ? '연결한 값을 적용한 JSON 바디 원문입니다.'
        : request.format === 'multi'
          ? '파일은 이름만 표시합니다. 실제 전송 형식은 multipart/form-data입니다.'
          : request.format === 'binary'
            ? '파일 원본을 보내는 요청입니다. 파일 이름만 표시합니다.'
            : ''
  return (
    <div className={'sourceView ' + mode}>
      {hint && <p className="sourceHint">{hint}</p>}
      <Code text={text} />
      <Missing request={request} />
    </div>
  )
}
function Inspector({ request, tab, select, answer, dirty, forward }) {
  const [wide, enlarge] = useState(false)
  const reply = tab === 'reply'
  const [view, setView] = useState('json')
  const jsonBody = request.format === 'json' && !!request.content
  const mode = view === 'body' && !jsonBody ? 'json' : view
  const text = reply
    ? answer
    : mode === 'http'
      ? requestHTTP(request)
      : mode === 'body'
        ? request.content
        : mode === 'json' && request.original
          ? requestJSON(request)
          : request.original
  const name = reply ? '응답 JSON 원문' : viewNames[mode]
  const content = reply ? (
    answer ? (
      <Code text={answer} />
    ) : (
      <div className="empty">
        <Inbox />
        <b>아직 응답이 없습니다</b>
        <small>시험 호출을 누르면 모의 응답이 표시됩니다.</small>
      </div>
    )
  ) : (
    <RequestView request={request} text={text} mode={mode} />
  )
  return (
    <section className="paper inspector" ref={forward} aria-label="요청과 응답">
      <header>
        <div className="tabs">
          <button aria-pressed={!reply} onClick={() => select('send')}>
            보낼 요청
          </button>
          <button aria-pressed={reply} onClick={() => select('reply')}>
            응답
          </button>
        </div>
        {reply && answer && (
          <span className={'flag ' + (dirty ? 'stale' : '')}>
            <Check />
            {dirty ? '이전 응답' : '예시 200 OK'}
          </span>
        )}
      </header>
      {!reply && (
        <div className="viewBar" role="group" aria-label="요청 표시 방식">
          {Object.entries(views).map(([id, label]) => (
            <button key={id} aria-pressed={id === mode} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
          {jsonBody && (
            <button
              className="onlyBody"
              aria-pressed={mode === 'body'}
              onClick={() => setView(mode === 'body' ? 'json' : 'body')}
            >
              바디 원문
            </button>
          )}
        </div>
      )}
      <div className="inspectorBody" key={reply ? 'reply' : mode}>
        {reply && answer && (
          <div className="subline">
            <span>JSON 원문</span>
            <small>
              {dirty ? '요청 변경됨 · 다시 시험하세요' : '입력한 요청을 돌려주는 예시입니다.'}
            </small>
          </div>
        )}
        {content}
      </div>
      {text && (
        <footer>
          <div className="safety">
            {(reply
              ? text.includes('••••••••')
              : mode !== 'body' && request.headers.some((h) => h.hidden)) && (
              <>
                <ShieldCheck />
                토큰 값 가림
              </>
            )}
          </div>
          <div className="actions">
            <CopyText text={text} name={name} />
            <IconButton label={name + ' 확대'} onClick={() => enlarge(true)}>
              <Maximize2 />
            </IconButton>
          </div>
        </footer>
      )}
      {wide && (
        <Modal title={name} close={() => enlarge(false)}>
          <div className="large">{content}</div>
          <footer>
            <CopyText text={text} name={name} />
            <button className="primary" onClick={() => enlarge(false)}>
              닫기
            </button>
          </footer>
        </Modal>
      )}
    </section>
  )
}

function Runner({ d, back }) {
  const [values, write] = useState({}),
    [error, warn] = useState(''),
    [done, set] = useState('')
  const fields = inputList(d)
  function submit(e) {
    e.preventDefault()
    const result = compile(d, values)
    const issue = Object.values(result.errors)[0]
    if (issue)
      return warn(
        issue +
          (Object.keys(result.errors).some((key) => !fields.some((f) => String(f.id) === key))
            ? ' 도구 등록 화면에서 설정을 확인하세요.'
            : ''),
      )
    warn('')
    set(echo(result))
  }
  return (
    <main className="runner">
      <button className="link" onClick={back}>
        <ArrowLeft />
        도구 등록으로
      </button>
      <div className="paper runCard">
        <h1>도구 실행 미리보기</h1>
        {done ? (
          <>
            <p className="ok">
              <CircleCheck />
              모의 실행을 마쳤습니다.
            </p>
            <details>
              <summary>응답 JSON 원문</summary>
              <Code text={done} />
            </details>
            <button
              className="outline"
              onClick={() => {
                write({})
                set('')
              }}
            >
              <RotateCcw />
              다시 입력
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            {!fields.length && <p className="hint">직접 입력할 항목이 없습니다.</p>}
            {fields.map((f) => {
              const value = values[f.id] ?? '',
                change = (v) => {
                  write({ ...values, [f.id]: v })
                  warn('')
                }
              const name = f.name || (f.type === 'file' ? '파일' : '바디')
              return (
                <div className="control" key={f.id}>
                  <span>
                    {name}
                    {f.optional ? ' (선택)' : ''}
                  </span>
                  {f.type === 'file' ? (
                    <FilePick name={name} file={value} choose={change} user />
                  ) : f.type === 'boolean' ? (
                    <Select title={name} value={value} onChange={change}>
                      <option value="">선택하세요</option>
                      <option value="true">예</option>
                      <option value="false">아니요</option>
                    </Select>
                  ) : (
                    <input
                      aria-label={name}
                      required={!f.optional}
                      value={value}
                      type={f.type === 'number' ? 'number' : 'text'}
                      step="any"
                      onChange={(e) => change(e.target.value)}
                      placeholder={name + ' 입력'}
                    />
                  )}
                </div>
              )
            })}
            <Problem error={error} />
            <button className="primary" type="submit">
              <Play />
              모의 실행
            </button>
          </form>
        )}
      </div>
    </main>
  )
}

function Parameters({ d, patch, checked, errors }) {
  if (!d.parameters.length) return null
  function change(f, values) {
    patch({ parameters: d.parameters.map((row) => (row === f ? { ...row, ...values } : row)) })
  }
  return (
    <Block title="파라미터" Icon={ListPlus} count={d.parameters.length}>
      {d.parameters.map((f) => (
        <div key={f.id} className="unit">
          <div className="paramLine">
            <span>
              <small>{f.place === 'path' ? '경로' : '쿼리'}</small>
              <b>{f.name}</b>
            </span>
            <Select
              title={f.name + ' 값의 출처'}
              value={f.source}
              onChange={(source) => change(f, changeSource(f, source))}
            >
              <option value="fixed">항상 같은 값</option>
              <option value="user">실행 시 입력</option>
            </Select>
            <input
              aria-label={f.name + ' 값'}
              value={f.value}
              placeholder={f.optional ? '선택 입력' : f.source === 'user' ? '시험값' : '필수 입력'}
              onChange={(e) => change(f, { value: e.target.value })}
            />
          </div>
          <Problem error={checked && errors[f.id]} />
        </div>
      ))}
    </Block>
  )
}

function Workspace({ example, changeExample, config, screen, imported, openSpec }) {
  const [d, save] = useState(() => draft(example))
  const [answer, show] = useState(() => (example ? echo(compile(d)) : ''))
  const [tab, select] = useState('send'),
    [dirty, flag] = useState(false),
    [checked, validate] = useState(false)
  const [previous, remember] = useState(null)
  useEffect(() => {
    if (!imported) return
    remember({ d, answer, tab, dirty, checked })
    save(fromSpec(imported))
    show('')
    select('send')
    flag(false)
    validate(false)
    window.scrollTo(0, 0)
  }, [imported])
  function undo() {
    save(previous.d)
    show(previous.answer)
    select(previous.tab)
    flag(previous.dirty)
    validate(previous.checked)
    remember(null)
  }
  const result = compile(d)
  const panel = useRef()
  function patch(v) {
    if (v.headers || 'service' in v) {
      show('')
      select('send')
    }
    save({ ...d, ...v })
    flag(true)
  }
  function ready() {
    validate(true)
    if (Object.keys(result.errors).length) {
      const workspace = panel.current.closest('.workspace')
      const invalid = (fields) => fields.some((f) => result.errors[f.id])
      const open = (name) => workspace.querySelector('button[aria-label="' + name + ' 펼치기"]')?.click()
      if (d.service && result.errors[d.service.id]) open('인증')
      if (invalid(d.parameters)) open('파라미터')
      if (invalid(d.headers)) open('헤더')
      if (invalid(body(d)) || result.errors.body) open('바디')
      requestAnimationFrame(() =>
        workspace.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' }),
      )
      return false
    }
    return true
  }
  function test() {
    if (!ready()) return
    show(echo(result))
    flag(false)
    select('reply')
    if (matchMedia('(max-width: 999px)').matches)
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }))
  }
  function preview() {
    try {
      inputList(d)
    } catch {
      ready()
      return
    }
    screen(false)
    window.scrollTo(0, 0)
  }
  const back = () => {
    screen(true)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <div className="topbar">
        <div className="topInner">
          <div className="brand">
            <img src={logo} width="29" height="29" alt="" />
            EES Workflow
          </div>
          <nav aria-label="화면 선택">
            <button aria-current={config ? 'page' : undefined} onClick={back}>
              <SlidersHorizontal />
              도구 등록
            </button>
            <button aria-current={!config ? 'page' : undefined} onClick={config ? preview : undefined}>
              <Eye />
              실행 화면
            </button>
          </nav>
          <span className="notice">109-6 시안 · 실제 저장·전송 없음</span>
        </div>
      </div>
      {config ? (
        <main className="workspace">
          <div className="heading">
            <h1>HTTP 도구 등록</h1>
            <button className="outline importAction" onClick={openSpec}>
              <ClipboardPaste />
              OpenAPI 붙여넣기
            </button>
            <div className="draftSwitch" role="group" aria-label="작성 방식">
              <button aria-pressed={!example} onClick={() => changeExample(false)}>
                <FilePlus2 />
                새로 작성
              </button>
              <button aria-pressed={example} onClick={() => changeExample(true)}>
                <FileCode2 />
                파일 업로드 예시
              </button>
            </div>
          </div>
          {previous && (
            <div className="applied" role="status">
              <span>
                <CircleCheck />
                {d.origin} 적용됨
              </span>
              <button className="link" onClick={undo}>
                <Undo2 />
                적용 취소
              </button>
            </div>
          )}
          <div className="addressLine">
            <div className="destination">
              <Select
                title="요청 방식"
                styleName={'verb ' + d.method}
                value={d.method}
                onChange={(method) => patch(changeTarget(d, { method }))}
              >
                {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
              <input
                aria-label="요청 주소"
                value={d.url}
                type="url"
                placeholder="API 요청 주소를 입력하세요"
                autoComplete="off"
                spellCheck="false"
                onChange={(e) => patch(changeTarget(d, { url: e.target.value }))}
              />
            </div>
            <button className="primary test" onClick={test}>
              <Play />
              시험 호출
            </button>
          </div>
          <Problem error={(checked || d.url) && result.errors.url} />
          <div className="layout">
            <div className="settings" key={d.origin || 'manual'}>
              <Authentication d={d} patch={patch} errors={result.errors} checked={checked} />
              <Parameters d={d} patch={patch} errors={result.errors} checked={checked} />
              <Headers
                d={d}
                errors={result.errors}
                checked={checked}
                change={(headers) => patch({ headers })}
              />
              <Body d={d} patch={patch} errors={result.errors} checked={checked} />
            </div>
            <Inspector
              forward={panel}
              request={result}
              answer={answer}
              tab={tab}
              select={select}
              dirty={dirty}
            />
          </div>
          <div className="end">
            <button className="outline" onClick={preview}>
              <Eye />
              실행 화면 미리보기
              <ArrowRight />
            </button>
          </div>
        </main>
      ) : (
        <Runner d={d} back={back} />
      )}
    </>
  )
}
function App() {
  const [example, set] = useState(location.hash !== '#new')
  const [config, screen] = useState(true)
  const [pasted, paste] = useState(null),
    [doc, accept] = useState(null)
  function apply(request) {
    accept(request)
    set(false)
    screen(true)
    paste(null)
  }
  return (
    <div
      onPaste={(e) => {
        if (!config || pasted !== null || e.target.closest('dialog')) return
        const raw = e.clipboardData.getData('text/plain')
        const looksLikeSpec =
          /(?:^|[,{\n])\s*["']?openapi["']?\s*:\s*["']?3\./i.test(raw) &&
          /(?:^|[,{\n])\s*["']?paths["']?\s*:/i.test(raw)
        if (looksLikeSpec) {
          e.preventDefault()
          paste(raw)
        }
      }}
    >
      {[true, false].map((sample) => (
        <div key={String(sample)} hidden={sample !== example}>
          <Workspace
            example={sample}
            imported={sample ? null : doc}
            openSpec={() => paste('')}
            changeExample={set}
            screen={screen}
            config={sample !== example || config}
          />
        </div>
      ))}
      {pasted !== null && <ImportDialog initial={pasted} close={() => paste(null)} apply={apply} />}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
