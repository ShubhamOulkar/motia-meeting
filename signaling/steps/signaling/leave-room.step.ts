import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'LeaveRoom',
  method: 'POST',
  path: '/room/leave',
  bodySchema: z.object({
    roomId: z.string(),
    userId: z.string(),
  }),
  emits: [],
  flows:['signaling']
}

export const handler: Handlers['LeaveRoom'] = async (
  req,
  { streams }
) => {
  const { roomId, userId } = req.body

  await streams.roomMembers.delete(roomId, userId)

  await streams.webrtcRoom.send(
    { groupId: roomId },
    {
      type: 'peer-left',
      data: { userId },
    }
  )

  return { status: 200, body: { success: true } }
}
