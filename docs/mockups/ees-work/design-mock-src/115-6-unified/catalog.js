import { book } from '../115-unified/model'
import {
  blank,
  fresh,
  isFile,
  titleOf,
  visible,
  formatLabel,
  mime,
  receiveLabel,
} from '../115-2-unified/model'
import { longValues } from '../115-3-unified/longSample'
import { storeTool, useOf, selected } from '../115-4-unified/workflow.js'

const link = (flow, step, version, outputs) => ({ flow, step, version, outputs })
const refs = () => ({ links: [], drafts: [], blockers: [] })
const lookup = (id, name, key, label, extra = {}) => ({
  ...blank(),
  ...refs(),
  id,
  name,
  service: '설비 관리',
  version: 1,
  url: 'https://api.example.test/v1/equipment/' + id,
  rows: [fresh('string', 'equipmentId', '설비 ID')],
  outputs: [{ ...fresh('string', key, label), include: true }],
  ...extra,
})
export function catalog(example) {
  return [
    {
      ...storeTool(example, 'inspection'),
      ...refs(),
      service: '설비 관리',
      version: 3,
      links: [
        link('설비 일일 점검', '1.2 점검 결과 분석', 3, '분석표 · 이상 건수'),
        link('월간 설비 진단', '2.1 이상 항목 집계', 2, '이상 건수'),
      ],
    },
    lookup('history', '설비 이력 조회', 'history', '정비 이력', {
      version: 2,
      drafts: [link('설비 정기 보전', '1.1 정비 이력 확인', 1)],
    }),
    lookup('status', '설비 상태 조회', 'status', '설비 상태'),
    lookup('uptime', '설비 가동률 조회', 'uptime', '', {
      legacy: true,
      rows: [
        fresh('string', 'equipmentId', ''),
        { ...fresh('string', 'plantCode', '공장 코드'), usage: 'fixed', constant: 'P01' },
      ],
      outputs: [
        { ...fresh('number', 'uptimeRate', ''), include: true },
        { ...fresh('integer', 'downtimeMinutes', ''), include: true },
      ],
    }),
    lookup('alarms', '알람 이력 조회', 'alarm', '최근 알람', { blockers: ['run', 'trial', 'schedule'] }),
    lookup('manual', '조치 방법 조회', 'guide', '조치 방법', { blockers: ['hidden', 'slot'] }),
    lookup('check', '설비 점검표 조회', 'title', '점검표 이름', { managed: true, service: '기본 제공' }),
  ]
}

export const reasons = {
  run: ['진행 중인 업무', '담당자와 진행 상황을 확인하고 업무가 끝난 뒤 다시 시도하세요.'],
  trial: [
    '업무 절차 시험 실행',
    '마지막 활동 후 24시간이 지나고 처리 중인 작업이 없으면 다음 시험 실행 때 정리 대상이 됩니다.',
  ],
  schedule: ['활성 예약', '운영자에게 예약 해제를 요청하세요.'],
  hidden: ['열람할 수 없는 업무', '해당 업무의 담당자에게 연결 상태를 확인하세요.'],
  slot: ['예약 작업', '대기 중이거나 처리 중인 예약 작업이 끝난 뒤 다시 시도하세요.'],
}
export const blocked = (t) => !!(t.managed || t.links.length || t.drafts.length || t.blockers.length)
export function revision(d, base) {
  const saved = storeTool(d, base?.id || 'tool-' + Date.now())
  const meta = base
    ? {
        service: base.service,
        links: base.links,
        drafts: base.drafts,
        blockers: base.blockers,
        managed: base.managed,
      }
    : { ...refs(), service: '등록한 도구' }
  return { ...meta, ...saved, version: (base?.version || 0) + 1 }
}

// Trial data, inferred examples and imported source text never count as changes to the stored API.
const how = { input: '작업 입력', fixed: '고정값', omit: '전송 안 함' }
function detail(r, out) {
  return [
    titleOf(r) + (r.array ? ' 배열' : ''),
    r.required ? '필수' : '선택',
    out ? receiveLabel(r) : r.encoded ? 'Base64' : '',
    r.fileObject ? '파일 객체' : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function changes(a, b) {
  const list = []
  function add(name, before, after, trial = true) {
    if (before !== after) list.push({ name, before: before || '없음', after: after || '없음', trial })
  }
  add('도구 이름', a.name.trim(), b.name.trim(), false)
  add('요청 방식', a.method, b.method)
  add('API 주소', a.url, b.url)
  add('전송 형식', formatLabel(a), formatLabel(b))
  if (mime(a) !== mime(b) && a.mode === b.mode) add('Content-Type', mime(a), mime(b))
  for (const out of [false, true]) {
    const rows = (d) => (out ? d.outputs : visible(d))
    const title = out ? '응답' : '요청'
    const older = rows(a),
      newer = rows(b)
    if (new Set(newer.map((r) => r.key)).size !== newer.length) add(title + ' 키', '고유', '중복')
    const name = (r) => r.label?.trim() || r.key
    for (const prev of older) {
      const item = newer.find((r) => r.key === prev.key)
      if (!item) {
        add(title + ' 삭제', name(prev) + ' (' + prev.key + ')', '삭제')
        continue
      }
      const target = name(item)
      add(title + ' · ' + item.key, prev.label?.trim(), item.label?.trim(), false)
      add(target + ' 형식', detail(prev, out), detail(item, out))
      if (out) {
        add(target + ' 파일명 키', prev.fileNameField || '', item.fileNameField || '')
        add(target + ' 산출물', selected(prev) ? '표시' : '숨김', selected(item) ? '표시' : '숨김', false)
      } else {
        add(target + ' 사용 방식', how[useOf(prev)], how[useOf(item)])
        if (useOf(item) === 'fixed' || useOf(prev) === 'fixed') {
          add(
            target + ' 고정값',
            useOf(prev) === 'fixed' ? prev.constant : '',
            useOf(item) === 'fixed' ? item.constant : '',
          )
        }
      }
    }
    for (const r of newer) {
      if (!older.some((prev) => prev.key === r.key))
        add(title + ' 추가', '', name(r) + ' (' + r.key + ')')
    }
    if (
      older.length === newer.length &&
      newer.every((r) => older.some((p) => p.key === r.key)) &&
      newer.some((r, i) => older[i].key !== r.key)
    )
      add(title + ' 순서', older.map(name).join(' · '), newer.map(name).join(' · '))
  }
  return list
}
export const hasTrial = (d) => d.rows.some((r) => r.value || r.files?.length)
export function fillExample(d) {
  return {
    ...d,
    rows: d.rows.map((r) => {
      if (useOf(r) !== 'input' || !visible(d).includes(r)) return r
      if (isFile(r))
        return !r.files?.length && ['XLSX', '파일', undefined].includes(r.ext)
          ? { ...r, files: [book] }
          : r
      if (r.value) return r
      const value =
        r.type === 'boolean'
          ? 'true'
          : ['integer', 'number'].includes(r.type)
            ? '1'
            : Object.hasOwn(longValues, r.key)
              ? longValues[r.key]
              : '예시'
      return { ...r, value }
    }),
  }
}
// Updating a schema must never silently switch the tool being edited or bind by translated label.
export function importEdits(next, current) {
  function merge(rows, old, out) {
    return rows.map((r) => {
      const before = old.find((p) => p.key === r.key && p.type === r.type && !!p.array === !!r.array)
      const clean = { ...r, files: [], value: '' }
      if (!before) return clean
      const label = before.label || r.label
      return out
        ? { ...clean, label, include: selected(before) }
        : {
            ...clean,
            label,
            usage: r.required && useOf(before) === 'omit' ? 'input' : useOf(before),
            constant: before.constant,
          }
    })
  }
  return {
    ...next,
    id: current.id,
    name: current.name,
    rows: merge(next.rows, visible(current), false),
    outputs: merge(next.outputs, current.outputs, true),
  }
}
