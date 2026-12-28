import { Quick98 } from '../graph/PanelParts98.jsx'
import { HumanSource, DeliveryTargets, DeliveryCoverage } from './Delivery.jsx'
import { PanelHeading, ApiSequence, GroupTitle, PanelFold } from '../../shared/PanelSections.jsx'
import { useRef, useLayoutEffect } from 'react'
import {
  ChevronRight,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Copy,
  Trash2,
  TriangleAlert,
  PanelRightClose,
  GitBranch,
  GitMerge,
  Link2,
  X,
  Square,
  Layers3,
  Maximize2,
  Minimize2,
  ClipboardPaste,
  BookOpen,
  FileText,
  FlaskConical,
  Pencil,
} from 'lucide-react'
import { Btn, Pic, cx } from '../../shared/GraphControls.jsx'
import { incomingJobs, jobTitle, stageTitle, contextChoices } from '../../domain/graph/editor.js'
import { useFlow } from '../../shared/FlowContext.jsx'
import { newId } from '../../domain/graph/actions.js'
import { categories } from '../../domain/graph/model.js'
import { jobName } from '../../domain/graph/routing.js'
import {
  Text,
  Select,
  Toggle,
  FieldHead,
  Section,
  Alert,
  Notice,
  LinkRow,
} from '../../shared/Widgets.jsx'

export function Panel({ children, extra }) {
  const {
    id,
    selected,
    select,
    f,
    activeApi,
    j,
    stage,
    phone,
    tall,
    full,
    openPanel,
    issues,
    page,
    duplicate,
    remove,
    shift,
    locked,
    cancel,
    def,
    canCopy,
    supported,
    startScope,
    moveApi,
    patchNode,
    addJob,
  } = useFlow()
  const inner = useRef(null)
  const sub = page !== 'main'
  const pos = activeApi ? activeApi.slot - 1 : j ? j.k : f.byStage[id]?.i
  const count = activeApi ? j.job.apis.length : j ? stage.jobs.length : f.stages.length
  const label = activeApi ? 'API' : j ? '작업' : '단계'
  const title =
    {
      api: 'API 설정',
      picker: 'API 연결',
      route: '실행 조건',
      data: '입력·결과',
      join: '경로 합류',
      edges: '결과 전달',
    }[page] || (id === 'root' ? '절차 정보' : label + ' 설정')
  useLayoutEffect(() => {
    inner.current?.scrollTo(0, 0)
  }, [id, page, activeApi?.id])
  const warnings = issues.filter((x) => x.id === selected)
  const move = (delta) => (activeApi ? moveApi(delta) : shift(delta))
  const editingName = !sub && stage && !locked
  const editorTitle = activeApi?.title || (j ? j.job.title : stage ? stage.title : def.name)
  const context = activeApi
    ? j.no + ' ' + j.job.title
    : j
      ? j.no + ' · ' + stage.title
      : stage
        ? f.byStage[id]?.no + '단계'
        : def.system_id
  const moveTools = (
    <div className="tools85">
      <Btn icon={ArrowUp} label={label + ' 위로 이동'} disabled={pos === 0} onClick={() => move(-1)}>
        위로
      </Btn>
      <Btn
        icon={ArrowDown}
        label={label + ' 아래로 이동'}
        disabled={pos === count - 1}
        onClick={() => move(1)}
      >
        아래로
      </Btn>
      {!activeApi && canCopy && (
        <Btn icon={Copy} label={label + ' 복제'} onClick={duplicate}>
          복제
        </Btn>
      )}
      {!activeApi && (
        <Btn icon={Trash2} label={label + ' 삭제'} className="remove80" onClick={remove}>
          삭제
        </Btn>
      )}
    </div>
  )
  const glyph =
    page === 'route' || page === 'join'
      ? 'path'
      : page === 'data'
        ? 'data'
        : activeApi || page === 'picker' || page === 'api'
          ? 'api'
          : j
            ? 'job'
            : 'stage'
  return (
    <aside
      className="inspector79 side80 inspector85 editor85"
      aria-label={title}
      data-view={page}
      data-kind={glyph}
    >
      <PanelHeading
        type={glyph}
        tag={title}
        meta={context}
        title={editorTitle || ''}
        edit={
          editingName
            ? {
                label: label + ' 이름',
                placeholder: label + ' 이름 입력',
                change: (name) => patchNode({ name }),
              }
            : null
        }
        actions={
          <>
            {phone && (
              <Btn
                className="tallBtn80"
                icon={tall ? Minimize2 : Maximize2}
                label={tall ? '설정 줄이기' : '설정 크게 보기'}
                onClick={() => full(!tall)}
              />
            )}
            <Btn
              icon={phone ? X : PanelRightClose}
              label={phone ? '패널 닫기' : '패널 접기'}
              onClick={() => openPanel(false)}
            />
          </>
        }
      />
      <div
        ref={inner}
        className={cx(
          'details79',
          sub && page !== 'join' ? 'native81 inspector-content scroll' : 'fields80',
        )}
        tabIndex={0}
        role="region"
        aria-label="설정 내용"
      >
        {!!warnings.length && !locked && <Alert items={warnings} />}
        {page === 'join' ? (
          <JoinPanel />
        ) : sub ? (
          children
        ) : id === 'root' ? (
          <Document />
        ) : j ? (
          <Job key={id} tools={moveTools}>
            {extra}
          </Job>
        ) : stage ? (
          <Stage key={id} tools={moveTools} />
        ) : (
          <Document />
        )}
        {activeApi && !locked && count > 1 && (
          <PanelFold className="moveCall85" label="API 순서 변경" value={String(pos + 1) + ' / ' + count}>
            {moveTools}
          </PanelFold>
        )}
      </div>
      {!sub && j && supported && !locked && (
        <div className="foot80 quick83">
          <Btn icon={Plus} kind="outline" label="다음 작업 추가" onClick={() => addJob(stage.id, id)}>
            다음 작업 추가
          </Btn>
          <Btn icon={FlaskConical} kind="primary" onClick={() => startScope('job', j.job.id)}>
            이 작업만 시험
          </Btn>
        </div>
      )}
      {sub && !locked && (
        <div className="foot80">
          <Btn icon={ChevronLeft} kind="outline" onClick={cancel}>
            {locked ? '설정 취소' : activeApi ? '작업 설정' : '작업으로 돌아가기'}
          </Btn>
          {supported && j && !locked && activeApi && (
            <Btn icon={GitBranch} kind="outline" onClick={() => select(j.job.id, 'route')}>
              실행 조건
            </Btn>
          )}
          {supported && j && !locked && !activeApi && (
            <Btn icon={FlaskConical} kind="primary" onClick={() => startScope('job', j.job.id)}>
              이 작업만 시험
            </Btn>
          )}
        </div>
      )}
    </aside>
  )
}
function Document() {
  const { def, free, change, f, select, systems, saved, addStage, paste, pop, sandbox } = useFlow()
  const update = (key, value) =>
    change(
      (d) => {
        d[key] = value
      },
      false,
      'doc' + key,
    )
  return (
    <>
      <Section>
        <Text
          label="절차 이름"
          value={def.name}
          change={(v) => update('name', v)}
          placeholder="예) 설비 이상 점검"
        />
        <div className="pair81">
          <Select
            label="시스템"
            options={systems}
            disabled={!!saved}
            value={def.system_id}
            change={(v) => update('system_id', v)}
          />
          <Select
            label="업무 분류"
            options={Object.entries(categories)}
            value={def.category}
            change={(v) => update('category', v)}
          />
        </div>
        <Text
          label="업무 설명"
          rows={3}
          value={def.description || ''}
          change={(v) => update('description', v)}
          placeholder="이 절차를 언제 시작하고 무엇을 확인하나요?"
        />
        <Select
          label="수행 범위"
          value={def.execution_scope || ''}
          change={(v) => update('execution_scope', v)}
          options={[
            ...(!def.execution_scope ? [['', '기존 설정 유지']] : []),
            ['system', '시스템 단위'],
            ['factory', '공장 단위'],
          ]}
        />
        {!free && (
          <Select
            label="작업 진행"
            value={def.job_order || 'dependencies'}
            disabled={!!free || f.jobs.some((x) => x.job.step.node.route)}
            options={[
              ['sequential', free ? '그래프의 연결 순서대로' : '등록한 순서대로'],
              ['dependencies', '선행 조건과 담당자 확인에 따라'],
            ]}
            change={(v) => update('job_order', v)}
          />
        )}
      </Section>
      <Section>
        {free ? null : (
          <>
            <FieldHead
              action={
                <Btn icon={Plus} onClick={() => addStage()}>
                  단계 추가
                </Btn>
              }
            >
              단계 <em>{f.stages.length}</em>
            </FieldHead>
            <div className="links80">
              {f.stages.map(({ stage: t, no }) => (
                <LinkRow
                  key={t.id}
                  no={no}
                  title={stageTitle(t)}
                  info={'작업 ' + t.jobs.length + '개'}
                  go={() => select(t.id)}
                />
              ))}
            </div>
          </>
        )}
        {paste && (
          <Btn kind="outline" icon={ClipboardPaste} onClick={paste}>
            여러 작업 붙여넣기
          </Btn>
        )}
        {f.jobs.length > 0 && (
          <Btn kind="outline" icon={BookOpen} onClick={() => pop({ kind: 'read' })}>
            GSOP로 읽기
          </Btn>
        )}
        {sandbox && <Notice>연습용 초안은 이 창에서만 유지됩니다.</Notice>}
      </Section>
    </>
  )
}
function Stage({ tools }) {
  const { stage, f, patchNode, addJob, select, node, addStage } = useFlow()
  return (
    <>
      <Section>
        <Text
          label="단계 설명"
          rows={2}
          value={node.instructions ?? node.description ?? ''}
          change={(v) => patchNode({ instructions: v })}
          placeholder="이 단계에서 확인할 내용을 적으세요."
        />
      </Section>
      <Section>
        <FieldHead
          action={
            <Btn icon={Plus} label="이 단계에 작업 추가" onClick={() => addJob(stage.id)}>
              작업 추가
            </Btn>
          }
        >
          작업 <em>{stage.jobs.length}</em>
        </FieldHead>
        <div className="links80">
          {stage.jobs.map((z) => (
            <LinkRow
              key={z.id}
              no={f.byJob[z.id].no}
              title={jobTitle(z)}
              info={z.apis.length ? 'API ' + z.apis.length + '개' : '직접 수행'}
              go={() => select(z.id)}
            />
          ))}
        </div>
        <Requirements />
      </Section>
      <Section>
        <Btn kind="outline" className="wide80" icon={Layers3} onClick={() => addStage(stage.id)}>
          바로 다음에 단계 추가
        </Btn>
        <PanelFold label="단계 관리" value="순서 · 복제 · 삭제">
          {tools}
        </PanelFold>
      </Section>
    </>
  )
}
function Requirements() {
  const { node, j, f, stage, patchNode } = useFlow()
  const deps = node.deps || []
  const list = f.stages.flatMap((t) => {
    const prev = t.i < f.byStage[stage.id].i
    return [
      ...(prev || deps.includes(t.stage.id) ? [[t.stage.id, t.no + '단계 ' + stageTitle(t.stage)]] : []),
      ...t.stage.jobs
        .filter((z) => prev || (j && f.byJob[z.id].m < j.m) || deps.includes(z.id))
        .map((z) => [z.id, f.byJob[z.id].no + ' ' + jobTitle(z)]),
    ]
  })
  if (!list.length) return null
  return (
    <details className="deps81">
      <summary>
        선행 작업 <small>{deps.length ? deps.length + '개' : '지정 안 함'}</small>
      </summary>
      {list.map(([id, title]) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={deps.includes(id)}
            disabled={node.connection_deps?.includes(id)}
            onChange={(e) =>
              patchNode({ deps: e.target.checked ? [...deps, id] : deps.filter((x) => x !== id) })
            }
          />
          {title}
        </label>
      ))}
    </details>
  )
}
function inputHint(step) {
  const outside = step.inputs.filter((a) => a.src.result?.job_id !== step.key)
  if (!outside.length) return '조회 결과 설정'
  const a = outside[0]
  const source = a.src.shared
    ? '처음 입력한 값'
    : a.src.table
      ? '파일 열'
      : a.src.input
        ? '수행 시 입력'
        : a.src.result
          ? '이전 작업 결과'
          : '고정값'
  return a.label + (outside.length > 1 ? ' 외 ' + (outside.length - 1) + '개' : ' · ' + source)
}
function JoinPanel() {
  const { j, f, select, issues, p } = useFlow()
  if (!j) return null
  return (
    <Section>
      <GroupTitle meta={j.job.incoming.length + '개 경로'}>이 작업으로 오는 경로</GroupTitle>
      <p className="hint85">어느 경로에서 도착해도 한 번 실행합니다.</p>
      {j.job.step.node.review_source ? (
        <DeliveryCoverage
          p={p}
          detail
          source={j.job.step.node.review_source}
          to={j.job.id}
          go={(from) => select(from, 'route')}
        />
      ) : (
        <div className="links80">
          {j.job.incoming.map(({ from, exit }) => (
            <LinkRow
              key={JSON.stringify([from, exit.id])}
              no={f.byJob[from].no}
              title={f.byJob[from].job.title}
              info={exit.text}
              go={() => select(from, 'route')}
            />
          ))}
        </div>
      )}
      {j.job.step.inputs.some((x) => x.src.result?.job_id !== j.job.id) ? (
        <div className="join83">
          <h4>도착한 뒤 사용할 값</h4>
          {j.job.step.inputs
            .filter((a) => a.src.result?.job_id !== j.job.id)
            .map(({ label, src, link, name }) => {
              const api = j.job.apis.find((a) => a.link === link.id)
              const source = src.shared || src.result
              const problem =
                f.byJob[j.job.id] && issues.some((v) => v.id === j.job.id && v.link === link.id)
              return (
                <button
                  key={link.id + name}
                  type="button"
                  onClick={() => select(api.id)}
                  className={problem ? 'warn83' : ''}
                >
                  <Pic icon={problem ? TriangleAlert : Link2} />
                  <span>
                    <b>{label}</b>
                    <small>
                      {src.shared
                        ? '처음 입력한 값 · ' + (f.byJob[source.job_id]?.no || '')
                        : src.result
                          ? (f.byJob[source.job_id]?.no || '') +
                            ' ' +
                            (f.byJob[source.job_id]?.job.title || '') +
                            ' 결과'
                          : src.input
                            ? '수행 시 입력'
                            : src.table
                              ? '표에서 가져옴'
                              : '고정값'}
                    </small>
                  </span>
                  <em>{problem ? '출처 수정' : src.shared ? '모든 경로' : '설정'}</em>
                </button>
              )
            })}
        </div>
      ) : null}
    </Section>
  )
}
function Checks() {
  const { node, patchNode } = useFlow()
  const list = node.confirmation_items || []
  const ref = useRef(null)
  const linked = node.api_connections?.length
  const change = (items) =>
    patchNode({
      confirmation_items: items,
      ...(items.length ? { human_confirmation: true } : {}),
      ...(!linked ? { result_block: items.length ? 'checklist' : 'human_confirm' } : {}),
    })
  return (
    <div className="checks80">
      {
        <>
          <FieldHead
            action={
              <Btn
                icon={Plus}
                disabled={list.length >= 100}
                onClick={() => {
                  change([...list, { id: newId('c'), name: '' }])
                  requestAnimationFrame(() => ref.current?.querySelector('li:last-child input')?.focus())
                }}
              >
                항목 추가
              </Btn>
            }
          >
            확인 목록 {list.length > 0 && <em>{list.length}</em>}
          </FieldHead>
          <ol ref={ref}>
            {list.map((c, i) => (
              <li key={c.id}>
                <span>{i + 1}</span>
                <input
                  aria-label={'확인 항목 ' + (i + 1)}
                  maxLength={160}
                  value={c.name}
                  onChange={(e) =>
                    change(list.map((x) => (x === c ? { ...c, name: e.target.value } : x)))
                  }
                />
                <Btn
                  label={'확인 항목 ' + (i + 1) + ' 삭제'}
                  icon={X}
                  onClick={() => change(list.filter((x) => x !== c))}
                />
              </li>
            ))}
          </ol>
        </>
      }
      <label className="noteCheck81">
        <input
          type="checkbox"
          checked={!!node.confirmation_note_required}
          onChange={(e) =>
            patchNode({
              confirmation_note_required: e.target.checked,
              ...(e.target.checked ? { human_confirmation: true } : {}),
            })
          }
        />
        확인 메모 필수
      </label>
    </div>
  )
}
function Job({ children, tools }) {
  const {
    free,
    duplicate,
    remove,
    id,
    f,
    j,
    stage,
    select,
    move,
    p,
    node,
    patchNode,
    target,
    openPicker,
    supported,
    advanced,
    issues,
  } = useFlow()
  const z = j.job
  const cond = z.route.mode === 'branch'
  const linked = z.apis.length > 0
  const forced = !!(z.route.judge || node.confirmation_items?.length || node.confirmation_note_required)
  const needReview = !!(z.confirm || forced)
  const currentChecks = node.confirmation_items?.length || 0
  const desc = node.instructions || node.completion?.rule || ''
  const count = incomingJobs(z).length
  const reviews = f.apis.filter((x) => x.m < j.m && !x.job.route.local && x.call.l.outputs?.length)
  const review = reviews.find(
    (x) => x.job.id === node.review_source?.job_id && x.link === node.review_source.connection_id,
  )

  const contexts = needReview ? contextChoices(p, id) : []
  const assigned = contexts.find(
    (c) => c.input === node.context_input?.input && c.job_id === node.context_input?.job_id,
  )
  const missing = node.context_input && !assigned
  const connect = (
    <Btn
      className="addApi80"
      icon={Plus}
      label="API 연결"
      disabled={z.apis.length >= 16}
      onClick={() => openPicker(id)}
    >
      API 연결
    </Btn>
  )
  const title = cond
    ? z.route.judge
      ? '담당자 판정'
      : '결과에 따라 분기'
    : z.route.mode === 'end'
      ? '여기서 종료'
      : '다음 작업'
  const ruleRows = z.exits.filter((e) => e.kind !== 'fail' && e.kind !== 'empty')
  const others = z.exits.filter((e) => e.kind === 'fail' || e.kind === 'empty')
  const summary = cond ? ruleRows.slice(0, 3) : ruleRows.slice(0, 1)
  return (
    <>
      {supported && count > 1 && (
        <button
          className="arrive86"
          title={count + '개 경로 합류'}
          type="button"
          onClick={() => select(id, 'join')}
        >
          <GitMerge size={15} />
          <span>들어오는 경로</span>
          <b>
            {incomingJobs(z)
              .slice(0, 3)
              .map((v) => f.byJob[v]?.no)
              .join(' · ')}
            {count > 3 ? ' 외 ' + (count - 3) + '개' : ''} 합류
          </b>
          <ChevronRight size={15} />
        </button>
      )}
      <Quick98 />
      <details className="instructions83 instruction85">
        <summary>
          <Pic icon={FileText} size={16} />
          <span>{desc || '수행 안내와 완료 기준 작성'}</span>
          <Pic icon={Pencil} size={14} />
        </summary>
        <Text
          label="수행 내용"
          rows={3}
          value={node.instructions || ''}
          change={(v) => patchNode({ instructions: v })}
          placeholder="담당자가 할 일을 적으세요."
        />
        <Text
          label="완료 기준"
          limit={250}
          value={node.completion?.rule || ''}
          change={(v) => patchNode({ completion: { ...node.completion, rule: v } })}
          placeholder="예) 모든 대상 설비의 점검 기록을 확인함"
        />
      </details>
      {target ? (
        <Section className="services80 actions85">
          {linked && (
            <button
              type="button"
              className="openData85 io86"
              title="입력·결과와 전달 설정"
              onClick={() => select(id, 'data')}
            >
              <Link2 size={15} />
              <span>입력과 결과</span>
              <b>{inputHint(z.step)}</b>
              <ChevronRight size={15} />
            </button>
          )}

          {linked ? (
            <ApiSequence
              key={id}
              job={z.step}
              action={connect}
              onChoose={(c) => select(z.apis.find((a) => a.link === c.l.id).id)}
              issue={(c) => issues.some((x) => x.link === c.l.id && x.id === id)}
            />
          ) : (
            <GroupTitle action={connect}>담당자 직접 수행</GroupTitle>
          )}
          {linked && <DeliveryTargets p={p} from={id} select={select} />}
          {linked && (
            <div className="confirmRow80">
              <Toggle
                label="담당자 확인"
                value={needReview}
                fixed={forced}
                change={(v) =>
                  patchNode({
                    human_confirmation: v,
                    ...(!v
                      ? {
                          confirmation_note_required: false,
                          manual_outputs: [],
                          review_source: undefined,
                          context_input: undefined,
                          confirmation_notes: undefined,
                        }
                      : {}),
                  })
                }
                info={
                  forced
                    ? z.route.judge
                      ? '판정에 따라 다음 작업이 달라집니다.'
                      : currentChecks
                        ? '확인 항목을 마쳐야 진행합니다.'
                        : '확인 메모를 남겨야 진행합니다.'
                    : needReview
                      ? '조회 후 확인'
                      : '확인 없이 진행'
                }
              />
            </div>
          )}
          {needReview && (
            <div className="review85">
              {supported && needReview && (
                <details
                  className="targetFold86"
                  open={
                    missing || (node.review_source && (!review || !node.review_source.whenMissing))
                      ? true
                      : undefined
                  }
                >
                  <summary>
                    <Pic icon={Link2} />
                    {review ? (
                      <span>
                        <b>
                          {[assigned?.label, node.review_source.label || '조회 결과']
                            .filter(Boolean)
                            .join(' · ')}
                        </b>{' '}
                        함께 보기
                        <small>
                          {node.review_source.whenMissing === 'note'
                            ? '결과가 없으면 메모로 대체'
                            : node.review_source.whenMissing === 'skip'
                              ? '결과가 있을 때만 표시'
                              : '값이 없는 경로를 확인하세요'}
                        </small>
                      </span>
                    ) : (
                      <span>
                        {missing
                          ? '처음 입력값을 다시 선택하세요'
                          : node.review_source
                            ? '이전 결과를 다시 선택하세요'
                            : assigned
                              ? assigned.label + ' 함께 보기'
                              : node.confirmation_notes
                                ? '확인 안내 작성됨'
                                : '확인 안내와 참고 값'}
                        {(assigned || reviews.length > 0 || node.confirmation_notes) && (
                          <small>
                            {node.confirmation_notes
                              ? '담당자 안내 포함'
                              : [
                                  contexts.length ? '처음 입력한 값' : '',
                                  reviews.length ? '이전 결과 함께 보기' : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                          </small>
                        )}
                      </span>
                    )}
                    <ChevronRight size={15} />
                  </summary>
                  <Text
                    label="확인 안내"
                    rows={2}
                    limit={360}
                    placeholder="담당자가 확인할 때 보여 줄 안내를 적으세요."
                    value={node.confirmation_notes || ''}
                    change={(v) => patchNode({ confirmation_notes: v || undefined })}
                  />
                  {(contexts.length > 0 || node.context_input) && (
                    <Select
                      label="함께 볼 처음 입력값"
                      value={missing ? '' : assigned?.input || 'none'}
                      empty="처음 입력값을 다시 선택하세요"
                      options={[
                        ['none', '표시하지 않음'],
                        ...contexts.map((c) => [c.input, c.label + ' · ' + c.title]),
                      ]}
                      change={(v) => {
                        const c = contexts.find((c) => c.input === v)
                        patchNode({ context_input: c ? { job_id: c.job_id, input: c.input } : undefined })
                      }}
                    />
                  )}
                  {(reviews.length > 0 || node.review_source) && (
                    <Select
                      label="함께 볼 이전 결과"
                      value={node.review_source ? review?.id || '' : 'none'}
                      empty="출처를 다시 선택하세요"
                      options={[
                        ['none', '이전 결과 없이 확인'],
                        ...reviews.map((x) => [
                          x.id,
                          x.no + ' ' + x.title + (x.job.apis.length > 1 ? ' · API ' + x.slot : ''),
                        ]),
                      ]}
                      change={(v) => {
                        const x = reviews.find((r) => r.id === v)
                        patchNode({
                          review_source: x ? { job_id: x.job.id, connection_id: x.link } : undefined,
                        })
                      }}
                    />
                  )}
                  {supported && (
                    <HumanSource
                      p={p}
                      to={id}
                      api={review}
                      source={node.review_source}
                      patch={patchNode}
                    />
                  )}
                </details>
              )}
              <Checks />
            </div>
          )}
        </Section>
      ) : (
        <Section>
          <Notice>이 작업에 기존 도구 또는 별도 판정 절차가 있습니다.</Notice>
          <Btn kind="outline" onClick={advanced}>
            도구와 판정 설정
          </Btn>
        </Section>
      )}
      {supported && (
        <Section className="routeArea85">
          <button
            type="button"
            className="routeSummary85"
            aria-description="실행 조건 설정"
            title={title + ' · 실행 조건 설정'}
            onClick={() => select(id, 'route')}
          >
            <span className="summaryHeading85">
              <b>다음 경로</b>
              <span>
                <GitBranch size={15} aria-hidden="true" />
                실행 조건
              </span>
            </span>
            {z.route.mode === 'end' ? (
              <span className="finish85">
                <Square size={13} />
                여기서 종료
              </span>
            ) : (
              <>
                {summary.map((edge) => (
                  <span key={edge.id} className="pair85">
                    <span>{edge.text}</span>
                    <b>{jobName(p, edge.to)}</b>
                  </span>
                ))}
                {(ruleRows.length > summary.length || others.length > 0) && (
                  <small>
                    {ruleRows.length > summary.length
                      ? '조건 ' + (ruleRows.length - summary.length) + '개 더 보기'
                      : ''}
                    {others.length && ruleRows.length > summary.length ? ' · ' : ''}
                    {others.length === 0
                      ? ''
                      : others.every((e) => e.to === others[0].to)
                        ? others
                            .map((e) => (e.kind === 'empty' ? '결과 없음' : '호출 실패'))
                            .join(' · ') +
                          ' 시 ' +
                          jobName(p, others[0].to)
                        : '예외 경로 ' + others.length + '개'}
                  </small>
                )}
              </>
            )}
          </button>
        </Section>
      )}
      <Section className="bottom85">
        {target && !linked && (
          <Btn icon={linked ? Link2 : FileText} className="openData85" onClick={() => select(id, 'data')}>
            {linked ? '입력·결과와 전달 설정' : '입력·결과와 확인용 파일'}
            <ChevronRight size={15} />
          </Btn>
        )}
        {children}
        <Requirements />
        <PanelFold
          label="작업 관리"
          value={free ? '단계로 묶기 · 복제 · 삭제' : '소속 단계 · 순서 · 복제 · 삭제'}
        >
          {free ? (
            <div className="stack100">
              <Btn
                kind="outline"
                onClick={() => {
                  const group = free.findGroup(id)
                  free.open('group', { group, keys: group?.keys || [id] })
                }}
              >
                {free.findGroup(id) ? '단계 관리' : '다른 작업과 단계로 묶기'}
              </Btn>
              <div className="tools85">
                <Btn icon={Copy} label="작업 복제" onClick={() => free.duplicate(id)}>
                  작업 복제
                </Btn>
                <Btn
                  icon={Trash2}
                  label="작업 삭제"
                  className="remove80"
                  onClick={() => free.remove([id])}
                >
                  작업 삭제
                </Btn>
              </div>
            </div>
          ) : (
            <>
              <Select
                label="소속 단계"
                value={stage.id}
                options={f.stages.map((t) => [t.stage.id, t.no + ' ' + stageTitle(t.stage)])}
                change={(sid) => move(id, sid)}
              />
              {tools}
            </>
          )}
          {target && advanced && (
            <Btn className="wide80" onClick={advanced}>
              기존 도구와 판정 설정
            </Btn>
          )}
        </PanelFold>
      </Section>
    </>
  )
}
