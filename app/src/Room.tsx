import {
  useStreamGroup,
  useStreamEventHandler,
} from '@motiadev/stream-client-react'
import { useEffect, useRef, useState } from 'react'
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
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)

  const localVideoRef = useRef<HTMLVideoElement>(null)

  const { data: members, event } = useStreamGroup<RoomMember>({
    streamName: 'roomMembers',
    groupId: roomId,
  })

  const mesh = useWebRTCMesh(roomId, userId)

  /* ---------------- JOIN / LEAVE ---------------- */

  useStreamReadyEffect(event, () => {
    console.log('[ROOM] joining')

    fetch(`${BASE_URL}/room/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId, username }),
    })

    const leave = () => {
      console.log('[ROOM] leaving')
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

  /* ---------------- OFFER CREATION ---------------- */

  useEffect(() => {
    if (!mesh.localStream) return

    for (const m of members) {
      if (m.id === userId) continue
      if (mesh.peers.current.has(m.id)) continue

      const isOfferer = userId.localeCompare(m.id) < 0
      if (!isOfferer) continue

        ; (async () => {
          const pc = mesh.createPeer(m.id)

          // 🔥 reset ICE generation
          mesh.pendingCandidates.current.delete(m.id)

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

  /* ---------------- LOCAL VIDEO ---------------- */

  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /* ---------------- PEER LEFT ---------------- */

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

  /* ---------------- SIGNAL HANDLING (FIXED) ---------------- */

  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, signal }) => {
        const pc = mesh.peers.current.get(from)
        if (!pc) return

        /* ----- SDP ----- */
        if (signal?.sdp) {
          const desc = signal.sdp

          if (
            desc.type === 'answer' &&
            pc.signalingState !== 'have-local-offer'
          ) return

          if (
            desc.type === 'offer' &&
            pc.signalingState !== 'stable'
          ) return

          // 🔥 new SDP = new ICE generation
          mesh.pendingCandidates.current.delete(from)

          await pc.setRemoteDescription(desc)

          if (desc.type === 'offer') {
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

        /* ----- ICE (UNIFIED + SAFE) ----- */
        const candidates: RTCIceCandidateInit[] = []
        if (signal?.candidate) candidates.push(signal.candidate)
        if (signal?.candidates)
          candidates.push(...signal.candidates)

        if (!candidates.length) return

        if (!pc.remoteDescription) {
          const q =
            mesh.pendingCandidates.current.get(from) ?? []
          q.push(...candidates)
          mesh.pendingCandidates.current.set(from, q)
          return
        }

        for (const c of candidates) {
          try {
            await pc.addIceCandidate(c)
          } catch { }
        }
      },
    },
    [event, mesh, roomId, userId],
  )

  /* ---------------- CONTROLS ---------------- */

  const toggleMic = () => {
    const next = !micOn
    setMicOn(next)
    mesh.toggleAudio(next)
  }

  const toggleCam = () => {
    const next = !camOn
    setCamOn(next)
    mesh.toggleVideo(next)
  }

  const leaveRoom = () => {
    mesh.stopAllTracks()
    fetch(`${BASE_URL}/room/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId }),
    })
    window.location.reload()
  }

  /* ---------------- UI ---------------- */

  return (
    <div className="room">
      <div className="video-grid">
        {mesh.remoteStreams.map(r => {
          const member = members.find(m => m.id === r.userId)
          if (member?.username === username) return null

          return (
            <div key={r.userId} className="video-tile">
              <video
                autoPlay
                playsInline
                ref={el => { if (el) el.srcObject = r.stream }}
              />
              <div className="name-overlay">
                {member?.username ?? 'Unknown'}
              </div>
            </div>
          )
        })}
      </div>

      <div className="controls">
        <button onClick={toggleMic}>
          {micOn ? 'Mute' : 'Unmute'}
        </button>
        <button onClick={toggleCam}>
          {camOn ? 'Camera Off' : 'Camera On'}
        </button>
        <button onClick={leaveRoom}>Leave</button>
      </div>

      <div className="local-wrapper">
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          className="local-video"
        />
        <div className="name-overlay">{username}</div>
      </div>
    </div>
  )
}
