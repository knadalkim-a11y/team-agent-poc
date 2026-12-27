import { formsFor, rehearse } from './rehearsal.js'
import { proposeCriterion } from './criteria.js'

// Only the bundled inspection has these immutable examples. Its server-side
// installation receipt and first publication establish the original graph.
const examples = [
  ['alert', '이상', '알람 조회 후 기록 대기', 'EQ-0007', 'collect'],
  ['normal', '정상', '알람 없이 정상 확인', 'EQ-0001', 'normal'],
  ['empty', '결과 없음', '담당자 확인 대기', 'EQ-EMPTY', 'review'],
  ['fail', '조회 실패', '담당자 확인 대기', 'EQ-FAIL', 'review'],
]
export function inspectionCases(original) {
  if (!original?.byId.has('lookup')) return []
  const pick = { kind: 'all', key: 'lookup' }
  const answers = (state, rows) => ({ state, rows, source: 'custom' })
  return examples.map(([id, name, promise, device, next]) => {
    const forms = formsFor(original, pick)
    const alert = id === 'alert'
    forms.lookup.values.device = device
    forms.lookup.calls.state = ['fail', 'empty'].includes(id)
      ? answers(id, [])
      : answers('ok', [{ state: name, vibration: alert ? 18 : 2.6, eqId: device }])
    forms.collect.calls.alarm = answers('ok', [{ code: 'E104', level: '경고', count: 2 }])
    forms.collect.calls.action = answers('ok', [{ step: '센서 연결 확인', team: '설비 보전' }])
    function standard(decisions) {
      const trace = rehearse(original, pick, forms, decisions)
      const spec = proposeCriterion(original, pick, forms, decisions, trace)
      return {
        ...spec,
        id,
        builtin: true,
        name,
        promise,
        next,
        require: [next],
        forbid: alert ? ['normal', 'review'] : ['collect'],
      }
    }
    const spec = standard({})
    if (!alert) {
      spec.variants = {
        completed: standard({ [next]: 'completed' }),
        unchecked: standard({ [next]: 'unchecked' }),
      }
    }
    return spec
  })
}
