import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import test from 'node:test'
import { verificationSender } from '../../../apps/api/src/email-verification.ts'

test('SMTP refuses plaintext delivery before sending credentials, address or code', async t => {
  const commands: string[] = []
  const server = createServer(socket => {
    socket.setEncoding('ascii')
    socket.write('220 fixture.example.test ESMTP\r\n')
    let pending = ''
    socket.on('data', chunk => {
      pending += chunk
      while (pending.includes('\r\n')) {
        const [line] = pending.split('\r\n')
        pending = pending.slice(line.length + 2)
        commands.push(line)
        if (line.startsWith('EHLO ')) socket.write('250-fixture.example.test\r\n250 AUTH PLAIN LOGIN\r\n')
        else socket.end('454 4.7.0 TLS unavailable\r\n')
      }
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close() })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const deliver = verificationSender({
    T3_SMTP_HOST: '127.0.0.1', T3_SMTP_PORT: String(address.port), T3_SMTP_USER: 'demo',
    T3_SMTP_PASSWORD: 'unused-fixture-secret', T3_SMTP_FROM: 'sender@example.test',
  })
  assert.ok(deliver)
  await assert.rejects(deliver('recipient@example.test', 'unused-fixture-code'))
  assert.match(commands[0], /^EHLO /)
  assert.ok(commands.every(line => line.startsWith('EHLO ') || line === 'STARTTLS' || line === 'QUIT'))
})
