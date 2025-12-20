import { useEffect, useRef, useState } from 'react'

const BASE_URL =
  'https://mjyp5h-e99pxm.shubhamoulkar-6hak571nvv.motia.cloud'

export function useWebRTCMesh(roomId: string, userId: string) {
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map())
  const pendingCandidates = useRef<Map<string, RTCIceCandidateInit[]>>(
    new Map(),
  )

  const [localStream, setLocalStream] =
    useState<MediaStream | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<
    { userId: string; stream: MediaStream }[]
  >([])

  useEffect(() => {
    console.log('[MEDIA] requesting camera')
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then(stream => {
        console.log('[MEDIA] acquired')
        setLocalStream(stream)
      })
  }, [])

  const createPeer = (peerId: string) => {
    if (peers.current.has(peerId))
      return peers.current.get(peerId)!

    console.log('[PC] create', peerId)

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    localStream!.getTracks().forEach(t =>
      pc.addTrack(t, localStream!),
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

    pc.onconnectionstatechange = () => {
      console.log(
        '[PC STATE]',
        peerId,
        pc.connectionState,
      )
    }

    peers.current.set(peerId, pc)
    return pc
  }

  const removePeer = (peerId: string) => {
    console.log('[PC] remove', peerId)
    peers.current.get(peerId)?.close()
    peers.current.delete(peerId)
    pendingCandidates.current.delete(peerId)
    setRemoteStreams(prev =>
      prev.filter(p => p.userId !== peerId),
    )
  }

  const toggleAudio = (enabled: boolean) => {
    localStream?.getAudioTracks().forEach(t => {
      t.enabled = enabled
    })
  }

  const toggleVideo = (enabled: boolean) => {
    localStream?.getVideoTracks().forEach(t => {
      t.enabled = enabled
    })
  }

  const stopAllTracks = () => {
    localStream?.getTracks().forEach(t => t.stop())
  }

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
