import * as base from './model/ontology.js'
export const terms = {
  ...base.terms,
  area: '업무 영역',
  scope: '업무 범위',
  service: 'API 서비스',
  action: '행위',
  concept: '정보의 의미',
  role: '업무상 역할',
}
export const evidenceTypes = {
  ...base.evidenceTypes,
  derived: '명세에서 계산',
  reviewed: '시안에서 확인',
  candidate: '검토 후보',
  inherited: '상위 단계 조건',
  binding: '입력에 따른 선행 조건',
}
const rule = (source, name, target, basis, meaning) => ({ source, name, target, basis, meaning })
export const relations = {
  ...base.relations,
  IN_AREA: rule('area', '소속 시스템', 'system', 'definition', '업무 영역을 관리하는 시스템입니다.'),
  IN_SCOPE: rule('scope', '소속 영역', 'area', 'scenario', '영역 안에서 다루는 업무 범위입니다.'),
  COVERS: rule(
    'workflow',
    '업무 범위',
    'scope',
    'scenario',
    '업무 범위는 별도로 지정합니다. API 이름으로 추정하지 않습니다.',
  ),
  SERVED_BY: rule(
    'api',
    '소속 서비스',
    'service',
    'contract',
    'API가 등록된 서비스와 절차의 관리 시스템을 구분합니다.',
  ),
  PERFORMS: rule('position', '수행 방식', 'action', 'scenario', '이 작업에서 수행하는 행위입니다.'),
  HANDLES: rule(
    'position',
    '대상과 역할',
    'role',
    'reviewed',
    '작업에서 다루는 대상의 역할입니다. 근거와 확인 상태를 별도로 봅니다.',
  ),
  ROLE_OF: rule('role', '업무 대상', 'topic', 'reviewed', '같은 대상이 여러 역할로 쓰일 수 있습니다.'),
  INPUT_MEANS: rule(
    'input',
    '필요 정보',
    'concept',
    'reviewed',
    '명세와 부서 기준에서 정의한 식별 범위와 뜻을 대조합니다.',
  ),
  OUTPUT_MEANS: rule(
    'output',
    '제공 정보',
    'concept',
    'reviewed',
    '의미가 같아도 실제 연결을 설정한 작업에만 전달됩니다.',
  ),
  REVIEW_FIELD: rule(
    'position',
    '검토할 항목',
    'output',
    'candidate',
    '수행 지침에서 언급한 항목입니다. 자동 입력으로 세지 않습니다.',
  ),
  PRECEDES: rule(
    'position',
    '선행 조건',
    'position',
    'definition',
    '지정한 조건, 상위 단계 조건과 입력 결과 확정 조건을 합쳐 검사합니다.',
  ),
  USES_TASK: rule(
    'position',
    '호출 기준',
    'task',
    'derived',
    '기본 기준은 같은 API 판의 기술적 분류입니다. 각 작업의 용도와 완료 조건도 대조해야 합니다.',
  ),
}
export const verbs = Object.fromEntries(Object.entries(relations).map(([k, v]) => [k, v.name]))
