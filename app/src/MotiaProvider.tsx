import { MotiaStreamProvider } from '@motiadev/stream-client-react'

export function MotiaProvider({ children }: { children: React.ReactNode }) {
  return (
    <MotiaStreamProvider address="wss://ws-mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud">
      {children}
    </MotiaStreamProvider>
  )
}
