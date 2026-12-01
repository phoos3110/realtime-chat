import { useEffect, useState } from 'react'
import Animation from '../../components/Animation'
import ConfirmDialog from '../../components/ConfirmDialog'
import { supabase } from '../../supabase'
import { chatError } from '../../lib/chat'

const activityTime = (room) => room.last_message?.[0]?.created_at ?? room.created_at
const activityFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export default function JoinedRooms({ userId, onOpen, children }) {
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [confirmation, setConfirmation] = useState(null)

  useEffect(() => {
    let active = true
    async function loadRooms() {
      try {
        // RLS chỉ trả về phòng có tài khoản hiện tại là thành viên.
        const { data, error } = await supabase.from('chat_rooms')
          .select('id, name, owner_id, created_at, last_message:chat_messages(content, sender_id, sender_name, created_at)')
          .order('created_at', { ascending: false })
          .order('created_at', { referencedTable: 'last_message', ascending: false })
          .order('id', { referencedTable: 'last_message', ascending: false })
          .limit(1, { referencedTable: 'last_message' })
        if (error) throw error
        if (active) setRooms(data.sort((a, b) => Date.parse(activityTime(b)) - Date.parse(activityTime(a))))
      } catch {
        if (active) setError('Không tải được danh sách phòng. Kiểm tra kết nối rồi nhấn Làm mới.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadRooms()
    return () => { active = false }
  }, [userId, revision])

  async function deleteRoom(item) {
    if (deletingId || item.owner_id !== userId) return
    setDeletingId(item.id)
    setDeleteError('')
    try {
      const { data, error } = await supabase.from('chat_rooms').delete()
        .eq('id', item.id).eq('owner_id', userId).select('id')
      if (error) throw error
      if (!data.length) throw new Error('Room not deleted')
      setRooms((previous) => previous.filter((room) => room.id !== item.id))
    } catch {
      setDeleteError('Không xóa được phòng. Kiểm tra quyền chủ phòng, kết nối và cấu hình SQL rồi thử lại.')
    } finally {
      setDeletingId(null)
    }
  }

  async function leaveRoom(item) {
    if (deletingId) return
    setDeletingId(item.id)
    setDeleteError('')
    try {
      const { error } = await supabase.rpc('leave_chat_room', { target: item.id })
      if (error) throw error
      setRooms((previous) => previous.filter((room) => room.id !== item.id))
    } catch (err) { setDeleteError(chatError(err)) }
    finally { setDeletingId(null) }
  }

  function refresh() {
    setLoading(true)
    setError('')
    setRevision((previous) => previous + 1)
  }

  function confirmRoomAction(item, name, isOwner) {
    const label = isOwner ? 'Xóa phòng' : 'Rời phòng'
    setConfirmation({
      title: `${label} “${name}”?`,
      description: isOwner ? 'Toàn bộ tin nhắn và thành viên sẽ bị xóa vĩnh viễn.' : 'Bạn cần ID phòng để tham gia lại.',
      label,
      action: () => isOwner ? deleteRoom(item) : leaveRoom(item),
    })
  }

  return <section aria-labelledby="joined-rooms-heading">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-4 sm:mb-6">
      <h2 id="joined-rooms-heading" className="text-3xl font-extrabold tracking-tight sm:text-4xl">Phòng đã tham gia</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
    <div className="rounded-3xl border border-brand-100 bg-white p-3 shadow-lg shadow-brand-900/5 sm:p-5">
    <div className="flex justify-end">
      <button onClick={refresh} disabled={loading || !!deletingId} className="min-h-11 rounded-xl px-3 text-sm font-bold text-brand-700 hover:bg-brand-50 disabled:opacity-50">Làm mới</button>
    </div>
    {deleteError && <p role="alert" className="mt-4 text-sm text-red-700">{deleteError}</p>}
    {loading ? <p role="status" className="mt-5 text-gray-500">Đang tải danh sách phòng…</p>
      : error ? <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>
      : rooms.length === 0 ? <div className="mt-2 rounded-2xl bg-brand-50 px-4 py-8 text-center text-slate-600">
        <Animation name="no-chats" className="mx-auto mb-2 h-28 w-40 max-w-full" />
        <p className="font-bold text-ink">Bạn chưa tham gia phòng nào.</p>
      </div>
      : <ul className="mt-2 divide-y divide-brand-100">
        {rooms.map((item) => {
          const name = item.name || `Phòng ${item.id.slice(0, 8)}`
          const isOwner = item.owner_id === userId
          const message = item.last_message?.[0]
          const activity = activityTime(item)
          return <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1 py-2">
            <button disabled={!!deletingId} onClick={() => onOpen(item.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left hover:bg-brand-50 disabled:opacity-50 sm:gap-4 sm:p-3">
              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-100 text-lg font-extrabold text-brand-700 sm:size-12">#</span>
              <span className="grid min-w-0 flex-1 items-baseline gap-x-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <span className="block wrap-anywhere font-bold">{name}</span>
                <span className="mt-0.5 block truncate text-sm text-slate-600 sm:col-start-1">{message ? `${message.sender_id === userId ? 'Bạn' : message.sender_name} · ${message.content}` : 'Chưa có tin nhắn'}</span>
                <time dateTime={activity} className="mt-0.5 text-xs text-slate-600 sm:col-start-2 sm:row-start-1 sm:whitespace-nowrap">{activityFormat.format(new Date(activity))}</time>
              </span>
            </button>
            <details name="room-actions" className="group">
              <summary aria-label={`Tùy chọn phòng ${name}`} className="ml-auto grid size-11 cursor-pointer list-none place-items-center rounded-lg text-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-violet-600 group-open:bg-violet-50 [&::-webkit-details-marker]:hidden">⋯</summary>
              <div className="mt-1 hidden justify-end group-open:flex">
                <button onClick={() => confirmRoomAction(item, name, isOwner)} aria-haspopup="dialog" disabled={!!deletingId} aria-label={`${isOwner ? 'Xóa' : 'Rời'} phòng ${name}`} className={`min-h-11 rounded-lg px-3 text-sm font-medium disabled:opacity-50 ${isOwner ? 'text-red-700 hover:bg-red-50' : 'text-slate-600 hover:bg-slate-100'}`}>
                  {deletingId === item.id ? (isOwner ? 'Đang xóa…' : 'Đang rời…') : (isOwner ? 'Xóa phòng' : 'Rời phòng')}
                </button>
              </div>
            </details>
          </li>
        })}
      </ul>}
    </div>
    <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
  </section>
}
