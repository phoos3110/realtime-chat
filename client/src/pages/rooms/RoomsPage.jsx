import { useRef, useState } from 'react'
import { supabase } from '../../supabase'
import JoinedRooms from './JoinedRooms'
import Room from './Room'
import { chatError } from '../../lib/chat'

const buttonStyle = 'min-h-11 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50'

export default function RoomsPage({ session, onLogout, signingOut, logoutError }) {
  const [room, setRoom] = useState(null)
  const [invite, setInvite] = useState('')
  const [roomName, setRoomName] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [action, setAction] = useState('create')
  const dialogRef = useRef(null)
  const creating = action === 'create'
  const name = session.user.user_metadata.display_name || session.user.email?.split('@')[0] || 'Người dùng'

  function showRoomForm(nextAction) {
    setAction(nextAction)
    setError('')
    dialogRef.current.showModal()
  }

  async function openRoom(event) {
    event.preventDefault()
    if (busy) return
    if (creating && (!roomName.trim() || roomName.trim().length > 100)) {
      setError('Nhập tên phòng từ 1 đến 100 ký tự.')
      return
    }
    const id = invite.trim().toLowerCase()
    if (!creating && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
      setError('ID phòng chưa đúng. Hãy dán đầy đủ mã do người tạo phòng gửi.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data, error } = creating
        ? await supabase.rpc('create_chat_room', { room_name: roomName.trim() })
        : await supabase.rpc('open_chat_room', { invite: id })
      if (error) throw error
      dialogRef.current.close()
      setInvite('')
      setRoomName('')
      setNotice('')
      setRoom(data)
    } catch (err) { setError(chatError(err)) }
    finally { setBusy(false) }
  }

  return <main className="min-h-dvh bg-canvas px-4 py-4 text-ink sm:px-8 sm:py-8">
    <div className="mx-auto max-w-5xl">
      <header className={`mb-7 items-center justify-between gap-3 border-b border-brand-100 pb-4 sm:mb-8 ${room ? 'hidden sm:flex' : 'flex'}`}>
        <div className="flex min-w-0 items-center gap-3">
          <img src="/favicon.svg" alt="" width="40" height="40" className="size-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight">Chitchat</h1>
            <p className="truncate text-xs text-slate-600 sm:text-sm">Xin chào, {name}</p>
          </div>
        </div>
        <button onClick={onLogout} disabled={signingOut} className="min-h-11 shrink-0 rounded-xl border border-brand-100 bg-white px-3 text-sm font-bold text-brand-900 hover:bg-brand-50 disabled:opacity-50 sm:px-4">{signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
      </header>
      {notice && <p role="status" className="mb-4 rounded-md bg-gray-100 p-3 text-sm">{notice}</p>}
      {logoutError && <p role="alert" className="mb-4 text-red-700">{logoutError}</p>}
      {room ? <Room key={room} id={room} user={session.user} onBack={(message) => { setRoom(null); setError(''); setNotice(message || '') }} /> : <>
        <JoinedRooms userId={session.user.id} onOpen={(id) => { setRoom(id); setNotice('') }}>
          <button aria-haspopup="dialog" onClick={() => showRoomForm('join')} className="min-h-11 rounded-xl border border-brand-100 bg-white px-4 py-2.5 text-sm font-bold text-brand-900 hover:bg-brand-50">Tham gia phòng</button>
          <button aria-haspopup="dialog" onClick={() => showRoomForm('create')} className={buttonStyle}><span aria-hidden="true" className="mr-1">+</span> Tạo phòng</button>
        </JoinedRooms>
        <dialog ref={dialogRef} aria-labelledby="room-form-title" onCancel={(event) => { if (busy) event.preventDefault() }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/40 sm:p-6">
          <h2 id="room-form-title" className="text-xl font-bold">{creating ? 'Tạo phòng mới' : 'Tham gia phòng'}</h2>
          <form onSubmit={openRoom} className="mt-4">
            <label className="block text-sm font-medium">
              {creating ? 'Tên phòng' : 'ID phòng'}
              <input required maxLength={creating ? 100 : undefined} value={creating ? roomName : invite} onChange={(event) => (creating ? setRoomName : setInvite)(event.target.value)} placeholder={creating ? 'Ví dụ: Nhóm bạn thân' : 'Dán ID phòng vào đây'} autoComplete="off" spellCheck={creating} aria-invalid={Boolean(error)} aria-describedby={error ? 'room-form-error' : undefined} className="mt-2 w-full rounded-xl border border-slate-300 p-3 focus:border-violet-600 focus:outline-2 focus:outline-violet-600" />
            </label>
            {error && <p id="room-form-error" role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => dialogRef.current.close()} className="min-h-11 rounded-xl px-4 text-sm font-medium hover:bg-slate-100 disabled:opacity-50">Hủy</button>
              <button disabled={busy || !(creating ? roomName : invite).trim()} className={buttonStyle}>{busy ? 'Đang xử lý…' : creating ? 'Tạo phòng' : 'Vào phòng'}</button>
            </div>
          </form>
        </dialog>
      </>}
    </div>
  </main>
}
