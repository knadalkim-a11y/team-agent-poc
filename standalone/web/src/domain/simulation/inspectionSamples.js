import { visibleInput } from '../fields.js'
// The installation's three read-only examples have public, fixed answers.
// Never use the URL, operation name or another user's previous result to infer a response.
const localNames = new Set(['api-ees-v1-state', 'api-ees-v1-alarm', 'api-ees-v1-action'])
export const bundledSample = (op) => op?.local && op.version === 1 && localNames.has(op.id)

// Procedure copies and newly authored steps have generated field IDs.
// Accept only the input actually wired to the built-in state query. Other
// fields, files and arbitrary responses still cannot be promoted.
export function bundledDeviceInput(step, field) {
  if (!visibleInput(field) || !['text', 'single'].includes(field.type)) return false
  return step.calls.some(({ op, l }) => {
    const binding = l?.inputs?.device
    return (
      bundledSample(op) &&
      op.id === 'api-ees-v1-state' &&
      !binding?.shared &&
      binding?.input === field.id &&
      (!field.source?.api_connection_id || field.source.api_connection_id === l.id)
    )
  })
}
export function inspectionSample(id, values) {
  if (id === 'api-ees-v1-state') {
    const { device } = values
    if (device === 'EQ-FAIL') return { failed: true, rows: [] }
    if (device === 'EQ-EMPTY') return { rows: [] }
    const normal = ['EQ-0001', 'EQ-0002'].includes(device)
    return { rows: [{ state: normal ? '정상' : '이상', vibration: normal ? 2.6 : 18, eqId: device }] }
  }
  if (id === 'api-ees-v1-alarm') return { rows: [{ code: 'E104', level: '경고', count: 2 }] }
  if (id === 'api-ees-v1-action') {
    const steps = new Map([
      ['E104', ['센서 연결 확인', '설비 보전']],
      ['E888', ['설비 점검 이력 확인', '설비 운영']],
      ['E205', ['전원 연결 확인', '전기 보전']],
    ])
    if (!steps.has(values.code)) return { failed: true, rows: [] }
    const [step, team] = steps.get(values.code)
    return { rows: [{ step, team }] }
  }
  throw Error('연결된 API의 가정값을 설정해 주세요.')
}
