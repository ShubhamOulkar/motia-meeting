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

  /* -------------------------------------------------- */
  /* GLOBAL STREAM LOGGER                  */
  /* -------------------------------------------------- */
  useStreamEventHandler(
    {
      event,
      type: '*',
      listener: e => {
        console.log('[STREAM EVENT]', e.type, e.data)
      },
    },
    [event],
  )

  /* -------------------------------------------------- */
  /* JOIN / LEAVE                                       */
  /* -------------------------------------------------- */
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

  /* -------------------------------------------------- */
  /* OFFER CREATION (TIE BREAKER)                        */
  /* -------------------------------------------------- */
  useEffect(() => {
    if (!mesh.localStream) return

    for (const m of members) {
      if (m.id === userId) continue
      if (mesh.peers.current.has(m.id)) continue

      const isOfferer = userId.localeCompare(m.id) < 0
      if (!isOfferer) continue

        ; (async () => {
          console.log('[OFFER] creating for', m.id)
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

          console.log('[OFFER] sent to', m.id)
        })()
    }
  }, [members, mesh, roomId, userId])

  /* -------------------------------------------------- */
  /* LOCAL VIDEO                                        */
  /* -------------------------------------------------- */
  useEffect(() => {
    if (mesh.localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = mesh.localStream
    }
  }, [mesh.localStream])

  /* -------------------------------------------------- */
  /* PEER LEFT                                          */
  /* -------------------------------------------------- */
  useStreamEventHandler(
    {
      event,
      type: 'peer-left',
      listener: ({ userId: peerId }) => {
        console.log('[PEER LEFT]', peerId)
        mesh.removePeer(peerId)
      },
    },
    [event, mesh],
  )

  /* -------------------------------------------------- */
  /* SIGNAL HANDLING                                    */
  /* -------------------------------------------------- */
  useStreamEventHandler(
    {
      event,
      type: 'signal',
      listener: async ({ from, signal }) => {
        console.log('[SIGNAL RECEIVED]', from, signal)

        let pc = mesh.peers.current.get(from)
        if (!pc) {
          console.log('[PC] creating for', from)
          pc = mesh.createPeer(from)
        }

        // SDP
        if (signal?.sdp) {
          console.log('[SDP]', signal.sdp.type, 'from', from)
          await pc.setRemoteDescription(signal.sdp)

          const queued = mesh.pendingCandidates.current.get(from)
          if (queued) {
            console.log('[ICE] flushing', queued.length)
            for (const c of queued) await pc.addIceCandidate(c)
            mesh.pendingCandidates.current.delete(from)
          }

          if (signal.sdp.type === 'offer') {
            console.log('[ANSWER] creating for', from)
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

            console.log('[ANSWER] sent to', from)
          }
        }

        // SINGLE ICE
        if (signal?.candidate) {
          console.log('[ICE RECEIVED]', from)
          if (pc.remoteDescription) {
            await pc.addIceCandidate(signal.candidate)
            console.log('[ICE ADDED]')
          } else {
            const q =
              mesh.pendingCandidates.current.get(from) ?? []
            q.push(signal.candidate)
            mesh.pendingCandidates.current.set(from, q)
            console.log('[ICE QUEUED]')
          }
        }

        // BATCHED ICE
        if (signal?.candidates) {
          console.log('[ICE BATCH]', signal.candidates.length)
          const q =
            mesh.pendingCandidates.current.get(from) ?? []
          q.push(...signal.candidates)
          mesh.pendingCandidates.current.set(from, q)

          if (pc.remoteDescription) {
            for (const c of q) await pc.addIceCandidate(c)
            mesh.pendingCandidates.current.delete(from)
            console.log('[ICE BATCH FLUSHED]')
          }
        }
      },
    },
    [event, mesh, roomId, userId],
  )

  const count = mesh.remoteStreams.length + 1
  const cols =
    count <= 1 ? 1 :
      count <= 4 ? 2 :
        count <= 9 ? 3 :
          4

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
    console.log('[ROOM] leaving manually')

    mesh.stopAllTracks()

    fetch(`${BASE_URL}/room/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId, userId }),
    })

    window.location.reload()
  }

  /* -------------------------------------------------- */
  /* UI                                                 */
  /* -------------------------------------------------- */
  return (
    <div className="room">
      <p>{roomId}</p>
      <div className="stage">
        <div className={`video-grid cols-${cols}`}>
          {mesh.remoteStreams.map(r => {
            const member = members.find(m => m.id === r.userId)

            if(member?.username === username) return

            return (
              <div key={r.userId} className="video-tile">
                <video
                  autoPlay
                  playsInline
                  ref={el => {
                    if (el) el.srcObject = r.stream
                  }}
                />

                <div className="name-overlay">
                  {member?.username ?? 'Unknown'}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="controls">
        <button onClick={toggleMic}>
          {micOn ? 'Mute' : 'Unmute'}
        </button>

        <button onClick={toggleCam}>
          {camOn ? 'Camera Off' : 'Camera On'}
        </button>

        <button className="leave" onClick={leaveRoom}>
          Leave
        </button>
      </div>

      {/* Local floating */}
      <div className="local-wrapper">
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className="local-video"
        />
        <div className="name-overlay">{username}</div>
      </div>
    </div>
  )
}
