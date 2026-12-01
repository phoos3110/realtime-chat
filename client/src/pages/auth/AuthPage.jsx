import { useEffect, useRef, useState } from 'react'
import Animation from '../../components/Animation'
import { supabase } from '../../supabase'
import RoomsPage from '../rooms/RoomsPage'

const inputStyle = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base font-normal text-slate-900 focus:border-violet-600 focus:outline-2 focus:outline-violet-600'
const primaryStyle = 'min-h-12 w-full rounded-xl bg-brand-600 px-4 py-3 font-bold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50'
const secondaryStyle = 'min-h-11 rounded-lg font-bold text-brand-700 hover:text-brand-900 hover:underline disabled:opacity-50'

function PasswordField({ id, label, ...inputProps }) {
  const [visible, setVisible] = useState(false)

  return <div>
    <label htmlFor={id} className="block text-sm font-medium">{label}</label>
    <div className="relative mt-2">
      <input {...inputProps} id={id} required type={visible ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} className={`${inputStyle} pr-16`} />
      <button type="button" aria-controls={id} aria-label={`${visible ? 'Ẩn' : 'Hiện'} ${label.toLocaleLowerCase('vi')}`} onClick={() => setVisible((value) => !value)} className="absolute inset-y-0.5 right-0.5 min-w-14 rounded-lg px-2 text-sm font-semibold text-violet-800 hover:bg-violet-50">
        {visible ? 'Ẩn' : 'Hiện'}
      </button>
    </div>
  </div>
}

function AuthShowcase({ mode }) {
  const registering = mode === 'register'
  const loggingIn = mode === 'login'
  const title = registering ? 'Cuộc trò chuyện bắt đầu ở đây.' : loggingIn ? 'Tiếp tục câu chuyện của bạn.' : mode === 'updated' ? 'Sẵn sàng trò chuyện lại.' : 'Lấy lại quyền truy cập Chitchat.'
  const description = registering ? 'Tạo tài khoản, mở phòng đầu tiên và gửi mã mời cho bạn bè.' : loggingIn ? 'Đăng nhập để mở lại các phòng đã tham gia và đọc tiếp tin nhắn.' : mode === 'updated' ? 'Bạn có thể quay lại các phòng đã tham gia.' : 'Dùng email đã đăng ký để khôi phục hoặc đặt mật khẩu mới.'

  return <aside className="auth-showcase hidden min-w-0 flex-col justify-center p-10 text-white lg:flex xl:p-12">
    <div aria-hidden="true" className="mb-8 h-1 w-10 rounded-full bg-violet-300" />
    <div key={mode} className="auth-form-enter">
      <h2 className="max-w-sm text-4xl leading-[1.13] font-extrabold tracking-tight text-balance xl:text-[2.75rem]">{title}</h2>
      <p className="mt-4 max-w-sm leading-7 text-violet-100">{description}</p>
      {(loggingIn || registering) && <div aria-hidden="true" className="mt-9 rounded-3xl border border-white/20 bg-white/10 p-4 shadow-xl shadow-black/15 xl:p-5">
        <div className="mb-2 px-2 pt-1 text-xs font-bold tracking-wide text-violet-100">{registering ? 'Phòng đầu tiên của bạn' : 'Phòng đã tham gia'}</div>
        <div className="flex items-center gap-3 rounded-2xl bg-white px-3 py-3 text-ink">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-lg font-extrabold text-brand-700">#</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">Nhóm bạn thân</p>
            <p className="mt-0.5 truncate text-xs text-slate-600">{registering ? 'Đặt tên cho phòng của bạn' : 'Mai · Cuối tuần gặp nhau nhé?'}</p>
          </div>
          {loggingIn && <span className="pr-1 text-lg font-bold text-brand-600">›</span>}
        </div>
        <div className="mt-2 flex items-center gap-3 rounded-2xl border border-white/15 px-3 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 text-lg font-bold">{registering ? '↗' : '#'}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{registering ? 'Chia sẻ mã mời' : 'Nhóm học tập'}</p>
            <p className="mt-0.5 truncate text-xs text-violet-100">{registering ? 'Gửi mã cho bạn muốn mời vào phòng' : 'An · Mình gửi tài liệu ở đây nhé.'}</p>
          </div>
        </div>
      </div>}
    </div>
  </aside>
}

export default function AuthPage() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState(() => new URLSearchParams(window.location.search).has('recovery') || window.location.hash.includes('type=recovery') ? 'update' : 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => new URLSearchParams(window.location.hash.slice(1)).has('error_description') ? 'Liên kết không còn hợp lệ. Hãy yêu cầu email đặt lại mật khẩu mới.' : '')
  const [notice, setNotice] = useState('')
  const headingRef = useRef(null)
  const focusHeading = useRef(false)
  const registering = mode === 'register'
  const updating = mode === 'update'
  const forgot = mode === 'forgot'

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setLoading(false)
      if (event === 'PASSWORD_RECOVERY') setMode('update')
      if (event === 'SIGNED_OUT') setMode('login')
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!focusHeading.current) return
    focusHeading.current = false
    headingRef.current?.focus({ preventScroll: true })
  }, [mode])

  function changeMode(next) {
    if (next === mode) return
    focusHeading.current = true
    setMode(next)
    setError('')
    setNotice('')
    setPassword('')
    setConfirmation('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')
    if (registering && !name.trim()) return setError('Vui lòng nhập tên hiển thị.')
    if ((registering || updating) && password !== confirmation) return setError('Mật khẩu xác nhận không khớp.')
    if (updating && !session) return setError('Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu email mới.')
    setBusy(true)
    try {
      if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/?recovery=1` })
        if (error) throw error
        setNotice('Nếu email thuộc một tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu. Kiểm tra cả thư mục spam.')
      } else if (updating) {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        window.history.replaceState(null, '', window.location.pathname)
        // Hiển thị xác nhận trước khi tiếp tục vào phòng.
        setMode('updated')
        setNotice('Đã cập nhật mật khẩu. Bạn có thể tiếp tục vào phòng trò chuyện.')
      } else {
        const credentials = { email: email.trim(), password }
        const result = registering
          ? await supabase.auth.signUp({ ...credentials, options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin } })
          : await supabase.auth.signInWithPassword(credentials)
        if (result.error) throw result.error
        if (registering && !result.data.session) {
          setNotice('Nếu email đủ điều kiện đăng ký, bạn sẽ nhận được email xác nhận. Hãy kiểm tra hộp thư trước khi đăng nhập.')
          setMode('login')
        }
      }
      setPassword('')
      setConfirmation('')
    } catch (err) {
      const errors = {
        invalid_credentials: 'Email hoặc mật khẩu không đúng.',
        email_not_confirmed: 'Vui lòng xác nhận email trước khi đăng nhập.',
        user_already_exists: 'Không thể đăng ký bằng email này. Hãy thử đăng nhập.',
        weak_password: 'Mật khẩu chưa đáp ứng yêu cầu bảo mật.',
        same_password: 'Mật khẩu mới cần khác mật khẩu cũ.',
        over_email_send_rate_limit: 'Yêu cầu quá nhanh. Vui lòng thử lại sau.',
        signup_disabled: 'Chức năng đăng ký đang bị tắt.',
      }
      setError(errors[err.code] || 'Không thể hoàn tất yêu cầu. Kiểm tra kết nối hoặc thử lại sau.')
    } finally { setBusy(false) }
  }

  async function logout() {
    setBusy(true)
    setError('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
      window.history.replaceState(null, '', window.location.pathname)
      setNotice('')
    } catch { setError('Không thể đăng xuất. Vui lòng thử lại.') }
    finally { setBusy(false) }
  }

  if (!loading && session && !updating && mode !== 'updated') return <RoomsPage key={session.user.id} session={session} onLogout={logout} signingOut={busy} logoutError={error} />
  const title = { login: 'Đăng nhập', register: 'Đăng ký', forgot: 'Quên mật khẩu', update: 'Đặt mật khẩu mới', updated: 'Đã đổi mật khẩu' }[mode]

  return <main className="flex min-h-dvh items-start justify-center bg-canvas px-3 pt-8 pb-4 text-ink sm:items-center sm:p-6">
    <div className="grid w-full max-w-md overflow-hidden rounded-[1.75rem] border border-brand-100 bg-white shadow-xl shadow-brand-900/5 lg:max-w-5xl lg:grid-cols-2">
      <AuthShowcase mode={mode} />
      <div className="min-w-0 self-center">
      <header className="flex items-center gap-3 px-5 pt-6 sm:px-8 lg:px-12 lg:pt-10">
        <img src="/favicon.svg" alt="" width="44" height="44" className="size-11 shrink-0" />
        <span className="text-xl font-extrabold tracking-tight text-ink">Chitchat</span>
        {!loading && (mode === 'login' || registering) && <Animation name="chat-conversation" loop className="ml-auto size-11 shrink-0" />}
      </header>
      {!loading && (mode === 'login' || registering) && <div role="group" aria-label="Chế độ tài khoản" data-mode={mode} className="auth-switch mx-5 mt-5 grid grid-cols-2 rounded-2xl border border-brand-100 bg-brand-50 p-1 sm:mx-8 lg:mx-12">
        <span aria-hidden="true" className="auth-switch-indicator rounded-xl bg-white shadow-sm shadow-brand-900/10" />
        <button type="button" aria-pressed={!registering} disabled={busy} onClick={() => changeMode('login')} className="relative min-h-11 rounded-xl px-2 text-sm font-bold text-slate-600 hover:text-brand-700 aria-pressed:text-brand-700 disabled:opacity-60">Đăng nhập</button>
        <button type="button" aria-pressed={registering} disabled={busy} onClick={() => changeMode('register')} className="relative min-h-11 rounded-xl px-2 text-sm font-bold text-slate-600 hover:text-brand-700 aria-pressed:text-brand-700 disabled:opacity-60">Đăng ký</button>
      </div>}
      <section key={mode} aria-labelledby={loading ? undefined : 'auth-title'} className="auth-form-enter px-5 pt-6 pb-6 sm:px-8 sm:pb-8 lg:px-12 lg:pb-10">
      {loading ? <p role="status">Đang tải phiên đăng nhập…</p> : <>
        <h1 ref={headingRef} id="auth-title" tabIndex={-1} className="text-3xl font-extrabold tracking-tight outline-none sm:text-4xl">{registering ? 'Tạo tài khoản' : title}</h1>
        {forgot && <p className="mt-2 text-sm text-slate-600">Nhập email để nhận liên kết đặt lại mật khẩu.</p>}
        {mode === 'updated' ? <button onClick={() => changeMode('login')} className={`mt-5 ${primaryStyle}`}>Tiếp tục vào phòng trò chuyện</button> : <form onSubmit={submit} className="mt-5 space-y-4">
          {registering && <label className="block text-sm font-medium">Tên hiển thị<input required maxLength={50} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} className={`mt-2 ${inputStyle}`} /></label>}
          {!updating && <label className="block text-sm font-medium">Email<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-2 ${inputStyle}`} /></label>}
          {!forgot && <div>
            <PasswordField key={mode} id="auth-password" label={updating ? 'Mật khẩu mới' : 'Mật khẩu'} minLength={registering || updating ? 8 : undefined} autoComplete={registering || updating ? 'new-password' : 'current-password'} aria-describedby={registering || updating ? 'password-hint' : undefined} value={password} onChange={(e) => setPassword(e.target.value)} />
            {(registering || updating) && <p id="password-hint" className="mt-1.5 text-sm text-slate-600">Dùng ít nhất 8 ký tự.</p>}
            {mode === 'login' && <div className="flex justify-end"><button type="button" disabled={busy} onClick={() => changeMode('forgot')} className={`text-sm ${secondaryStyle}`}>Quên mật khẩu?</button></div>}
          </div>}
          {(registering || updating) && <PasswordField key={mode} id="auth-confirmation" label="Xác nhận mật khẩu" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />}
          {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          <button disabled={busy} className={primaryStyle}>{busy ? 'Đang xử lý…' : forgot ? 'Gửi email đặt lại' : updating ? 'Lưu mật khẩu mới' : title}</button>
        </form>}
        {(forgot || updating) && <button disabled={busy} onClick={() => { if (updating && session) void logout(); else changeMode('login') }} className={`mt-3 text-sm ${secondaryStyle}`}>Quay lại đăng nhập</button>}
      </>}
      {notice && <div role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800">
        {forgot && <Animation name="email-sent" className="size-12 shrink-0" />}
        <p>{notice}</p>
      </div>}
      </section>
      </div>
    </div>
  </main>
}
