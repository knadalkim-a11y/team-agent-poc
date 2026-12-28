import { testWorkbook } from '../../shared/fileExchange99.js'
import { useState, useRef } from 'react'
import { ChevronLeft, FileSpreadsheet, ListChecks, Play, Save } from 'lucide-react'
import { Btn, Surface, Toggle } from '../../shared/Controls.jsx'
import { Field99, Transfer99 } from '../../shared/Inputs99.jsx'
import { wireValues } from '../../domain/connections/inputs.js'
import { prepare, saveOperation } from './registration.js'
import ApiPlacement from './Placement.jsx'

// The built-in processor supports two workbook responses and a count-only response.
// The request specification never contains test data, the file, or its id.
export function fileSpec99(conf, current) {
  const inName = conf.source.trim() || '점검표'
  const outName = conf.output.trim() || '분석표'
  const path = conf.url.trim() || '/api/practice/files/analyze'
  const binary = conf.mode !== 'values'
  const fields = [
    ...(binary ? [{ path: 'report', label: outName, type: 'array', file99: true }] : []),
    { path: 'rows', type: 'integer', label: '점검 건수' },
    { path: 'issueCount', type: 'integer', label: '이상 건수' },
    ...(conf.equipment ? [{ path: 'eqId', type: 'string', label: '설비 ID' }] : []),
  ]
  return {
    ...current,
    service_id: current?.service_id || 'svc-ees-workbooks-v1',
    name: conf.name.trim(),
    url: path,
    source_path: path,
    method: 'POST',
    state: 'active',
    group_ids: current?.group_ids || [],
    purpose:
      inName +
      ' 파일을 받아 ' +
      (binary ? outName + ' 엑셀 파일과 점검 건수를 반환합니다.' : '점검 건수와 이상 건수를 반환합니다.'),
    result_path: '',
    local: true,
    customFile99: true,
    fileMode99: conf.mode,
    inputs: [
      ...(conf.equipment
        ? [
            {
              name: 'eqId',
              wire_name: 'eqId',
              type: 'string',
              label: '설비 ID',
              in: 'body',
              required: true,
            },
          ]
        : []),
      {
        name: 'files',
        wire_name: 'files',
        in: 'file',
        label: inName,
        type: 'array',
        required: true,
        extensions: ['xlsx', 'csv'],
      },
    ],
    fields,
    test_values: {},
    example: {
      rows: 6,
      issueCount: 2,
      ...(binary ? { report: [outName + '.xlsx'] } : {}),
      ...(conf.equipment ? { eqId: 'EQ-0001' } : {}),
    },
  }
}
export default function FileRegistration99({
  form,
  current,
  bridge,
  context,
  onRegistered,
  replaceAction,
  close,
  testing,
  request,
  locks,
  confirm,
  saved,
  done,
  returnToForm,
}) {
  const [conf, configure] = useState(() => ({
    name: form.name || '',
    url: form.url?.startsWith('/') ? form.url : '/api/practice/files/analyze',
    source: current?.inputs?.find((p) => p.in === 'file')?.label || '설비 점검표',
    equipment: current ? current.inputs.some((p) => p.name === 'eqId') : true,
    mode: current?.fileMode99 || 'analyze',
    output: current?.fields?.find((f) => f.file99)?.label || '분석표',
  }))
  const [values, write] = useState(current?.test_values || {})
  const [result, show] = useState(null)
  const receipt = useRef()
  const read = testing || !!done
  const op = read ? done || current : fileSpec99(conf, current)
  const clear = () => {
    show(null)
    request.setError('')
  }
  const change = (p) => {
    locks.dirty = true
    clear()
    configure((v) => ({ ...v, ...p }))
  }
  const set = (n) => (v) => {
    clear()
    write((s) => ({ ...s, [n]: v }))
  }
  const field = (n, title, placeholder = '') => (
    <label className="fileName99">
      <span>{title}</span>
      <input
        value={conf[n]}
        disabled={read}
        placeholder={placeholder}
        maxLength={n === 'url' ? 140 : 60}
        onChange={(e) => change({ [n]: e.target.value })}
      />
    </label>
  )
  const focus = () => requestAnimationFrame(() => receipt.current?.scrollIntoView({ block: 'nearest' }))
  const verify = () => {
    if (!read) {
      if (!/^\/[a-z0-9_-]+(?:\/[a-z0-9_.-]+)*\/?$/i.test(conf.url.trim()) || conf.url.includes('..'))
        throw Error(
          '요청 경로를 /api/practice/files/analyze 형식으로 입력하세요. 주소나 인증 정보는 필요 없어요.',
        )
      if (!conf.source.trim() || (conf.mode !== 'values' && !conf.output.trim()))
        throw Error('보낼 파일과 받을 파일의 표시 이름을 확인하세요.')
    }
    return prepare(op, false)
  }
  const test = () =>
    request.run(async () => {
      show(null)
      const api = verify()
      const args = wireValues(api.inputs, values)
      const r = await testWorkbook(bridge, api, args, { draft: !testing })
      if (!r.result?.transfer99) throw Error('응답에 파일 처리 내역이 없어요. 다시 시험해 주세요.')
      show(r.result)
      focus()
    })
  const save = () =>
    request.run(async () => {
      if (!result) return
      const api = verify()
      const item = await saveOperation({ api, current, bridge, confirm })
      if (item) {
        locks.dirty = false
        saved(item)
        focus()
      }
    })
  const ready = !!values.files?.length && (!conf.equipment || !!values.eqId?.trim())
  return (
    <Surface api register={onRegistered ? close : undefined} title="파일 API" back={close}>
      <div className="screen76 register-work read87">
        <div className="workbar reg-bar">
          <Btn
            className="flat back"
            icon={ChevronLeft}
            onClick={!current && !done ? returnToForm : close}
          >
            {!current && !done ? 'API 등록' : onRegistered ? '업무 절차' : '도구'}
          </Btn>
          <div className="vline" />
          <h1>
            {testing
              ? '파일 API 시험'
              : done
                ? '파일 API 등록 완료'
                : current
                  ? '파일 API 수정'
                  : '파일 API 등록'}
          </h1>
          <span className="fill" />
          <span className="fileLocal99">EES 내장 처리 · 외부 전송 없음</span>
        </div>
        <div className="reg-scroller scroll">
          <fieldset className="live-form" disabled={request.pending}>
            <div className="bench87 fileForm99">
              <section>
                <h2>파일을 어떻게 주고받나요?</h2>
                <p>POST로 파일을 보내고, 응답을 다음 작업에서 사용할 수 있어요.</p>
                {field('name', 'API 이름', '예) 입고 성적서 검토')}
                {field('url', '요청 경로 · POST')}
                <div className="sub99">
                  <b>보낼 내용</b>
                  <span>multipart/form-data</span>
                </div>
                {field('source', '보낼 파일의 표시 이름', '예) 설비 점검표')}
                <div className="row99">
                  설비 ID 함께 보내기
                  <Toggle
                    label="설비 ID 함께 보내기"
                    value={conf.equipment}
                    disabled={read}
                    onChange={(v) => change({ equipment: v })}
                  />
                </div>
                <div className="sub99">
                  <b>받을 결과</b>
                </div>
                <div className="replyKinds99" role="group" aria-label="받을 결과">
                  {[
                    ['analyze', '엑셀 분석표', FileSpreadsheet],
                    ['report', '엑셀 보고서', FileSpreadsheet],
                    ['values', '값만 받기', ListChecks],
                  ].map(([key, title, Icon]) => (
                    <Btn
                      key={key}
                      icon={Icon}
                      aria-pressed={conf.mode === key}
                      selected={conf.mode === key}
                      disabled={read}
                      onClick={() =>
                        change({
                          mode: key,
                          ...(key !== 'values'
                            ? { output: key === 'report' ? '점검 보고서' : '분석표' }
                            : {}),
                        })
                      }
                    >
                      {title}
                    </Btn>
                  ))}
                </div>
                {conf.mode !== 'values' && field('output', '받을 파일의 표시 이름')}
                <p>
                  {conf.mode === 'values'
                    ? '점검 건수와 이상 건수를 값으로 받아요.'
                    : conf.mode === 'report'
                      ? '요약, 이상 항목, 점검 내역을 시트별로 나눠요.'
                      : '원본 행과 요약을 엑셀로 돌려받아요. 다른 API로 전달할 수 있어요.'}
                </p>
              </section>
              <section>
                <h2>{done ? '등록한 API' : '파일 송수신 시험'}</h2>
                <p>
                  {done
                    ? '시험 파일과 값은 API 설정에 저장되지 않아요.'
                    : '첫 시트의 첫 행이 열 이름이어야 해요. 판정 또는 결과 열로 이상 건수를 집계해요.'}
                </p>
                {!done &&
                  op.inputs.map((f) => (
                    <Field99
                      key={f.name}
                      field={f}
                      value={values[f.name]}
                      onChange={set(f.name)}
                      disabled={request.pending}
                      samples={false}
                    />
                  ))}
                {!done && (
                  <div className="foot87">
                    <span className="fileLocal99">
                      {!op.name
                        ? 'API 이름 입력 필요'
                        : !ready
                          ? '필수 입력을 채워 주세요'
                          : 'EES 서버에서 시험해요'}
                    </span>
                    <Btn icon={Play} primary={!result} disabled={!op.name || !ready} onClick={test}>
                      시험 조회
                    </Btn>
                  </div>
                )}
                {request.error && (
                  <p role="alert" className="warn87">
                    {request.error}
                  </p>
                )}
                {result && (
                  <div ref={receipt} className="received99">
                    <Transfer99
                      single
                      calls={[{ name: op.name, requests: [{ transfer99: result.transfer99, values }] }]}
                    />
                    {!testing && !done && (
                      <Btn primary icon={Save} onClick={save}>
                        {current ? '변경 저장' : 'API 등록'}
                      </Btn>
                    )}
                    {(done || testing) && (
                      <ApiPlacement
                        {...{ bridge, context, onRegistered, replaceAction, close, testing }}
                        item={op}
                        args={{}}
                      />
                    )}
                  </div>
                )}
              </section>
            </div>
          </fieldset>
        </div>
      </div>
    </Surface>
  )
}
