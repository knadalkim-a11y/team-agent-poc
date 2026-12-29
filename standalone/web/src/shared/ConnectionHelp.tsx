import { useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyValue({ text, label }: { text: string; label: string }) {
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

// Only fixed script text and server-issued identifiers can be copied to the operator.
export function ConnectionHelp({ service, actor }: { service: string; actor: string }) {
  const safe = /^svc-[a-f0-9]{32}$/.test(service) && /^[a-zA-Z0-9_.-]{1,120}$/.test(actor)
  return (
    <div className="connectionHelp">
      <p>
        서비스 이름을 저장했습니다. 운영 PC에서 허용 주소와 접근할 계정을 등록한 뒤 앱을 다시 시작하세요.
      </p>
      <details>
        <summary>Windows 운영자용 연결 방법</summary>
        {safe && (
          <>
            <p>
              현재 계정에 조회 권한을 연결하는 명령입니다. 운영 계정의 PowerShell에서 실행하세요. 여러
              사용자는 구성원의 사용자 ID를 쉼표로 구분해 추가할 수 있습니다.
            </p>
            <CopyValue
              label="연결 명령"
              text={`& (Join-Path $env:USERPROFILE 'team-agent-poc\\scripts\\connect-ees-api.ps1') -ServiceId '${service}' -ActorId '${actor}'`}
            />
            <p>
              허용할 기본 주소와 인증 헤더 이름을 입력하세요. 인증이 없다면 헤더 이름은 Enter로 넘기세요.
              인증이 필요하면 개인별 환경 변수 이름을 입력하세요. 서비스 공용 토큰은 명령 끝에{' '}
              <kbd>-SharedCredential</kbd>를 붙이고 공용 변수 이름 하나를 입력하세요.
            </p>
            <p>
              HTTPS를 권장합니다. HTTP는 토큰을 평문으로 전송합니다. 승인된 사내망에서만 명령 끝에{' '}
              <kbd>-HttpCredentialRoute 'POST /search'</kbd>처럼 요청 방식과 기본 주소 아래 경로를
              지정하세요. 데이터를 바꾸지 않는 조회용 POST라면 별도로 <kbd>-ReadPostPath '/search'</kbd>도
              추가하세요.
            </p>
            <p>
              원본 파일을 받는 조회 전용 분석 API는 서비스 등록 시 운영자가 경로를 따로 허용해야 합니다.
              예를 들어 기본 주소 아래의 /analyze만 허용하려면 명령 끝에{' '}
              <kbd>-FileReadPath '/analyze'</kbd>를 추가하세요. 확인용 첨부와 엑셀 열을 활용하는 조회에는
              필요하지 않습니다.
            </p>
          </>
        )}
        <p>
          Windows 관리 도구는 EES_WORKFLOW_API_SERVICES, 별도 실행 서버는 EES_WORK_API_SERVICES를
          사용합니다. 키와 비밀번호는 이 화면이나 명령에 넣지 마세요.
        </p>
        <p>
          작업을 저장한 뒤 같은 PowerShell에서 관리 도구의 Stop, Start를 각각 -Workflow로 실행하세요.
          설정을 마친 뒤 도구에서 시험 조회할 수 있습니다.
        </p>
      </details>
    </div>
  )
}
