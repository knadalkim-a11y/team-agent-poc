import { useConfirmation } from '../../shared/Confirmation'
import React, { useId, useState } from 'react'
import { Save } from 'lucide-react'
import { FileField } from '../../shared/FileField.jsx'
import { Modal } from '../../shared/WorkspaceUI.jsx'
import { Field, Message, useLoad } from '../../shared/ActionUI.jsx'
import {
  asText,
  optionValue,
  dateControl,
  choiceInputs,
  editInput,
  jobSettings,
  settingsValues,
} from '../../domain/graph/actions.js'

const labels = {
  string: '문자',
  number: '숫자',
  integer: '정수',
  boolean: '참 또는 거짓',
  array: '목록',
  list: 'JSON 목록',
  json_object: 'JSON 객체',
}
function Input({ field, value, savedValue, change, people, options, branch = false }) {
  const group = useId()
  const label = (field.name || field.label || field.id) + (field.required ? ' *' : '')
  const values = (options || field.options || []).map((v) => {
    const id = optionValue(v)
    return [id, v?.label || v?.name || String(id)]
  })
  if (
    branch &&
    field.type === 'single' &&
    field.required &&
    values.length >= 2 &&
    values.length <= 4 &&
    values.every(([, name]) => name.length <= 23)
  )
    return (
      <fieldset className="routeChoices">
        <legend>{label}</legend>
        <div>
          {values.map(([key, name]) => (
            <label key={JSON.stringify(key)}>
              <input
                type="radio"
                name={group}
                required
                checked={value === key}
                onChange={() => change(key)}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
    )
  if (field.type === 'multi')
    return (
      <div>
        <b>{label}</b>
        {values.map(([k, name]) => (
          <label className="aTick" key={JSON.stringify(k)}>
            <input
              type="checkbox"
              checked={(value || []).includes(k)}
              onChange={(e) =>
                change(e.target.checked ? [...(value || []), k] : (value || []).filter((v) => v !== k))
              }
            />
            {name}
          </label>
        ))}
      </div>
    )
  const inputType =
    field.type === 'datetime' ? dateControl(savedValue) : field.format === 'date' ? 'date' : 'text'
  const selection =
    ['number', 'boolean'].includes(field.type) && values.length
      ? values.map(([id, name]) => [String(id), name])
      : field.type === 'boolean'
        ? [
            ['true', '예'],
            ['false', '아니요'],
          ]
        : field.type === 'single'
          ? values.map(([id, name]) => [JSON.stringify(id), name])
          : field.type === 'person'
            ? people.map((p) => [JSON.stringify(p.value), p.label || p.name])
            : null
  return (
    <Field
      label={label}
      value={
        field.type === 'single' && value != null && value !== '' ? JSON.stringify(value) : asText(value)
      }
      change={(v) => change(field.type === 'single' && v !== '' ? JSON.parse(v) : v)}
      options={selection ? [['', '선택'], ...selection] : null}
      rows={['list', 'json_object'].includes(field.type) ? 3 : undefined}
      placeholder={field.description || labels[field.type] || '값 입력'}
      type={inputType}
      step={inputType === 'datetime-local' ? 'any' : undefined}
    />
  )
}
function RemoteChoices({ loadOptions, query, ...props }) {
  const state = useLoad(async (signal) => {
    if (Object.keys(query.inputs).length) {
      await new Promise((resolve) => setTimeout(resolve, 200))
      if (signal.aborted) return []
    }
    const result = await loadOptions(query, signal)
    return result.options || []
  }, [])
  if (state.value) return <Input {...props} options={state.value} />
  return (
    <div className="aField">
      <span>{props.field.name || props.field.id}</span>
      {state.error ? (
        <div className="row wrap">
          <small className="aMessage err" role="alert">
            {state.error}
          </small>
          <button className="btn" onClick={state.reload}>
            다시 조회
          </button>
        </div>
      ) : (
        <small role="status">선택지 불러오는 중</small>
      )}
    </div>
  )
}
export function JobInput({
  run,
  node,
  values,
  loadOptions,
  baseline = run.jobs[node.id].effective_inputs,
  ...props
}) {
  const { field } = props
  const savedValue = baseline[field.id]
  const value = Object.hasOwn(values, field.id) ? values[field.id] : savedValue
  if (field.columns || field.type === 'files') return <FileField {...{ run, value, ...props }} />
  if (field.trial_source)
    return (
      <div className="aStack">
        <p className="aHint">
          앞 작업은 실행하지 않습니다. ‘{field.trial_source.name}’ 결과 대신 사용할 값을 넣으세요.
        </p>
        <Input {...props} value={value} savedValue={savedValue} />
      </div>
    )
  if (
    !field.options_source ||
    field.options_source === 'manual' ||
    !['single', 'multi'].includes(field.type)
  )
    return (
      <Input {...props} value={value} savedValue={savedValue} branch={node.route?.mode === 'branch'} />
    )
  const { inputs, issue } = choiceInputs(field, node.inputs, {
    ...baseline,
    ...values,
  })
  if (issue) return <Field label={field.name || field.id} placeholder={issue} disabled />
  const query = { run_id: run.id, job_id: node.id, field_id: field.id, inputs }
  // Replacing this input aborts its old lookup. A slow or failed sibling
  // must neither block the other fields nor replace their choices.
  return (
    <RemoteChoices
      key={JSON.stringify([run.revision, query])}
      {...props}
      value={value}
      loadOptions={loadOptions}
      query={query}
    />
  )
}

// Opening the editor reads the settings row and its own revision together.
// Never use a run's (possibly frozen) effective values as a replacement row.
function Editor({
  run,
  node,
  ws,
  loadOptions,
  locks,
  request,
  bridge,
  read,
  close,
  trial,
  enabled,
  location,
}) {
  const ask = useConfirmation()
  const factory = run.factory_id || ''
  const target = { workflow_id: run.workflow_id, system_id: run.system_id, factory_id: factory }
  const lookup = useLoad(async (signal) => {
    const { workflow } = await bridge.inspect('state', target, signal)
    if (workflow?.id !== run.workflow_id || !Array.isArray(workflow.settings))
      throw Error('현재 업무 설정을 확인할 수 없습니다.')
    return jobSettings(workflow.settings, node.inputs, factory)
  }, [])
  const [edits, setEdits] = useState({})
  const scope = lookup.value
  const update = (key, value) => {
    locks.dirty = true
    request.setError('')
    setEdits((old) => editInput(scope.fields, old, key, value))
  }
  const cancel = async () => {
    if (
      locks.pending ||
      (locks.dirty &&
        !(await ask(
          '업무 설정을 닫을까요?',
          '저장하지 않은 설정 변경 사항은 사라집니다.',
          '저장하지 않고 닫기',
          true,
        )))
    )
      return
    locks.dirty = false
    request.setError('')
    close()
  }
  const save = () =>
    request.run(async () => {
      if (!scope || !enabled) throw Error('현재 설정 변경 권한을 다시 확인하세요.')
      const values = settingsValues(scope, edits)
      if (
        !(await ask(
          '업무 설정을 저장할까요?',
          location + '에 적용합니다. 진행 중인 다른 회차에서도 변경된 값을 다시 확인해야 할 수 있습니다.',
          '설정 저장',
        ))
      )
        return
      await bridge.submit({
        action: 'save_settings',
        ...target,
        expected_revision: scope.revision,
        values,
      })
      locks.dirty = false
      close()
      await read(run.id, true)
      request.setNotice('업무 설정을 저장했습니다. 적용된 값을 확인하세요.')
    })
  return (
    <Modal title={'업무 설정 · ' + location} close={cancel}>
      <div className="aStack">
        <p className="aHint">
          {trial && <strong>시험 중에도 실제 설정이 변경됩니다. </strong>}
          {factory
            ? '이 공장의 회차에만 적용합니다. 공통값을 사용하는 항목은 수정한 경우에만 따로 저장합니다.'
            : '이 절차의 여러 회차에 함께 적용합니다. 공장별로 따로 지정한 값은 유지됩니다.'}
        </p>
        {lookup.error ? (
          <div className="row wrap">
            <span role="alert">{lookup.error}</span>
            <button className="btn" onClick={lookup.reload}>
              다시 조회
            </button>
          </div>
        ) : !scope ? (
          <p role="status">업무 설정 조회 중</p>
        ) : (
          <fieldset className="aStack aSettings" disabled={request.pending || !enabled}>
            {scope.fields.map((f) => (
              <div className="aStack" key={f.id}>
                <JobInput
                  field={f}
                  {...{ run, node, loadOptions }}
                  people={ws.people || []}
                  values={edits}
                  baseline={{ ...run.jobs[node.id].effective_inputs, ...scope.effective }}
                  change={(v) => update(f.id, v)}
                />
                {Object.hasOwn(scope.defaults, f.id) && (
                  <div className="row wrap">
                    <small>공통값 · {asText(scope.defaults[f.id])}</small>
                    {(
                      Object.hasOwn(edits, f.id) ? edits[f.id] !== '' : Object.hasOwn(scope.values, f.id)
                    ) ? (
                      <button className="link" onClick={() => update(f.id, '')}>
                        공통값 사용
                      </button>
                    ) : (
                      <small>공통값 사용 중</small>
                    )}
                  </div>
                )}
              </div>
            ))}
          </fieldset>
        )}
        {!enabled && <small role="alert">권한 또는 회차가 변경되었습니다. 설정을 다시 확인하세요.</small>}
        <Message state={request} />
        <div className="row wrap">
          <span className="grow" />
          <button className="btn" disabled={request.pending} onClick={cancel}>
            취소
          </button>
          <button
            className="btn primary"
            onClick={save}
            disabled={!scope || !enabled || !Object.keys(edits).length || request.pending}
          >
            <Save size={15} />
            설정 저장
          </button>
        </div>
      </div>
    </Modal>
  )
}
export function JobSettings(props) {
  const { node, run, ws, job, editable, locks, request, offline } = props
  const [editing, open] = useState(false)
  const fields = (node.inputs || []).filter((f) => ['workflow', 'factory'].includes(f.scope))
  if (!fields.length) return null
  const location = run.factory_id
    ? ws.factories.find((f) => f.id === run.factory_id)?.name || run.factory_id
    : '절차 공통'
  const enabled =
    editable &&
    job.can_manage_settings &&
    !offline &&
    fields.some((f) => f.scope === 'workflow' || run.factory_id)
  return (
    <section className="aList">
      <div className="row wrap">
        <b>업무 설정</b>
        <small>{location}</small>
        <span className="grow" />
        {enabled && (
          <button
            className="btn"
            disabled={request.pending || locks.dirty}
            onClick={() => {
              request.setError('')
              request.setNotice('')
              open(true)
            }}
          >
            설정 변경
          </button>
        )}
      </div>
      {fields.map((f) => {
        const source = job.settings_sources?.[f.id]
        return (
          <div className="row wrap" key={f.id}>
            <span>
              {f.name || f.id}
              {f.required ? ' *' : ''}
            </span>
            <small>
              {source?.scope === 'factory' ? '공장별' : source?.scope === 'workflow' ? '공통' : ''}
            </small>
            <span className="grow" />
            <b>
              {f.scope === 'factory' && !run.factory_id
                ? '공장 지정 필요'
                : asText(job.effective_inputs[f.id]) || '미설정'}
            </b>
          </div>
        )
      })}
      {!job.can_manage_settings && <small>설정 변경은 업무 관리자에게 요청하세요.</small>}
      {editing && <Editor {...props} {...{ enabled, location }} close={() => open(false)} />}
    </section>
  )
}
