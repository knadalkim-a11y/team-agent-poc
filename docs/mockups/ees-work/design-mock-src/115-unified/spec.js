import {
  inspectText,
  registryDraft114,
} from '../../../../../standalone/web/src/features/tools/import109.js'
import {
  requestRows114,
  responseRows114,
} from '../../../../../standalone/web/src/features/tools/registry114.js'
import {
  fileFormats,
  workbookMime,
} from '../../../../../standalone/web/src/domain/connections/fileInputs.js'
import { blocked108 } from '../../../../../standalone/web/src/features/tools/safe109.js'

const equipment = 'equipmentId: { type: string, title: 설비 ID, example: EQ-0152 }'
function example(content) {
  return `openapi: 3.1.0
info: { title: 설비 점검, version: '1.0' }
servers:
  - url: https://api.example.test
paths:
  /v1/inspections/analyze:
    post:
      summary: 점검표 분석
      requestBody:
        required: true
        content:
${content}
      responses:
        '200':
          description: 분석 완료
          content:
            application/json:
              schema:
                type: object
                required: [result, issueCount]
                properties:
                  result:
                    title: 분석표
                    type: string
                    contentEncoding: base64
                    contentMediaType: ${workbookMime}
                  issueCount: { type: integer, title: 이상 건수 }`
}

function objectBody(mime, file) {
  return example(`          ${mime}:
            schema:
              type: object
              required: [file, equipmentId]
              properties:
                file:
                  title: 점검표
                  type: string${file}
                ${equipment}`)
}

export const samples = {
  multi: objectBody(
    'multipart/form-data',
    `
                  format: binary
                  contentMediaType: ${workbookMime}`,
  ),
  json: objectBody(
    'application/json',
    `
                  contentEncoding: base64
                  contentMediaType: ${workbookMime}`,
  ),
  binary: example(`          ${workbookMime}:
            schema: { type: string, format: binary, title: 점검표 }`),
  plain: objectBody('application/json', ''),
}

const labels = { file: '점검표', equipmentId: '설비 ID', result: '분석표', issueCount: '이상 건수' }

// The preview is intentionally schema-only. User-supplied examples, defaults,
// credentials, and file contents must not escape the local OpenAPI reader.
function rowOf(field, sample) {
  const { file, required, array, fileObject } = field
  const key = field.key === '응답 본문' ? '$' : field.key || '$'
  const label = sample && Object.hasOwn(labels, key) ? labels[key] : field.label || key
  const type = ['integer', 'number', 'boolean'].includes(field.type) ? field.type : 'string'
  return {
    key,
    label: blocked108(label) ? key : label,
    type: file ? 'file' : type,
    required: !!required,
    array: !!array,
    value: sample && key === 'equipmentId' ? 'EQ-0152' : '',
    ...(file && { ext: fileFormats[field.type] || '파일' }),
    ...(fileObject && { fileObject: true }),
    ...(field.rule && field.rule.kind !== 'base64' && { raw: true }),
  }
}

export function parseSpec(text) {
  const { operations } = inspectText(text)
  const sample = Object.values(samples).includes(text.trim())
  const choices = []
  let unsupported = false
  for (const op of operations) {
    if (op.method !== 'POST') continue
    for (const [index, body] of op.bodies.entries()) {
      const mode = body.format
      if (!['json', 'multi', 'binary'].includes(mode)) continue
      const warnings = new Set(op.warnings)
      let draft, fields
      try {
        draft = registryDraft114(op, index)
        if (mode === 'json')
          fields = requestRows114(draft, { entries: [] }).filter((f) => f.location === 'JSON')
      } catch {
        // An unsupported root JSON type must not hide other usable operations.
        unsupported = true
        continue
      }
      const mime =
        mode === 'multi' ? 'multipart/form-data' : mode === 'binary' ? draft.fileType : 'application/json'
      fields ??= body.fields.map((f) => ({
        key: f.name || 'file',
        type: f.content_type,
        file: f.type === 'file',
        required: f.required,
      }))
      const rows = fields.map((field) => rowOf(field, sample))
      const outputs = responseRows114(draft).map((field) => rowOf(field, sample))
      if (!sample) warnings.add('시험용 파일과 예시값은 가져오지 않습니다.')
      if (op.parameters.length || op.headers.some((h) => h.name.toLowerCase() !== 'accept'))
        warnings.add('이 목업은 요청 본문만 표시합니다. 경로 변수, 쿼리, 헤더는 제외했습니다.')
      if (!rows.some((r) => r.type === 'file'))
        warnings.add('파일 형식이 명시되지 않았습니다. 파일로 보낼 항목을 직접 지정하세요.')
      if (mode === 'json' && fields.some((f) => f.locked))
        warnings.add('중첩된 항목은 경로로 표시합니다. 실제 요청 구조는 원본 명세에서 확인하세요.')
      if (body.fields.some((f) => f.type === 'part' || (mode === 'multi' && f.type === 'json')))
        warnings.add('multipart의 JSON 항목은 이 목업에서 문자열로 표시합니다.')
      choices.push({
        name: blocked108(op.summary) ? op.id : op.summary,
        url: op.url,
        method: op.method,
        mode,
        mime,
        rows,
        outputs,
        warnings: [...warnings],
      })
    }
  }
  if (unsupported) {
    const reason = '지원하지 않는 요청 본문이 있습니다. JSON 객체 또는 파일 전송 항목을 확인하세요.'
    if (!choices.length) throw Error(reason)
    for (const choice of choices) choice.warnings.push(reason)
  }
  if (!choices.length)
    throw Error('JSON, multipart/form-data 또는 파일 원본을 받는 POST 요청이 없습니다.')
  return choices
}
