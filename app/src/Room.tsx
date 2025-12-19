import { useStreamGroup, useStreamEventHandler } from '@motiadev/stream-client-react'
import { useEffect, useRef } from 'react'
import { useWebRTCMesh } from './useWebRTCMesh'

interface RoomProps {
  roomId: string
  userId: string
  username: string
}

// Type for members in the room
interface RoomMember {
  id: string 
  userId: string
  username: string
}

export function Room({ roomId, userId, username }: RoomProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null)

  /**
   * Subscribe to room members
   */
  const { data: members, event } = useStreamGroup<RoomMember>({
    streamName: 'roomMembers',
    groupId: roomId,
  })

  const mesh = useWebRTCMesh(roomId, userId)

  /**
   * JOIN room + create offers to existing peers
   */
  useEffect(() => {
    let active = true

    ;(async () => {
      // join room
      await fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, userId, username }),
      })

      if (!active) return

      // create offers to existing members
      for (const m of members) {
        if (m.userId === userId) continue

        const pc = mesh.createPeer(m.userId, true)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)

        await fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId,
            from: userId,
            to: m.id,
            signal: { sdp: offer },
          }),
        })
      }
    })()

    return () => {
      active = false
      fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId, userId }),
      })
    }
  }, [roomId, userId, username, members, mesh])

  /**
   * Attach local stream to video
   */
  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /**
   * Handle peer joined
   */
  useStreamEventHandler(
    {
      event,
      type: 'peer-joined',
      listener: async ({ userId: peerId }) => {
        if (peerId === userId) return

        const pc = mesh.createPeer(peerId, true)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)

        await fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId,
            from: userId,
            to: peerId,
            signal: { sdp: offer },
          }),
        })
      },
    },
    [event, mesh],
  )

  /**
   * Handle peer left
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
   * Handle WebRTC signaling
   */
  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, to, signal }) => {
        if (to !== userId) return

        let pc = mesh.peers.current.get(from)
        if (!pc) pc = mesh.createPeer(from, false)

        if (signal.sdp) {
          await pc.setRemoteDescription(signal.sdp)

          if (signal.sdp.type === 'offer') {
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)

            await fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/signal', {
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
    [event, mesh],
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
