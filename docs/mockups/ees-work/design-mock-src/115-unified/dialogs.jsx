import { useMemo, useRef, useEffect, useState } from 'react'
import { X, FileUp, FileSpreadsheet, ArrowRight, FileCheck2, Download, UploadCloud } from 'lucide-react'
import { samples, parseSpec } from './spec'
import { book, report, modes, label, types, size, load } from './model'
import multi from './current/multipart.png'
import binary from './current/types.png'
import json from './current/base64.png'

export function Modal({ title, close, children, wide = false, foot }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="frame">
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="닫기" onClick={close}>
            <X />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  )
}
export function Current({ close, mode }) {
  const [tab, set] = useState(mode)
  return (
    <Modal title="현재 제품 설정 위치" close={close} wide>
      <div className="pills">
        {Object.keys(modes).map((m) => (
          <button key={m} aria-pressed={m === tab} onClick={() => set(m)}>
            {modes[m].title}
          </button>
        ))}
      </div>
      <p className="intro">
        {
          {
            multi: '바디 → 파일 추가 → 전송 형식에서 multipart/form-data 확인',
            json: 'JSON 바디 → 항목별 입력 → 값의 출처 → 파일 · Base64',
            binary: '바디 → 전송 형식 → 변경 → 파일 원본만 보내기 → 적용',
          }[tab]
        }
      </p>
      <div className="capture">
        <img alt="제품의 도구 등록 설정 화면" src={{ multi, binary, json }[tab]} />
      </div>
      <p className="muted">
        {tab === 'json'
          ? '처음부터 파일 항목을 만드는 경우에는 파일 송수신 → 요청 파일 추가에서 JSON 형식을 선택하세요.'
          : '조회 전용 POST 예시입니다. 전송 형식을 바꾼 후에는 시험 파일을 다시 선택하세요.'}
      </p>
    </Modal>
  )
}
export function Importer({ d, close, apply }) {
  const [text, setText] = useState(d.source || samples.multi),
    [pick, index] = useState(0),
    [err, error] = useState('')
  const read = useMemo(() => {
    try {
      return { ops: parseSpec(text) }
    } catch (e) {
      return { error: e.message }
    }
  }, [text])
  const op = read.ops?.[pick]
  const change = (t) => {
    setText(t)
    index(0)
    error('')
  }
  return (
    <Modal
      title="OpenAPI 불러오기"
      close={close}
      wide
      foot={
        <>
          <button className="btn" onClick={close}>
            취소
          </button>
          <button
            data-apply
            className="btn primary"
            disabled={!op || !!err}
            onClick={() => apply(load(op, text))}
          >
            도구에 적용
            <ArrowRight />
          </button>
        </>
      }
    >
      <div className="row wrap">
        <strong>예시 명세</strong>
        <div className="pills wrap">
          {Object.entries(samples).map(([k, t]) => (
            <button key={k} data-example={k} onClick={() => change(t)} aria-pressed={t === text}>
              {label[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="row importline">
        <label htmlFor="source">OpenAPI 3.x · JSON / YAML</label>
        <label className="btn small upload">
          <FileUp />
          파일 열기
          <input
            type="file"
            aria-label="명세 파일 열기"
            accept=".yaml,.yml,.json"
            onChange={async (e) => {
              const f = e.target.files[0]
              if (!f) return
              if (f.size > 1835008) return error('1.75 MB 이하의 명세를 선택하세요.')
              try {
                change(await f.text())
              } catch {
                error('파일을 읽을 수 없습니다.')
              }
            }}
          />
        </label>
      </div>
      <textarea id="source" spellCheck={false} value={text} onChange={(e) => change(e.target.value)} />
      {read.ops?.length > 1 && (
        <label className="line">
          요청과 바디 형식
          <select value={pick} onChange={(e) => index(+e.target.value)}>
            {read.ops.map((o, i) => (
              <option key={i} value={i}>
                {o.method} {o.name} · {o.mime}
              </option>
            ))}
          </select>
        </label>
      )}
      {err || read.error ? (
        <p role="alert" className="warn">
          {err || read.error}
        </p>
      ) : (
        op && (
          <div className="found">
            <div className="row">
              <FileCheck2 />
              <strong>POST · {op.name}</strong>
              <span className="grow" />
              <b>
                {op.rows.some((r) => r.type === 'file') ? modes[op.mode].title : 'JSON · 파일 미지정'}
              </b>
            </div>
            <div className="mono">{op.url}</div>
            <div className="mono">{op.mime}</div>
            <p>
              요청 {op.rows.length}개 · 응답 {op.outputs.length}개　
              {op.rows
                .filter((r) => r.type === 'file')
                .map((r) => r.key + ' → ' + (op.mode === 'json' ? 'Base64' : '원본'))
                .join(', ')}
            </p>
            {op.warnings.map((w, i) => (
              <p className="warn" key={i}>
                {w}
              </p>
            ))}
          </div>
        )
      )}
      <p className="muted">
        파일 전송용 POST 본문을 검토하는 시안입니다. 인증 정보가 없는 명세를 사용하세요. 주소로 요청을
        보내지 않습니다.
      </p>
    </Modal>
  )
}

export function EditRow({ row, out, d, close, apply, remove }) {
  const [r, set] = useState(
    row || { type: 'string', value: '', key: '', label: '', array: false, required: true, ext: 'XLSX' },
  )
  const patch = (c) => set((old) => ({ ...old, ...c }))
  const [err, error] = useState('')
  const binary = !out && d.mode === 'binary'
  const save = () => {
    const key = r.key.trim()
    if (!key || /[\s"'\\]/.test(key)) return error('공백과 따옴표 없이 항목 이름을 입력하세요.')
    if ((out ? d.outputs : d.rows).some((i) => i !== row && i.key === key))
      return error('이미 사용 중인 항목 이름입니다.')
    const file = r.type === 'file'
    apply({
      ...r,
      key,
      label: r.label.trim() || key,
      value: file ? '' : r.value,
      files: file ? (r.files || []).slice(0, r.array ? 3 : 1) : [],
      fileObject: file && !!r.fileObject,
    })
  }
  return (
    <Modal
      title={(out ? '응답' : '요청') + ' 항목 ' + (row ? '편집' : '추가')}
      close={close}
      foot={
        <>
          {row && !binary && (
            <button className="text danger" onClick={remove}>
              항목 삭제
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={close}>
            취소
          </button>
          <button className="btn primary" onClick={save}>
            {row ? '적용' : '항목 추가'}
          </button>
        </>
      }
    >
      <div className="form">
        <label>
          API 항목 이름
          <input
            value={r.key}
            disabled={binary}
            placeholder="file"
            onChange={(e) => patch({ key: e.target.value })}
          />
        </label>
        <label>
          업무절차 표시 이름
          <input
            value={r.label}
            placeholder="점검표"
            onChange={(e) => patch({ label: e.target.value })}
          />
        </label>
        <label>
          데이터 유형
          <select
            value={r.type}
            disabled={binary}
            onChange={(e) => patch({ type: e.target.value, value: '' })}
          >
            {Object.entries(types).map(([t, n]) => (
              <option key={t} value={t}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {r.type === 'file' && (
          <>
            <label>
              파일 형식
              <select value={r.ext || '파일'} onChange={(e) => patch({ ext: e.target.value, files: [] })}>
                {Array.from(new Set([r.ext || '파일', 'XLSX', 'CSV', 'PDF', '파일'])).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {!out && d.mode === 'json' && (
              <label>
                JSON 형식
                <select
                  value={r.fileObject ? 'object' : 'base64'}
                  onChange={(e) => patch({ fileObject: e.target.value === 'object' })}
                >
                  <option value="base64">Base64 문자열</option>
                  <option value="object">파일 객체 · 이름, 형식, Base64</option>
                </select>
              </label>
            )}
          </>
        )}
        <div className="row">
          <label>
            <input
              type="checkbox"
              checked={r.required}
              disabled={binary}
              onChange={(e) => patch({ required: e.target.checked })}
            />{' '}
            필수
          </label>
          {!binary && (
            <label>
              <input
                type="checkbox"
                checked={r.array}
                onChange={(e) => patch({ array: e.target.checked })}
              />{' '}
              배열
            </label>
          )}
        </div>
      </div>
      {err && <p className="warn">{err}</p>}
    </Modal>
  )
}

export function FileSelect({ row, close, apply }) {
  const [err, error] = useState(''),
    [busy, wait] = useState(false)
  async function read(files) {
    if (!files.length) return
    if (files.length > (row.array ? 3 : 1)) return error('파일 개수를 확인하세요.')
    if (files.some((f) => f.size > 3 * 1024 * 1024 || !f.size))
      return error('시안에서는 3 MB 이하의 비어 있지 않은 파일을 선택하세요.')
    if (
      ['XLSX', 'CSV', 'PDF'].includes(row.ext) &&
      files.some((f) => !f.name.toLowerCase().endsWith('.' + row.ext.toLowerCase()))
    )
      return error(row.ext + ' 파일을 선택하세요.')
    wait(true)
    try {
      const local = await Promise.all(
        files.map(
          (f) =>
            new Promise((resolve, reject) => {
              const reader = new FileReader()
              reader.onerror = reject
              reader.onload = () =>
                resolve({ name: f.name, size: f.size, mime: f.type, data: reader.result.split(',')[1] })
              reader.readAsDataURL(f)
            }),
        ),
      )
      apply(local)
    } catch {
      error('파일을 읽을 수 없습니다.')
      wait(false)
    }
  }
  return (
    <Modal
      title="시험 파일 선택"
      close={close}
      foot={
        <>
          {row.files?.length > 0 && (
            <button className="text danger" onClick={() => apply([])}>
              선택 해제
            </button>
          )}
          <span className="grow" />
          <button className="btn" onClick={close}>
            닫기
          </button>
        </>
      }
    >
      <p className="muted">
        파일은 이 브라우저에서만 읽습니다. 실제 업무 자료 대신 예시 파일을 사용하세요.
      </p>
      {['XLSX', '파일', undefined].includes(row.ext) && (
        <button className="local" onClick={() => apply([book])}>
          <FileSpreadsheet />
          <span>
            예시 파일 사용
            <small>
              {book.name} · {size(book)}
            </small>
          </span>
          <ArrowRight />
        </button>
      )}
      <label className="local upload">
        <UploadCloud />
        <span>
          {busy ? '읽는 중' : '내 PC에서 선택'}
          <small>
            {row.ext} · {row.array ? '최대 3개' : '1개'} · 시안은 파일당 3 MB 이하
          </small>
        </span>
        <input
          aria-label="내 PC에서 선택"
          type="file"
          multiple={!!row.array}
          onChange={(e) => read([...e.target.files])}
        />
      </label>
      {err && <p className="warn">{err}</p>}
    </Modal>
  )
}
export function Preview({ file, close }) {
  return (
    <Modal
      wide
      title="파일 미리보기"
      close={close}
      foot={
        <>
          <button className="btn" onClick={close}>
            닫기
          </button>
          <a
            className="btn primary"
            href={'data:application/octet-stream;base64,' + file.data}
            download={file.name}
          >
            <Download />
            다운로드
          </a>
        </>
      }
    >
      <div className="row green">
        <FileSpreadsheet />
        <b>{file.name}</b> · {size(file)}
      </div>
      <div className="sheet">
        {file.rows.map((row, i) => (
          <div className="sheetrow" key={i}>
            {row.map((v, j) => (
              <span key={j} className={v === '이상' ? 'bad' : v === '정상' ? 'green' : ''}>
                {v}
              </span>
            ))}
          </div>
        ))}
      </div>
      <p className="muted">
        {file === report
          ? '시안에 포함된 분석 결과입니다. 입력값과 관계없이 같은 결과를 보여 줍니다.'
          : '시안에서 제공하는 시험 파일입니다.'}
      </p>
    </Modal>
  )
}
