const code = document.querySelector('#code input')
if (code) {
  if (location.hash.length > 1) {
    code.value = location.hash.slice(1)
    history.replaceState(null, '', location.pathname)
  }
  if (code.value && !document.querySelector('.error')) {
    code.closest('#code').hidden = true
    document.querySelector('[name=new_password1]').focus()
  }
}
document.addEventListener('click', async event => {
  const button = event.target.closest('button')
  if (!button) return
  if (button.dataset.open) document.getElementById(button.dataset.open).showModal()
  if (button.hasAttribute('data-close')) button.closest('dialog').close()
  if (button.dataset.confirm && !confirm(button.dataset.confirm)) event.preventDefault()
  if (button.id === 'copy') {
    const output = document.getElementById('value')
    try {
      await navigator.clipboard.writeText(output.textContent)
      button.textContent = 'Đã sao chép'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(output)
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      button.textContent = 'Nhấn Ctrl+C để sao chép'
    }
  }
})
document.addEventListener('submit', event => {
  if (event.target.method !== 'post') return
  if (event.target.dataset.sent) event.preventDefault()
  event.target.dataset.sent = '1'
})
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload()
})
window.addEventListener('pagehide', () => {
  const output = document.getElementById('value')
  if (output) output.textContent = ''
})
