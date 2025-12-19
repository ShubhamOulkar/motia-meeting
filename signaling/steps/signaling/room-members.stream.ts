import { StreamConfig } from 'motia'
import { z } from 'zod'

const roomMemberSchema = z.object({
  id: z.string(),        // REQUIRED
  userId: z.string(),
  username: z.string(),
})

export const config: StreamConfig = {
  name: 'roomMembers',
  schema: roomMemberSchema,
  baseConfig: {
    storageType: 'default',
  },
}
