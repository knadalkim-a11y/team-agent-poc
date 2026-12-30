import { request101, definition101 } from './http101.js'
import React from 'react'
import { meanings, methodDetail, previewOnly } from '../../domain/connections/methods.js'
import { valueText } from '../../domain/connections/plan.js'
import { protectedKey } from './parameters.js'
import { ShieldCheck } from 'lucide-react'

export function Method({ op, args = {} }) {
  const { url, body, headers, form } = request101(op, args, true)
  const [base, suffix] = url.split('?')
  const help = methodDetail(op)
  return (
    <div className="protocol88">
      <div className="url88">
        <strong data-method={op.method}>{op.method}</strong>
        <code>
          {base}
          {suffix && <span className="query88">?{suffix}</span>}
        </code>
      </div>
      {form && (
        <div className="methodBody101">
          {op.request_settings.body_type === 'urlencoded' ? 'URL 인코딩 폼' : 'Multipart 폼'}{' '}
          <code>
            {form.map(({ key, value }) => key + '=' + (value ?? '(작업에서 지정)')).join(' · ')}
          </code>
        </div>
      )}
      {!!Object.keys(body ?? {}).length && (
        <div className="methodBody101">
          {op.request_settings?.content_type || 'Body'}{' '}
          <code>{typeof body === 'string' ? body : JSON.stringify(body)}</code>
        </div>
      )}
      {!!Object.keys(headers).length && (
        <div className="methodBody101">
          Header <code>{JSON.stringify(headers)}</code>
        </div>
      )}
      <span>{help}</span>
    </div>
  )
}

export function MethodHelp({ op }) {
  const changing = previewOnly(op)
  return (
    <div className={'explain88' + (changing ? ' possible88' : '')}>
      <span>
        <b>{op.method}</b> · {op.url ? methodDetail(op) : meanings[op.method]?.[1]}
      </span>
      <details>
        <summary>방식 비교</summary>
        <p>API 문서에 지정된 방식을 선택하세요. POST는 검색에도, 등록에도 쓰입니다.</p>
        <dl>
          {Object.entries(meanings).map(([key, [name, desc]]) => (
            <React.Fragment key={key}>
              <dt>{key}</dt>
              <dd>
                {name} · {desc}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      </details>
    </div>
  )
}

export function ReviewRequest({ op, args }) {
  const fields = op.inputs.filter((f) => Object.hasOwn(args, f.name))
  return (
    <div className="preview88">
      <div className="held88" role="status">
        <ShieldCheck size={17} />
        <b>{op.method} 미리보기 · 전송하지 않음</b>
      </div>
      <dl className="pairs88">
        {fields.map((f) => (
          <React.Fragment key={f.name}>
            <dt>{f.label || f.name}</dt>
            <dd>{valueText(args[f.name])}</dd>
          </React.Fragment>
        ))}
      </dl>
      {!fields.length && <p>실행 시 입력할 항목이 없습니다.</p>}
      <p>실제로 전송하면 데이터가 바뀔 수 있습니다. 이 미리보기에는 실제 응답이 없습니다.</p>
    </div>
  )
}
