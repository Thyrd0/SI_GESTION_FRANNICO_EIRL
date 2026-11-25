import { useEffect, useRef, useState } from 'react'

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(REDUCED_MOTION).matches)
}

/**
 * Resorte interruptible con los dos parámetros que Apple usa en lugar de la
 * física cruda: `response` (segundos hasta estabilizar) y `damping` (ratio;
 * 1 = sin rebote, 0.8 = un poco de momento).
 *
 * Siempre se integra desde el valor que está en pantalla y se conserva la
 * velocidad al cambiar el objetivo, así que un filtro o un detalle se pueden
 * redirigir a mitad de camino sin saltos. Con movimiento reducido el valor
 * salta al destino: el cambio de color/estado sigue dando el feedback.
 */
export function useSpring(target, { response = 0.4, damping = 1, initial = target } = {}) {
  const [value, setValue] = useState(initial)
  const motion = useRef({ value: initial, velocity: 0 })

  useEffect(() => {
    if (prefersReducedMotion()) {
      motion.current = { value: target, velocity: 0 }
      setValue(target)
      return undefined
    }

    const omega = 4 / Math.max(response, 0.05)
    const stiffness = omega * omega
    const friction = 2 * damping * omega
    let frame = 0
    let last = performance.now()

    function tick(now) {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      const current = motion.current
      const acceleration = -stiffness * (current.value - target) - friction * current.velocity
      current.velocity += acceleration * dt
      current.value += current.velocity * dt

      if (Math.abs(target - current.value) < 0.4 && Math.abs(current.velocity) < 2) {
        current.value = target
        current.velocity = 0
        setValue(target)
        return
      }

      setValue(current.value)
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, response, damping])

  return value
}
