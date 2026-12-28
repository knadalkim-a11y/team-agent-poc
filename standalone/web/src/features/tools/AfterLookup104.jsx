export function AfterLookup104({ confirm104, setConfirm104, compact = false }) {
  return (
    <fieldset className="after104">
      <legend>조회가 끝나면</legend>
      <div>
        <label>
          <input
            type="radio"
            name="wait104"
            checked={!confirm104}
            onChange={() => setConfirm104(false)}
          />
          바로 진행
        </label>
        <label>
          <input type="radio" name="wait104" checked={confirm104} onChange={() => setConfirm104(true)} />
          담당자 확인
        </label>
      </div>
      <p>
        {compact
          ? confirm104
            ? '이 작업에서 멈추고 직접 확인합니다.'
            : '다음 작업으로 넘어가요. 확인할 값은 다음 작업에서 고르세요.'
          : confirm104
            ? '이 작업에서 멈춰요. 담당자가 결과를 확인해야 다음으로 넘어가요.'
            : '이 작업에서는 멈추지 않아요. 다음 작업에서 결과를 골라 확인할 수 있어요.'}
      </p>
    </fieldset>
  )
}
