import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Animation from '../../components/Animation'
import ConfirmDialog from '../../components/ConfirmDialog'
import { supabase } from '../../supabase'
import { chatError, cursorFilter, mergeMessages } from '../../lib/chat'

const PAGE_SIZE = 50
const dayFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full' })
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short' })

function sameGroup(first, second) {
  return first && second && first.day === second.day && first.sender_id === second.sender_id
    && second.date - first.date <= 5 * 60_000
}

export default function Room({ id, user, onBack }) {
  const [{ messages, hasNewMessages }, setHistory] = useState({ messages: [], hasNewMessages: false })
  const [room, setRoom] = useState(null)
  const [text, setText] = useState('')
  const [pending, setPending] = useState(null)
  const [sending, setSending] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [hasOlder, setHasOlder] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const latest = useRef(null)
  const oldest = useRef(null)
  const scrollRef = useRef(null)
  const shouldScroll = useRef(true)
  const prependHeight = useRef(null)
  const sendingRef = useRef(false)
  const inputRef = useRef(null)
  const roomRef = useRef(null)
  const inviteRef = useRef(null)
  const restoreFocus = useRef(false)
  const exitRef = useRef(onBack)
  const syncRef = useRef(null)
  const aliveRef = useRef(true)

  useEffect(() => { exitRef.current = onBack }, [onBack])
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false } }, [])

  useEffect(() => {
    const viewport = window.visualViewport
    const panel = roomRef.current
    if (!viewport || !panel) return

    function fitViewport() {
      panel.style.setProperty('--chat-height', `${viewport.height}px`)
      panel.style.setProperty('--chat-top', `${viewport.offsetTop}px`)
      const log = scrollRef.current
      if (log && shouldScroll.current) log.scrollTop = log.scrollHeight
    }

    fitViewport()
    viewport.addEventListener('resize', fitViewport)
    viewport.addEventListener('scroll', fitViewport)
    return () => {
      viewport.removeEventListener('resize', fitViewport)
      viewport.removeEventListener('scroll', fitViewport)
    }
  }, [])

  const merge = useCallback((rows) => {
    const sorted = mergeMessages([], rows)
    if (!sorted.length) return
    if (!latest.current || mergeMessages([latest.current], sorted).at(-1).id !== latest.current.id) latest.current = sorted.at(-1)
    const following = shouldScroll.current
    setHistory((previous) => {
      const messages = mergeMessages(previous.messages, rows)
      if (messages.length === previous.messages.length) return previous
      const known = new Set(previous.messages.map((message) => message.id))
      const incoming = rows.some((message) => message.sender_id !== user.id && !known.has(message.id))
      return { messages, hasNewMessages: !following && (previous.hasNewMessages || incoming) }
    })
    // Một request trước có thể đã lưu thành công dù client nhận lỗi mạng.
    setPending((previous) => previous && rows.some((m) => m.id === previous.id) ? null : previous)
  }, [user.id])

  useEffect(() => {
    let active = true
    let syncing = false
    async function sync() {
      if (!active || !navigator.onLine || syncing) return
      syncing = true
      try {
        const { data: info, error: roomError } = await supabase.from('chat_rooms').select('id, name, owner_id').eq('id', id).maybeSingle()
        if (roomError) throw roomError
        if (!active) return
        if (!info) { exitRef.current('Phòng đã bị xóa hoặc bạn không còn là thành viên.'); return }
        setRoom(info)
        // Đọc chồng 60 giây để không bỏ tin của transaction vừa commit muộn.
        let cursor = latest.current ? {
          created_at: new Date(new Date(latest.current.created_at).getTime() - 60000).toISOString(),
          id: '00000000-0000-0000-0000-000000000000',
        } : null
        // Tải trang đầu; khi kết nối lại, lấy TẤT CẢ tin sau cursor theo từng lô.
        do {
          let query = supabase.from('chat_messages').select('*').eq('room_id', id)
          query = cursor
            ? query.or(cursorFilter(cursor, 'newer')).order('created_at').order('id').limit(PAGE_SIZE)
            : query.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
          const { data, error } = await query
          if (error) throw error
          if (!active) return
          if (!cursor) {
            const sorted = mergeMessages([], data)
            oldest.current = sorted[0] || null
            setHasOlder(data.length === PAGE_SIZE)
            merge(data)
            break
          }
          merge(data)
          if (data.length < PAGE_SIZE) break
          cursor = data.at(-1)
        } while (active)
        if (active) setError('')
      } catch (err) {
        if (active) setError(chatError(err))
      } finally {
        syncing = false
        if (active) setLoading(false)
      }
    }
    syncRef.current = sync
    const channel = supabase.channel(`room:${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${id}` }, () => { void sync() })
      .subscribe((state) => {
        if (!active) return
        setConnected(state === 'SUBSCRIBED')
        if (state === 'SUBSCRIBED') void sync()
      })
    function networkChange() {
      setOnline(navigator.onLine)
      if (navigator.onLine) void sync()
    }
    function focus() { if (document.visibilityState === 'visible') void sync() }
    window.addEventListener('online', networkChange)
    window.addEventListener('offline', networkChange)
    window.addEventListener('focus', focus)
    document.addEventListener('visibilitychange', focus)
    // Không dựa vào DELETE event vì RLS không lọc được bản ghi đã xóa.
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void sync() }, 5000)
    void sync()
    return () => {
      active = false
      syncRef.current = null
      clearInterval(timer)
      window.removeEventListener('online', networkChange)
      window.removeEventListener('offline', networkChange)
      window.removeEventListener('focus', focus)
      document.removeEventListener('visibilitychange', focus)
      void supabase.removeChannel(channel)
    }
  }, [id, merge])

  useLayoutEffect(() => {
    const log = scrollRef.current
    if (prependHeight.current !== null) {
      log.scrollTop += log.scrollHeight - prependHeight.current
      prependHeight.current = null
    } else if (shouldScroll.current) {
      log.scrollTop = log.scrollHeight
    }
  }, [messages, hasOlder, loading])

  useLayoutEffect(() => {
    const input = inputRef.current
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`
    if (shouldScroll.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [text])

  useEffect(() => {
    if (restoreFocus.current && !sending && !pending) {
      inputRef.current?.focus({ preventScroll: true })
      restoreFocus.current = false
    }
  }, [sending, pending])

  async function loadOlder() {
    if (!oldest.current || loadingOlder || !online) return
    setLoadingOlder(true)
    try {
      const { data, error } = await supabase.from('chat_messages').select('*').eq('room_id', id)
        .or(cursorFilter(oldest.current, 'older')).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
      if (error) throw error
      if (!aliveRef.current) return
      shouldScroll.current = false
      prependHeight.current = scrollRef.current.scrollHeight
      const sorted = mergeMessages([], data)
      if (sorted.length) oldest.current = sorted[0]
      setHasOlder(data.length === PAGE_SIZE)
      setHistory((previous) => ({ ...previous, messages: mergeMessages(previous.messages, data) }))
    } catch (err) { if (aliveRef.current) setError(chatError(err)) }
    finally { if (aliveRef.current) setLoadingOlder(false) }
  }

  async function send(event) {
    event.preventDefault()
    if (sendingRef.current || !navigator.onLine || !room || (!pending && !text.trim())) return
    const message = pending || { id: crypto.randomUUID(), content: text.trim() }
    sendingRef.current = true
    restoreFocus.current = true
    setSending(true)
    setPending(message)
    setText('')
    setError('')
    try {
      const { data, error } = await supabase.rpc('send_chat_message', { target: id, message_id: message.id, body: message.content })
      if (error) throw error
      if (!aliveRef.current) return
      // Chỉ đồng bộ theo thứ tự database để không bỏ sót tin đến cùng lúc.
      shouldScroll.current = true
      setHistory((previous) => ({ messages: mergeMessages(previous.messages, [data]), hasNewMessages: false }))
      setPending(null)
      void syncRef.current?.()
    } catch (err) {
      if (aliveRef.current) setError(chatError(err) + ' Tin chưa xác nhận đã gửi; nhấn Gửi lại để kiểm tra/gửi với cùng mã tin.')
    } finally {
      sendingRef.current = false
      if (aliveRef.current) setSending(false)
    }
  }

  function goBack() {
    if (text.trim() || pending) {
      setConfirmation({
        title: 'Quay về danh sách?',
        description: 'Bạn còn tin chưa gửi hoặc chưa xác nhận. Bản nháp trong phòng sẽ mất khi quay về.',
        label: 'Về danh sách',
        action: () => onBack(),
      })
    } else onBack()
  }

  function handleComposerKey(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || window.matchMedia('(pointer: coarse)').matches) return
    event.preventDefault()
    event.currentTarget.form.requestSubmit()
  }

  function clearNewMessages() {
    setHistory((previous) => previous.hasNewMessages ? { ...previous, hasNewMessages: false } : previous)
  }

  function handleLogScroll(event) {
    const log = event.currentTarget
    const nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 80
    shouldScroll.current = nearBottom
    if (nearBottom && hasNewMessages) clearNewMessages()
  }

  function showLatest() {
    const log = scrollRef.current
    shouldScroll.current = true
    log.scrollTop = log.scrollHeight
    log.focus({ preventScroll: true })
    clearNewMessages()
  }

  const today = new Date().toDateString()
  const datedMessages = messages.map((message) => {
    const date = new Date(message.created_at)
    return { ...message, date, day: date.toDateString() }
  })

  async function copy() {
    setCopyError('')
    try { await navigator.clipboard.writeText(id); setCopied(true) }
    catch {
      setCopied(false)
      setCopyError('Hãy chọn và sao chép ID phòng trong ô bên trên.')
    }
  }

  return <section ref={roomRef} aria-labelledby="chat-room-name" className="fixed inset-x-0 top-[var(--chat-top,0px)] z-10 flex h-[var(--chat-height,100dvh)] flex-col overflow-hidden bg-white sm:static sm:z-auto sm:h-[75dvh] sm:rounded-3xl sm:border sm:border-brand-100 sm:shadow-lg sm:shadow-brand-900/5">
    <header className="shrink-0 border-b border-brand-100 bg-white px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-6 sm:py-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={goBack} className="min-h-11 rounded-xl px-2 text-sm font-bold text-brand-700 hover:bg-brand-50"><span aria-hidden="true">← </span>Về danh sách</button>
        <button aria-haspopup="dialog" onClick={() => { setCopyError(''); inviteRef.current.showModal() }} className="min-h-11 rounded-xl bg-brand-100 px-4 text-sm font-bold text-brand-900 hover:bg-brand-200">Mời bạn</button>
      </div>
      <h2 id="chat-room-name" className="mt-1 line-clamp-2 wrap-anywhere text-xl font-extrabold tracking-tight sm:text-2xl">{room?.name || 'Phòng chat'}</h2>
      <div role="status" className="mt-1 flex min-h-7 items-center gap-2 text-sm text-slate-600">
        {online ? <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${connected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          : <Animation name="no-internet" className="size-7 shrink-0" />}
        <span>{!online ? 'Mất mạng · tin nhắn của bạn chưa bị xóa' : connected ? 'Đã kết nối' : 'Đang kết nối lại · tự kiểm tra tin mới'}</span>
      </div>
      <dialog ref={inviteRef} aria-labelledby="room-invite-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/40">
        <h3 id="room-invite-title" className="text-lg font-bold">Mời bạn</h3>
        <label htmlFor="room-invite" className="mt-2 block text-sm font-medium text-slate-600">ID phòng</label>
        <div className="mt-1 flex gap-2">
          <input id="room-invite" readOnly value={id} className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white p-2 font-mono text-sm" />
          <button onClick={copy} className="min-h-11 shrink-0 rounded-lg border border-violet-200 bg-white px-3 text-sm font-semibold text-violet-800 hover:bg-violet-50">
            {copied ? 'Đã chép' : 'Sao chép'}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-600">Bất kỳ ai đã đăng nhập và có ID đều có thể tham gia.</p>
        {copied && <span role="status" className="sr-only">Đã sao chép ID phòng.</span>}
        {copyError && <p role="alert" className="mt-2 text-sm text-red-700">{copyError}</p>}
        <form method="dialog" className="mt-3 flex justify-end">
          <button className="min-h-11 rounded-lg px-3 text-sm font-medium text-violet-800 hover:bg-violet-50">Đóng</button>
        </form>
      </dialog>
    </header>
    <div className="relative flex min-h-0 flex-1 flex-col">
    <div ref={scrollRef} onScroll={handleLogScroll} tabIndex={0} role="log" aria-live="polite" aria-label="Tin nhắn trong phòng" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-canvas p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 sm:px-6 [overflow-anchor:none]">
      {hasOlder && <button disabled={loadingOlder || !online} onClick={loadOlder} className="mx-auto block min-h-11 rounded border border-gray-300 px-4 text-sm disabled:opacity-50">{loadingOlder ? 'Đang tải…' : 'Tải tin nhắn cũ'}</button>}
      {loading && <div role="status" className="text-center text-slate-600">
        <Animation name="chat-loading" loop className="mx-auto size-16" />
        <p>Đang tải tin nhắn…</p>
      </div>}
      {!loading && !messages.length && <p className="py-6 text-center text-slate-600">Chưa có tin nhắn. Hãy gửi lời chào đầu tiên.</p>}
      {datedMessages.map((message, index) => {
        const previous = datedMessages[index - 1]
        const startsDay = previous?.day !== message.day
        const startsGroup = !sameGroup(previous, message)
        const endsGroup = !sameGroup(message, datedMessages[index + 1])
        const own = message.sender_id === user.id
        return <Fragment key={message.id}>
          {startsDay && <p className="my-4 flex items-center gap-3 text-xs font-medium text-slate-600 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
            {message.day === today ? 'Hôm nay' : dayFormat.format(message.date)}
          </p>}
          <div className={`flex ${startsGroup && !startsDay ? 'mt-4' : 'mt-1'} ${own ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[70%] ${own ? 'rounded-tr-md bg-brand-600 text-white' : 'rounded-tl-md border border-brand-100 bg-white'}`}>
              {startsGroup && <p className="mb-1 wrap-anywhere text-sm font-semibold">{own ? 'Bạn' : message.sender_name}</p>}
              <p className="wrap-anywhere whitespace-pre-wrap">{message.content}</p>
              {endsGroup && <time className={`mt-1 block text-xs ${own ? 'text-violet-100' : 'text-slate-600'}`} dateTime={message.created_at}>{timeFormat.format(message.date)}</time>}
            </div>
          </div>
        </Fragment>
      })}
      {pending && <div className="mt-4 ml-auto max-w-[85%] rounded-2xl border border-dashed border-violet-300 bg-violet-50 p-3"><p className="wrap-anywhere whitespace-pre-wrap">{pending.content}</p><p role="status" className="mt-2 text-sm text-slate-600">{sending ? 'Đang gửi…' : 'Chưa xác nhận đã gửi'}</p></div>}
    </div>
    {hasNewMessages && <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center px-2">
      <span role="status" className="sr-only">Có tin nhắn mới</span>
      <button onClick={showLatest} className="pointer-events-auto min-h-11 rounded-full border border-violet-200 bg-white px-4 text-sm font-semibold text-violet-800 shadow-sm hover:bg-violet-50">Có tin nhắn mới <span aria-hidden="true">↓</span></button>
    </div>}
    </div>
    {error && <p role="alert" className="max-h-24 shrink-0 overflow-y-auto px-4 pb-2 text-sm text-red-700">{error}</p>}
    <form onSubmit={send} className="flex shrink-0 items-end gap-2 border-t border-brand-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
      <textarea ref={inputRef} aria-label="Tin nhắn" rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={handleComposerKey} disabled={sending || !!pending} maxLength={2000} placeholder={pending ? 'Gửi lại tin đang chờ trước' : 'Nhập tin nhắn…'} className="max-h-[min(7.125rem,30dvh)] min-h-11 min-w-0 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-base leading-6 focus:border-violet-600 focus:outline-2 focus:outline-violet-600 disabled:bg-slate-50" />
      <button disabled={sending || !online || !room || (!pending && !text.trim())} className="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-bold text-white hover:bg-brand-700 disabled:opacity-50 sm:px-5">{sending ? 'Đang gửi…' : pending ? 'Gửi lại' : 'Gửi'}</button>
    </form>
    {pending && !sending && <button className="min-h-11 shrink-0 px-3 text-sm text-violet-800 underline" onClick={() => setConfirmation({
      title: 'Bỏ trạng thái chờ?',
      description: 'Tin nhắn có thể đã được lưu nếu mất mạng khi máy chủ trả kết quả. Bạn sẽ có thể soạn tin khác.',
      label: 'Bỏ trạng thái chờ',
      action: () => { setPending(null); setError('') },
    })}>Bỏ trạng thái chờ</button>}
    <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
  </section>
}
