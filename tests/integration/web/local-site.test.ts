import assert from 'node:assert/strict'
import test from 'node:test'
import { previewRoute } from '../../../apps/web/local-site-preview.ts'
import { landscapeSchema } from '../../../apps/web/src/data/local-landscape.ts'
import { mappedPlant } from '../../../apps/web/src/lib/site-trees.ts'

const request = {
  method: 'POST', url: '/scene',
  socket: { localPort: 5173, remoteAddress: '127.0.0.1' },
  headers: {
    host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173',
    'sec-fetch-site': 'same-origin', 'x-t3-preview': '1',
  },
}

test('the local plan and address require separate same-origin preview requests', () => {
  assert.equal(previewRoute(request), '/scene')
  assert.equal(previewRoute({ ...request, url: '/address' }), '/address')
  assert.equal(previewRoute({ ...request, url: '/aerial' }), '/aerial')
  assert.equal(previewRoute({ ...request, url: '/scene?address=1' }), null)
  assert.equal(previewRoute({ ...request, method: 'GET' }), null)
})

test('the local preview rejects foreign hosts, origins, connections and missing headers', () => {
  for (const url of ['/scene', '/address', '/aerial']) {
    for (const headers of [
      { host: 'example.com:5173' }, { origin: 'http://127.0.0.1:5174' },
      { 'sec-fetch-site': 'cross-site' }, { 'x-t3-preview': undefined },
    ]) assert.equal(previewRoute({ ...request, url, headers: { ...request.headers, ...headers } }), null)
    assert.equal(previewRoute({ ...request, url, socket: { ...request.socket, remoteAddress: '192.0.2.1' } }), null)
  }
})

test('only bounded metric plantings and ground shapes enter the preview', () => {
  const layer = {
    trees: [[10, 4, 3.2, 8]], shrubs: [[-6, -8, .7, 1]],
    beds: [[[1, 0], [1, 3], [5, 3]]], gravel: [], crossings: [[[0, 0], [0, 4]]],
  }
  assert.deepEqual(landscapeSchema.parse({ ...layer, address: 'private' }), layer)
  for (const invalid of [
    { trees: [[1, 2, 3, 4, 'extra']] }, { shrubs: [[0, 0, -1, 1]] },
    { beds: [[[0, 0], [1, 1]]] }, { gravel: [[[0, 0], [1, 1], [1, Infinity]]] },
    { crossings: [[[0, 0], [1001, 1]]] },
  ]) assert.equal(landscapeSchema.safeParse({ ...layer, ...invalid }).success, false)
})

test('mapped plants retain their metric dimensions and stable individual silhouettes', () => {
  const plant = mappedPlant([4, -7, 2.5, 8])
  assert.deepEqual(plant.position, [4, -7])
  assert.equal(plant.radius, 2.5)
  assert.equal(plant.height, 8)
  assert.equal(mappedPlant([4, -7, 3, 10]).seed, plant.seed)
  assert.notEqual(mappedPlant([4.3, -7, 2.5, 8]).seed, plant.seed)
})
