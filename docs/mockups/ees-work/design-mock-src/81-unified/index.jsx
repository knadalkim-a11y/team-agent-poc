import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Confirmations } from '@app/Confirmation'
import { Workspace } from '@app/shared.jsx'
import { Editor } from '@app/Studio.jsx'
import { blank } from '@app/actions.js'
import { sample, catalog } from './sample.mjs'
const hash = location.hash.slice(1)
function Home() {
  const [session, open] = useState(() =>
    hash === 'list' ? null : { id: hash === 'many' ? 'many' : hash === 'new' ? 'new' : 'alert', seq: 1 },
  )
  const defs = useRef({ alert: sample(), many: sample('many') }).current
  const locks = useRef({}).current
  const [bridge] = useState(() => ({
    memory: {},
    submit: async (body) => {
      if (!['save_draft', 'create_workflow'].includes(body.action))
        throw Error('오프라인 시안에서는 실제 호출을 할 수 없습니다.')
      const id = body.workflow_id || 'new'
      defs[id] = body.definition
      return {
        workflow: {
          id,
          draft: body.definition,
          system_id: body.definition.system_id,
          revision: body.expected_revision + 1,
        },
      }
    },
  }))
  const [draft] = useState(() => ({ ...blank('EMS'), job_order: 'sequential' }))
  if (!session)
    return (
      <div className="shelf81">
        <b>EES Workflow　·　81번 시안</b>
        <h1>업무 절차</h1>
        <p>이 창에서 업무를 편집하고 모의 응답으로 시험하세요. 새로고침하면 처음으로 돌아갑니다.</p>
        {Object.entries(defs).map(([k, d]) => (
          <button key={k} onClick={() => open({ id: k })}>
            {d.name}　→
          </button>
        ))}
        <button
          onClick={() => {
            delete defs.new
            open({ id: 'new' })
          }}
        >
          + 새 절차
        </button>
      </div>
    )
  const id = session.id,
    def = defs[id]
  const procedure = def ? { id, system_id: 'EMS', revision: 1, draft: def, published_version: 1 } : null
  const back = () => {
    if (!locks.dirty || window.confirm('이 창에서 저장하지 않은 변경을 버리고 목록으로 이동할까요?')) {
      locks.dirty = false
      open(null)
    }
  }
  return (
    <Workspace.Provider
      value={{ data: { managed_systems: ['EMS'], contracts: new Map() }, Header: () => null }}
    >
      <Editor
        sandbox
        {...{ procedure, catalog, bridge, locks, back }}
        action={{ jobId: hash === 'join' ? 'record' : hash === 'edit' ? 'collect' : 'lookup' }}
        draft={def || draft}
      />
    </Workspace.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <Confirmations>
    <Home />
  </Confirmations>,
)
