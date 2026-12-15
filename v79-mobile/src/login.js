import { demoProfile } from './data.js'

// Show the sample profile without requesting any credentials.
function accountIllustration() {
  return `
    <div class="login-illustration">
      <div class="login-row">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="login-blue" x2="0" y2="1">
              <stop stop-color="#53b4fa"/><stop offset="1" stop-color="#118fff"/>
            </linearGradient>
          </defs>
          <circle cx="12" cy="5.8" r="5.8"/>
          <path d="M.5 21a11.7 10.5 0 0 1 23 0q0 3-3 3h-17q-3 0-3-3Z"/>
        </svg>
        <span data-home-name>${demoProfile.name}</span>
      </div>
      <div class="login-row">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 9V6a6 6 0 0 1 12 0h-3a3 3 0 0 0-6 0v3Zm-2 1h15a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7v-5h9v-4H7Z"/>
          <path fill-rule="evenodd" d="M6.5 16a3.4 3.4 0 1 0 0 2H10v1.6h1.8V18H15v-2ZM5 17a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 1 1 3.2 0Z"/>
        </svg>
        Không cần mật khẩu
      </div>
    </div>`
}

export function loginPreview() {
  return `
    <section class="login-view" aria-labelledby="login-heading">
      <header class="login-bar primary">
        <button data-action="leaveLogin" aria-label="Quay lại">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <path d="m13.5 8-4 4 4 4"/>
          </svg>
        </button>
        <h1 id="login-heading" tabindex="-1">Đăng nhập</h1>
      </header>
      <div class="login-body">
        <img class="login-brand" src="media/ui/login-logo.png" alt="V79 – Vươn tầm chiến thắng">
        <div class="login-tabs">
          <span class="primary" aria-current="page">Đăng nhập</span>
          <button class="blue-text" data-action="register">Đăng ký</button>
        </div>
        ${accountIllustration()}
        <p class="login-tip">Không chia sẻ mật khẩu đăng nhập hoặc mật khẩu rút tiền với bất kỳ ai.</p>
        <button class="login-cta primary" data-action="enterDemo">Vào bằng tài khoản mẫu</button>
        <div class="login-recovery">
          <button data-action="recovery"><span class="blue-text">Lấy lại mật khẩu <br>bằng số điện thoại</span></button>
          <button data-action="recovery"><span class="blue-text">Lấy lại mật khẩu <br>bằng email</span></button>
        </div>
      </div>
    </section>`
}
