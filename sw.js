const scope = self.registration.scope
const cachePrefix = 'entre-pagos:' + scope + ':'
const cacheName = cachePrefix + '5'
const page = new URL('index.html', scope).href
const shell = [
  'index.html',
  'app.webmanifest',
  'assets/bienvenida-cobro.webp',
  'assets/bienvenida-fijos.webp',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable.png',
  'assets/icon.svg',
  'assets/inversion-practica.webp',
  'assets/inversion.webp',
  'assets/metas.webp',
  'assets/periodo.webp',
  'assets/tipo/opensans-bold.woff',
  'assets/tipo/opensans-regular.woff',
  'assets/tipo/opensans-semibold.woff',
  'src/app.js',
  'src/domain/budget.js',
  'src/domain/calendar.js',
  'src/domain/data.js',
  'src/domain/milestones.js',
  'src/domain/money.js',
  'src/domain/rates.js',
  'src/domain/simulate.js',
  'src/domain/storage.js',
  'src/domain/welcome.js',
  'src/screens/activity.js',
  'src/screens/budget-dialogs.js',
  'src/screens/goal-dialogs.js',
  'src/screens/goals.js',
  'src/screens/investment.js',
  'src/screens/plan-dialogs.js',
  'src/screens/plan.js',
  'src/screens/settings.js',
  'src/screens/today.js',
  'src/screens/welcome.js',
  'src/styles/app.css',
  'src/styles/motion.css',
  'src/ui/components.js',
  'src/ui/forms.js',
  'src/ui/motion.js',
].map(path => new URL(path, scope).href)
const staticURLs = new Set(shell)

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(
    shell.map(url => new Request(url, { cache: 'reload' })),
  )))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(async keys => {
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))
    await self.clients.claim()
  }))
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  url.search = ''
  const isAppPage = request.mode === 'navigate' && (url.href === scope || url.href === page)
  if (!isAppPage && !staticURLs.has(url.href)) return

  event.respondWith(caches.open(cacheName).then(async cache => {
    return (await cache.match(isAppPage ? page : url.href)) || fetch(request)
  }))
})
