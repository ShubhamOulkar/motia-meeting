import {
  useStreamGroup,
  useStreamEventHandler,
} from '@motiadev/stream-client-react'
import { useEffect, useRef } from 'react'
import { useWebRTCMesh } from './useWebRTCMesh'
import { useStreamReadyEffect } from './useStreamReadyEffect'

interface RoomProps {
  roomId: string
  userId: string
  username: string
}

interface RoomMember {
  id: string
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

  /* -------------------------------- Join / Leave -------------------------------- */

  useStreamReadyEffect(event, () => {
    fetch(`${BASE_URL}/room/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId, username }),
    })

    const leave = () => {
      navigator.sendBeacon(
        `${BASE_URL}/room/leave`,
        JSON.stringify({ roomId, userId }),
      )
    }

    window.addEventListener('beforeunload', leave)
    window.addEventListener('pagehide', leave)

    return () => {
      leave()
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('pagehide', leave)
    }
  }, [roomId, userId, username])


  /* ------------------------- Offer creation (one side only) ------------------------- */

  useEffect(() => {
    if (!mesh.localStream) return

    for (const m of members) {
      if (m.id === userId) continue
      if (mesh.peers.current.has(m.id)) continue

      // Prevent offer collision
      const isOfferer = userId > m.id
      if (!isOfferer) continue

        ; (async () => {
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

  /* ------------------------------ Attach local stream ------------------------------ */

  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /* ------------------------------ Peer left cleanup ------------------------------ */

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

  /* ------------------------------- WebRTC signaling ------------------------------- */

  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, to, signal }) => {
        if (to !== userId) return

        let pc = mesh.peers.current.get(from)
        if (!pc) pc = mesh.createPeer(from)

        // SDP
        if (signal.sdp) {
          await pc.setRemoteDescription(signal.sdp)

          // Flush queued ICE
          const queued = mesh.pendingCandidates.current.get(from)
          if (queued) {
            for (const c of queued) {
              await pc.addIceCandidate(c)
            }
            mesh.pendingCandidates.current.delete(from)
          }

          // Answer
          if (signal.sdp.type === 'offer') {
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

        // ICE
        if (signal.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(signal.candidate)
          } else {
            const q =
              mesh.pendingCandidates.current.get(from) ?? []
            q.push(signal.candidate)
            mesh.pendingCandidates.current.set(from, q)
          }
        }
      },
    },
    [event, mesh, roomId, userId],
  )

  /* ----------------------------------- UI ----------------------------------- */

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
