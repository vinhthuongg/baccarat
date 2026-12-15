// Serve a built bundle and the separate test fixture on loopback, without
// including the extension reader or developer tests in the release.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname, resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

// A source checkout and a packaged mobile site use the same URL paths.
const source = process.argv.includes('--source')
const dist = process.env.BACCARAT_DIST
  ? pathToFileURL(resolve(process.env.BACCARAT_DIST) + '/')
  : new URL('../../dist/', import.meta.url)
const site = source ? new URL('../', import.meta.url) : new URL('V79-Mobile/', dist)

const files = new Map([
  ['/mobile-reader.js', '../../dom-bridge/mobile-reader.js'],
  ['/tests/dom.html', './dom.html'],
  ['/tests/desktop.html', './desktop.html'],
  ['/tests/layout.html', './layout.html'],
  ['/tests/reference.html', './reference.html'],
  ['/desktop-roads.js', '../../web/table/roads.js'],
  ['/desktop.css', '../../web/table/table.css'],
  ['/studio-dom.js', '../../web/studio/studio-dom.js'],
  ['/roads-wire.js', '../../dom-bridge/roads-wire.js'],
  ['/statistics-wire.js', '../../dom-bridge/statistics-wire.js'],
  ['/result-wire.js', '../../dom-bridge/result-wire.js'],
  ['/', new URL('index.html', site)],
  ['/index.html', new URL('index.html', site)],
  ['/app.js', new URL('app.js', site)],
])
const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.avif':'image/avif', '.gif':'image/gif'}

const server = createServer(async (req,res) => {
  const path = req.url.split('?')[0]
  let file = files.get(path)
  if (/^\/dom-bridge\/(roads|statistics|result)-wire\.js$/.test(path)) file = '../..' + path
  if (/^\/assets\/table\/roads\/\w+\.png$/.test(path)) file = '../..' + path
  if (/^\/(?:media|styles|src)\/[\w./-]+$/.test(path) && !path.includes('..')) {
    file = path.startsWith('/src/') ? '..' + path : new URL(path.slice(1), site)
  }
  if (file) {
    try {
      const data = await readFile(new URL(file, import.meta.url))
      res.writeHead(200, {'Content-Type':mime[extname(String(file))] || 'application/octet-stream','Cache-Control':'no-store'})
      return res.end(data)
    } catch { /* Missing release or fixture dependency. */ }
  }
  console.warn('Unavailable', path)
  res.writeHead(404)
  res.end()
})
const port = Number(process.argv.slice(2).find(arg => arg !== '--source') ?? 8181)
server.listen(port, '127.0.0.1', () => {
  if (source) return console.log('http://127.0.0.1:' + server.address().port + '/')
  for (const page of ['dom', 'desktop', 'layout']) console.log('http://127.0.0.1:' + port + '/tests/' + page + '.html')
})
if (!source) setTimeout(() => server.close(), 600000)
