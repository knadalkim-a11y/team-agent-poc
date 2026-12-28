import { add100, compile100, control100, judge100 } from '../../domain/graph/free100.js'
import { outline } from '../../domain/graph/actions.js'

// The opt-in link starts a fresh, unsaved exercise. Use the same graph operations
// as the editor and keep the seven procedures and the local run history intact.
export function receiving100(draft) {
  draft.name = '입고 검사와 출하 판정'
  draft.description = '성적서를 검토하고 필요한 보완을 마친 뒤 출하를 등록합니다.'
  outline(draft).root.name = draft.name
  const [check, compare, retry, quality, merge, approve, finish] = [
    '성적서 검토',
    '검사표 대조',
    '재검 요청',
    '품질팀 확인',
    '보완 내역 정리',
    '담당자 승인',
    '출하 등록',
  ].map((name) => add100(draft, name))
  judge100(draft.nodes[check], compare, approve, '보완', '통과')
  judge100(draft.nodes[compare], retry, quality, '재검', '적합')
  control100(draft, retry, merge)
  control100(draft, quality, merge)
  control100(draft, merge, finish)
  control100(draft, approve, finish)
  return compile100(draft)
}
