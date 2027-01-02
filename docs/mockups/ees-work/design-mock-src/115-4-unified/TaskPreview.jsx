import { ArrowRight, Braces, FileSpreadsheet, FileText, Workflow } from 'lucide-react'
import { titleOf } from '../115-2-unified/model'
import './preview.css'

function TypeMark({ row }) {
  const Icon = row.type !== 'file' ? Braces : row.ext === 'XLSX' ? FileSpreadsheet : FileText
  return (
    <span className="w4pv-mark" aria-hidden="true">
      <Icon size={15} strokeWidth={1.8} />
    </span>
  )
}

function DisplayName({ row }) {
  return (
    <span className="w4pv-label" data-blank={!row.label?.trim()}>
      {row.label?.trim() || '이름 미입력'}
    </span>
  )
}

function inputType(r) {
  return (
    (r.type === 'file' && r.ext && r.ext !== '파일' ? titleOf(r) + ' 파일' : titleOf(r)) +
    (r.array ? ' 배열' : '')
  )
}

export default function TaskPreview({ name, inputs, outputs }) {
  return (
    <section className="w4pv" data-task-preview aria-label="업무 절차 미리보기">
      <h2 className="w4pv-heading">
        <Workflow size={18} aria-hidden="true" />
        업무 절차 미리보기
      </h2>
      <div className="w4pv-canvas">
        <article className="w4pv-card">
          <h3 className="w4pv-title">
            <span>1.1</span>
            <strong>{name?.trim() || '이름 미입력'}</strong>
          </h3>
          <div className="w4pv-inputs">
            <div className="w4pv-map w4pv-columns">
              <span>작업 INPUT</span>
              <span>API 요청 항목</span>
            </div>
            {inputs.length === 0 && <p className="w4pv-empty">요청 항목 없음</p>}
            {inputs.map((r, i) => (
              <div className="w4pv-map" key={i}>
                <span className="w4pv-source" data-file={r.type === 'file'}>
                  <TypeMark row={r} />
                  {inputType(r)}
                </span>
                <ArrowRight size={16} className="w4pv-arrow" aria-hidden="true" />
                <div className="w4pv-dest">
                  <DisplayName row={r} />
                  {r.required && (
                    <span className="w4pv-required" aria-label="필수">
                      *
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="w4pv-outputs">
            <h4 className="w4pv-columns">산출물</h4>
            {outputs.length === 0 ? (
              <p className="w4pv-empty">산출물 없음</p>
            ) : (
              <div className="w4pv-chips">
                {outputs.map((r, i) => (
                  <span key={i} className="w4pv-chip" data-file={r.type === 'file'} title={inputType(r)}>
                    <TypeMark row={r} />
                    <DisplayName row={r} />
                    {r.array && <small>배열</small>}
                  </span>
                ))}
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  )
}
