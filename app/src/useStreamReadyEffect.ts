import { useEffect, useRef } from 'react'

type Effect = () => void | (() => void)

/**
 * Runs an effect exactly once AFTER a Motia stream is ready.
 */
export function useStreamReadyEffect(
  event: unknown | null,
  effect: Effect,
  deps: unknown[] = [],
) {
  const ranRef = useRef(false)

  useEffect(() => {
    if (!event) return
    if (ranRef.current) return

    ranRef.current = true
    return effect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, ...deps])
}
