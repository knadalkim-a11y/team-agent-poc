import { workbookMime } from '../../../../../standalone/web/src/domain/connections/fileInputs.js'

export const longLabels = {
  file: '점검표',
  equipmentId: '설비 ID',
  plantCode: '공장 코드',
  lineCode: '생산 라인',
  inspectionDate: '점검일',
  shift: '근무조',
  result: '분석표',
  issueCount: '이상 건수',
  inspectedCount: '점검 항목 수',
  normalCount: '정상 건수',
  warningCount: '주의 건수',
  criticalCount: '위험 건수',
  maxTemperature: '최고 온도',
  maxVibration: '최대 진동',
  minPressure: '최저 압력',
  maxCurrent: '최대 전류',
  avgSpeed: '평균 운전 속도',
  needsReview: '재점검 필요',
  hasMissingData: '누락 데이터 여부',
  analysisStatus: '분석 상태',
  validationStatus: '검증 상태',
  reportStatus: '보고서 생성 상태',
  archiveStatus: '보관 상태',
}

export const longValues = {
  equipmentId: 'EQ-0152',
  plantCode: 'P01',
  lineCode: 'L03',
  inspectionDate: '2026-12-30',
  shift: '주간',
}

const request = {
  file: { title: longLabels.file, type: 'string', format: 'binary', contentMediaType: workbookMime },
}
for (const [key, example] of Object.entries(longValues)) {
  request[key] = { title: longLabels[key], type: 'string', example }
}

const response = {
  result: {
    title: longLabels.result,
    type: 'string',
    contentEncoding: 'base64',
    contentMediaType: workbookMime,
  },
}
for (const [key, type] of Object.entries({
  issueCount: 'integer',
  inspectedCount: 'integer',
  normalCount: 'integer',
  warningCount: 'integer',
  criticalCount: 'integer',
  maxTemperature: 'number',
  maxVibration: 'number',
  minPressure: 'number',
  maxCurrent: 'number',
  avgSpeed: 'number',
  needsReview: 'boolean',
  hasMissingData: 'boolean',
  analysisStatus: 'string',
  validationStatus: 'string',
  reportStatus: 'string',
  archiveStatus: 'string',
})) {
  response[key] = { title: longLabels[key], type }
}

export const longSample = JSON.stringify(
  {
    openapi: '3.1.0',
    info: { title: '설비 점검', version: '1.0' },
    servers: [{ url: 'https://api.example.test' }],
    paths: {
      '/v1/inspections/analyze': {
        post: {
          summary: '점검표 종합 분석',
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  required: ['file', 'equipmentId', 'plantCode', 'inspectionDate'],
                  properties: request,
                },
              },
            },
          },
          responses: {
            200: {
              description: '분석 완료',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['result', 'issueCount', 'inspectedCount', 'normalCount', 'analysisStatus'],
                    properties: response,
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  null,
  2,
)

const measurements = {
  issueCount: 2,
  inspectedCount: 5,
  normalCount: 3,
  warningCount: 1,
  criticalCount: 1,
  maxTemperature: 86,
  maxVibration: 5.8,
  minPressure: 0.6,
  maxCurrent: 11,
  avgSpeed: 1480,
  needsReview: true,
  hasMissingData: false,
}
export function exampleValue(r) {
  if (r.type === 'string') return '완료'
  const val = Object.hasOwn(measurements, r.key) ? measurements[r.key] : undefined
  if (r.type === 'boolean') return String(typeof val === 'boolean' ? val : true)
  return String(typeof val === 'number' && (r.type !== 'integer' || Number.isInteger(val)) ? val : 2)
}
