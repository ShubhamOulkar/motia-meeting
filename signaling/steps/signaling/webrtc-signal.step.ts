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
    signal: z.unknown(), // runtime validated below
  }),
  emits: [],
  flows: ['signaling'],
}

// Define the expected signal types
type WebRTCSignal =
  | { sdp: RTCSessionDescriptionInit }
  | { candidate: RTCIceCandidateInit }
  | { candidates: RTCIceCandidateInit[] }

export const handler: Handlers['WebRTCSignal'] = async (
  req,
  { streams },
) => {
  const { roomId, from, to, signal: rawSignal } = req.body

  // Runtime type check
  const signal: WebRTCSignal = (() => {
    if (typeof rawSignal !== 'object' || rawSignal === null) {
      throw new Error('Invalid signal format')
    }
    const s = rawSignal as any
    if ('sdp' in s) return { sdp: s.sdp }
    if ('candidate' in s) return { candidate: s.candidate }
    if ('candidates' in s && Array.isArray(s.candidates))
      return { candidates: s.candidates }
    throw new Error('Invalid signal content')
  })()

  try {
    // Validate sender is in the room
    const members = await streams.roomMembers.getGroup(roomId)
    if (!members.find(m => m.userId === from)) {
      return { status: 403, body: { error: 'Sender not in room' } }
    }

    // Send to target peer
    await streams.roomMembers.send(
      {
        groupId: roomId, // room
        id: to,          // target user
      },
      {
        type: 'signal',
        data: { from, signal },
      },
    )


    console.log(`Signal sent from ${from} to ${to} in room ${roomId}`)
    return { status: 200, body: { success: true } }
  } catch (err) {
    console.error('Failed to process WebRTC signal', err)
    return { status: 500, body: { error: 'Internal server error' } }
  }
}
