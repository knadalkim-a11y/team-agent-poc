import { useLoad, Wait } from '../../shared/ActionUI.jsx'

// The editor toolbar needs additional Korean font subsets. Request them with
// the module, before laying out a long graph. This never reads user data.
function loadStudio() {
  document.fonts?.load("500 14px 'Noto Sans KR Variable'", '전체 실행').catch(() => {})
  return import('../builder/Studio.jsx')
}

export function prepareStudio() {
  // A pointer press may fetch assets, but cannot create or read a draft.
  loadStudio().catch(() => {})
}

// Start the editor bundle and its existing authorised reads together. Each open has
// its own abort signal, so leaving a slow screen cannot install a stale draft.
export default function Studio(props) {
  const { bridge, action } = props
  const state = useLoad(
    async (signal) => {
      const view = loadStudio()
      if (action.kind === 'drafts') return { Screen: (await view).Drafts }
      const { workflowId = '', systemId } = action
      const [studio, ws, cat] = await Promise.all([
        view,
        bridge.inspect('state', { system_id: systemId, workflow_id: workflowId }, signal),
        bridge.inspect('catalog', {}, signal).catch((e) => {
          if (e.status === 401 || e.status === 403 || action.addApi) throw e
          return { api_catalog: null }
        }),
      ])
      return { Screen: studio.Editor, data: studio.editorData(action, ws, cat) }
    },
    [bridge, action.key],
  )
  if (!state.value) return <Wait state={state} title="업무 절차" />
  const { Screen, data } = state.value
  return <Screen {...props} {...data} />
}
