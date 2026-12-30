export const meanings = {
  GET: ['정보 조회', '주소에 조회 조건을 붙여 정보를 가져옵니다.'],
  POST: ['데이터 전달', '요청 본문에 값을 담아 보냅니다. 검색과 등록에 모두 쓰입니다.'],
  PUT: ['전체 교체', '지정한 항목을 보낸 내용으로 교체합니다.'],
  PATCH: ['일부 수정', '선택한 항목에서 지정한 값만 바꿉니다.'],
  DELETE: ['삭제 요청', '지정한 항목의 삭제를 요청합니다.'],
  HEAD: ['응답 정보 확인', '내용을 내려받지 않고 응답 정보를 확인합니다.'],
  OPTIONS: ['지원 방식 확인', '서버가 지원하는 요청 방식 등의 정보를 확인합니다.'],
}

export const hasFileInput = (op) => !!op?.inputs?.some((p) => p.in === 'file')
export const metadataOnly = (op) => ['HEAD', 'OPTIONS'].includes(op?.method)
export const previewOnly = (op) =>
  !(op?.method === 'POST' && op?.read_only_post === true) &&
  !hasFileInput(op) &&
  op?.method !== 'GET' &&
  !metadataOnly(op)
export const queryKind = (op) =>
  hasFileInput(op)
    ? op.fileMode99
      ? '파일 분석'
      : '파일 전송'
    : previewOnly(op)
      ? '변경 가능'
      : '조회 전용'
export const operationPurpose = (op) => (op.purpose && op.purpose !== op.name ? op.purpose : '')
export const methodDetail = (op) =>
  hasFileInput(op)
    ? op.fileMode99
      ? '제품 안에서 점검표 내용을 읽습니다.'
      : op.request_settings?.body_type === 'binary'
        ? '파일 원본을 요청 본문으로 전송합니다.'
        : '원본 파일을 multipart/form-data로 전송합니다.'
    : meanings[op?.method]?.[1] || 'API 문서에 정해진 방식입니다.'
export const sampleValues = (op) => (op.local ? { ...op.test_values } : {})
export const examplesFor = (op) => {
  const p = op.inputs[0]
  if (!op.local || !p) return []
  if (p.options?.length) return p.options.slice(0, 2).map((option) => [option.id, option.name])
  return (p.enum || []).slice(0, 3).map((v) => [v])
}
