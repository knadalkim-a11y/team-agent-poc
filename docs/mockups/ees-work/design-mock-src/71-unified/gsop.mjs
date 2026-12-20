import { linkedExample } from './linked.mjs'
import { cases } from './examples.mjs'
import { uid } from './schema.mjs'
import { blank, createJob, pasteStages } from './engine.mjs'
import { catalogues, blueprint } from './work.mjs'
export const templates = {
  jig: {
    stage: '예방 점검',
    list: ['사용 횟수 500회 이상인 지그 선정', '최근 90일 지그 보전 이력 확인'],
    final: '추가 보전 필요 여부 판단',
    last: '후속 조치',
    instruction: '보전 이력과 현장 상태를 대조해 추가 보전이 필요한 지그를 확인합니다.',
    criteria: '추가 보전이 필요한 지그와 사유를 확인했습니다.',
    skills: ['targets', 'care'],
    focus: '지그별 이력 확인',
    numbers: '지그 12개 중 6개 선정',
  },
  alarm: {
    stage: '장애 현황 확인',
    list: ['3등급 이상 설비 알람 선별', '알람별 조치 지침 확인'],
    final: '담당 팀에 조치 내용 전달',
    last: '현장 대응',
    instruction:
      '알람이 발생한 설비와 담당 팀을 확인합니다. 지침이 없는 알람은 담당자에게 별도 확인합니다.',
    criteria: '모든 긴급 알람의 대응 방법과 담당 팀을 확인했습니다.',
    skills: ['signals', 'guidance'],
    focus: '설비별 조치 지침 확인',
    numbers: '알람 8건 중 4건 선정',
  },
  lot: {
    stage: '공정 조건 검증',
    list: ['허용 범위를 벗어난 LOT 선별', 'LOT별 후속 조치 확인'],
    final: '재측정 필요 여부 판단',
    last: '결과 검토',
    instruction:
      '허용 범위를 벗어난 LOT와 후속 조치를 확인합니다. 누락되거나 중복된 LOT가 있으면 조치 전 확인합니다.',
    criteria: '선정된 모든 LOT의 처리 방향을 검토했습니다.',
    skills: ['limits', 'follow'],
    focus: '레시피별 결과 확인',
    numbers: 'LOT 9개 중 4개 선정',
  },
}
export function seed(which = 'jig') {
  const def = templates[which],
    c = cases[which]
  return {
    system: c.system,
    category: which === 'alarm' ? '장애대응' : '운영',
    name: c.title,
    desc: c.description,
    text: ['[' + def.stage + ']', ...def.list, '[' + def.last + ']', def.final].join('\n'),
    seed: which,
  }
}
export function startDoc(system = 'EMS', which) {
  const initial = which ? seed(which) : {}
  return { ...blank(initial.system || system), entryForm: true, text: '', ...initial }
}
export function parseList(text, stage = '업무 진행') {
  let group = stage || '업무 진행',
    lines = []
  for (const raw of text.split(/\r?\n/)) {
    let s = raw.trim()
    if (!s) continue
    if (/^단계(명| 이름)?\t작업(명| 이름)?(\t|$)/.test(s)) continue
    const m = s.match(/^\[([^\]]+)\]$/) || s.match(/^#{1,3}\s+(.+)/)
    if (m) {
      group = m[1].trim() || group
      continue
    }
    if (raw.includes('\t')) {
      const row = raw.split('\t')
      if (row[0].trim()) group = row[0].trim()
      if (!row[1]?.trim()) continue
      lines.push([group, ...row.slice(1, 4)].join('\t'))
    } else {
      s = s.replace(/^([-*•·]\s+|\d+[.)]\s+)/, '')
      if (s) lines.push(group + '\t' + s)
    }
  }
  return pasteStages(lines.join('\n'), stage)
}
export function asManual(start) {
  const { entryForm, text, seed: which, ...d } = start
  const stages = parseList(text)
  const def = templates[which]
  if (def)
    for (const job of stages.flatMap((s) => s.jobs)) {
      if (job.name === def.final) {
        job.instructions = def.instruction
        job.criteria = def.criteria
      }
    }
  return { ...d, name: d.name.trim(), stages }
}
export function connected(which) {
  return linkedExample(asManual(startDoc(undefined, which)), which)
}
export function guided(which) {
  const d = asManual(startDoc(undefined, which)),
    def = templates[which]
  let previous = []
  d.stages[0].jobs = d.stages[0].jobs.map((job, i) => {
    const id = def.skills[i],
      feature = { id, ...catalogues[id] }
    const j = blueprint(job, feature, previous)
    previous.push({ job: j, domain: feature.domain })
    return j
  })
  const last = d.stages[1].jobs[0]
  last.evidence = d.stages[0].jobs[1].id
  last.gate = d.stages[0].jobs[0].id
  last.when = 'some'
  return { ...d, example: which }
}
export function simpleTask(system, def) {
  let d = blank(system)
  d.name = def.name + ' 절차'
  d.stages[0].name = '대상 확인'
  d.stages[0].jobs = [blueprint(createJob('manual', '', def.name), def)]
  return d
}
