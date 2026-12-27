import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

test('업무 규칙은 화면과 독립적이고 실제 수행과 시뮬레이션은 서로를 호출하지 않는다', () => {
  const root = fileURLToPath(new URL('../src/domain/', import.meta.url))
  for (const file of readdirSync(root, { recursive: true })) {
    if (!/\.[jt]sx?$/.test(file)) continue
    const source = readFileSync(join(root, file), 'utf8')
    const origin = file.split(sep)[0]
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      const target = relative(root, resolve(root, dirname(file), fileName)).split(sep)[0]
      const edge = file + ' → ' + fileName
      assert.ok(fileName.startsWith('.') && target !== '..', edge)
      if (origin === 'execution') assert.notEqual(target, 'simulation', edge)
      if (origin === 'simulation') assert.notEqual(target, 'execution', edge)
    }
  }
})
