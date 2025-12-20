import { useEffect, useRef, useState } from 'react'

const BASE_URL =
  'https://mjyp5h-e99pxm.shubhamoulkar-6hak571nvv.motia.cloud'

export function useWebRTCMesh(roomId: string, userId: string) {
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map())
  const pendingCandidates = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())

  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<{ userId: string; stream: MediaStream }[]>([])

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then(setLocalStream)
      .catch(err => console.error('Failed to get local media', err))

    return () => {
      peers.current.forEach(pc => pc.close())
      peers.current.clear()
      pendingCandidates.current.clear()
    }
  }, [])

  const createPeer = (peerId: string) => {
    if (peers.current.has(peerId)) return peers.current.get(peerId)!

    if (!localStream) throw new Error('Local stream not ready')

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    // Add local tracks
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream))

    // Remote track handling
    pc.ontrack = e => {
      setRemoteStreams(prev =>
        prev.some(p => p.userId === peerId)
          ? prev
          : [...prev, { userId: peerId, stream: e.streams[0] }],
      )
    }

    // ICE candidate batching
    const iceQueue: RTCIceCandidateInit[] = []
    let iceTimeout: number | null = null

    pc.onicecandidate = e => {
      if (!e.candidate) return
      iceQueue.push(e.candidate)

      if (iceTimeout) return
      iceTimeout = setTimeout(async () => {
        try {
          await fetch(`${BASE_URL}/room/signal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roomId,
              from: userId,
              to: peerId,
              signal: { candidates: iceQueue.splice(0) },
            }),
          })
        } catch (err) {
          console.error('Failed to send ICE candidates', err)
        } finally {
          iceTimeout = null
        }
      }, 50)
    }

    pc.onconnectionstatechange = () => {
      console.log(`Peer ${peerId} connection state:`, pc.connectionState)
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        removePeer(peerId)
      }
    }

    peers.current.set(peerId, pc)
    return pc
  }

  const removePeer = (peerId: string) => {
    peers.current.get(peerId)?.close()
    peers.current.delete(peerId)
    pendingCandidates.current.delete(peerId)
    setRemoteStreams(prev => prev.filter(p => p.userId !== peerId))
  }

  return {
    localStream,
    remoteStreams,
    peers,
    pendingCandidates,
    createPeer,
    removePeer,
  }
}
