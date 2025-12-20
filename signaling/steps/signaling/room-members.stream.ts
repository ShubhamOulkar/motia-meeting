// room-members.stream.ts
import { StreamConfig } from 'motia'
import { z } from 'zod'

export const roomMemberSchema = z.object({
  id: z.string(),        // REQUIRED by Motia (maps to stream item id)
  userId: z.string(),    // semantic clarity
  username: z.string(),
  joinedAt: z.string().optional(),
})

export const config: StreamConfig = {
  name: 'roomMembers',
  schema: roomMemberSchema,
  baseConfig: {
    storageType: 'default',
  },
}
