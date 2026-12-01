import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile, readdir } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const root = new URL('../', import.meta.url)
const scope = 'https://example.github.io/budgetpro/'

test('GitHub Pages can serve the installable app from a repository subdirectory', async () => {
  await access(new URL('.nojekyll', root))
  const manifestURL = new URL('./app.webmanifest', scope)
  const manifest = JSON.parse(await readFile(new URL(manifestURL.pathname.split('/').pop(), root), 'utf8'))
  assert.equal(manifest.display, 'standalone')
  assert.equal(new URL(manifest.start_url, manifestURL).href, scope)
  assert.equal(new URL(manifest.scope, manifestURL).href, scope)
  for (const icon of manifest.icons) {
    const png = await readFile(new URL(icon.src, root))
    const [width, height] = icon.sizes.split('x').map(Number)
    assert.equal(png.readUInt32BE(16), width)
    assert.equal(png.readUInt32BE(20), height)
  }
})

test('offline cache includes the app under its scope and leaves external requests alone', async () => {
  const events = new Map()
  const precached = new Set()
  const deletions = []
  const unrelated = 'entre-pagos:https://example.github.io/other/:2'
  const outdated = 'entre-pagos:' + scope + ':0'
  const fallback = 'network'
  const cache = {
    async addAll(requests) { requests.forEach(request => precached.add(request.url)) },
    async match(url) { return precached.has(url) ? url : undefined },
  }
  const worker = {
    registration: { scope },
    clients: { async claim() {} },
    addEventListener(name, callback) { events.set(name, callback) },
  }
  runInNewContext(await readFile(new URL('sw.js', root), 'utf8'), {
    self: worker, URL, Request, fetch: async () => fallback,
    caches: {
      async open() { return cache },
      async keys() { return [outdated, unrelated] },
      async delete(key) { deletions.push(key) },
    },
  })

  await new Promise(resolve => events.get('install')({ waitUntil: resolve }))
  for (const url of precached) {
    assert.ok(url.startsWith(scope))
    await access(new URL(url.slice(scope.length), root))
  }
  const files = await readdir(new URL('src/', root), { recursive: true })
  for (const file of files.filter(file => /\.(js|css)$/.test(file))) {
    assert.ok(precached.has(new URL('src/' + file.replaceAll('\\', '/'), scope).href), file)
  }
  const intercept = (url, mode = 'cors', method = 'GET') => {
    let response
    events.get('fetch')({ request: { url, mode, method }, respondWith(value) { response = value } })
    return response
  }
  assert.equal(await intercept(scope + '?from=home', 'navigate'), scope + 'index.html')
  assert.equal(await intercept(scope + 'src/app.js'), scope + 'src/app.js')
  assert.equal(intercept('https://api.frankfurter.dev/v2/rate/USD/CRC'), undefined)
  assert.equal(intercept('https://example.github.io/other/index.html', 'navigate'), undefined)
  assert.equal(intercept(scope, 'navigate', 'POST'), undefined)
  await new Promise(resolve => events.get('activate')({ waitUntil: resolve }))
  assert.deepEqual(deletions, [outdated])
})
