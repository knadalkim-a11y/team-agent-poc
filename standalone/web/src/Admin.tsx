import { SignupReview } from './SignupReview'
import type { Approval, Applications } from './SignupReview'
import { useConfirmation } from './Confirmation'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ChevronRight,
  Plus,
  RefreshCw,
  Copy,
  Check,
  Search,
  ArrowLeft,
  LoaderCircle,
  KeyRound,
} from 'lucide-react'
import { Modal } from './shared.jsx'
import { message } from './api'
import type { Member, Client } from './api'

type Item = { id: string; name: string; revision: number }
type Team = Item & { members: string[] }
type Factory = Item & { system_id: string; attributes: Record<string, unknown> }
type Access = {
  id: string
  principal_kind: 'user' | 'group'
  principal_id: string
  roles: string[]
  active: boolean
  system_id: string
  factory_id: string
  revision: number
}
type Directory = Applications & {
  users: (Member & { provisioned: boolean })[]
  groups: Team[]
  services: (Item & { configured: boolean })[]
  systems: string[]
  factories: Factory[]
  access: Access[]
  model_configured: boolean
  mappings: { system_id: string; group_id: string }[]
}
const areas = {
  users: '구성원',
  requests: '가입 승인',
  groups: '그룹',
  factories: '공장',
  access: '업무 권한',
  services: '서비스 연결',
}
type Area = keyof typeof areas
type Editable = Exclude<Area, 'requests'>
const roles = [
  ['viewer', '조회', '게시한 절차와 공유받은 기록 열람'],
  ['participant', '수행', '회차 시작과 작업 수행'],
  ['manager', '절차 관리', '전체 공장 범위에서 절차 작성·게시'],
  ['requester', '변경 요청', '상태를 변경하는 API 요청'],
  ['reviewer', '승인', '다른 사람이 요청한 변경 승인'],
]
const roleNames: Record<string, string> = Object.fromEntries(roles.map(([id, label]) => [id, label]))
const accountRoles = { admin: '관리자', user: '사용자', pending: '승인 대기' }
type Row = { id: string; title: string; subtitle: string; info: string; quiet?: boolean }

function principal(data: Directory, grant: Access) {
  return (grant.principal_kind === 'group' ? data.groups : data.users).find(
    (person) => person.id === grant.principal_id,
  )
}
function list(data: Directory, area: Area): Row[] {
  switch (area) {
    case 'requests':
      return data.requests.map((item) => ({
        id: item.id,
        title: item.name,
        subtitle: item.email,
        info: item.systems.map((id) => (id === 'COMMON' ? '공통' : id)).join(' · '),
      }))
    case 'users':
      return data.users.map((person) => ({
        id: person.id,
        title: person.name,
        subtitle: person.email,
        info: !person.enabled
          ? '사용 중지'
          : !person.provisioned
            ? '발급 대기'
            : person.must_change
              ? '비밀번호 변경 대기'
              : accountRoles[person.role],
        quiet: !person.enabled || !person.provisioned,
      }))
    case 'groups':
      return data.groups.map((team) => ({
        id: team.id,
        title: team.name,
        subtitle: team.id,
        info: team.members.length + '명',
      }))
    case 'factories':
      return data.factories.map((factory) => ({
        id: factory.id,
        title: factory.name,
        subtitle: factory.id,
        info: factory.system_id,
      }))
    case 'services':
      return data.services.map((item) => ({
        id: item.id,
        title: item.name,
        subtitle: item.id,
        info: item.configured ? '서버 설정 있음' : '서버 설정 필요',
        quiet: !item.configured,
      }))
    case 'access':
      return data.access.map((row) => ({
        id: row.id,
        title:
          (principal(data, row)?.name || row.principal_id) +
          (row.principal_kind === 'group' ? ' · 그룹' : ''),
        subtitle:
          row.system_id +
          ' · ' +
          (row.factory_id === '*'
            ? '전체 공장'
            : data.factories.find((f) => f.id === row.factory_id)?.name || row.factory_id),
        info: row.active ? row.roles.map((role) => roleNames[role]).join(' · ') : '권한 해제',
        quiet: !row.active,
      }))
  }
}

async function save(client: Client, data: Directory, area: Editable, id: string, values: FormData) {
  const read = (field: string) => String(values.get(field) || '').trim()
  const item = data[area].find((entry) => entry.id === id)
  const expected_revision = item?.revision || 0
  const name = read('name')
  if (area === 'users') {
    const info = await client.call<{ temporary_password?: string }>('admin/user', {
      id,
      name,
      expected_revision,
      email: read('email'),
      role: read('role'),
      enabled: values.has('enabled'),
      reset: values.has('reset'),
    })
    return info.temporary_password
  }
  if (area === 'groups') {
    await client.call('admin/group', { id, name, expected_revision, members: values.getAll('members') })
  } else if (area === 'services') {
    await client.submit({ action: 'api_service_save', expected_revision, service: { id, name } })
  } else if (area === 'factories') {
    let attributes
    try {
      attributes = JSON.parse(read('attributes') || '{}')
      if (typeof attributes !== 'object' || Array.isArray(attributes) || !attributes) throw Error()
    } catch {
      throw new Error('공장 속성을 JSON 객체로 입력해 주세요.')
    }
    await client.submit({
      action: 'save_factory',
      factory_id: id,
      system_id: read('system_id'),
      expected_revision,
      name,
      attributes,
    })
  } else {
    const granted = values.getAll('roles')
    if (values.has('active') && !granted.length) throw new Error('부여할 역할을 선택해 주세요.')
    await client.submit({
      action: 'save_access',
      access_id: id,
      expected_revision,
      roles: granted,
      system_id: read('system_id'),
      factory_id: read('factory_id'),
      principal_id: read('principal_id'),
      principal_kind: read('principal_kind'),
      active: values.has('active'),
    })
  }
}

function CopyValue({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState('')
  const code = useRef<HTMLElement>(null)
  return (
    <div className="copyValue">
      <code ref={code}>{text}</code>
      <button
        className="btn"
        type="button"
        aria-label={label + ' ' + (status || '복사')}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setStatus('복사됨')
          } catch {
            // A PC reached over private HTTP has no secure Clipboard API.
            const selection = window.getSelection()
            if (selection && code.current) {
              selection.selectAllChildren(code.current)
              setStatus('Ctrl+C로 복사')
            } else setStatus('직접 복사')
          }
        }}
      >
        {status === '복사됨' ? <Check size={15} /> : <Copy size={15} />}
        {status || '복사'}
      </button>
    </div>
  )
}

function Fields({
  data,
  area,
  id,
  actor,
}: {
  data: Directory
  area: Editable
  id: string
  actor: string
}) {
  const user = data.users.find((row) => row.id === id)
  const group = data.groups.find((row) => row.id === id)
  const factory = data.factories.find((row) => row.id === id)
  const access = data.access.find((row) => row.id === id)
  const service = data.services.find((row) => row.id === id)
  const selected = data[area].find((row) => row.id === id)
  const [system, setSystem] = useState(access?.system_id || factory?.system_id || data.systems[0])
  const [kind, setKind] = useState<string>(access?.principal_kind || 'user')
  const [enabled, setEnabled] = useState(user?.enabled ?? true)
  const [lookup, setLookup] = useState('')
  const label = (
    <label className="identityField">
      이름
      <input
        name="name"
        defaultValue={selected && 'name' in selected ? selected.name : ''}
        required
        maxLength={120}
      />
    </label>
  )
  const scope = (
    <label className="identityField">
      시스템
      <select name="system_id" value={system} onChange={(e) => setSystem(e.target.value)}>
        {data.systems
          .filter((key) => !factory || key === system)
          .map((key) => (
            <option key={key}>{key}</option>
          ))}
      </select>
    </label>
  )
  switch (area) {
    case 'users':
      return (
        <>
          {user && <CopyValue label="사용자 ID" text={user.id} />}
          <fieldset disabled={actor === id} className="directoryFields">
            {label}
            <label className="identityField">
              이메일
              <input
                type="email"
                name="email"
                required
                autoComplete="off"
                defaultValue={user?.email}
                readOnly={!!user}
              />
            </label>
            <label className="identityField">
              계정 역할
              <select name="role" defaultValue={user?.role === 'admin' ? 'admin' : 'user'}>
                <option value="user">사용자</option>
                <option value="admin">관리자</option>
              </select>
            </label>
            <label className="checkLine">
              <input
                name="enabled"
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              로그인 허용
            </label>
            {user && enabled && user.provisioned && actor !== id && (
              <label className="checkLine">
                <input name="reset" type="checkbox" />
                임시 비밀번호 재발급
              </label>
            )}
            {enabled && !user?.provisioned && <input type="hidden" name="reset" value="1" />}
          </fieldset>
          <p className="formHint">
            {actor === id
              ? '본인의 비밀번호는 내 계정에서 변경할 수 있습니다.'
              : !enabled
                ? '사용을 중지하면 현재 로그인과 비밀번호가 해제됩니다. 업무 기록은 유지됩니다.'
                : !user?.provisioned
                  ? '저장하면 임시 비밀번호가 한 번 표시됩니다. 업무 권한은 별도로 설정해 주세요.'
                  : '변경 사항을 저장하면 해당 계정의 모든 세션이 종료됩니다.'}
          </p>
        </>
      )
    case 'groups':
      return (
        <>
          {label}
          <label className="identityField">
            구성원
            <input
              type="search"
              placeholder="이름 또는 이메일 검색"
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
            />
          </label>
          <div className="memberList">
            {data.users.map((person) => (
              <label
                key={person.id}
                className="checkLine"
                hidden={!(person.name + ' ' + person.email).toLowerCase().includes(lookup.toLowerCase())}
              >
                <input
                  value={person.id}
                  defaultChecked={group?.members.includes(person.id)}
                  type="checkbox"
                  name="members"
                />
                <span>
                  {person.name}
                  <small>{person.email}</small>
                </span>
              </label>
            ))}
          </div>
        </>
      )
    case 'factories':
      return (
        <>
          {scope}
          {label}
          <label className="identityField">
            공장 속성 <small>절차의 수행 조건에 쓰는 JSON 객체입니다.</small>
            <textarea
              name="attributes"
              spellCheck={false}
              rows={5}
              defaultValue={JSON.stringify(factory?.attributes || {}, null, 2)}
            />
          </label>
        </>
      )
    case 'access':
      return (
        <>
          <div className="pairedFields">
            <label className="identityField">
              권한 대상
              <select name="principal_kind" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="user">구성원</option>
                <option value="group">그룹</option>
              </select>
            </label>
            <label className="identityField">
              {kind === 'user' ? '구성원' : '그룹'}
              <select name="principal_id" key={kind} defaultValue={access?.principal_id || ''} required>
                <option value="">선택</option>
                {(kind === 'group'
                  ? data.groups
                  : data.users.filter((u) => u.enabled || u.id === access?.principal_id)
                ).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                    {'email' in person ? ' · ' + person.email : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pairedFields">
            {scope}
            <label className="identityField">
              공장
              <select
                name="factory_id"
                key={system}
                defaultValue={access?.system_id === system ? access?.factory_id : '*'}
              >
                <option value="*">전체 공장</option>
                {data.factories
                  .filter((f) => f.system_id === system)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <fieldset className="roleList">
            <legend>역할</legend>
            {roles.map(([key, title, detail]) => (
              <label key={key} className="checkLine">
                <input
                  type="checkbox"
                  name="roles"
                  value={key}
                  defaultChecked={access?.roles.includes(key)}
                />
                <span>
                  {title}
                  <small>{detail}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <label className="checkLine">
            <input type="checkbox" name="active" defaultChecked={access?.active ?? true} />이 권한 사용
          </label>
          <p className="formHint">
            같은 사람이 여러 권한을 받으면 역할이 합쳐집니다. 변경 요청과 승인에는 수행 권한도 필요합니다.
          </p>
        </>
      )
    case 'services':
      return (
        <>
          {label}
          {service && (
            <>
              <strong>서비스 ID</strong>
              <CopyValue label="서비스 ID" text={service.id} />
            </>
          )}
          <p className="formHint">
            {service?.configured
              ? '서버에 허용 주소가 설정되어 있습니다. 도구에서 실제 API 연결을 시험하세요.'
              : '서비스를 저장하고 이 ID를 서버의 EES_WORK_API_SERVICES에 등록하세요. 인증 키는 서버 환경에서만 관리합니다.'}
          </p>
        </>
      )
  }
}

export default function Admin({
  client,
  close,
  locks,
}: {
  client: Client
  close: () => void
  locks: { dirty: boolean; pending: boolean }
}) {
  const [data, set] = useState<Directory>()
  const [area, switchTo] = useState<Area>('users')
  const [edit, select] = useState<string>()
  const [error, warn] = useState('')
  const [note, notify] = useState('')
  const [query, search] = useState('')
  const [secret, reveal] = useState('')
  const [saving, submit] = useState(false)
  const [loading, fetch] = useState(true)
  const [tick, reload] = useState(0)
  const mounted = useRef(true)
  useEffect(() => {
    const controller = new AbortController()
    mounted.current = true
    fetch(true)
    warn('')
    client
      .call<Directory>('admin', undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) set(next)
      })
      .catch((e) => {
        if (!controller.signal.aborted) warn(message(e))
      })
      .finally(() => {
        if (!controller.signal.aborted) fetch(false)
      })
    return () => {
      mounted.current = false
      controller.abort()
    }
  }, [client, tick])
  useEffect(
    () => () => {
      locks.dirty = false
      locks.pending = false
    },
    [locks],
  )

  const ask = useConfirmation()
  async function allow() {
    if (
      locks.pending ||
      (locks.dirty &&
        !(await ask(
          secret ? '임시 비밀번호를 전달했나요?' : '수정을 마칠까요?',
          secret
            ? '이 창을 닫으면 발급한 비밀번호를 다시 볼 수 없습니다.'
            : '이번에 변경한 내용은 저장되지 않습니다.',
          secret ? '확인하고 닫기' : '저장하지 않고 닫기',
          !secret,
        )))
    )
      return false
    locks.dirty = false
    return true
  }
  async function start(id?: string) {
    if (!(await allow())) return
    select(id)
    notify('')
    warn('')
  }
  const application = data?.requests.find((item) => item.id === edit)
  async function decide(approval?: Approval) {
    if (locks.pending || !application || !data) return
    if (
      !approval &&
      !(await ask(
        '가입 신청을 반려할까요?',
        application.name + '님의 신청과 비밀번호가 삭제됩니다. 같은 이메일로 다시 신청할 수 있습니다.',
        '신청 반려',
        true,
      ))
    )
      return
    if (!mounted.current || locks.pending) return
    locks.pending = true
    submit(true)
    warn('')
    try {
      await client.call('admin/signup', {
        id: application.id,
        decision: approval ? 'approve' : 'reject',
        ...approval,
      })
      if (!mounted.current) return
      locks.dirty = false
      notify(application.name + '님의 가입 신청을 ' + (approval ? '승인했습니다.' : '반려했습니다.'))
      select(undefined)
      search('')
      reload((v) => v + 1)
    } catch (failure) {
      warn(message(failure))
    } finally {
      locks.pending = false
      submit(false)
    }
  }
  async function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locks.pending || edit === undefined || !data || area === 'requests') return
    locks.pending = true
    submit(true)
    warn('')
    try {
      const values = new FormData(event.currentTarget)
      const password = await save(client, data, area, edit, values)
      if (!mounted.current) return
      locks.dirty = !!password
      if (password) reveal(password)
      else notify(areas[area] + ' 정보를 저장했습니다.')
      select(undefined)
      search('')
      reload((v) => v + 1)
    } catch (failure) {
      warn(
        failure instanceof TypeError
          ? message(failure)
          : failure instanceof Error
            ? failure.message
            : message(failure),
      )
    } finally {
      locks.pending = false
      submit(false)
    }
  }
  const rows = data
    ? list(data, area).filter((row) =>
        [row.title, row.subtitle, row.info, row.id]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : []
  return (
    <Modal
      title="관리 설정"
      className="adminSheet"
      large
      close={async () => {
        if (await allow()) close()
      }}
    >
      {secret ? (
        <div className="directoryEdit">
          <KeyRound size={24} className="blue" />
          <h3>임시 비밀번호</h3>
          <p>이 창을 닫으면 다시 볼 수 없습니다. 본인에게 안전한 방법으로 전달해 주세요.</p>
          <CopyValue text={secret} label="임시 비밀번호" />
          <button
            className="btn primary"
            onClick={() => {
              locks.dirty = false
              reveal('')
            }}
          >
            확인했습니다
          </button>
        </div>
      ) : area === 'requests' && data && application ? (
        <SignupReview
          key={application.id}
          application={application}
          groups={data.approval_groups}
          factories={data.factories}
          roleNames={roleNames}
          saving={saving}
          error={error}
          back={() => start()}
          decide={decide}
          dirty={() => {
            locks.dirty = true
          }}
        />
      ) : edit !== undefined && data && area !== 'requests' ? (
        <form
          className="directoryForm"
          onSubmit={handle}
          onInput={(e) => {
            if ((e.target as HTMLInputElement).type !== 'search') locks.dirty = true
          }}
        >
          <div className="directoryBar">
            <button className="btn" type="button" disabled={saving} onClick={() => start()}>
              <ArrowLeft size={15} />
              목록
            </button>
            <h3>
              {areas[area]} {edit ? '정보' : '추가'}
            </h3>
          </div>
          <div className="directoryEdit">
            <Fields area={area} data={data} id={edit} actor={client.user.id} />
          </div>
          <div className="directorySubmit">
            {error && (
              <span className="formIssue" role="alert">
                {error}
              </span>
            )}
            <button type="button" disabled={saving} className="btn" onClick={() => start()}>
              닫기
            </button>
            {!(area === 'users' && edit === client.user.id) && (
              <button type="submit" disabled={saving} className="btn primary">
                {saving && <LoaderCircle size={15} className="turn" />}저장
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          <nav className="directoryTabs" aria-label="관리 항목">
            {(Object.keys(areas) as Area[]).map((key) => (
              <button
                key={key}
                aria-current={area === key ? 'page' : undefined}
                onClick={() => {
                  switchTo(key)
                  search('')
                  notify('')
                }}
              >
                {areas[key]}
                {key === 'requests' && !!data?.requests.length && (
                  <>
                    <span className="signupCount">{data.requests.length}</span>
                    <span className="visuallyHidden">건 대기</span>
                  </>
                )}
              </button>
            ))}
          </nav>
          <div className="directoryBar">
            <label className="search">
              <Search size={15} />
              <input
                type="search"
                aria-label={areas[area] + ' 검색'}
                value={query}
                placeholder={areas[area] + ' 검색'}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <span className="grow" />
            <button
              className="icon"
              aria-label="정보 새로고침"
              disabled={loading}
              onClick={() => reload((v) => v + 1)}
            >
              <RefreshCw className={loading ? 'turn' : ''} size={16} />
            </button>
            {area !== 'requests' && (
              <button className="btn primary" disabled={!data || loading} onClick={() => start('')}>
                <Plus size={15} />
                {areas[area]} 추가
              </button>
            )}
          </div>
          {note && (
            <p className="directoryNote" role="status">
              {note}
            </p>
          )}
          {error && (
            <p className="formIssue" role="alert">
              {error}
            </p>
          )}
          <div className="adminRows" aria-busy={loading}>
            {area === 'access' &&
              data?.mappings.map((row) => (
                <div className="legacyMapping" key={row.system_id}>
                  {row.system_id} 기본 관리 그룹 ·{' '}
                  {data.groups.find((team) => team.id === row.group_id)?.name || row.group_id}
                </div>
              ))}
            {area === 'services' && data && (
              <div className="legacyMapping">
                AI 모델 · {data.model_configured ? '서버 설정 있음' : '연결 안 됨'}
              </div>
            )}
            {rows.map((row) => (
              <button className="adminRow" key={row.id} disabled={loading} onClick={() => start(row.id)}>
                <span>
                  <strong>{row.title}</strong>
                  <small>{row.subtitle}</small>
                </span>
                <span className={row.quiet ? 'muted' : ''}>{row.info}</span>
                <ChevronRight size={15} />
              </button>
            ))}
            {!rows.length && !loading && !error && (
              <p className="findEmpty">
                {query
                  ? '검색 결과가 없습니다.'
                  : area === 'requests'
                    ? '승인을 기다리는 가입 신청이 없습니다.'
                    : '등록된 항목이 없습니다.'}
              </p>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}
