import { useState, useRef, useMemo, useLayoutEffect } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  Braces,
  Check,
  ChevronRight,
  ChevronDown,
  CircleCheck,
  FlaskConical,
  GitBranch,
  ListTree,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Trash2,
  TriangleAlert,
  Undo2,
  UserRound,
  X,
} from 'lucide-react'
import { TitleBar, useK } from './model/Kits'
import { Icon, Modal } from './model/common'
import { topics, rolesOf, normalizeSearch } from './model/business'
import { AREAS, SYSTEMS, bindings, flatten } from './model/model'
import { categories, objects } from './model/plant'
import {
  catalogue,
  opening,
  manual,
  changeTask,
  primaryPurpose,
  nextId,
  keyFor,
  choices,
  removeJob,
  validate,
} from './editor.js'
import { stamp } from './plans.js'
import { actionNames, semanticOf } from './semantics.js'

const group = (x, key) => x.stages.find((s) => s.id === key || s.jobs.some((j) => j.id === key))
const find = (x, key) => group(x, key)?.jobs.find((j) => j.id === key)
const issueFor = (issues, id) => issues.find((i) => i.id === id)
const label = (j) => j.no + ' ' + (j.name || '이름 없는 작업')
const byId = (items) =>
  items.map((t) => (
    <option key={t.id} value={t.id}>
      {t.name}
    </option>
  ))
function Text({ label, value, patch, long = false, placeholder = '', max, autoFocus = false }) {
  const Tag = long ? 'textarea' : 'input'
  return (
    <label className="v-field">
      {label}
      <Tag
        aria-label={label}
        className="v-input"
        autoFocus={autoFocus}
        rows={long ? 2 : undefined}
        maxLength={max || (long ? 360 : 85)}
        value={value || ''}
        placeholder={placeholder}
        onChange={(e) => patch(e.target.value)}
      />
    </label>
  )
}
function SectionTitle({ crumb, title, children }) {
  return (
    <header className="v-editSection">
      <div>
        <span>{crumb}</span>
        <h2>{title}</h2>
      </div>
      {children}
    </header>
  )
}
function RoleRows({ items, save, local = false }) {
  const subject = local ? '작업 대상 ' : '업무 대상 '
  const role = local ? '작업 역할 ' : '역할 '
  return items.map((item, i) => {
    const patch = (change) => save(items.map((t, n) => (n === i ? { ...t, ...change } : t)))
    return (
      <div key={i}>
        <div className="v-scopeRow">
          <select
            className="v-input"
            aria-label={subject + (i + 1)}
            value={item.id}
            onChange={(e) => patch({ id: e.target.value })}
          >
            {byId(Object.values(topics))}
          </select>
          <input
            className="v-input"
            aria-label={role + (i + 1)}
            placeholder="역할 입력 · 예) 점검 대상"
            value={item.role}
            maxLength={64}
            onChange={(e) => patch({ role: e.target.value })}
          />
          <Icon label={role + (i + 1) + ' 삭제'} onClick={() => save(items.filter((_, n) => n !== i))}>
            <X size={16} />
          </Icon>
        </div>
        {item.status === 'candidate' && (
          <div className="ve-reuse ve-candidate">
            영역에서 제안한 역할입니다.
            <button
              className="v-inline"
              aria-label={role + (i + 1) + ' 확정'}
              onClick={() => patch({ status: 'reviewed' })}
            >
              <Check size={14} />
              역할 확정
            </button>
          </div>
        )}
      </div>
    )
  })
}

function PurposeEditor({ proc, update }) {
  const purposes = proc.purposes || [proc.category]
  const options = Object.values(categories)
  return (
    <div className="v-field">
      주 목적
      <div className="v-decide" role="group" aria-label="업무 목적">
        {options.map((c) => (
          <button
            key={c.id}
            aria-pressed={c.id === proc.category}
            onClick={() => update(primaryPurpose(proc, c.id))}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="ve-purpose" role="group" aria-label="추가 목적">
        <span>함께 쓰는 목적</span>
        {options
          .filter((c) => c.id !== proc.category)
          .map((c) => (
            <label key={c.id}>
              <input
                type="checkbox"
                aria-label={'추가 목적 ' + c.name}
                checked={purposes.includes(c.id)}
                onChange={(e) =>
                  update({
                    purposes: e.target.checked ? [...purposes, c.id] : purposes.filter((id) => id !== c.id),
                  })
                }
              />
              {c.name}
            </label>
          ))}
      </div>
    </div>
  )
}

function Meta({ proc, change, pick, sample }) {
  const update = (values) => change((d) => Object.assign(d, values))
  const scopes = proc.scopes || []
  const suggestions = rolesOf({ ...proc, scopes: undefined })
  return (
    <>
      <SectionTitle
        crumb={proc.id === 'draft' ? '새 절차' : '게시 ' + (proc.version - 1) + '판에서 복사'}
        title="기본 정보"
      >
        {proc.id === 'draft' && (
          <button className="btn outline" onClick={sample}>
            <ListTree size={15} />
            3단계 예시
          </button>
        )}
      </SectionTitle>
      <div className="v-fields">
        <Text label="절차 이름" value={proc.name} patch={(name) => update({ name })} />
        <PurposeEditor {...{ proc, update }} />
        <div className="v-formCols">
          <label className="v-field">
            시스템
            <select
              className="v-input"
              value={proc.system}
              onChange={(e) => {
                const system = e.target.value
                const area = Object.values(AREAS).find((a) => a.system === system).id
                update({ system, area, object: system === 'EMS' ? 'machine' : 'process' })
              }}
            >
              {Object.keys(SYSTEMS).map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </label>
          <label className="v-field">
            업무 영역
            <select
              className="v-input"
              value={proc.area}
              onChange={(e) => update({ area: e.target.value })}
            >
              {byId(Object.values(AREAS).filter((a) => a.system === proc.system))}
            </select>
          </label>
          <label className="v-field">
            분야
            <select
              className="v-input"
              value={proc.object}
              onChange={(e) => update({ object: e.target.value })}
            >
              {byId(Object.values(objects))}
            </select>
          </label>
        </div>
        <Text label="시작 조건" value={proc.startText} patch={(startText) => update({ startText })} />
        <Text
          label="완료 기준"
          value={proc.finishText}
          patch={(finishText) => update({ finishText })}
          max={180}
        />
      </div>
      <details className="v-expand">
        <summary>
          <ChevronRight size={16} />
          업무 대상과 역할<small>{scopes.length ? scopes.length + '개 지정' : '선택 사항'}</small>
        </summary>
        <div>
          <p>대상은 절차에서 맡는 역할과 함께 기록합니다. 같은 대상에 여러 역할을 지정할 수 있습니다.</p>
          {!scopes.length && (
            <div className="v-suggestRole">
              후보 {suggestions.map((t) => t.name + ' · ' + t.role).join(', ')}
              <button
                className="v-inline"
                onClick={() => update({ scopes: suggestions.map(({ id, role }) => ({ id, role })) })}
              >
                적용
              </button>
            </div>
          )}
          <RoleRows items={scopes} save={(scopes) => update({ scopes })} />
          <button
            className="v-inline"
            onClick={() => update({ scopes: [...scopes, { id: 'equipment', role: '' }] })}
          >
            <Plus size={15} />
            역할 추가
          </button>
        </div>
      </details>
      <button className="v-goNext" onClick={() => pick(proc.stages[0].jobs[0].id)}>
        첫 작업 편집 <ArrowRight size={16} />
      </button>
    </>
  )
}
function SelectTool({ resources, choose, close }) {
  const [q, set] = useState('')
  const [limit, more] = useState(30)
  const choices = Object.values(resources.tasks).filter((t) =>
    normalizeSearch(
      [t.name, t.operation.name, t.operation.service, t.operation.path, t.api, t.rule].join(' '),
    ).includes(normalizeSearch(q)),
  )
  choices.sort((a, b) => score(b) - score(a))
  function score(t) {
    return resources.extra[t.api] ? 4 : t.api === 'alarm' ? (t.base ? 3 : 2) : 0
  }
  return (
    <Modal title="도구 선택" close={close} className="v-toolPicker">
      <div className="v-toolQuery">
        <Search size={16} />
        <input
          data-first
          aria-label="도구 검색"
          className="v-input"
          placeholder="API 이름, 서비스, 경로로 검색"
          value={q}
          onChange={(e) => {
            set(e.target.value)
            more(30)
          }}
        />
      </div>
      <div className="v-foundCount">
        작업 정의 {choices.length.toLocaleString('ko-KR')}개 · 작성한 내용은 유지됩니다. 다른 API로 바꾸면
        입출력을 다시 연결하세요.
      </div>
      <div className="v-foundList" key={q}>
        {choices.slice(0, limit).map((t) => (
          <button key={t.id} onClick={() => choose(t)}>
            <span className="v-taskPic">
              <Braces size={17} />
            </span>
            <div>
              <b>
                {t.name} {resources.extra[t.api] && <small>도구 초안</small>}
                {!t.base && <small>별도 판정</small>}
              </b>
              <span>
                {t.operation.service} · {t.operation.method} {t.operation.path}
              </span>
              <p>{t.rule}</p>
            </div>
            <ChevronRight size={15} />
          </button>
        ))}
        {!choices.length && (
          <div className="v-empty">
            일치하는 도구가 없습니다. <button onClick={() => set('')}>초기화</button>
          </div>
        )}
        {choices.length > limit && (
          <button className="v-inline" onClick={() => more(limit + 40)}>
            더 보기 <ChevronDown size={15} />
          </button>
        )}
      </div>
    </Modal>
  )
}
function Wire({ apis, proc, job, input, patch }) {
  const op = apis[job.api]
  const field = op.inputs[input]
  const ref = job.inputs[input]
  const options = choices(apis, proc, job, input)
  const link = ref.kind === 'result' ? options.find((x) => x.id === keyFor(ref)) : null
  const key = link && stamp([link.src.api, apis[link.src.api].version, ref.key, job.api, op.version, input])
  const domain = semanticOf(job.api, 'input', input, op)
  return (
    <section className="v-wire">
      <header>
        <h4>
          {field.name} <code>{input}</code>
        </h4>
        <span>{domain?.scope || field.type}</span>
      </header>
      <div className="v-wireSelect">
        <select
          className="v-input"
          aria-label={field.name + ' 출처'}
          value={ref.kind}
          onChange={(e) => {
            const kind = e.target.value
            patch(
              kind === 'result'
                ? options.find((x) => x.check.status === 'verified')?.ref || { kind, job: '', key: '' }
                : { kind, value: field.example },
            )
          }}
        >
          {Object.entries(bindings).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        {ref.kind === 'result' ? (
          <select
            className="v-input"
            aria-label={field.name + ' 원본 필드'}
            value={link?.id || ''}
            onChange={(e) => {
              patch(
                options.find((x) => x.id === e.target.value)?.ref || { kind: 'result', job: '', key: '' },
              )
            }}
          >
            <option value="">원본 작업과 결과 선택</option>
            {[
              ['verified', '의미 일치'],
              ['review', '의미 검토 필요'],
              ['blocked', '연결 불가 · 사유 확인'],
            ].map(([id, name]) => {
              const rows = options.filter((x) => x.check.status === id)
              return rows.length ? (
                <optgroup label={name} key={id}>
                  {rows.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </optgroup>
              ) : null
            })}
          </select>
        ) : (
          <input
            className="v-input"
            aria-label={field.name + ' 값'}
            value={ref.value ?? ''}
            onChange={(e) => patch({ ...ref, value: e.target.value })}
            placeholder={String(field.example)}
            maxLength={120}
          />
        )}
      </div>
      {ref.kind === 'result' &&
        (!link ? (
          <div className="v-wireMsg blocked">
            <TriangleAlert size={14} />
            {!options.length
              ? '먼저 다른 작업에 도구를 연결하세요.'
              : '입력의 출처가 될 결과를 선택하세요.'}
          </div>
        ) : link.check.status === 'review' ? (
          <label className="v-checkRow">
            <input
              type="checkbox"
              checked={ref.checked === key}
              onChange={(e) => patch({ ...ref, checked: e.target.checked ? key : null })}
            />
            <span>{link.check.message} 적용 범위를 확인했습니다.</span>
          </label>
        ) : link.check.status === 'blocked' ? (
          <div className="v-wireMsg blocked">
            <TriangleAlert size={14} />
            {link.check.message}
          </div>
        ) : (
          <div className="v-wireMsg">
            <CircleCheck size={14} />
            의미 일치 · {link.src.no} 확정 후 <code>{link.ref.key}</code>
            <ArrowRight size={14} />
            <code>{input}</code>
          </div>
        ))}
      {ref.kind === 'user' && (
        <div className="v-hint">모의 수행 시 담당자가 예시 값을 바꿀 수 있습니다.</div>
      )}
    </section>
  )
}
function Shifts({ up, down, drop, canDrop = false, what }) {
  return (
    <div className="v-shifts">
      <Icon disabled={!up} label={what + ' 위로 이동'} onClick={up}>
        <ArrowUp size={16} />
      </Icon>
      <Icon disabled={!down} label={what + ' 아래로 이동'} onClick={down}>
        <ArrowDown size={16} />
      </Icon>
      {drop && (
        <Icon disabled={!canDrop} label={what + ' 삭제'} onClick={drop}>
          <Trash2 size={16} />
        </Icon>
      )}
    </div>
  )
}
function JobMeaning({ proc, job, api, update }) {
  const roles = job.roles || []
  const save = (roles) => update({ roles })
  const scopes = (proc.scopes || []).filter(
    (t) => t.role.trim() && !roles.some((r) => r.id === t.id && r.role.trim() === t.role.trim()),
  )
  const preview = roles.filter((t) => t.role.trim())
  return (
    <div className="ve-meaning">
      <div className="ve-duo">
        <Text label="작업 이름" value={job.name} patch={(name) => update({ name })} />
        <label className="v-field">
          작업 행위
          <select
            className="v-input"
            aria-label="작업 행위"
            value={job.action || ''}
            onChange={(e) => update({ action: e.target.value || undefined })}
          >
            <option value="">미지정</option>
            {Object.entries(actionNames)
              .filter(([id]) => id !== 'unspecified')
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="ve-roleHead">
        <h3>작업 대상과 역할</h3>
        <button
          className="v-inline"
          onClick={() => save([...roles, { id: scopes[0]?.id || 'equipment', role: '' }])}
        >
          <Plus size={15} />
          대상 추가
        </button>
      </div>
      <RoleRows items={roles} local save={save} />
      {scopes.length > 0 && (
        <div className="ve-reuse">
          절차에서 가져오기
          {scopes.map(({ id, role }, i) => (
            <button key={i} className="v-inline" onClick={() => save([...roles, { id, role }])}>
              <Plus size={13} />
              {topics[id].name} · {role}
            </button>
          ))}
        </div>
      )}
      <div className="ve-preview" aria-label="작업 관계 미리보기" role="group">
        <GitBranch size={15} aria-hidden />
        <div>
          <strong>{job.name || '이름 없는 작업'}</strong>
          {job.action && (
            <div>
              <span>행위</span>
              {actionNames[job.action]}
            </div>
          )}
          {preview.map((r, i) => (
            <span className="ve-target" key={i}>
              <ArrowRight size={13} aria-hidden />
              {r.status === 'candidate' ? '후보 · ' : ''}
              {topics[r.id].name} · {r.role}
            </span>
          ))}
          <div>
            <span>수행 방식</span>
            {api ? api.name + ' API' : '담당자 직접 수행'}
          </div>
        </div>
      </div>
    </div>
  )
}

function TaskEditor({
  proc,
  j: job,
  stage,
  all,
  resources,
  change,
  show,
  pick,
  add,
  drop,
  shift,
  switchTool,
}) {
  const index = stage.jobs.findIndex((t) => t.id === job.id)
  const wires = useRef(null)
  const api = resources.apis[job.api]
  const task = resources.tasks[job.task || job.api]
  const update = (patch) => change((d) => Object.assign(find(d, job.id), patch))
  const deps = job.deps || []
  const auto = new Set(
    Object.values(job.inputs || {})
      .filter((r) => r.kind === 'result')
      .map((x) => x.job),
  )
  const next = all[all.findIndex((j) => j.id === job.id) + 1]
  const targets = all.filter((t) => Object.values(t.inputs || {}).some((r) => r.job === job.id))
  return (
    <>
      <SectionTitle crumb={job.stageNo + '단계 · ' + stage.name} title={job.no + ' 작업 편집'}>
        <Shifts
          what="작업"
          up={index > 0 ? () => shift(-1) : undefined}
          down={index < stage.jobs.length - 1 ? () => shift(1) : undefined}
          drop={drop}
          canDrop={all.length > 1}
        />
      </SectionTitle>
      <div className="v-kindRow">
        <div className="v-switch" role="group" aria-label="작업 방식">
          <button aria-pressed={!api} onClick={() => api && switchTool(null)}>
            <UserRound size={15} />
            직접 수행
          </button>
          <button aria-pressed={!!api} onClick={() => show('tool')}>
            <Braces size={16} />
            API 조회
          </button>
        </div>
        <button className="v-inline" onClick={() => pick(stage.id)}>
          단계 편집 <ChevronRight size={14} />
        </button>
      </div>
      {api ? (
        <div className="v-taskOp">
          <span className="v-taskPic">
            <Braces size={17} />
          </span>
          <div>
            <h3>
              {api.name}{' '}
              <span>
                {!task.base ? '별도 판정 · ' : ''}
                {api.version}판
              </span>
            </h3>
            <code>
              {api.method} {api.path}
            </code>
          </div>
          <button className="btn outline" onClick={() => show('tool')}>
            변경
          </button>
        </div>
      ) : (
        <p className="v-editHint">담당자가 작업을 수행하고 결과를 기록합니다.</p>
      )}
      {api && (
        <button
          className="v-wireJump"
          onClick={() => {
            wires.current?.scrollIntoView({ block: 'start' })
            wires.current?.focus({ preventScroll: true })
          }}
        >
          <GitBranch size={15} />
          입력 연결 {Object.keys(api.inputs).length}개 <ArrowRight size={14} />
          결과 사용처 {targets.length}곳 <ChevronDown size={15} />
        </button>
      )}
      {api && targets.length > 0 && (
        <p className="ve-resetHint">
          API를 바꾸거나 해제하면 후속 작업 {targets.length}개의 입력을 다시 연결해야 합니다.
        </p>
      )}
      <div className="v-fields">
        <JobMeaning {...{ proc, job, api, update }} />
        <Text
          label="수행 내용"
          value={job.description}
          patch={(description) => update({ description })}
          long
          placeholder="담당자에게 필요한 행동과 확인 방법을 안내하세요."
        />
        <Text
          label="완료 기준"
          value={job.criterion}
          patch={(criterion) => update({ criterion })}
          long
          placeholder="무엇을 확인하면 이 작업을 마칠 수 있나요?"
        />
      </div>
      {!!api && (
        <div className="v-wireGroup" tabIndex={-1} ref={wires}>
          <h3>
            입력 연결 <small>{Object.keys(api.inputs).length}개</small>
          </h3>
          {Object.keys(api.inputs).map((input) => (
            <Wire
              key={input}
              apis={resources.apis}
              {...{ proc, job, input }}
              patch={(ref) => update({ inputs: { ...job.inputs, [input]: ref } })}
            />
          ))}
          <h3>
            결과 사용처 <small>작업 {targets.length}개</small>
          </h3>
          {Object.entries(api.outputs).map(([key, f]) => {
            const uses = targets.filter((t) =>
              Object.values(t.inputs).some((r) => r.job === job.id && r.key === key),
            )
            return (
              <div className="v-wireOut" key={key}>
                <div>
                  {f.name} <code>{key}</code>
                </div>
                <ArrowRight size={14} />
                <div>
                  {uses.length ? (
                    uses.map((t) => (
                      <button key={t.id} className="v-inline" onClick={() => pick(t.id)}>
                        {label(t)}
                        <ChevronRight size={13} />
                      </button>
                    ))
                  ) : (
                    <span>연결 없음</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {all.length > 1 && (
        <details className="v-expand">
          <summary>
            <ChevronRight size={16} />
            별도 선행 작업 <small>{deps.length}개</small>
          </summary>
          <div>
            <p>입력에 연결한 작업은 자동으로 선행합니다. 추가로 완료되어야 하는 작업만 선택하세요.</p>
            {all
              .filter((j) => j.id !== job.id)
              .map((t) => (
                <label key={t.id} className="v-checkRow">
                  <input
                    type="checkbox"
                    checked={deps.includes(t.id) || auto.has(t.id)}
                    disabled={auto.has(t.id) && !deps.includes(t.id)}
                    onChange={(e) =>
                      update({
                        deps: e.target.checked ? [...deps, t.id] : deps.filter((x) => x !== t.id),
                      })
                    }
                  />
                  {label(t)} {auto.has(t.id) && <small>입력 연결</small>}
                </label>
              ))}
          </div>
        </details>
      )}
      {proc.stages.length > 1 && stage.jobs.length > 1 && (
        <label className="v-field v-relocate">
          작업을 다른 단계로 이동
          <select
            className="v-input"
            value={stage.id}
            onChange={(e) =>
              change((d) => {
                const src = group(d, job.id)
                const moving = src.jobs.splice(index, 1)[0]
                group(d, e.target.value).jobs.push(moving)
              })
            }
          >
            {proc.stages.map((s, i) => (
              <option key={s.id} value={s.id}>
                {i + 1}단계 · {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="v-goNext" onClick={() => (next ? pick(next.id) : add(false))}>
        {next ? '다음 작업' : '작업 추가'} {next ? <ArrowRight size={16} /> : <Plus size={16} />}
      </button>
    </>
  )
}
function StageEditor({ proc, stage, change, add, pick, all, shift }) {
  const n = proc.stages.indexOf(stage)
  return (
    <>
      <SectionTitle title="단계 편집" crumb={n + 1 + '단계'}>
        <Shifts
          what="단계"
          up={n > 0 ? () => shift(-1) : undefined}
          down={n < proc.stages.length - 1 ? () => shift(1) : undefined}
        />
      </SectionTitle>
      <Text
        label="단계 이름"
        value={stage.name}
        patch={(name) =>
          change((d) => {
            group(d, stage.id).name = name
          })
        }
      />
      <div className="v-childList">
        <h3>
          이 단계의 작업 <span>{stage.jobs.length}개</span>
        </h3>
        {all
          .filter((t) => t.stage === stage.id)
          .map((t) => (
            <button key={t.id} onClick={() => pick(t.id)}>
              {t.api ? <Braces size={16} /> : <UserRound size={16} />} {label(t)}
              <ChevronRight size={15} />
            </button>
          ))}
        <button className="v-inline" onClick={() => add(false)}>
          <Plus size={15} />
          작업 추가
        </button>
      </div>
      <p className="v-editHint">
        순서를 바꿔도 결과 연결은 유지됩니다. 마지막 작업을 삭제하면 해당 단계도 함께 사라집니다.
      </p>
    </>
  )
}
function Outline({ proc, all, stage, current, pick, add, issues }) {
  const list = useRef(null)
  useLayoutEffect(() => {
    const item = list.current?.querySelector('[aria-current]')
    if (!item) return
    const outer = list.current.getBoundingClientRect(),
      box = item.getBoundingClientRect()
    if (box.bottom > outer.bottom - 16 || box.top < outer.top + 12)
      list.current.scrollTop += box.top - outer.top - outer.height * 0.33
  }, [current, proc.stages.length, all.length])
  return (
    <>
      <aside className="v-road v-designer">
        <header>
          <b>절차 구성</b>
          <span>
            {proc.stages.length}단계 · 작업 {all.length}개
          </span>
        </header>
        <button
          className="v-config"
          aria-current={current === 'info' ? 'step' : undefined}
          onClick={() => pick('info')}
        >
          <Settings2 size={16} />
          기본 정보 {issueFor(issues, 'info') && <TriangleAlert size={14} />}
        </button>
        <div className="v-roadList" ref={list}>
          {proc.stages.map((s, i) => (
            <section key={s.id}>
              <button
                className="v-editStage"
                aria-current={s.id === current ? 'step' : undefined}
                onClick={() => pick(s.id)}
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                {s.name || '단계 이름 입력'}
                <Pencil size={14} />
              </button>
              {all
                .filter((j) => j.stage === s.id)
                .map((j) => (
                  <button
                    className="v-stepLink"
                    key={j.id}
                    aria-current={j.id === current ? 'step' : undefined}
                    onClick={() => pick(j.id)}
                  >
                    {j.api ? <Braces size={15} /> : <UserRound size={15} />} {label(j)}
                    {issueFor(issues, j.id) && <TriangleAlert className="v-warnMark" size={15} />}
                  </button>
                ))}
            </section>
          ))}
        </div>
        <div className="v-insert">
          <button className="btn outline" onClick={() => add(true)}>
            <Plus size={15} />
            단계 추가
          </button>
          <button className="btn outline" onClick={() => add(false)}>
            <Plus size={15} />
            작업 추가
          </button>
        </div>
      </aside>
      <div className="v-compactPicker">
        <select aria-label="편집 위치" value={current} onChange={(e) => pick(e.target.value)}>
          <option value="info">기본 정보</option>
          {proc.stages.map((s, i) => (
            <optgroup key={s.id} label={i + 1 + '단계 · ' + s.name}>
              <option value={s.id}>{i + 1 + '단계 · ' + s.name + ' 편집'}</option>
              {all
                .filter((j) => j.stage === s.id)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {label(j)}
                    {issueFor(issues, j.id) ? ' (확인 필요)' : ''}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown size={14} />
        <button onClick={() => add(true)} aria-label="단계 추가">
          <Plus size={14} />
          단계
        </button>
        <button onClick={() => add(false)} aria-label="작업 추가">
          <Plus size={14} />
          작업
        </button>
      </div>
    </>
  )
}

export default function Studio({ menu, id, job, saved, save, back }) {
  const nav = useK()
  const fresh = id === 'draft'
  const resources = useMemo(
    () => catalogue(nav.toolDraft, { extra: { ...saved?.extra, ...nav.memory['tools-' + id] } }),
    [nav.toolDraft, saved],
  )
  useLayoutEffect(() => {
    nav.memory['tools-' + id] = Object.fromEntries(
      Object.entries(resources.extra).filter(([api]) => all.some((j) => j.api === api)),
    )
  })
  const [initial] = useState(() => saved?.proc || opening(id))
  const memory = nav.memory
  const [proc, write] = useState(() => {
    const base = memory['edit-' + id] || initial
    const tool = resources.tool
    if (job !== 'attach' || !tool || flatten(base).some((j) => j.api === tool.api)) return base
    const placed = structuredClone(base)
    const jid = nextId(base, 'job')
    placed.stages[0].jobs.push(changeTask(manual(jid), tool.task))
    memory['edit-' + id] = placed
    return placed
  })
  const [dialog, show] = useState(null)
  const [history, setHistory] = useState([])
  const [stampSaved, note] = useState(() => (saved ? stamp(saved.proc) : ''))
  const [chosen, setCurrent] = useState(() =>
    job === 'attach'
      ? flatten(proc).find((j) => j.api === resources.tool?.api)?.id || 'info'
      : job || memory['pos-' + id] || (fresh ? 'info' : proc.stages[0].jobs[0].id),
  )
  const body = useRef(null)
  const all = useMemo(() => flatten(proc), [proc])
  const result = useMemo(() => validate(proc, resources), [proc, resources])
  const { issues, plan } = result
  const current = group(proc, chosen) ? chosen : 'info'
  const stage = group(proc, current) || proc.stages[0]
  const j = all.find((t) => t.id === current)
  const kept = stampSaved === stamp(proc)
  const relevant = issueFor(issues, current) || issues[0]
  const tool = resources.tool
  const tip = tool && !all.some((t) => t.api === tool.api)
  function pick(id2) {
    setCurrent(id2)
    memory['pos-' + id] = id2
    show(null)
  }
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [current])
  function change(mutate, target) {
    const draft = structuredClone(proc)
    mutate(draft)
    setHistory((list) => [...list.slice(-59), { proc, current }])
    write(draft)
    memory['edit-' + id] = draft
    pick(target || current)
  }
  function undo() {
    const step = history.at(-1)
    if (!step) return
    setHistory(history.slice(0, -1))
    write(step.proc)
    memory['edit-' + id] = step.proc
    pick(step.current)
  }
  function add(makeStage, task) {
    const jid = nextId(proc, 'job')
    const sid = nextId(proc, 'stage')
    change(
      (d) => {
        const entry = task ? changeTask(manual(jid), task) : manual(jid)
        if (makeStage) d.stages.push({ id: sid, name: '새 단계', jobs: [entry] })
        else group(d, stage.id).jobs.push(entry)
      },
      makeStage ? sid : jid,
    )
  }
  function switchTool(task) {
    change((d) => {
      const items = group(d, j.id).jobs
      const pos = items.findIndex((t) => t.id === j.id)
      items[pos] = changeTask(items[pos], task)
      // Re-check consumers when a different operation uses the same output name.
      if (j.api !== task?.api || (j.apiVersion != null && j.apiVersion !== task?.apiVersion))
        for (const s of d.stages)
          for (const row of s.jobs)
            for (const [key, r] of Object.entries(row.inputs || {}))
              if (r.job === j.id) row.inputs[key] = { kind: 'result', job: '', key: '' }
    })
  }
  function shift(by) {
    change((d) => {
      const rows = j ? group(d, j.id).jobs : d.stages
      const n = rows.findIndex((t) => t.id === current)
      rows.splice(n + by, 0, rows.splice(n, 1)[0])
    })
  }
  function keep(andPlay = false) {
    if (!plan) return
    save({ ...result, extra: memory['tools-' + id] })
    note(stamp(proc))
    if (andPlay) {
      memory['pos-' + id] = current
      nav.trial(id, true)
    } else nav.notify('초안을 이 탭에 보관했습니다.')
  }
  function freshStart() {
    change(
      (d) => {
        const clean = opening(id, dialog === 'sample')
        for (const key of Object.keys(d)) delete d[key]
        Object.assign(d, clean)
      },
      dialog === 'sample' ? 'job3' : fresh ? 'info' : initial.stages[0].jobs[0].id,
    )
  }
  function remove() {
    const copy = structuredClone(proc)
    const next = removeJob(copy, j.id)
    change((d) => Object.assign(d, copy), next)
  }
  const protectedInputs =
    j &&
    all.some((t) => Object.values(t.inputs || {}).some((r) => r.job === j.id) || t.deps?.includes(j.id))
  const name = fresh ? '절차 등록' : '절차 편집'
  const modal =
    dialog === 'sample' ? '점검 예시 불러오기' : dialog === 'restore' ? '처음 상태로 되돌리기' : '작업 삭제'
  return (
    <div className="view v-page v-studio">
      <TitleBar {...{ menu, back }} title={name}>
        <Icon label="실행 취소" onClick={undo} disabled={!history.length}>
          <Undo2 size={17} />
        </Icon>
        <Icon label="처음으로 되돌리기" onClick={() => show('restore')}>
          <RotateCcw size={16} />
        </Icon>
        <button className="btn outline v-keep" disabled={!plan || kept} onClick={() => keep()}>
          {kept ? <Check size={15} /> : <Save size={15} />}
          <span>{kept ? '보관됨' : '초안 보관'}</span>
        </button>
        <button className="btn primary v-playDraft" disabled={!plan} onClick={() => keep(true)}>
          <FlaskConical size={15} />
          모의 수행
        </button>
      </TitleBar>
      <div className="v-playHead">
        <div>
          <div className="v-kicker">
            {proc.system}
            <i />
            {AREAS[proc.area]?.name}
            <i />
            {(proc.purposes || [proc.category]).map((id) => categories[id].name).join(' · ')}
            <i />
            {fresh ? '새 초안' : proc.version + '판 초안'}
          </div>
          <h2>{proc.name || '이름 없는 절차'}</h2>
        </div>
        <div className="v-draftMeta">
          {tip ? (
            <button className="btn outline" onClick={() => add(false, tool.task)}>
              <Plus size={15} />
              {tool.operation.name} 추가
            </button>
          ) : (
            <span>{kept ? '이 탭에 보관한 초안' : '편집 중 · 새로고침하면 초기화됩니다.'}</span>
          )}
        </div>
      </div>
      <div className="v-playLayout">
        <Outline {...{ proc, all, stage, current, pick, add, issues }} />
        <section className="v-live">
          <div className="v-liveBody" ref={body}>
            <div className="v-paper" key={current}>
              {current === 'info' ? (
                <Meta {...{ proc, pick, change }} sample={() => show('sample')} />
              ) : j ? (
                <TaskEditor
                  {...{ j, all, stage, proc, resources, change, pick, add, show, shift, switchTool }}
                  drop={() => show('drop')}
                />
              ) : (
                <StageEditor {...{ proc, stage, all, change, pick, add, shift }} />
              )}
            </div>
          </div>
          <div className={'v-checkBar ' + (plan ? 'valid' : 'invalid')} role="status">
            {plan ? (
              <>
                <CircleCheck size={16} />
                <b>연결 검증 완료</b>
                <span>
                  결과 연결 {plan.bindings.length}개 · 선행 관계 {plan.dependencies.length}개
                </span>
              </>
            ) : (
              <>
                <TriangleAlert size={16} />
                <b>확인 {issues.length}건</b>
                <button
                  disabled={!relevant.id || current === relevant.id}
                  onClick={() => pick(relevant.id)}
                >
                  {relevant.message}
                  {!!relevant.id && current !== relevant.id && <ChevronRight size={15} />}
                </button>
              </>
            )}
          </div>
        </section>
      </div>
      {dialog === 'tool' ? (
        <SelectTool {...{ resources }} choose={switchTool} close={() => show(null)} />
      ) : (
        dialog && (
          <Modal title={modal} className="v-smallDialog" close={() => show(null)}>
            <p>
              {dialog === 'drop'
                ? label(j) +
                  ' 작업을 지웁니다.' +
                  (protectedInputs ? ' 이 작업을 쓰는 입력은 다시 연결해야 합니다.' : '') +
                  (stage.jobs.length === 1 ? ' 이 단계도 함께 지웁니다.' : '')
                : dialog === 'sample'
                  ? '가동 전 점검 예시로 현재 편집 내용을 교체합니다.'
                  : fresh
                    ? '기본 예시로 현재 편집 내용을 교체합니다.'
                    : '현재 게시한 절차의 내용으로 되돌립니다.'}{' '}
              실행 취소로 이전 내용을 복원할 수 있습니다.
            </p>
            <div>
              <button data-first className="btn outline" onClick={() => show(null)}>
                취소
              </button>
              <button className="btn primary" onClick={dialog === 'drop' ? remove : freshStart}>
                {dialog === 'drop' ? '삭제' : dialog === 'sample' ? '예시 불러오기' : '되돌리기'}
              </button>
            </div>
          </Modal>
        )
      )}
    </div>
  )
}
