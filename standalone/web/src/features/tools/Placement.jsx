import { useState } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { outline } from '../../domain/graph/actions.js'
import { useLoad } from '../../shared/ActionUI.jsx'
import { useWork } from '../../shared/WorkspaceUI.jsx'
import { Btn, Select } from '../../shared/Controls.jsx'
import { linksOf, pin } from '../../domain/connections/plan.js'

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
}) {
  const { data, initial } = useWork()
  const [where, setWhere] = useState(''),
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
    if (onRegistered) return onRegistered(item, false, apiTrial)
    if (where === 'new')
      return replaceAction({ kind: 'new', systemId: system, addApi: item.id, apiTrial })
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
          <p>{context || '방금 편집한 작업'}에서 입력값을 설정할 수 있습니다.</p>
          <div className="foot87">
            <Btn onClick={close}>등록만 하고 돌아가기</Btn>
            <Btn primary icon={ArrowRight} onClick={place}>
              이 작업에 연결
            </Btn>
          </div>
        </>
      ) : data.managed_systems.length > 0 && item.can_use !== false && item.state === 'active' ? (
        <>
          <h3>어디에서 사용할까요?</h3>
          <div className="row87">
            {data.managed_systems.length > 1 && (
              <Select
                label="절차의 시스템"
                value={system}
                options={data.managed_systems}
                onChange={(s) => {
                  setWhere('')
                  setJob('')
                  setSystem(s)
                }}
              />
            )}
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
          </div>
          {row && (
            <Select
              label="연결할 작업"
              value={job}
              options={[
                ['', '단계와 작업 선택'],
                ...row.jobs.map((j) => [j.node.id, j.no + '  ' + j.stage.name + '  ›  ' + j.node.name]),
              ]}
              onChange={setJob}
            />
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
