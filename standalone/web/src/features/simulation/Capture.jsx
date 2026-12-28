import { useState } from 'react'
import { writeCriterion } from './useCriteria.js'
import { bundledSample, bundledDeviceInput } from '../../domain/simulation/inspectionSamples.js'
import { BookmarkPlus } from 'lucide-react'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { callsForRun } from '../../domain/execution/scope.js'
import { formsFor, rehearse } from '../../domain/simulation/rehearsal.js'
import { boundary, replacement } from '../../domain/graph/requestPlan.js'
import { proposeCriterion } from '../../domain/simulation/criteria.js'
import { CriteriaEditor } from './CriteriaEditor.jsx'

const normalized = (value) =>
  Array.isArray(value)
    ? value.map(normalized)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((k) => [k, normalized(value[k])]),
        )
      : value
const same = (a, b) => JSON.stringify(normalized(a)) === JSON.stringify(normalized(b))
const stop = () => {
  throw Error('이 시험의 경로나 응답을 그대로 확인할 수 없어요. 편집에서 같은 조건으로 시험해 주세요.')
}

// The local providers accept more than their teaching examples. Only promote
// the published examples. Other trials can be repeated with hypothetical values.
const exampleValues = new Set(['EQ-0007', 'EQ-0001', 'EQ-EMPTY', 'EQ-FAIL', 'E104', 'E205', 'E888'])
function sampleReceipt(p, pick, packet) {
  if (
    !packet.trial ||
    !packet.run ||
    packet.inputKey ||
    packet.paused ||
    packet.files?.length ||
    packet.run.status === 'cancelled'
  )
    return false
  try {
    const scope = boundary(p, pick)
    if (
      !scope.list.every(
        (s) =>
          s.calls.every((c) => bundledSample(c.op)) &&
          (s.node.inputs || []).every((field) => bundledDeviceInput(s, field)),
      )
    )
      return false
    if (Object.values(packet.run.inputs || {}).some((v) => !exampleValues.has(v))) return false
    return callsForRun(packet.run).every((c) =>
      c.requests.every((q) => Object.values(q.values).every((v) => exampleValues.has(v))),
    )
  } catch {
    return false
  }
}

// A trial from the normal graph can be promoted too. Form a proposal only
// after matching its effective receipt, including each request and result.
export function trialFromPacket(p, pick, packet) {
  const r = packet.run
  if (!sampleReceipt(p, pick, packet)) stop()
  const scope = boundary(p, pick)
  const observed = callsForRun(r)
  const forms = formsFor(p, pick)
  // Runtime stand-in fields have temporary IDs. Resolve them by API and
  // parameter from the effective receipt, never by display order or value.
  for (const job of scope.list) {
    for (const { link, src, name } of job.inputs) {
      const ref = src.result
      if (!ref || (scope.kind !== 'api' && scope.keys.has(ref.job_id))) continue
      const record = observed.find((c) => c.key === job.key && c.id === link.id)
      if (!record) continue
      if (ref.mode !== 'one' || record.requests.length !== 1) stop()
      forms[job.key].values[replacement(job, link, name, ref)] = record.requests[0].values[name]
    }
  }
  const decisions = {}
  for (const [key, form] of Object.entries(forms)) {
    for (const id of Object.keys(form.values)) {
      if (Object.hasOwn(r.inputs, id)) form.values[id] = structuredClone(r.inputs[id])
    }
    const decision = r.jobs[key]?.timeline?.filter((e) => !e.held && e.verdict).at(-1)
    if (decision) decisions[key] = decision.verdict
  }
  const trace = rehearse(p, pick, forms, decisions)
  const copyPath = r.path.receipts.map((t) => t.job_id)
  if (packet.waiting && r.path.current && copyPath.at(-1) !== r.path.current)
    copyPath.push(r.path.current)
  if (
    trace.issue ||
    !same(
      copyPath,
      trace.steps.map((t) => t.key),
    )
  )
    stop()
  const checks = trace.steps.flatMap((t) => t.calls.map((c) => ({ key: t.key, c })))
  if (checks.length !== observed.length) stop()
  for (const [i, { key, c }] of checks.entries()) {
    const record = observed[i]
    if (
      key !== record.key ||
      c.evidence.id !== record.id ||
      c.failed !== (record.status === 'failed') ||
      !same(
        c.inputs,
        record.requests.map((q) => q.values),
      ) ||
      !same(
        c.rows,
        record.items.map((row) => row.row),
      )
    )
      stop()
  }
  return proposeCriterion(p, pick, forms, decisions, trace)
}

export function useCriteriaCapture(proc, unit, p, pick) {
  const { bridge, launch, data } = useWork()
  const [draft, open] = useState(null)
  const [error, report] = useState('')
  const { packet, busy } = unit
  const r = packet?.run
  const proposal = draft?.run === r ? draft?.proposal : null
  if (
    packet?.files?.length ||
    !packet?.trial ||
    !r ||
    packet.inputKey ||
    busy ||
    r.status === 'cancelled' ||
    !data.managed_systems.includes(proc.system_id)
  )
    return {}
  const synthetic = sampleReceipt(p, pick, packet)
  const trialPick96 = { kind: pick.kind, key: pick.key, connectionId: pick.connectionId }
  function prepare() {
    report('')
    try {
      open({ run: r, proposal: trialFromPacket(p, pick, packet) })
    } catch (e) {
      report(e.message)
    }
  }
  const save = async (spec) => {
    if (!r || r.version !== proc.version)
      throw Error('게시된 절차가 바뀌었습니다. 최신 절차로 다시 시험하세요.')
    await writeCriterion(bridge, { id: proc.id, revision: unit.base.revision }, spec, {
      version: proc.version,
    })
    unit.leaveTrial()
    launch({
      kind: 'edit',
      systemId: proc.system_id,
      workflowId: proc.id,
      version: proc.version,
      initialPane: 'sim95',
      savedCheck96: spec.id,
    })
  }
  return {
    panel: proposal ? (
      <CriteriaEditor
        fromGraph
        p={p}
        initial={proposal}
        from={'게시 ' + r.version + '판'}
        cancel={() => open(null)}
        save={save}
      />
    ) : null,
    button:
      !synthetic || error ? (
        <div className="saveTrial96 publishedTrial96">
          <button
            type="button"
            onClick={() =>
              launch({
                kind: 'edit',
                systemId: proc.system_id,
                workflowId: proc.id,
                version: proc.version,
                initialPane: 'trial83',
                trialPick96,
              })
            }
          >
            <BookmarkPlus size={16} />
            가정값으로 다시 시험
          </button>
          <small>
            {error || '실제 응답은 저장하지 않아요. 편집에서 가상 값으로 시험한 뒤 기준을 만드세요.'}
          </small>
        </div>
      ) : (
        <div className="saveTrial96 publishedTrial96">
          <button type="button" onClick={prepare}>
            <BookmarkPlus size={16} />
            검증 기준 만들기
          </button>
          {error ? (
            <p className="error96" role="alert">
              {error}
            </p>
          ) : (
            <small>
              {packet.waiting
                ? '현재 확인 대기까지 기준으로 남길 수 있어요.'
                : '이 시험을 기준으로 다음 변경을 확인하세요.'}
            </small>
          )}
        </div>
      ),
  }
}
