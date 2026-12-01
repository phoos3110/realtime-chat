import { useEffect, useRef } from 'react'

const assetPath = `${import.meta.env.BASE_URL}animations/`

export default function Animation({ name, loop = false, className }) {
  const container = useRef(null)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let animation
    let cancelled = false

    async function load() {
      try {
        const { default: lottie } = await import('lottie-web/build/player/lottie_light')
        if (cancelled) return
        animation = lottie.loadAnimation({
          container: container.current,
          renderer: 'svg',
          path: `${assetPath}${name}.json`,
          assetsPath: `${assetPath}images/`,
          loop,
          autoplay: !motion.matches,
        })
        animation.addEventListener('DOMLoaded', () => {
          if (motion.matches) animation.goToAndStop(0, true)
        })
      } catch {
        // The surrounding UI supplies the label and works without animation.
      }
    }

    function updateMotion() {
      if (motion.matches) animation?.goToAndStop(0, true)
      else animation?.play()
    }

    motion.addEventListener('change', updateMotion)
    void load()
    return () => {
      cancelled = true
      motion.removeEventListener('change', updateMotion)
      animation?.destroy()
    }
  }, [name, loop])

  return <div ref={container} aria-hidden="true" className={className} />
}
