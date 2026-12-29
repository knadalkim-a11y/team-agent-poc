// The host is discarded here. It never becomes a new trusted service.
export function requestPath(source) {
  if (!/^https?:\/\//i.test(source)) return { path: source, absolute: false }
  if (/[\s\\#\u0000-\u001f]/.test(source)) throw Error('주소에서 공백, 줄바꿈과 # 뒤의 내용을 빼 주세요.')
  let url
  try {
    url = new URL(source)
  } catch {
    throw Error('주소가 올바른지 확인하세요. /equipment처럼 경로만 입력해도 됩니다.')
  }
  if (url.username || url.password || /^https?:\/\/[^/]*@/i.test(source))
    throw Error('주소에서 사용자 이름과 비밀번호를 빼 주세요.')
  const tail = source.replace(/^https?:\/\/[^/?#]+/i, '')
  const path = !tail || tail.startsWith('?') ? '/' + tail : tail
  if (!/^\/(?!\/)/.test(path) || /%2e|%5c/i.test(path.split('?')[0]))
    throw Error('서버 이름 뒤에 있는 요청 경로를 확인하세요.')
  return { path, absolute: true }
}

const terms = {
  plantcd: '공장 코드',
  factorycode: '공장 코드',
  factorycd: '공장 코드',
  plantcode: '공장 코드',
  factoryid: '공장 ID',
  zonecd: '구역 코드',
  zonecode: '구역 코드',
  zoneid: '구역 ID',
  lineid: '라인 ID',
  linecd: '라인 코드',
  linecode: '라인 코드',
  eqno: '설비 번호',
  equipmentno: '설비 번호',
  equipmentid: '설비 ID',
  subequipmentid: '하위 설비 ID',
  equipmentname: '설비명',
  linename: '라인명',
  segmentname: '구역명',
  eqid: '설비 ID',
  jigid: '지그 ID',
  lotid: 'LOT ID',
  startedat: '시작 시각',
  endedat: '종료 시각',
  startdate: '시작일',
  enddate: '종료일',
  fromdate: '시작일',
  todate: '종료일',
  page: '페이지',
  pagesize: '페이지당 건수',
  keyword: '검색어',
  alarmcode: '알람 코드',
  count: '건수',
  status: '상태',
  sensorid: '센서 ID',
  sensorname: '센서 이름',
  roomid: '회의실 ID',
  userid: '사용자 ID',
  deptcd: '부서 코드',
}
export function suggestFieldName(name) {
  const key = (name || '').split('.').at(-1).toLowerCase().replace(/[_-]/g, '')
  return Object.hasOwn(terms, key) ? terms[key] : ''
}
export function nameFields(inputs) {
  return inputs.map((p) => {
    if (p.label && p.label !== p.name) return p
    const label = suggestFieldName(p.name)
    return label ? { ...p, label } : p
  })
}
export function nameColumns(fields) {
  return fields.map((f) => {
    const leaf = f.path.split('.').at(-1)
    const label = (!f.label || f.label === leaf) && suggestFieldName(leaf)
    return label ? { ...f, label } : f
  })
}
