const assert = require('node:assert/strict')
const { once } = require('node:events')
const http = require('node:http')
const { X509Certificate } = require('node:crypto')
const { gzipSync } = require('node:zlib')
const { test } = require('node:test')
const FayeWebSocket = require('faye-websocket')
const WebSocket = require('ws')

async function serve(t, handler) {
  const server = http.createServer(handler)
  const sockets = new Set()
  server.on('connection', socket => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  t.after(async () => {
    for (const socket of sockets) socket.destroy()
    await new Promise(resolve => server.close(resolve))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return server
}

// SockJS uses Faye and websocket-driver. Exercise that consumer boundary before
// accepting an override across websocket-driver's pre-1.0 minor versions.
async function connect(t, options = {}) {
  const server = await serve(t)
  server.on('upgrade', (request, socket, head) => {
    const peer = new FayeWebSocket(request, socket, head, [], options)
    peer.on('message', event => peer.send(event.data))
    peer.on('error', () => {})
  })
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

const clients = {
  Axios: async (url, options) => (await require('axios').get(url, options)).data,
  Undici: async (url, options) => (await require('undici').fetch(url, options)).json(),
}

for (const [name, get] of Object.entries(clients)) {
  test(`${name} follows redirects, decompresses responses and scopes credentials to their origin`, { timeout: 10000 }, async t => {
    const destination = await serve(t, (request, response) => {
      response.setHeader('Content-Type', 'application/json')
      response.setHeader('Content-Encoding', 'gzip')
      response.end(gzipSync(JSON.stringify({ authorization: request.headers.authorization || null })))
    })
    const target = `http://127.0.0.1:${destination.address().port}`
    const redirect = await serve(t, (request, response) => {
      if (request.url === '/same-origin') {
        response.end(JSON.stringify({ authorization: request.headers.authorization }))
      } else {
        response.writeHead(302, { Location: request.url === '/cross-origin' ? target : '/same-origin' }).end()
      }
    })
    const origin = `http://127.0.0.1:${redirect.address().port}`
    const options = { headers: { Authorization: 'Bearer fixture-token' } }
    assert.deepEqual(await get(origin, options), { authorization: 'Bearer fixture-token' })
    assert.deepEqual(await get(origin + '/cross-origin', options), { authorization: null })
  })

  test(`${name} cancels an in-flight HTTP request`, { timeout: 10000 }, async t => {
    const server = await serve(t, () => {})
    const controller = new AbortController()
    const received = once(server, 'request')
    const result = get(`http://127.0.0.1:${server.address().port}`, { signal: controller.signal })
    const rejected = assert.rejects(result, /abort|cancel/i)
    await received
    controller.abort()
    await rejected
  })
}

test('HTTP failures remain observable through both clients', { timeout: 10000 }, async t => {
  const server = await serve(t, (_request, response) => {
    response.writeHead(503, { 'Content-Type': 'application/json' }).end('{"error":"unavailable"}')
  })
  const url = `http://127.0.0.1:${server.address().port}`
  await assert.rejects(require('axios').get(url), error => error.response.status === 503)
  const response = await require('undici').fetch(url)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), { error: 'unavailable' })
})
