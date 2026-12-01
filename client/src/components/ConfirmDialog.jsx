import { useEffect, useId, useRef } from 'react'

export default function ConfirmDialog({ confirmation, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const descriptionId = useId()
  const open = Boolean(confirmation)

  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal()
  }, [open])

  function close() {
    dialog.current.close()
    onClose()
  }

  function confirm() {
    close()
    confirmation.action()
  }

  return <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={(event) => { event.preventDefault(); close() }} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-950/40 sm:p-6">
    {confirmation && <>
      <h2 id={titleId} className="wrap-anywhere text-lg font-bold">{confirmation.title}</h2>
      <p id={descriptionId} className="mt-2 wrap-anywhere text-sm text-slate-600">{confirmation.description}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={close} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Hủy</button>
        <button type="button" onClick={confirm} className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800">{confirmation.label}</button>
      </div>
    </>}
  </dialog>
}
