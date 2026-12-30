import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  Ellipsis,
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
import { needsToken, sensitive } from '../109-3-unified/headers3.mjs'
import { indentParams } from '../109-3-unified/paramDraft.js'
import { choicesFor } from '../109-3-unified/jsonBindings3.mjs'
import {
  isMime,
  missingExamples,
  addExamples,
  kinds,
  tokens,
  isJson,
  field,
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
} from './request4.mjs'
import { ImportDialog } from './ImportDialog.jsx'
import '../109-3-unified/screen.css'
import './screen.css'

const labels = {
  multi: 'multipart/form-data',
  json: 'application/json',
  url: 'application/x-www-form-urlencoded',
  text: 'text/plain',
  binary: 'application/octet-stream',
  none: '없음',
}
const sources = { fixed: '고정값', user: '사용자 입력', token: '등록한 토큰' }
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
function Headers({ rows, change, errors, checked, format, setFormat, get }) {
  return (
    <Block
      title="헤더"
      count={rows.length}
      Icon={ClipboardList}
      tools={
        <button className="add" onClick={() => change([...rows, newHeader()])}>
          <Plus />
          헤더 추가
        </button>
      }
    >
      {!rows.length ? (
        <button className="emptyLine" onClick={() => change([newHeader()])}>
          <Plus />
          명세서에 헤더가 있으면 추가하세요
        </button>
      ) : (
        <>
          <div className="row labels">
            <span>헤더 이름</span>
            <span>값의 출처</span>
            <span>값</span>
          </div>
          {rows.map((f, i) => {
            const n = '헤더 ' + (i + 1),
              token = f.source === 'token'
            const patch = (v) => change(rows.map((h) => (h === f ? { ...f, ...v } : h)))
            function nameChanged(name) {
              if (isMime(name)) patch({ name, source: 'fixed', value: '' })
              else if (needsToken(name) && !token) patch({ name, source: 'token', value: '' })
              else patch({ name })
            }
            const error =
              checked ||
              (f.name && f.value) ||
              (f.name && errors[f.id] && !/값을 입력|토큰’을 선택/.test(errors[f.id]))
                ? errors[f.id]
                : ''
            return (
              <div className="unit" key={f.id}>
                <div className="row">
                  <input
                    autoComplete="off"
                    spellCheck="false"
                    aria-label={n + ' 이름'}
                    placeholder="헤더 이름"
                    value={f.name}
                    onChange={(e) => nameChanged(e.target.value)}
                  />
                  {isMime(f.name) ? (
                    <>
                      <span className="autoType">
                        <Link2 size={15} />
                        바디와 연동
                      </span>
                      {get ? (
                        <span className="autoType">바디 없음</span>
                      ) : (
                        <Select title="Content-Type 값" value={format} onChange={setFormat}>
                          {format === 'choose' && (
                            <option value="choose" disabled>
                              전송 방식 선택
                            </option>
                          )}
                          {options(labels)}
                        </Select>
                      )}
                    </>
                  ) : (
                    <>
                      <Select
                        title={n + ' 값의 출처'}
                        value={f.source}
                        styleName={token ? 'withKey' : ''}
                        icon={token ? KeyRound : null}
                        onChange={(v) =>
                          patch({ source: v, value: token || v === 'token' ? '' : f.value })
                        }
                      >
                        {Object.entries(sources).map(([k, v]) => (
                          <option key={k} value={k} disabled={needsToken(f.name) && k !== 'token'}>
                            {v}
                          </option>
                        ))}
                      </Select>
                      {token ? (
                        <Select
                          title={n + ' 등록한 토큰'}
                          value={f.value}
                          onChange={(v) => patch({ value: v })}
                        >
                          <option value="">
                            {f.bearer
                              ? 'Bearer 토큰 선택'
                              : f.optional
                                ? '토큰 선택 (선택)'
                                : '토큰 선택'}
                          </option>
                          {options(f.bearer ? { bearer: tokens.bearer } : tokens)}
                        </Select>
                      ) : (
                        <input
                          aria-label={n + ' 값'}
                          placeholder={f.source === 'fixed' ? '헤더 값' : '시험값'}
                          autoComplete="off"
                          spellCheck="false"
                          value={f.value}
                          onChange={(e) => {
                            const value = e.target.value
                            patch(sensitive(value) ? { source: 'token', value: '' } : { value })
                          }}
                        />
                      )}
                    </>
                  )}
                  <RowActions name={n} remove={() => change(rows.filter((h) => h !== f))} />
                </div>
                <Problem error={error} />
              </div>
            )
          })}
        </>
      )}
    </Block>
  )
}

function FilePick({ name, file, choose, user = false }) {
  const ref = useRef()
  const files = (list) => {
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
        <span>{file || '파일 선택'}</span>
        {file && <b>바꾸기</b>}
      </button>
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
                <span>고정값</span>
              ) : (
                <Select
                  title={r.label + ' 값의 출처'}
                  value={r.source}
                  onChange={(v) => patch({ source: v })}
                >
                  <option value="fixed">고정값</option>
                  <option value="user">사용자 입력</option>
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
        <small>사용자 입력의 마지막 칸에는 실행할 때 보여 줄 이름을 적을 수 있습니다.</small>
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
    issue = e.message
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
              update({ ...f, source })
              toggle(false)
            }}
          >
            <option value="fixed">고정값</option>
            <option value="user">사용자 입력</option>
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
    const initial = isJson(type) && json ? f.value : ''
    change({ ...field(type, f.name, initial), id: f.id, rows: json && isJson(type) ? f.rows : [] })
    toggle(isJson(type))
  }
  const total = f.rows.filter((r) => r.source !== 'fixed').length
  const name = '항목 ' + n
  return (
    <div className="unit">
      <div className={'row' + (allowFile ? '' : ' narrow')}>
        <input
          id={'field-' + f.id}
          aria-label={name + ' 이름'}
          placeholder={json ? '예) params' : allowFile ? '예) timeoutSeconds' : '필드명'}
          value={f.name}
          autoComplete="off"
          spellCheck="false"
          onChange={(e) => change({ ...f, name: e.target.value })}
        />
        {allowFile && (
          <Select title={name + ' 형식'} value={f.type} onChange={setType}>
            {options({ text: kinds.text, json: kinds.json, part: kinds.part })}
          </Select>
        )}
        {json ? (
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

const secondary = {
  binary: ['파일 원본', 'application/octet-stream', FileText],
  url: ['폼 데이터', 'application/x-www-form-urlencoded', ListPlus],
  text: ['일반 텍스트', 'text/plain', Type],
}
function FormatChoices({ format, choose }) {
  const [opened, set] = useState(false)
  const other = Object.hasOwn(secondary, format)
  const option = (key, label, mime, Icon) => (
    <button
      key={key}
      type="button"
      aria-label={label}
      aria-pressed={key === format}
      onClick={() => {
        set(false)
        choose(key)
      }}
      className="methodTile"
    >
      <span className="symbol">
        <Icon />
      </span>
      <span className="tileWords">
        <b>{label}</b>
        <small>{mime}</small>
      </span>
      {key === format && <CircleCheck className="selected" />}
    </button>
  )
  return (
    <div className="formatChoices">
      <div className="explain">
        <span>
          명세서의 <strong>Content-Type</strong>에 맞춰 전송 방식을 선택하세요.
        </span>
        <button
          className="noBody"
          aria-pressed={format === 'none'}
          onClick={() => {
            set(false)
            choose('none')
          }}
        >
          {format === 'none' && <Check />}바디 없음
        </button>
      </div>
      <div className="methodTiles" role="group" aria-label="바디 전송 방식">
        {option('json', 'JSON 입력', 'application/json', Braces)}
        {option('multi', '파일 업로드', 'multipart/form-data', Upload)}
        <button
          type="button"
          className="methodTile other"
          aria-label="다른 방식"
          aria-pressed={other}
          aria-expanded={opened}
          onClick={() => set(!opened)}
        >
          <span className="symbol">
            <Ellipsis />
          </span>
          <span className="tileWords">
            <b>{other ? secondary[format][0] : '다른 방식'}</b>
            <small>{other ? '형식 변경' : '파일 원본 · 폼 · 텍스트'}</small>
          </span>
          <ChevronDown className={'arrow' + (opened ? ' up' : '')} />
        </button>
      </div>
      {opened && (
        <div className="secondChoices">
          {Object.entries(secondary).map(([k, args]) => option(k, ...args))}
        </div>
      )}
    </div>
  )
}

function UploadRow({ f, n, change, remove, error, binary = false }) {
  const ref = useRef()
  const [drag, dragging] = useState(false)
  const [problem, show] = useState('')
  function pick(files) {
    dragging(false)
    if (!files?.length) return
    if (files.length > 1) {
      show(
        binary
          ? '파일 원본은 한 개만 보낼 수 있습니다.'
          : '한 번에 하나씩 선택하세요. 파일을 더 보내려면 ‘파일 추가’를 누르세요.',
      )
      return
    }
    show('')
    change({ ...f, value: files[0].name })
  }
  return (
    <div className="uploadRow">
      <div className={'fileControls' + (binary ? ' binary' : '')}>
        {!binary && (
          <label className="wireName">
            파일 필드명
            <input
              id={'field-' + f.id}
              aria-label={'파일 ' + n + ' 필드명'}
              placeholder="예) file"
              value={f.name}
              autoComplete="off"
              spellCheck="false"
              onChange={(e) => change({ ...f, name: e.target.value })}
            />
          </label>
        )}
        <div className="fileArea">
          <input
            type="file"
            hidden
            ref={ref}
            aria-label={'시험 파일 ' + n + ' 선택'}
            onChange={(e) => {
              pick(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className={'dropTarget' + (drag ? ' dragging' : '') + (f.value ? ' hasFile' : '')}
            onClick={() => ref.current.click()}
            onDragOver={(e) => {
              e.preventDefault()
              dragging(true)
            }}
            onDragLeave={() => dragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              pick(e.dataTransfer.files)
            }}
          >
            {f.value ? (
              <>
                <FileText />
                <strong>{f.value}</strong>
                <b>바꾸기</b>
              </>
            ) : (
              <>
                <Upload />
                <b>시험 파일 선택</b>
                <span>또는 여기로 끌어 놓기</span>
              </>
            )}
          </button>
        </div>
        {remove && (
          <IconButton label={'파일 ' + n + ' 항목 삭제'} onClick={remove}>
            <Trash2 />
          </IconButton>
        )}
      </div>
      <Problem error={problem || error} />
    </div>
  )
}

function ExampleDialog({ rows, add, close }) {
  const missing = missingExamples(rows)
  return (
    <Modal title="파일과 함께 보낼 항목 예시" close={close}>
      <div className="exampleCopy">
        <p>
          명세서에 <code>file</code>, <code>params</code>, <code>timeoutSeconds</code>가 있을 때의
          예시입니다.
        </p>
        <dl>
          <dt>file</dt>
          <dd>시험 파일을 선택하세요. 파일 필드명은 명세서와 같게 입력합니다.</dd>
          <dt>params</dt>
          <dd>
            JSON 문자열을 선택하고 명세서의 JSON을 붙여 넣으세요. 따옴표로 한 번 더 감싸지 않아도 됩니다.
          </dd>
          <dt>timeoutSeconds</dt>
          <dd>문자열로 보낼 초 단위 값입니다. 예시값 60은 바꿀 수 있습니다.</dd>
        </dl>
        <small>작성해 둔 필드와 선택한 파일은 그대로 유지됩니다.</small>
      </div>
      <footer>
        <button className="link" onClick={close}>
          닫기
        </button>
        {!!missing.length && (
          <button className="primary" onClick={add}>
            예시 항목 추가
          </button>
        )}
      </footer>
    </Modal>
  )
}

function MultiBody({ rows, list, errors, checked }) {
  const files = rows.filter((r) => r.type === 'file'),
    extras = rows.filter((r) => r.type !== 'file')
  const [dialog, show] = useState(false)
  const replace = (f, v) => list(rows.map((r) => (r === f ? v : r)))
  const remove = (f) => list(rows.filter((r) => r !== f))
  function append(type) {
    const next = field(type)
    if (type === 'file') list([...files, next, ...extras])
    else list([...rows, next])
    requestAnimationFrame(() => document.getElementById('field-' + next.id)?.focus())
  }
  return (
    <div className="multiBody">
      <div className="fileSection">
        {files.map((f, i) => (
          <UploadRow
            key={f.id}
            f={f}
            n={i + 1}
            change={(v) => replace(f, v)}
            remove={() => remove(f)}
            error={(checked || f.value) && errors[f.id]}
          />
        ))}
        <div className="fileNote">
          <small>
            {!files.length
              ? '파일을 함께 보낼 수 있습니다.'
              : files.length >= 3
                ? '파일은 최대 3개까지 설정할 수 있습니다.'
                : '필드명은 명세서와 맞추세요. 실행할 때는 파일을 다시 선택합니다.'}
          </small>
          {files.length < 3 && (
            <button className="add" onClick={() => append('file')}>
              <Plus />
              파일 추가
            </button>
          )}
        </div>
      </div>
      <div className="extras">
        <div className="extrasHeading">
          <b>함께 보낼 항목</b>
          <button className="link examples" onClick={() => show(true)}>
            <FileCode2 />
            작성 예시
          </button>
        </div>
        {!!extras.length && (
          <div className="row labels">
            <span>필드명</span>
            <span>형식</span>
            <span>값</span>
          </div>
        )}
        {extras.map((f, i) => (
          <FormRow
            key={f.id}
            f={f}
            n={i + 1}
            allowFile
            change={(v) => replace(f, v)}
            remove={() => remove(f)}
            issue={errors[f.id]}
            checked={checked}
          />
        ))}
        <div className="more choices">
          <button className="soft" onClick={() => append('text')}>
            <Plus />
            문자열 추가
          </button>
          <button className="soft" onClick={() => append('json')}>
            <Plus />
            JSON 문자열 추가
          </button>
        </div>
      </div>
      {dialog && (
        <ExampleDialog
          rows={rows}
          add={() => {
            list(addExamples(rows))
            show(false)
          }}
          close={() => show(false)}
        />
      )}
    </div>
  )
}
function Body({ d, patch, errors, checked }) {
  const format = active(d),
    key = group(d),
    rows = body(d)
  const list = (rows) => patch({ [key]: rows })
  const solo = rows[0]
  if (d.method === 'GET') return null
  return (
    <Block title="바디" Icon={Layers3} tools={<span className="bodyTag">API에 보낼 데이터</span>}>
      <FormatChoices
        format={format}
        choose={(format) => {
          if (format !== d.format) patch({ format })
        }}
      />
      {format === 'none' && <p className="guide">요청 바디 없이 보냅니다.</p>}
      {format === 'json' && (
        <div className="singleBody">
          <p className="guide">
            명세서의 요청 예시를 붙여 넣으세요. 매번 달라지는 값은 <b>값 연결</b>에서 지정합니다.
          </p>
          <JSONInput key={solo.id} f={solo} update={(f) => list([f])} />
        </div>
      )}
      {format === 'multi' && <MultiBody rows={rows} list={list} errors={errors} checked={checked} />}
      {format === 'binary' && (
        <div className="singleBody">
          <p className="guide">
            파일 한 개를 바디 전체로 보냅니다. 필드명과 추가 항목은 사용하지 않습니다.
          </p>
          <UploadRow f={solo} n={1} binary change={(f) => list([f])} />
        </div>
      )}
      {format === 'url' && (
        <div className="singleBody">
          <p className="guide">명세서의 폼 필드명과 값을 한 줄에 하나씩 입력하세요.</p>
          <div className="row labels narrow">
            <span>필드명</span>
            <span>값</span>
          </div>
          {rows.map((f, i) => (
            <FormRow
              key={f.id}
              f={f}
              n={i + 1}
              change={(v) => list(rows.map((r) => (r === f ? v : r)))}
              remove={() => list(rows.filter((r) => r !== f))}
              issue={errors[f.id]}
              checked={checked}
            />
          ))}
          <div className="more">
            <button className="add" onClick={() => list([...rows, field()])}>
              <Plus />
              항목 추가
            </button>
          </div>
        </div>
      )}
      {format === 'text' && (
        <div className="singleBody">
          <p className="guide">본문에 보낼 텍스트를 그대로 입력하세요.</p>
          <PlainInput name="바디" big f={solo} update={(f) => list([f])} />
        </div>
      )}
      {['text', 'json', 'binary'].includes(format) && (checked || solo?.value) && (
        <Problem error={errors[solo.id]} />
      )}
      <Problem error={checked && errors.body} />
    </Block>
  )
}

function Outgoing({ request }) {
  const { headers, parts, format, content, errors, address, method, pending = [] } = request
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
              </span>
            </div>
          ))
        ) : (
          <small>없음</small>
        )}
      </div>
      {format !== 'none' && (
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
      {pending.length ? (
        <div className="pending">
          <strong>시험 호출 전에 선택하세요</strong>
          {pending.map(({ label, action }, i) => (
            <div key={i}>
              <code>{label}</code>
              <span>{action}</span>
            </div>
          ))}
        </div>
      ) : (
        Object.keys(errors).length > 0 && <p className="hint caution">입력이 끝난 항목만 표시합니다.</p>
      )}
    </div>
  )
}
function Inspector({ request, tab, select, answer, dirty, forward }) {
  const [wide, enlarge] = useState(false)
  const reply = tab === 'reply'
  const text = reply ? answer : request.original
  const name = reply ? '응답 JSON 원문' : '보낼 요청'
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
    <Outgoing request={request} />
  )
  return (
    <section className="paper inspector" ref={forward} aria-label="요청과 응답">
      <header>
        <div className="tabs">
          <button aria-pressed={reply} onClick={() => select('reply')}>
            응답
          </button>
          <button aria-pressed={!reply} onClick={() => select('send')}>
            보낼 요청
          </button>
        </div>
        {reply && answer && (
          <span className={'flag ' + (dirty ? 'stale' : '')}>
            <Check />
            {dirty ? '이전 응답' : '예시 200 OK'}
          </span>
        )}
      </header>
      <div className="inspectorBody">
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
            {!reply && request.headers.some((h) => h.hidden) && (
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
    if (issue) return warn(issue)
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
            <button className="outline" onClick={() => set('')}>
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
                  <span>{name}</span>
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
                      required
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
              onChange={(source) => change(f, { source })}
            >
              <option value="fixed">고정값</option>
              <option value="user">사용자 입력</option>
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
  const [tab, select] = useState('reply'),
    [dirty, flag] = useState(false),
    [checked, validate] = useState(false)
  const [previous, remember] = useState(null)
  useEffect(() => {
    if (!imported) return
    remember({ d, answer, tab, dirty, checked })
    save(imported)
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
    save({ ...d, ...v })
    flag(true)
  }
  function ready() {
    validate(true)
    if (Object.keys(result.errors).length) {
      const workspace = panel.current.closest('.workspace')
      const invalid = (fields) => fields.some((f) => result.errors[f.id])
      const open = (name) => workspace.querySelector('button[aria-label="' + name + ' 펼치기"]')?.click()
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
    if (ready()) {
      screen(false)
      window.scrollTo(0, 0)
    }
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
          <span className="notice">109-4 시안 · 저장·실행 안 됨</span>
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
                onChange={(method) => patch({ method })}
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
                onChange={(e) => patch({ url: e.target.value })}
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
              <Parameters d={d} patch={patch} errors={result.errors} checked={checked} />
              <Headers
                rows={d.headers}
                get={d.method === 'GET'}
                format={active(d)}
                setFormat={(format) => patch({ format })}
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
  const [example, set] = useState(location.hash === '#example')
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
