import React, { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  RotateCcw,
  FilePlus2,
  Layers,
  Activity,
  Boxes,
  SlidersHorizontal,
  FolderOpen,
} from 'lucide-react'
import { cases } from './examples.mjs'
import { templates, startDoc } from './gsop.mjs'
import { Segment } from './common.jsx'
export function ExampleButton({ app }) {
  return (
    <button className="n-examples" aria-label="업무 예시" onClick={() => app.gs.show('examples')}>
      <Layers size={15} />
      <span>업무 예시</span>
      <ChevronDown size={13} />
    </button>
  )
}
export function Examples({ app }) {
  const g = app.gs
  const [mode, set] = useState('ready')
  return (
    <>
      <div className="n-picker">
        <Segment
          label="예시 사용 방법"
          value={mode}
          set={set}
          options={{ ready: '완성본 열기', practice: '직접 설정하기' }}
        />
        <p className="g-help">
          {mode === 'ready'
            ? 'API 연결을 설정한 예시입니다. 작업을 누르면 조건을 바꿀 수 있습니다.'
            : '작성할 내용만 불러옵니다. 먼저 절차를 만든 후 작업마다 API를 연결해 보세요.'}
        </p>
        {Object.entries(cases).map(([id, c], i) => {
          const Mark = [Boxes, Activity, SlidersHorizontal][i]
          return (
            <button
              key={id}
              className="n-option"
              aria-current={g.doc.example === id && mode === 'ready' ? 'true' : undefined}
              onClick={() =>
                mode === 'ready' ? g.switchDoc(app, null, id) : g.switchDoc(app, startDoc(c.system, id))
              }
            >
              <span className="g-glyph g-query">
                <Mark size={18} />
              </span>
              <span className="g-flexcol">
                <strong>{c.title}</strong>
                <small>
                  {c.system} · {templates[id].focus}
                </small>
              </span>
              <ChevronRight size={16} />
            </button>
          )
        })}
        {g.doc.example && (
          <button className="g-quiet" onClick={() => g.resetExample()}>
            <RotateCcw size={15} />
            현재 예시 초기화
          </button>
        )}
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={() => g.show('library')}>
          <FolderOpen size={16} />
          저장한 초안
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={() => g.switchDoc(app, null, 'blank')}>
          <FilePlus2 size={16} />새 절차 작성
        </button>
      </div>
    </>
  )
}
