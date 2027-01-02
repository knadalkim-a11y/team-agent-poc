import {
  Braces,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  GripVertical,
  MoveRight,
  Play,
  Plus,
  RotateCw,
  SlidersHorizontal,
  UserRoundCheck,
} from 'lucide-react'
import { displayRef, fieldFor, inputText, isFile, ports, portRef } from '../../domain/graph/cards114.js'
import { labelOf } from '../../domain/connections/plan.js'
import { httpFileInputs, workbookMime } from '../../domain/connections/fileInputs.js'
import { inputName, TypeIcon } from '../builder/CardDialogs114.jsx'
import './graphCard114.css'

// A published step uses only the permission-checked inspector projection.
// Never read literal values or file selection rules from an inaccessible call.
function requestParams(p, op, call, trial, projected) {
  const slots = httpFileInputs(op)
  return op.inputs.map((param, index) => {
    const file = param.in === 'file'
    const files = file && !projected ? call.l.inputs[param.name]?.files : null
    const input = projected
      ? projected.params[index]
      : {
          key: param.name,
          label: inputName(op, param),
          required: param.required,
          file,
          source: inputText(p, call.l.inputs[param.name], trial[param.name]),
        }
    return {
      ...input,
      selection: files?.length === 1 && files[0].selection,
      array: file ? slots.some((s) => s.array) : param.type === 'array',
      param,
    }
  })
}

function RequestRows({ step, rows, edit, inspect, disabled }) {
  if (!rows.length) return <small className="emptyGC114">요청 항목 없음</small>
  return (
    <div className="rowsGC114 nodrag nopan">
      <div className="rowGC114 labelsGC114">
        <span>작업 INPUT</span>
        <span>API 요청 항목</span>
      </div>
      {rows.map((row) => {
        const empty = row.source === '선택 안 함'
        const label = row.label + ' · ' + row.source
        const source = row.selection
          ? row.selection.by === 'name'
            ? row.selection.name
            : row.selection.index + 1 + '번째 파일'
          : row.source.replace(/^직접 입력 · /, '')
        return (
          <div
            className="rowGC114"
            data-empty={empty || undefined}
            key={row.key}
            {...edit?.dropProps(step, row.param)}
          >
            <button
              type="button"
              className="sourceGC114"
              data-input={row.key}
              disabled={disabled}
              data-file={row.file || undefined}
              aria-label={label}
              title={label}
              onClick={edit ? () => edit.map(step, row.param) : inspect}
            >
              {!empty && <TypeIcon field={row.file ? { type: 'file' } : row.param} />}
              <span>{source}</span>
              {edit && (row.selection ? <SlidersHorizontal /> : <ChevronDown />)}
            </button>
            <MoveRight className="arrowGC114" aria-hidden />
            <span className="paramGC114" title={row.label}>
              <span>{row.label}</span>
              {row.required && <b>*</b>}
              {row.array && <small>{row.selection ? '배열 1' : '배열'}</small>}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function LooseInputs({ step, edit, published, manual, select, p }) {
  const items = published ? [] : step.node.flow_inputs || []
  if (!manual && !items.length) return null
  return (
    <div className="chipsGC114 nodrag nopan" {...edit?.dropProps(step)}>
      <small>입력</small>
      {items.map((ref, i) => (
        <button
          type="button"
          key={i}
          className="chipGC114"
          data-file={isFile(fieldFor(p, ref)) || undefined}
          onClick={edit ? () => edit.map(step, null, ref) : select}
        >
          <span>{displayRef(p, ref)}</span>
        </button>
      ))}
      {!items.length && <span className="emptyGC114">없음</span>}
      {edit && !step.calls.length && (
        <button
          type="button"
          className="iconGC114"
          title="작업 INPUT 추가"
          onClick={() => edit.map(step)}
        >
          <Plus />
        </button>
      )}
    </div>
  )
}

function Product({ field, step, call, edit, result, inspect, disabled }) {
  const files = field.received || result?.files?.[field.key] || []
  const file = field.file || isFile(field)
  const title =
    file && files.length === 1 && !field.array
      ? [...new Set([labelOf(field), files[0].name].filter(Boolean))].join(' · ')
      : labelOf(field) + (field.array ? (files.length ? ' × ' + files.length : ' [ ]') : '')
  const Icon = !file
    ? Braces
    : field.media_type === workbookMime || field.type === 'XLSX' || /\.xlsx?$/i.test(title)
      ? FileSpreadsheet
      : FileText
  const draggable = !!edit && !step.node.local_result
  return (
    <button
      type="button"
      className="chipGC114"
      data-output={field.key}
      data-file={file || undefined}
      title={title}
      disabled={disabled}
      draggable={draggable}
      onDragStart={
        draggable
          ? (e) => {
              e.stopPropagation()
              edit.beginDrag(e, portRef(step, call, field))
            }
          : undefined
      }
      onClick={edit && result ? () => edit.inspect(step, call, field, files[0]) : inspect}
    >
      {draggable && <GripVertical className="handleGC114" aria-hidden />}
      <Icon aria-hidden />
      <span>{title}</span>
    </button>
  )
}

export function GraphCard114({ flow, card, heading, runJob }) {
  const { job: z, no } = card.entry
  const { step } = z
  const { publishedView: view, workbench, trial, locked, readingView } = flow
  const edit = !view && !trial && !locked && !readingView ? workbench?.cardActions : null
  const [call] = step.calls
  const projected = view?.cardIndex114?.get(z.id)?.calls.find((c) => c.api === call?.l.id)
  const op = view
    ? projected?.op
    : !call?.l.restricted && !call?.op?.restricted && call?.op?.can_use !== false && call?.op
  const unit = card.unit
  const blocked = !!unit?.busy && !unit.completed?.some((c) => c.jobKey === z.id)
  const result = edit?.resultFor(step)
  const select = () => flow.select(z.id)
  const inspect = (e) => {
    if (!call || view?.reader) return select()
    if (unit) return unit.inspectData(e, { job: z.id, id: z.apis[0].id })
    flow.select(z.apis[0].id)
  }
  const manual =
    !call &&
    (step.node.instructions || step.node.rule || step.node.human_confirmation || step.node.review_source)
  const outputs = !op
    ? []
    : view
      ? projected.ports
      : ports(call).sort((a, b) => Number(!!isFile(b)) - Number(!!isFile(a)))
  const params = op && card.open && requestParams(flow.p, op, call, edit?.trialFor(step) || {}, projected)
  const title = op && (view ? projected.title : call.title)
  const renaming = flow.rename?.key === z.id
  const canRunApi = op && !view?.reader && !trial?.scenarioCheck && (edit || (view && !unit.trialActive))
  const externalFiles = projected?.params.some((param) => param.file && param.refs.length)
  const runLabel = externalFiles ? '앞 작업부터 실행' : result ? 'API 다시 실행' : 'API 실행'
  const manualOutputs = !call ? step.node.manual_outputs || [] : []
  return (
    <>
      <div className="headGC114" data-editable={!!edit || undefined}>
        {heading}
        {!renaming &&
          (op ? (
            <button
              type="button"
              className="apiGC114 nodrag nopan"
              data-io-call={call.l.id}
              aria-pressed={unit?.io?.id === z.apis[0].id}
              data-anchor={unit?.io?.id === z.apis[0].id || undefined}
              title={title + (edit ? ' · API 연결 설정' : ' · API 입출력')}
              disabled={blocked}
              onClick={inspect}
            >
              <b data-get={op.method === 'GET' || undefined}>{op.method}</b>
              <span>{title}</span>
            </button>
          ) : call ? (
            <span className="hintGC114">조회 권한 필요</span>
          ) : manual || !edit ? (
            <button
              type="button"
              className="hintGC114 nodrag nopan"
              onClick={edit ? () => edit.manual(step) : select}
            >
              <UserRoundCheck />
              담당자 판단
            </button>
          ) : null)}
        {!call && edit && !renaming && (
          <button className="linkGC114 nodrag nopan" type="button" onClick={() => edit.connect(step)}>
            <Plus />
            API 연결
          </button>
        )}
        {!renaming &&
          (canRunApi ? (
            <button
              type="button"
              className="iconGC114 nodrag nopan"
              data-api84={externalFiles ? undefined : call.l.id}
              aria-label={no + ' ' + title + ' · ' + runLabel}
              title={runLabel}
              data-rerun={!!result || undefined}
              disabled={!!unit?.busy}
              onClick={
                edit
                  ? () => edit.run(step)
                  : (e) =>
                      externalFiles
                        ? unit.openWhole(e)
                        : unit.open({ kind: 'api', key: z.id, connectionId: call.l.id }, e)
              }
            >
              {result ? <RotateCw /> : <Play />}
            </button>
          ) : (
            runJob
          ))}
      </div>
      {params && <RequestRows rows={params} {...{ step, edit, inspect, disabled: blocked }} />}
      <LooseInputs {...{ step, edit, select, p: flow.p, manual: !call, published: !!view }} />
      {(!call || op) && (
        <div className="chipsGC114 productsGC114 nodrag nopan">
          <small>산출물</small>
          {outputs.map((field) => (
            <Product
              key={field.key}
              {...{ step, field, call, edit, result, inspect, disabled: blocked }}
            />
          ))}
          {manualOutputs.map((label) => (
            <button
              key={label}
              type="button"
              className="chipGC114"
              onClick={edit ? () => edit.output(step, label) : select}
            >
              <UserRoundCheck />
              <span>{label}</span>
            </button>
          ))}
          {!outputs.length && !manualOutputs.length && <span className="emptyGC114">없음</span>}
          {!call && edit && (
            <button
              type="button"
              className="iconGC114"
              title="산출물 추가"
              onClick={() => edit.output(step)}
            >
              <Plus />
            </button>
          )}
          {op && (
            <button
              type="button"
              className="iconGC114"
              data-api-io114={call.l.id}
              disabled={blocked}
              title={result ? '응답 JSON' : 'API 입출력'}
              aria-label={no + ' ' + title + (result ? ' · 응답 JSON' : ' · API 입출력')}
              onClick={result ? () => edit.exchange(step, 'response') : inspect}
            >
              <Braces />
            </button>
          )}
        </div>
      )}
    </>
  )
}
