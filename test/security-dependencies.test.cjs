const assert = require('node:assert/strict')
const { once } = require('node:events')
const http = require('node:http')
const { X509Certificate } = require('node:crypto')
const { test } = require('node:test')
const FayeWebSocket = require('faye-websocket')
const WebSocket = require('ws')

// SockJS uses Faye and websocket-driver. Exercise that consumer boundary before
// accepting an override across websocket-driver's pre-1.0 minor versions.
async function connect(t, options = {}) {
  const server = http.createServer()
  const sockets = new Set()
  server.on('connection', socket => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  server.on('upgrade', (request, socket, head) => {
    const peer = new FayeWebSocket(request, socket, head, [], options)
    peer.on('message', event => peer.send(event.data))
    peer.on('error', () => {})
  })
  t.after(async () => {
    for (const socket of sockets) socket.destroy()
    await new Promise(resolve => server.close(resolve))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const client = new WebSocket(`ws://127.0.0.1:${server.address().port}`)
  t.after(() => client.terminate())
  await once(client, 'open')
  return client
}

test('Faye supports modern WebSocket text, binary and ping frames', { timeout: 5000 }, async t => {
  const client = await connect(t)
  const text = once(client, 'message')
  client.send('dependency compatibility')
  const [message] = await text
  assert.equal(message.toString(), 'dependency compatibility')

  const data = once(client, 'message')
  client.send(Buffer.from([0, 1, 255]))
  const [buffer] = await data
  assert.deepEqual(buffer, Buffer.from([0, 1, 255]))

  const pong = once(client, 'pong')
  client.ping('health')
  assert.equal((await pong)[0].toString(), 'health')
})

test('Faye enforces the configured WebSocket message size limit', { timeout: 5000 }, async t => {
  const client = await connect(t, { maxLength: 32 })
  const closed = once(client, 'close')
  client.send('x'.repeat(64))
  assert.equal((await closed)[0], 1009)
})

test('development HTTPS certificate generation works with patched node-forge', { timeout: 10000 }, async () => {
  const certificate = await require('selfsigned').generate(
    [{ name: 'commonName', value: 'localhost' }],
    { days: 1, keySize: 2048, algorithm: 'sha256' }
  )
  const parsed = new X509Certificate(certificate.cert)
  assert.equal(parsed.checkHost('localhost'), 'localhost')
  assert.ok(parsed.verify(parsed.publicKey))
})
