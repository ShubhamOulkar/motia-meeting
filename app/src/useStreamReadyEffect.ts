import { useEffect, useRef } from 'react'

export function useStreamReadyEffect(
  event: unknown | null,
  effect: () => void | (() => void),
  deps: unknown[] = [],
) {
  const ran = useRef(false)

  useEffect(() => {
    if (!event || ran.current) return
    ran.current = true
    return effect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, ...deps])
}
