import { MotiaStreamProvider } from '@motiadev/stream-client-react'
import { STREAM_URL } from './constants'

export function MotiaProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotiaStreamProvider address={STREAM_URL}>
      {children}
    </MotiaStreamProvider>
  )
}
