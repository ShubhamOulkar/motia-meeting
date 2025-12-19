import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'WebRTCSignal',
  method: 'POST',
  path: '/room/signal',
  bodySchema: z.object({
    roomId: z.string(),
    from: z.string(),
    to: z.string(),
    signal: z.any(),
  }),
  emits: [],
  flows:['signaling']
}

export const handler: Handlers['WebRTCSignal'] = async (
  req,
  { streams }
) => {
  const { roomId, from, to, signal } = req.body

  await streams.webrtcRoom.send(
    { groupId: roomId },
    {
      type: 'signal',
      data: { from, to, signal },
    }
  )

  return { status: 200, body: { success: true } }
}
