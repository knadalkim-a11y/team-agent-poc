import { withRegistration } from '../builder/exchange110.js'
import { AfterLookup104 } from './AfterLookup104.jsx'
import { useState } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { outline } from '../../domain/graph/actions.js'
import { useLoad } from '../../shared/ActionUI.jsx'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { Btn, Select } from '../../shared/Controls.jsx'
import { linksOf, pin } from '../../domain/connections/plan.js'

function Destination105({ caption, active, children }) {
  if (!active) return children
  return (
    <label className="where105">
      {caption}
      {children}
    </label>
  )
}
function eligible(job) {
  const n = job.node
  return (
    !n.api_binding &&
    (!n.mode || ['human', 'tool'].includes(n.mode)) &&
    (!n.result_block || ['human_confirm', 'checklist'].includes(n.result_block)) &&
    !n.inputs?.some((i) => i.purpose === 'evidence') &&
    linksOf(n).length < 16
  )
}
export default function ApiPlacement({
  bridge,
  item,
  context,
  onRegistered,
  replaceAction,
  close,
  testing,
  inline88,
  args,
  rows,
  registration,
}) {
  const { data, initial } = useWork()
  const [name101, setName101] = useState('')
  const [confirm104, setConfirm104] = useState(true)
  const [where, setWhere] = useState(testing && !onRegistered ? 'new' : ''),
    [job, setJob] = useState('')
  const [system, setSystem] = useState(
    data.managed_systems.includes(initial.system) ? initial.system : data.managed_systems[0],
  )
  const state = useLoad(
    async (signal) => {
      if (onRegistered || !data.managed_systems.length) return []
      const [w, cat] = await Promise.all([
        bridge.inspect('state', { system_id: system }, signal),
        bridge.inspect('catalog', {}, signal),
      ])
      const registered = cat.api_catalog.apis.find((o) => o.id === item.id && o.version === item.version)
      if (!registered?.can_use || registered.state !== 'active')
        throw Error('연결하려면 활성 상태와 사용 권한을 확인하세요.')
      const ops = [...cat.api_catalog.apis, ...(cat.api_catalog.versions || [])]
      return w.workflows
        .filter((row) => row.can_manage && row.draft && row.system_id === system)
        .flatMap((row) => {
          const { jobs } = outline(row.draft)
          const linked = jobs
            .flatMap((j) => linksOf(j.node))
            .map((l) => pin(ops, l))
            .find(Boolean)
          if (linked && !!linked.local !== !!item.local) return []
          const available = jobs.filter(eligible)
          return available.length ? [{ id: row.id, name: row.draft.name, jobs: available }] : []
        })
    },
    [system, item.id, item.version],
  )
  const row = state.value?.find((w) => w.id === where)
  const chosen = row?.jobs.find((j) => j.node.id === job)
  const existing = chosen
    ? linksOf(chosen.node).filter((l) => l.operation_id === item.id && l.version === item.version)
    : []
  const reuse = existing.length === 1 ? existing[0].id : ''
  const place = () => {
    const apiTrial = { id: item.id, version: item.version, args: structuredClone(args || {}) }
    // Keep only the elected columns on this in-memory handoff. The transient
    // response is not part of the contract, the URL or the procedure draft.
    if (rows?.length && rows.length <= 1000 && item.fields.length)
      apiTrial.rows = rows.map((row) =>
        Object.fromEntries(
          item.fields
            .filter((f) => Object.hasOwn(row, f.path))
            .map((f) => [f.path, structuredClone(row[f.path])]),
        ),
      )
    withRegistration(apiTrial, registration)
    if (onRegistered) return onRegistered(item, false, apiTrial)
    if (where === 'new')
      return replaceAction({
        kind: 'new',
        systemId: system,
        addApi: item.id,
        apiTrial,
        name101: name101.trim(),
        confirm104,
      })
    if (chosen)
      replaceAction({
        kind: 'edit',
        systemId: system,
        workflowId: row.id,
        jobId: chosen.node.id,
        addApi: item.id,
        reuse,
        apiTrial,
      })
  }
  return (
    <section className="place87">
      {!testing && (
        <div className="registered87" role="status">
          <CheckCircle2 size={18} />
          <b>목록에 등록했습니다</b>
        </div>
      )}
      {onRegistered ? (
        <>
          {testing && <h3>이 작업에 연결할까요?</h3>}
          <p>{context || '방금 편집한 작업'}에서 입력값을 설정할 수 있습니다.</p>
          <div className="foot87">
            <Btn onClick={() => onRegistered(item, true)}>등록만 하고 돌아가기</Btn>
            <Btn primary icon={ArrowRight} onClick={place}>
              이 작업 연결 설정
            </Btn>
          </div>
        </>
      ) : data.managed_systems.length > 0 && item.can_use !== false && item.state === 'active' ? (
        <>
          <h3>어디에서 사용할까요?</h3>
          <div className="row87">
            {data.managed_systems.length > 1 && (
              <Destination105 caption="시스템" active={testing}>
                <Select
                  label="절차의 시스템"
                  value={system}
                  options={data.managed_systems}
                  onChange={(s) => {
                    setWhere(testing && !onRegistered ? 'new' : '')
                    setJob('')
                    setSystem(s)
                  }}
                />
              </Destination105>
            )}
            <Destination105 caption="업무 절차" active={testing}>
              <Select
                label="연결할 업무 절차"
                value={where}
                options={[
                  ['', '업무 절차 선택'],
                  ['new', '＋ 새 업무 절차 만들기'],
                  ...(state.value || []).map((w) => [w.id, w.name]),
                ]}
                onChange={(s) => {
                  setWhere(s)
                  setJob('')
                }}
              />
            </Destination105>
          </div>
          {where === 'new' && (
            <label className="procName101">
              절차 이름
              <input
                aria-label="새 절차 이름"
                placeholder="어떤 업무에 사용할까요?"
                maxLength={110}
                value={name101}
                onChange={(e) => setName101(e.target.value)}
              />
            </label>
          )}
          {where === 'new' && testing && <AfterLookup104 {...{ confirm104, setConfirm104 }} />}
          {row && (
            <Destination105 caption="작업" active={testing}>
              <Select
                label="연결할 작업"
                value={job}
                options={[
                  ['', '단계와 작업 선택'],
                  ...row.jobs.map((j) => [j.node.id, j.no + '  ' + j.stage.name + '  ›  ' + j.node.name]),
                ]}
                onChange={setJob}
              />
            </Destination105>
          )}
          {state.error && <p role="alert">{state.error}</p>}
          <div className="foot87">
            <Btn onClick={close}>{inline88 ? '접기' : '도구 목록으로'}</Btn>
            <Btn
              primary
              icon={ArrowRight}
              disabled={!state.value || (where !== 'new' && !chosen)}
              onClick={place}
            >
              {where === 'new'
                ? '새 절차에서 사용'
                : reuse
                  ? '기존 연결 확인'
                  : existing.length
                    ? '추가 연결 설정'
                    : '작업에서 연결 설정'}
            </Btn>
          </div>
        </>
      ) : (
        <Btn onClick={close}>{inline88 ? '접기' : '도구 목록으로'}</Btn>
      )}
    </section>
  )
}
