import { ArrowLeft, Check, LoaderCircle, Users } from 'lucide-react'
import { useState } from 'react'

type Application = { id: string; name: string; email: string; systems: string[]; submitted_at: number }
type Access = { system_id: string; factory_id: string; roles: string[] }
type PermissionGroup = { id: string; name: string; version: string; grants: Access[] }
export type Applications = { requests: Application[]; approval_groups: PermissionGroup[] }
export type Approval = {
  groups: { id: string; version: string }[]
  grants: Access[]
}
const presets = [
  { label: '권한 미부여', roles: [] },
  { label: '조회', roles: ['viewer'] },
  { label: '조회 · 수행', roles: ['viewer', 'participant'] },
  { label: '조회 · 수행 · 절차 관리', roles: ['viewer', 'participant', 'manager'] },
]
const systemName = (key: string) => (key === 'COMMON' ? '공통' : key)

export function SignupReview({
  application,
  groups,
  factories,
  roleNames,
  saving,
  error,
  back,
  decide,
  dirty,
}: {
  application: Application
  groups: PermissionGroup[]
  factories: { id: string; name: string; system_id: string }[]
  roleNames: Record<string, string>
  saving: boolean
  error: string
  back: () => void
  decide: (approval?: Approval) => void
  dirty: () => void
}) {
  const [selected, setSelected] = useState<string[]>([])
  const [settings, setSettings] = useState<Record<string, number>>({})
  const [locations, setLocations] = useState<Record<string, string>>({})
  const eligible = groups.filter((group) =>
    group.grants.every((scope) => application.systems.includes(scope.system_id)),
  )
  const chosen = eligible.filter((group) => selected.includes(group.id))
  const covered = new Set(chosen.flatMap((group) => group.grants.map((grant) => grant.system_id)))
  const grants = application.systems.flatMap((id) => {
    const { roles } = presets[settings[id] || 0]
    if (covered.has(id) || !roles.length) return []
    return [{ system_id: id, roles, factory_id: roles.includes('manager') ? '*' : locations[id] || '*' }]
  })
  const total = covered.size + grants.length
  function describe(grant: Access) {
    const location =
      grant.factory_id === '*'
        ? '전체 공장'
        : factories.find((f) => f.id === grant.factory_id)?.name || grant.factory_id
    return [
      systemName(grant.system_id),
      location,
      grant.roles.map((key) => (key === 'reviewer' ? '변경 승인' : roleNames[key] || key)).join(' · '),
    ].join(' / ')
  }
  return (
    <div className="directoryForm signupReview">
      <div className="directoryBar">
        <button className="btn" disabled={saving} onClick={back}>
          <ArrowLeft size={15} />
          목록
        </button>
        <h3>가입 신청 검토</h3>
      </div>
      <div className="directoryEdit" onChange={dirty}>
        <div className="applicant">
          <strong>{application.name}</strong>
          <span>{application.email}</span>
          <time dateTime={new Date(application.submitted_at * 1000).toISOString()}>
            {new Date(application.submitted_at * 1000).toLocaleString('ko-KR', {
              month: 'long',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}{' '}
            신청
          </time>
        </div>
        {eligible.length > 0 && (
          <fieldset className="reviewOptions">
            <legend>권한 그룹</legend>
            <p>신청 범위에 맞는 그룹입니다. 이후 그룹 권한이 바뀌면 함께 적용됩니다.</p>
            {eligible.map((group) => (
              <label key={group.id} className="reviewGroup checkLine">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={selected.includes(group.id)}
                  onChange={(e) =>
                    setSelected(
                      e.target.checked ? [...selected, group.id] : selected.filter((v) => v !== group.id),
                    )
                  }
                />
                <Users size={17} aria-hidden="true" />
                <span>
                  <strong>{group.name}</strong>
                  {group.grants.map((grant, i) => (
                    <small key={i}>{describe(grant)}</small>
                  ))}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className="reviewOptions" disabled={saving}>
          <legend>신청 시스템별 권한</legend>
          <p>
            {eligible.length
              ? '그룹으로 부여하지 않은 권한을 직접 지정할 수 있습니다.'
              : '시스템별로 권한을 직접 지정하세요. 권한 그룹은 그룹과 업무 권한 탭에서 설정할 수 있습니다.'}
          </p>
          {application.systems.map((id) => {
            const name = systemName(id)
            const index = settings[id] || 0
            const options = factories.filter((f) => f.system_id === id)
            return (
              <div className="reviewScope" key={id}>
                <strong>{name}</strong>
                {covered.has(id) ? (
                  <span className="teal">
                    <Check size={15} />
                    그룹으로 부여
                  </span>
                ) : (
                  <>
                    <select
                      aria-label={name + ' 업무 권한'}
                      value={index}
                      onChange={(e) => setSettings({ ...settings, [id]: Number(e.target.value) })}
                    >
                      {presets.map((item, i) => (
                        <option key={i} value={i}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    {index > 0 &&
                      (options.length && !presets[index].roles.includes('manager') ? (
                        <select
                          aria-label={name + ' 공장'}
                          value={locations[id] || '*'}
                          onChange={(e) => setLocations({ ...locations, [id]: e.target.value })}
                        >
                          <option value="*">전체 공장</option>
                          {options.map((factory) => (
                            <option key={factory.id} value={factory.id}>
                              {factory.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <small>전체 공장</small>
                      ))}
                  </>
                )}
              </div>
            )
          })}
        </fieldset>
        <p className="formHint">
          승인 전 사내 연락처로 본인이 신청했는지, 로그인 시 승인 대기 안내가 보이는지 확인하세요.
        </p>
      </div>
      <div className="directorySubmit">
        {error ? (
          <span className="formIssue" role="alert">
            {error}
          </span>
        ) : (
          <span className="muted" role="status">
            신청 {application.systems.length}개 중 {total}개 시스템에 권한 부여
          </span>
        )}
        <button className="btn decline" disabled={saving} onClick={() => decide()}>
          반려
        </button>
        <button
          className="btn primary"
          disabled={saving || total === 0}
          onClick={() => decide({ groups: chosen.map(({ id, version }) => ({ id, version })), grants })}
        >
          {saving && <LoaderCircle size={16} className="turn" />}승인
        </button>
      </div>
    </div>
  )
}
