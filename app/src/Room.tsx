import {
  useStreamGroup,
  useStreamEventHandler,
} from '@motiadev/stream-client-react'
import { useEffect, useRef } from 'react'
import { useWebRTCMesh } from './useWebRTCMesh'

interface RoomProps {
  roomId: string
  userId: string
  username: string
}

interface RoomMember {
  id: string // required by Motia
  username: string
}

const BASE_URL =
  'https://mjyp5h-e99pxm.shubhamoulkar-6hak571nvv.motia.cloud'

export function Room({ roomId, userId, username }: RoomProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null)

  const { data: members, event } = useStreamGroup<RoomMember>({
    streamName: 'roomMembers',
    groupId: roomId,
  })

  const mesh = useWebRTCMesh(roomId, userId)

  /**
   * Join / Leave room
   */
  useEffect(() => {
    fetch(`${BASE_URL}/room/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId, username }),
    })

    const leaveRoom = () => {
      navigator.sendBeacon(
        `${BASE_URL}/room/leave`,
        JSON.stringify({ roomId, userId }),
      )
    }

    window.addEventListener('beforeunload', leaveRoom)
    window.addEventListener('pagehide', leaveRoom)

    return () => {
      leaveRoom()
      window.removeEventListener('beforeunload', leaveRoom)
      window.removeEventListener('pagehide', leaveRoom)
    }
  }, [roomId, userId, username])


  /**
   * Create offers to existing peers (joining peer only)
   */
  useEffect(() => {
    if (!mesh.localStream) return
    for (const m of members) {
      if (m.id === userId) continue
      if (mesh.peers.current.has(m.id)) continue;

      (async () => {
        const pc = mesh.createPeer(m.id)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)

        await fetch(`${BASE_URL}/room/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId,
            from: userId,
            to: m.id,
            signal: { sdp: offer },
          }),
        })
      })()
    }
  }, [members, mesh, roomId, userId])

  /**
   * Attach local stream
   */
  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /**
   * peer-joined (no-op)
   */
  useStreamEventHandler(
    {
      event,
      type: 'peer-joined',
      listener: ({ userId: peerId }) => {
        if (peerId === userId) return
      },
    },
    [event, userId],
  )

  /**
   * peer-left
   */
  useStreamEventHandler(
    {
      event,
      type: 'peer-left',
      listener: ({ userId: peerId }) => {
        mesh.removePeer(peerId)
      },
    },
    [event, mesh],
  )

  /**
   * WebRTC signaling
   */
  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, to, signal }) => {
        if (to !== userId) return

        let pc = mesh.peers.current.get(from)
        if (!pc) pc = mesh.createPeer(from)

        if (signal.sdp) {
          await pc.setRemoteDescription(signal.sdp)

          if (signal.sdp.type === 'offer') {
            if (!mesh.localStream) {
              console.warn('Local stream not ready, delaying answer')
              return
            }

            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)

            await fetch(`${BASE_URL}/room/signal`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                roomId,
                from: userId,
                to: from,
                signal: { sdp: answer },
              }),
            })
          }
        }

        if (signal.candidate) {
          await pc.addIceCandidate(signal.candidate)
        }
      },
    },
    [event, mesh, roomId, userId],
  )

  /**
   * UI
   */
  return (
    <>
      <video ref={localVideoRef} autoPlay muted playsInline />

      {mesh.remoteStreams.map(r => (
        <video
          key={r.userId}
          autoPlay
          playsInline
          ref={el => {
            if (el) el.srcObject = r.stream
          }}
        />
      ))}
    </>
  )
}
