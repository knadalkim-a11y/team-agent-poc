export function prepare(form, discover) {
  if (!form.service_id) throw Error('허용된 서비스를 선택하세요.')
  if (!form.name.trim()) throw Error('API 이름을 입력하세요.')
  if (!form.url.trim()) throw Error('서비스의 요청 경로를 입력하세요.')
  if (form.inputs.some((p) => !p.name.trim())) throw Error('입력 설정에서 전송할 항목 이름을 입력하세요.')
  const fields = discover
    ? []
    : form.fields.filter((f) => f.selected !== false).map(({ manual, selected, ...f }) => f)
  if (fields.length > 100) throw Error('작업에서 사용할 결과를 100개 이하로 선택하세요.')
  if (fields.some((f) => !f.path.trim())) throw Error('선택한 결과의 경로를 확인하세요.')
  const inputs = form.inputs.map((p) => ({
    ...p,
    ...(p.aliases ? { aliases: p.aliases.filter((o) => o.text.trim()) } : {}),
    ...(p.sample_match && !fields.some((f) => f.path === p.sample_match.field)
      ? { sample_match: undefined }
      : {}),
  }))
  return {
    ...form,
    url: form.url.trim(),
    purpose: form.purpose.trim() || form.name.trim(),
    inputs,
    fields,
    result_path: discover ? '' : form.result_path,
  }
}

export async function saveOperation({ api, current, bridge, confirm }) {
  const command = { api, expected_revision: current?.revision || 0 }
  if (current) {
    const { operation } = await bridge.submit({ ...command, action: 'api_change_preview' })
    if (
      operation.changes.length &&
      operation.uses.length &&
      !(await confirm(
        '새 판을 저장할까요?',
        operation.uses.length +
          '곳에서 사용하는 API입니다. 기존 절차는 연결된 판을 유지합니다. 그룹 변경과 사용 중지는 즉시 적용됩니다.',
        '새 판 저장',
      ))
    )
      return
  }
  const { api: item } = await bridge.submit({ ...command, action: 'api_save', repairs: [] })
  return item
}
