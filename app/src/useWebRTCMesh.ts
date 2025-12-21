import { useEffect, useRef, useState } from 'react'
import { API_URL } from './constants'

const BASE_URL = API_URL

export function useWebRTCMesh(roomId: string, userId: string) {
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map())
  const pendingCandidates = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<
    { userId: string; stream: MediaStream }[]
  >([])

  const [iceServers, setIceServers] = useState<RTCIceServer[] | null>(null)

  /* -------------------------------------------------- */
  /* Media */
  /* -------------------------------------------------- */
  useEffect(() => {
    console.log('[MEDIA] requesting camera')
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then(setLocalStream)
      .catch(err => console.error('[MEDIA] error', err))
  }, [])

  /* -------------------------------------------------- */
  /* Fetch Twilio TURN servers ONCE per session */
  /* -------------------------------------------------- */
  useEffect(() => {
    fetch(`${BASE_URL}/webrtc/turn`)
      .then(r => r.json())
      .then(data => {
        console.log('[ICE] Twilio servers loaded')
        setIceServers(data.iceServers)
      })
      .catch(err => {
        console.error('[ICE] failed to load TURN servers', err)
      })
  }, [])

  /* -------------------------------------------------- */
  /* Peer creation */
  /* -------------------------------------------------- */
  const createPeer = (peerId: string) => {
    const existing = peers.current.get(peerId)
    if (existing && existing.connectionState !== 'closed') {
      return existing
    }

    if (!iceServers) {
      console.warn('[PC] ICE servers not ready yet')
      return
    }

    console.log('[PC] create', peerId)

    const pc = new RTCPeerConnection({
      iceServers,
    })

    // Add local tracks
    localStream?.getTracks().forEach(track =>
      pc.addTrack(track, localStream),
    )

    pc.ontrack = e => {
      console.log('[TRACK]', peerId)
      setRemoteStreams(prev =>
        prev.some(p => p.userId === peerId)
          ? prev
          : [...prev, { userId: peerId, stream: e.streams[0] }],
      )
    }

    pc.onicecandidate = e => {
      if (!e.candidate) return

      console.log('[ICE → SEND]', peerId)

      fetch(`${BASE_URL}/room/signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomId,
          from: userId,
          to: peerId,
          signal: { candidate: e.candidate },
        }),
      })
    }

    peers.current.set(peerId, pc)
    return pc
  }

  /* -------------------------------------------------- */
  /* Cleanup */
  /* -------------------------------------------------- */
  const removePeer = (peerId: string) => {
    console.log('[PC] remove', peerId)
    peers.current.get(peerId)?.close()
    peers.current.delete(peerId)
    pendingCandidates.current.delete(peerId)
    setRemoteStreams(p => p.filter(s => s.userId !== peerId))
  }

  /* -------------------------------------------------- */
  /* Controls */
  /* -------------------------------------------------- */
  const toggleAudio = (enabled: boolean) =>
    localStream?.getAudioTracks().forEach(t => (t.enabled = enabled))

  const toggleVideo = (enabled: boolean) =>
    localStream?.getVideoTracks().forEach(t => (t.enabled = enabled))

  const stopAllTracks = () =>
    localStream?.getTracks().forEach(t => t.stop())

  return {
    localStream,
    remoteStreams,
    peers,
    pendingCandidates,
    createPeer,
    removePeer,
    toggleAudio,
    toggleVideo,
    stopAllTracks,
  }
}
