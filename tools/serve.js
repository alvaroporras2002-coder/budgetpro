import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'

const root = process.cwd()
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff': 'font/woff', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
const port = Number(process.env.PORT || 4173)

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    const file = pathname.endsWith('/') ? pathname + 'index.html' : pathname
    const path = resolve(root, '.' + file)
    if (!path.startsWith(root + sep) || pathname.split('/').some(part => part.startsWith('.'))) {
      response.writeHead(403).end()
      return
    }
    const content = await readFile(path)
    response.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' })
    response.end(content)
  } catch {
    response.writeHead(404).end('No se encontró el archivo.')
  }
}).listen(port, '127.0.0.1', () => console.log('Entre Pagos · http://127.0.0.1:' + port))
