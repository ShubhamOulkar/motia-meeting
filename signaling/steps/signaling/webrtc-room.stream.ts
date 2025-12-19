// steps/webrtc-room.stream.ts
import { StreamConfig } from 'motia'
import { z } from 'zod'

export const config: StreamConfig = {
  name: 'webrtcRoom',
  schema: z.object(),
  baseConfig: { storageType: 'default' }
}
