import { ApiRouteConfig, Handlers } from 'motia'
import { z } from 'zod'

export const config: ApiRouteConfig = {
  type: 'api',
  name: 'JoinRoom',
  method: 'POST',
  path: '/room/join',
  bodySchema: z.object({
    roomId: z.string(),
    userId: z.string(),
    username: z.string(),
  }),
  emits: [],
  flows:['signaling']
}

export const handler: Handlers['JoinRoom'] = async (
  req,
  { streams }
) => {
  const { roomId, userId, username } = req.body

  const members = await streams.roomMembers.getGroup(roomId)

  if (members.length >= 5) {
    return {
      status: 403,
      body: { error: 'Room is full (max 5 users)' },
    }
  }

  await streams.roomMembers.set(roomId, userId, {
    id: userId, 
    userId,
    username,
    // joinedAt: new Date().toISOString(),
  })

  await streams.webrtcRoom.send(
    { groupId: roomId },
    {
      type: 'peer-joined',
      data: { userId, username },
    }
  )

  return { status: 200, body: { success: true } }
}
