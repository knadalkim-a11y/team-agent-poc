import { isAlias, isMap, isScalar, isSeq, parseDocument } from 'yaml'

const MAX_BYTES = (7 * 1024 * 1024) / 4
const MAX_DEPTH = 40
const MAX_NODES = 50000
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor', '<<'])

class SpecInputError extends Error {}

function fail(message) {
  throw new SpecInputError(message)
}

// JSON is also a YAML 1.2 document. Check the original pairs before building
// JavaScript objects so duplicate names can't silently overwrite earlier values.
export function readSpec(text) {
  if (typeof text !== 'string' || !text.trim()) fail('OpenAPI 명세를 JSON 또는 YAML로 붙여넣으세요.')
  if (text.length > MAX_BYTES || new TextEncoder().encode(text).length > MAX_BYTES) {
    fail('명세 크기를 1.75 MB 이하로 줄여 주세요.')
  }
  let remaining = MAX_NODES
  function read(node, depth) {
    if (depth > MAX_DEPTH) fail('명세의 중첩 깊이를 40단계 이하로 줄여 주세요.')
    if (--remaining < 0) fail('명세의 항목이 너무 많아 처리할 수 없어요.')
    if (node == null) return null
    if (isAlias(node) || node.anchor || node.tag) {
      fail('YAML 앵커, 별칭과 태그를 제거하고 실제 값을 입력하세요.')
    }
    if (isScalar(node)) {
      const value = node.value
      if (
        value === null ||
        typeof value === 'string' ||
        typeof value === 'boolean' ||
        Number.isFinite(value)
      ) {
        return value
      }
      fail('명세에 JSON으로 표현할 수 없는 값이 있어요.')
    }
    if (isSeq(node)) return node.items.map((item) => read(item, depth + 1))
    if (!isMap(node)) fail('명세의 항목 형식을 확인하세요.')
    const result = {}
    for (const pair of node.items) {
      if (!isScalar(pair.key)) fail('명세의 키는 문자열이나 숫자로 작성하세요.')
      const raw = read(pair.key, depth + 1)
      if (typeof raw !== 'string' && typeof raw !== 'number')
        fail('명세의 키는 문자열이나 숫자로 작성하세요.')
      const key = String(raw)
      if (blockedKeys.has(key)) fail('사용할 수 없는 예약 키나 병합 키가 있어요.')
      if (Object.hasOwn(result, key)) fail('명세의 같은 위치에 중복된 키가 있어요.')
      result[key] = read(pair.value, depth + 1)
    }
    return result
  }
  try {
    const doc = parseDocument(text, {
      version: '1.2',
      schema: 'core',
      merge: false,
      resolveKnownTags: false,
      // Detect duplicates in linear time, including 200 and "200".
      uniqueKeys: false,
      strict: true,
      prettyErrors: false,
      logLevel: 'error',
    })
    if (doc.errors.length || doc.warnings.length || doc.directives.yaml.version !== '1.2') {
      fail('JSON 또는 YAML 1.2 문서 한 개만 입력하고 문법과 들여쓰기를 확인하세요.')
    }
    if (!isMap(doc.contents)) fail('명세의 맨 위에는 객체가 필요해요.')
    return read(doc.contents, 0)
  } catch (error) {
    if (error instanceof SpecInputError) throw error
    // Do not forward parser errors, which may contain the pasted spec or credentials.
    throw new Error('명세의 문법, 크기와 중첩 깊이를 확인하세요.')
  }
}
