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

  return <section aria-labelledby="joined-rooms-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-100 bg-gradient-to-br from-violet-50 to-white p-4 sm:p-6">
      <h2 id="joined-rooms-heading" className="text-2xl font-bold tracking-tight">Phòng đã tham gia</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
    <div className="p-4 sm:p-6">
    <div className="flex justify-end">
      <button onClick={refresh} disabled={loading || !!deletingId} className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50">Làm mới</button>
    </div>
    {deleteError && <p role="alert" className="mt-4 text-sm text-red-700">{deleteError}</p>}
    {loading ? <p role="status" className="mt-5 text-gray-500">Đang tải danh sách phòng…</p>
      : error ? <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>
      : rooms.length === 0 ? <div className="mt-2 rounded-xl border border-dashed border-violet-200 bg-violet-50/60 px-4 py-6 text-center text-slate-600">
        <Animation name="no-chats" className="mx-auto mb-2 h-28 w-40 max-w-full" />
        <p>Bạn chưa tham gia phòng nào.</p>
      </div>
      : <ul className="mt-2 space-y-2">
        {rooms.map((item) => {
          const name = item.name || `Phòng ${item.id.slice(0, 8)}`
          const isOwner = item.owner_id === userId
          const message = item.last_message?.[0]
          const activity = activityTime(item)
          return <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1 rounded-xl border border-slate-200 p-2 hover:border-violet-200">
            <button disabled={!!deletingId} onClick={() => onOpen(item.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left hover:bg-violet-50 disabled:opacity-50">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 font-bold text-violet-700">#</span>
              <span className="min-w-0 flex-1">
                <span className="block wrap-anywhere font-semibold">{name}</span>
                <span className="block truncate text-sm text-slate-600">{message ? `${message.sender_id === userId ? 'Bạn' : message.sender_name} · ${message.content}` : 'Chưa có tin nhắn'}</span>
                <time dateTime={activity} className="mt-0.5 block text-xs text-slate-600">{activityFormat.format(new Date(activity))}</time>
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
