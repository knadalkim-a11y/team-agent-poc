import test from 'node:test'
import assert from 'node:assert/strict'
import { numeric114, sheetLayout114, verdict114 } from '../src/features/builder/previewSheet114.js'
import { parseCSV } from '../src/shared/files.js'

test('표의 앞뒤 설명과 원본의 번호, 측정값, 단위, 상한을 그대로 보존한다', () => {
  const input = [
    ['설비 점검표', '', '', '', '', ''],
    ['설비 ID', 'EQ-0152', '점검일', '2026-12-30'],
    ['번호', '점검 항목', '측정값', '단위', '상한', '판정'],
    ['01', '진동', '5.8', 'mm/s', '4.5', '이상'],
    ['03', '온도', '21.00', '°C', '25', '정상'],
    ['점검 2건 · 정상 1건 · 이상 1건'],
  ]
  const result = sheetLayout114(input)
  assert.equal(result.title, input[0][0])
  assert.deepEqual(result.meta, input[1])
  assert.deepEqual(result.headings, input[2])
  assert.deepEqual(result.rows, input.slice(3, 5))
  assert.equal(result.summary, input[5][0])
  assert.equal(result.numbered, true)
  assert.ok(numeric114('-1,030.25'))
  assert.ok(!numeric114('EQ-0152'))
})

test('CSV의 첫 행을 설비 메타데이터로 오인하지 않고, 메모와 마지막 줄을 유지한다', () => {
  const rows = parseCSV('설비 ID,상태\nEQ-0152,정상\nEQ-0003,이상\n"<script>표시</script>"')
  const result = sheetLayout114(rows)
  assert.deepEqual(result.headings, ['설비 ID', '상태'])
  assert.equal(result.numbered, false)
  assert.deepEqual(result.rows, rows.slice(1))
  assert.equal(result.summary, '')
})

test('빈 시트, 제목이 모호한 표, 드문드문 채운 셀, 숫자로 시작한 표는 행을 모두 유지한다', () => {
  for (const rows of [
    [],
    [['값']],
    [
      ['1', '2'],
      ['3', '4'],
    ],
    [
      ['중복', '중복'],
      ['a', 'b'],
    ],
    [['설비 점검표'], [], ['', '한 칸', ''], ['', '', '', '마지막']],
  ]) {
    const result = sheetLayout114(rows)
    assert.deepEqual(result.rows, rows)
    assert.equal(result.title, '')
    assert.equal(result.numbered, false)
  }
  assert.deepEqual(sheetLayout114([[], ['', '', '보존']]).headings, ['A', 'B', 'C'])
})

test('명시적인 판정 열에서 정상·이상만 강조하고 입력값을 해석하거나 상태를 추론하지 않는다', () => {
  assert.equal(verdict114('판정', '정상'), '정상')
  assert.equal(verdict114('점검 결과', '이상'), '이상')
  for (const [heading, value] of [
    ['비고', '이상'],
    ['판정', '이상 없음'],
    ['상태', '5.8'],
    ['결과', '<b>이상</b>'],
  ]) {
    assert.equal(verdict114(heading, value), undefined)
  }
})
