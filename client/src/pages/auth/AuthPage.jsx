import { useEffect, useState } from 'react'
import Animation from '../../components/Animation'
import { supabase } from '../../supabase'
import RoomsPage from '../rooms/RoomsPage'

const inputStyle = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base font-normal text-slate-900 focus:border-violet-600 focus:outline-2 focus:outline-violet-600'
const primaryStyle = 'min-h-12 w-full rounded-xl bg-violet-700 px-4 py-3 font-semibold text-white hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50'
const secondaryStyle = 'min-h-11 rounded-lg font-semibold text-violet-800 hover:text-violet-950 hover:underline disabled:opacity-50'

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

  function changeMode(next) {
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

  return <main className="flex min-h-dvh items-center justify-center bg-slate-50 p-3 text-slate-900 sm:p-6">
    <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-3 border-b border-violet-100 bg-linear-to-br from-violet-100 via-violet-50 to-white px-5 py-5 sm:px-8 sm:py-6">
        <img src="/favicon.svg" alt="" width="44" height="44" className="size-11 shrink-0" />
        <span className="text-xl font-bold tracking-tight text-violet-950">Chitchat</span>
        {!loading && mode === 'login' && <Animation name="chat-conversation" loop className="ml-auto size-11 shrink-0" />}
      </header>
      <section aria-labelledby={loading ? undefined : 'auth-title'} className="p-5 sm:p-8">
      {loading ? <p role="status">Đang tải phiên đăng nhập…</p> : <>
        <h1 id="auth-title" className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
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
        {(mode === 'login' || registering) && <p className="mt-4 border-t border-slate-200 pt-2 text-center text-sm text-slate-600">{registering ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}<button disabled={busy} onClick={() => changeMode(registering ? 'login' : 'register')} className={secondaryStyle}>{registering ? 'Đăng nhập' : 'Đăng ký'}</button></p>}
        {(forgot || updating) && <button disabled={busy} onClick={() => { if (updating && session) void logout(); else changeMode('login') }} className={`mt-3 text-sm ${secondaryStyle}`}>Quay lại đăng nhập</button>}
      </>}
      {notice && <div role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800">
        {forgot && <Animation name="email-sent" className="size-12 shrink-0" />}
        <p>{notice}</p>
      </div>}
      </section>
    </div>
  </main>
}
