// Integration runner for a running Baccarat.exe --serve. All resources are
// served by the real executable. Only this loopback origin gets test doubles.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname,join} from 'node:path'

// An extracted site.zip lets us test a new build while the active Tool
// keeps its existing listener, shared tab and wallet on port 8176.
const isolated = process.argv[2] === '--test-port'
const site = isolated ? null : process.argv[2]
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml',
  '.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.gif':'image/gif','.woff2':'font/woff2'}

const server = createServer(async (req, res) => {
  try {
    if (req.headers.host !== '127.0.0.1:8183' || !/^\/[\w./?-]+(?:=[\w-]+)?$/.test(req.url) || req.url.includes('..')) {
      res.writeHead(400).end()
      return
    }
    const path = req.url.split('?')[0]
    res.setHeader('Cache-Control','no-store')
    if (path === '/fixture.js' || path === '/frame.js') {
      res.setHeader('Content-Type','text/javascript')
      return res.end(path === '/fixture.js' ? await readFile(new URL('fixture.js',import.meta.url))
        : 'if(parent !== window) Object.defineProperty(window, "opener", {value: parent})')
    }
    const response = site
      ? new Response(await readFile(join(site,path)), {headers:{'Content-Type':mime[extname(path)] || 'application/octet-stream'}})
      : await fetch((isolated ? 'http://127.0.0.1:18176' : 'http://127.0.0.1:8176') + path)
    res.statusCode = response.status
    res.setHeader('Content-Type',response.headers.get('content-type') || 'text/plain')
    if (path === '/tool.html') return res.end((await response.text()).replace('</body>','<script defer src="/fixture.js"></script></body>'))
    if (path.endsWith('/index.html')) return res.end((await response.text()).replace('<head>','<head><script src="/frame.js"></script>'))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (e) {
    res.writeHead(500).end(e.message)
  }
})
server.listen(8183,'127.0.0.1',()=>console.log('http://127.0.0.1:8183/tool.html'))
setTimeout(()=>server.close(), 900000)
