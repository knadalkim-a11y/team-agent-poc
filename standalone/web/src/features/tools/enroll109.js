import { decodeFile, encodeFile } from '../../shared/files.js'

// Never fall back to a plaintext token when the team enrollment handshake fails.
export async function enroll109(bridge, store, payload) {
  if (store.local) return bridge.call('connections', payload)
  if (!store.sealed_required) throw Error('접속 주소를 확인하고 화면을 새로고침하세요.')
  const { default: nacl } = await import('tweetnacl')
  const { key } = await bridge.call('connections', { begin_enrollment: true })
  const client = nacl.box.keyPair()
  const nonce = nacl.randomBytes(nacl.box.nonceLength)
  const message = new TextEncoder().encode(JSON.stringify(payload))
  try {
    const box = nacl.box(message, nonce, decodeFile(key), client.secretKey)
    return bridge.call('connections', {
      key,
      client_key: await encodeFile(new Blob([client.publicKey])),
      box: await encodeFile(new Blob([nonce, box])),
    })
  } finally {
    client.secretKey.fill(0)
    message.fill(0)
  }
}
