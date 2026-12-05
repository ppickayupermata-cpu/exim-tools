import { useEffect, useRef } from 'react'

export default function Watermark() {
  const watermarkRef = useRef(null)

  useEffect(() => {
    const watermark = watermarkRef.current
    if (!watermark) return

    const reset = () => {
      watermark.classList.remove('is-near')
      watermark.style.removeProperty('--wm-x')
      watermark.style.removeProperty('--wm-y')
      watermark.style.removeProperty('--wm-scale')
    }

    const onPointerMove = (event) => {
      if (event.pointerType === 'touch') return

      const bounds = watermark.getBoundingClientRect()
      const closestX = Math.max(bounds.left, Math.min(event.clientX, bounds.right))
      const closestY = Math.max(bounds.top, Math.min(event.clientY, bounds.bottom))
      const distance = Math.hypot(event.clientX - closestX, event.clientY - closestY)
      const radius = 90

      if (distance >= radius) {
        reset()
        return
      }

      const strength = 1 - distance / radius
      const centerX = bounds.left + bounds.width / 2
      const centerY = bounds.top + bounds.height / 2
      const direction = Math.hypot(event.clientX - centerX, event.clientY - centerY) || 1
      watermark.style.setProperty('--wm-x', `${((event.clientX - centerX) / direction) * strength * 8}px`)
      watermark.style.setProperty('--wm-y', `${((event.clientY - centerY) / direction) * strength * 8}px`)
      watermark.style.setProperty('--wm-scale', `${1 + strength * 0.06}`)
      watermark.classList.add('is-near')
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('blur', reset)
    }
  }, [])

  return (
    <div ref={watermarkRef} className="wm" aria-hidden="true">
      <span>La Fonzo</span>
    </div>
  )
}
