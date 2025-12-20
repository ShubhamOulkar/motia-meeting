import { useStreamGroup, useStreamEventHandler } from '@motiadev/stream-client-react'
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

  /* Join / Leave */
  useStreamReadyEffect(event, () => {
    fetch(`${BASE_URL}/room/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId, username }),
    }).catch(err => console.error('Failed to join room', err))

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

  /* Offer creation (tie-breaker) */
  useEffect(() => {
    if (!mesh.localStream) return

    for (const m of members) {
      if (m.id === userId || mesh.peers.current.has(m.id)) continue

      const isOfferer = userId.localeCompare(m.id) < 0
      if (!isOfferer) continue

      ;(async () => {
        const pc = mesh.createPeer(m.id)
        try {
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          await fetch(`${BASE_URL}/room/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ roomId, from: userId, to: m.id, signal: { sdp: offer } }),
          })
        } catch (err) {
          console.error('Failed to create/send offer', err)
        }
      })()
    }
  }, [members, mesh, roomId, userId])

  /* Attach local stream */
  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /* Peer left cleanup */
  useStreamEventHandler(
    { event, type: 'peer-left', listener: ({ userId: peerId }) => mesh.removePeer(peerId) },
    [event, mesh],
  )

  /* WebRTC signaling (type-safe) */
  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, signal: rawSignal }) => {
        let pc = mesh.peers.current.get(from)
        if (!pc) pc = mesh.createPeer(from)

        type WebRTCSignal =
          | { sdp: RTCSessionDescriptionInit }
          | { candidate: RTCIceCandidateInit }
          | { candidates: RTCIceCandidateInit[] }

        const signal: WebRTCSignal | null =
          typeof rawSignal === 'object' && rawSignal !== null ? (rawSignal as WebRTCSignal) : null

        if (!signal) return console.warn('Invalid signal from', from)

        try {
          // SDP
          if ('sdp' in signal) {
            await pc.setRemoteDescription(signal.sdp)
            const queued = mesh.pendingCandidates.current.get(from)
            if (queued) for (const c of queued) await pc.addIceCandidate(c)
            mesh.pendingCandidates.current.delete(from)

            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer()
              await pc.setLocalDescription(answer)
              await fetch(`${BASE_URL}/room/signal`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ roomId, from: userId, to: from, signal: { sdp: answer } }),
              })
            }
          }

          // Single ICE candidate
          if ('candidate' in signal) {
            if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate)
            else {
              const q = mesh.pendingCandidates.current.get(from) ?? []
              q.push(signal.candidate)
              mesh.pendingCandidates.current.set(from, q)
            }
          }

          // Batched ICE candidates
          if ('candidates' in signal && Array.isArray(signal.candidates)) {
            const q = mesh.pendingCandidates.current.get(from) ?? []
            for (const c of signal.candidates) q.push(c)
            mesh.pendingCandidates.current.set(from, q)
            if (pc.remoteDescription) {
              const queued = mesh.pendingCandidates.current.get(from)
              if (queued) {
                for (const c of queued) await pc.addIceCandidate(c)
                mesh.pendingCandidates.current.delete(from)
              }
            }
          }
        } catch (err) {
          console.error('Error handling signal from', from, err)
        }
      },
    },
    [event, mesh, roomId, userId],
  )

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
