import { useConfirmation } from '../../shared/Confirmation'
import React, { useState } from 'react'
import { ArrowRight, Braces, Cable, Link2, UserRound, CheckCircle2, Sparkles } from 'lucide-react'
import { Modal, SearchBox, Empty } from '../../shared/WorkspaceUI.jsx'
import { Field } from '../../shared/ActionUI.jsx'
import { workflowOperation } from '../../domain/connections/workflowOperation.js'
import {
  isRead,
  asText,
  outline,
  bind,
  bindReview,
  formerConnection,
  parseValue,
  promptInput,
  setSource,
  sources,
} from '../../domain/graph/actions.js'

const allowed = (from, to) => from === to || to === 'array' || (from === 'integer' && to === 'number')
const resolve = (catalog, node) =>
  catalog?.apis.find(
    (a) => a.can_use && a.id === node.api_binding?.operation_id && a.version === node.api_binding.version,
  )
function Source({ node, field, change, others, catalog, factory }) {
  const b = node.api_binding,
    current = Object.hasOwn(b.inputs, field.name) ? b.inputs[field.name] : null
  const choices = others.flatMap((j) => {
    const api = resolve(catalog, j.node)
    return (api?.fields || []).flatMap((f) =>
      j.node.api_binding.outputs.includes(f.path) && allowed(f.type, field.type)
        ? [{ job: j, field: f, ref: JSON.stringify([j.node.id, f.path]) }]
        : [],
    )
  })
  const key = current?.result
    ? JSON.stringify([current.result.job_id, current.result.field])
    : current?.context || (current?.input ? 'prompt' : current ? 'fixed' : 'skip')
  const options = [
    ...(!field.required ? [['skip', '입력 생략']] : []),
    ['prompt', '수행할 때 입력'],
    ['fixed', '고정값'],
    ...(field.type === 'string'
      ? [['system_id', '시스템 ID'], ...(factory ? [['factory_id', '공장 ID']] : [])]
      : []),
    ...choices.map((c) => [
      c.ref,
      c.job.no + ' ' + c.job.node.name + ' → ' + (c.field.label || c.field.path),
    ]),
  ]
  if (!options.some((o) => o[0] === key))
    options.push([key, current?.result ? '기존 판의 결과 연결' : '출처를 선택하세요', true])
  function choose(value) {
    if (value === key) return
    change((n) => {
      if (value === 'prompt') return promptInput(n, field)
      const ref = choices.find((c) => c.ref === value)
      const src = ref
        ? { result: { job_id: ref.job.node.id, field: ref.field.path, confirmed: true } }
        : value === 'skip'
          ? null
          : value === 'fixed'
            ? { constant: '' }
            : { context: value }
      setSource(n, field, src)
    })
  }
  const selected = choices.find((c) => c.ref === key)
  function constant(raw) {
    let v = raw
    if (raw !== '' && field.type !== 'string') {
      try {
        v = parseValue(raw, field)
      } catch {
        /* keep incomplete JSON editable, validate before saving */
      }
    }
    change((n) => setSource(n, field, { constant: v }))
  }
  return (
    <div className="aWire">
      <div>
        <b>
          {field.label || field.name}
          {field.required ? ' *' : ''}
        </b>
        <code>{field.type}</code>
      </div>
      <ArrowRight size={15} />
      <div>
        <select
          aria-label={(field.label || field.name) + ' 입력 출처'}
          value={key}
          onChange={(e) => choose(e.target.value)}
        >
          {options.map(([k, name, disabled]) => (
            <option key={k} value={k} disabled={disabled}>
              {name}
            </option>
          ))}
        </select>
        {key === 'fixed' && (
          <input
            aria-label={(field.label || field.name) + ' 고정값'}
            value={asText(current.constant)}
            placeholder={field.type}
            onChange={(e) => constant(e.target.value)}
          />
        )}
        {selected && (
          <small>
            <CheckCircle2 size={13} />
            확정 결과 · {selected.field.label || selected.field.path}
          </small>
        )}
      </div>
    </div>
  )
}
export default function Bindings({ def, node, catalog: original, change }) {
  const catalog = original && { ...original, apis: original.apis.map(workflowOperation) }
  const [picker, setPicker] = useState(false)
  const [q, query] = useState('')
  const current = node.api_binding,
    op = resolve(catalog, node)
  const others = outline(def).jobs.filter((j) => j.node.id !== node.id)
  const usedBy = (path) =>
    others.filter((j) => sources(j.node).some((s) => s.job_id === node.id && (!path || s.field === path)))
  const list = (catalog?.apis || []).filter(
    (a) =>
      a.can_use &&
      !a.fileMode99 &&
      a.state === 'active' &&
      [a.name, a.url?.split('?')[0], a.purpose].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  const legacy = formerConnection(node)
  const review = node.mode === 'ai'
  const ask = useConfirmation()
  const choose = async (next, ai = false) => {
    if (next && next.id === op?.id) {
      setPicker(false)
      return
    }
    if (
      (legacy || current || review || node.confirmation_items?.length) &&
      !(await ask(
        '수행 방법을 바꿀까요?',
        (legacy
          ? '초안에서 이전 도구와 스킬을 해제합니다. 도구로 조회하던 선택지는 직접 입력으로 바뀝니다. 기존 게시본과 실행 기록은 유지됩니다.'
          : '“' + node.name + '”의 실행 설정과 점검 항목을 새 방법에 맞게 초기화합니다.') +
          (node.effect_criterion ? ' 효과 확인 기준을 새 API에 맞게 다시 지정해 주세요.' : '') +
          (next && !isRead(next) && node.approval_count
            ? ' 기존 승인 인원 ' + node.approval_count + '명은 유지됩니다.'
            : ''),
        '방법 변경',
      ))
    )
      return
    change((n) => (ai ? bindReview(n) : bind(n, next)))
    setPicker(false)
  }
  return (
    <section className="aBindings">
      <div className="row wrap">
        <b>수행 방법</b>
        <span className="grow" />
        <button
          className={'btn ' + (!current ? 'light' : '')}
          disabled={(!current && !legacy && !review) || !!usedBy().length}
          onClick={() => choose(null)}
        >
          <UserRound size={15} />
          직접 수행
        </button>
        <button
          className={'btn ' + (current ? 'light' : '')}
          disabled={!catalog || !!usedBy().length}
          onClick={() => setPicker(true)}
        >
          <Braces size={15} />
          {current ? 'API 변경' : '단일 API 선택'}
        </button>
        {(review || catalog?.ai_review) && (
          <button
            className="btn"
            disabled={(review && !legacy) || !!usedBy().length || !catalog?.ai_review}
            onClick={() => choose(null, true)}
          >
            <Sparkles size={15} />
            AI 검토
          </button>
        )}
      </div>
      {legacy && (
        <p className="aHint">
          이전 도구나 스킬이 연결되어 있습니다. 직접 수행이나 등록된 API를 선택하고 입력을 확인해 주세요.
        </p>
      )}
      {review && !legacy && (
        <p className="aHint">
          {catalog?.ai_review
            ? '앞 작업의 확정 결과를 연결된 모델에 보내 검토 초안을 만듭니다. 사람이 검토하고 확정합니다.'
            : '이 계정에서 사용할 수 있는 AI 모델이 없습니다. 서버의 모델 설정을 확인하세요.'}
        </p>
      )}
      {!catalog && <small>API 목록을 읽지 못했습니다. 기존 연결은 유지됩니다.</small>}
      {current && !op && (
        <p className="aHint">
          기존 {current.version}판의 명세를 확인할 수 없어 연결을 그대로 유지합니다.
        </p>
      )}
      {op && (
        <>
          <div className="aOp">
            <span>{op.method}</span>
            <b>{op.name}</b>
            <small>
              {op.version}판 · {isRead(op) ? '조회' : '변경 요청'}
            </small>
            <code>{op.url?.split('?')[0]}</code>
          </div>
          {isRead(op) ? (
            <Field
              label="결과 확인 방식"
              options={[
                ['human_confirm', '전체 결과를 한 번에 판정'],
                ['list_confirm', '사용할 행을 선택해 확정'],
                ['item_verdict', '각 행을 따로 판정'],
              ]}
              value={node.result_block}
              change={(block) =>
                change((n) => {
                  n.result_block = block
                  n.human_confirmation = true
                })
              }
            />
          ) : (
            <>
              <Field
                label="변경 요청 승인"
                options={[
                  ['0', '추가 승인 없음'],
                  ['1', '1명 승인'],
                  ['2', '2명 승인'],
                ]}
                value={node.approval_count || 0}
                change={(v) =>
                  change((n) => {
                    n.approval_count = Number(v)
                  })
                }
              />
              {!node.effect_criterion ||
              Object.keys(node.effect_criterion).every((k) => k === 'check') ? (
                <Field
                  label="효과 확인 기준"
                  placeholder="서비스에 설정한 확인 기준을 입력하세요"
                  value={node.effect_criterion?.check || ''}
                  change={(check) =>
                    change((n) => {
                      if (check) n.effect_criterion = { check }
                      else delete n.effect_criterion
                    })
                  }
                />
              ) : (
                <p className="aHint">
                  기존 확인 기준이 유지됩니다. <code>{JSON.stringify(node.effect_criterion)}</code>
                </p>
              )}
              <p className="aHint">
                요청이 접수된 뒤 서버의 상태·효과 조회 설정과 기준이 일치해야 반영 여부를 확인할 수
                있습니다.
              </p>
            </>
          )}
          <div>
            <b>입력 연결</b>
            <p className="aHint">앞 작업의 결과를 선택하면 해당 작업이 선행 조건에 추가됩니다.</p>
            {op.inputs.map((field) => (
              <Source
                key={field.name}
                factory={def.execution_scope === 'factory'}
                {...{ node, field, change, others, catalog }}
              />
            ))}
            {!op.inputs.length && <small>입력 항목이 없습니다.</small>}
          </div>
          <div>
            <b>작업 결과로 보관할 항목</b>
            {op.fields.map((f) => {
              const consumers = usedBy(f.path)
              return (
                <label className="aTick" key={f.path}>
                  <input
                    type="checkbox"
                    checked={current.outputs.includes(f.path)}
                    disabled={!!consumers.length}
                    onChange={(e) =>
                      change((n) => {
                        n.api_binding.outputs = e.target.checked
                          ? [...current.outputs, f.path]
                          : current.outputs.filter((k) => k !== f.path)
                      })
                    }
                  />
                  {f.label}
                  <code>{f.type}</code>
                  {!!consumers.length && (
                    <small>
                      <Cable size={13} />
                      {consumers.map((j) => j.no + ' ' + j.node.name).join(', ')}
                    </small>
                  )}
                </label>
              )
            })}
            {!op.fields.length && <small>등록한 결과 항목이 없습니다.</small>}
            {!!usedBy().length && (
              <p className="aHint">API를 바꾸려면 이 작업의 결과를 받는 입력 연결을 먼저 해제하세요.</p>
            )}
          </div>
        </>
      )}
      {picker && (
        <Modal title="작업에 API 연결" close={() => setPicker(false)}>
          <SearchBox value={q} change={query} placeholder="API 이름, 주소 또는 용도" autoFocus />
          {list.map((api) => (
            <button className="jump" key={api.id} onClick={() => choose(api)}>
              <Link2 size={16} />
              <span>
                <strong>
                  {api.name} · {api.version}판
                </strong>
                <small>
                  {catalog.services.find((s) => s.id === api.service_id)?.name} · {api.method} · 입력{' '}
                  {api.inputs.length}개 · 결과 {api.fields.length}개
                </small>
              </span>
              <ArrowRight size={15} />
            </button>
          ))}
          {!list.length && (
            <Empty title="사용할 수 있는 API가 없습니다">
              도구에서 명세를 먼저 등록하거나 검색어를 바꾸세요.
            </Empty>
          )}
        </Modal>
      )}
    </section>
  )
}
