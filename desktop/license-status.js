// Only embedded pages load this script. A stopped host must also end already open pages.
(() => {
  const endpoint = document.currentScript.src
  let failures = 0, running = false
  async function check() {
    if (running) return
    running = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch(endpoint, {method:'HEAD', cache:'no-store', signal:controller.signal})
      if (response.ok && response.headers.get('content-type')?.startsWith('text/javascript')) failures = 0
      else failures = response.status === 403 ? 3 : failures + 1
    } catch {
      failures++
    } finally {
      clearTimeout(timeout)
      running = false
    }
    if (failures < 3) return
    const html = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baccarat</title><body><h2>Phiên Baccarat đã kết thúc</h2><p>Hãy kiểm tra kết nối và mở lại ứng dụng hoặc quét lại mã QR.</p></body></html>'
    location.replace(URL.createObjectURL(new Blob([html], {type:'text/html'})))
  }
  setInterval(check, 5000)
  addEventListener('pageshow', check)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
})()
