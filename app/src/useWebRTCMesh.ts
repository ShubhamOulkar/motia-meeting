import { useEffect, useRef, useState } from 'react'

export function useWebRTCMesh(roomId: string, userId: string) {
  const peers = useRef<Map<string, RTCPeerConnection>>(new Map())
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStreams, setRemoteStreams] = useState<
    { userId: string; stream: MediaStream }[]
  >([])

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: true })
      .then(setLocalStream)

    return () => {
      peers.current.forEach(pc => pc.close())
      peers.current.clear()
    }
  }, [])

  const createPeer = (peerId: string, initiator: boolean) => {
    if (!localStream) throw new Error('Local stream not ready')

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    })

    localStream.getTracks().forEach(track =>
      pc.addTrack(track, localStream),
    )

    pc.ontrack = e => {
      setRemoteStreams(prev =>
        prev.some(p => p.userId === peerId)
          ? prev
          : [...prev, { userId: peerId, stream: e.streams[0] }],
      )
    }

    pc.onicecandidate = e => {
      if (e.candidate) {
        fetch('https://mjyp5h-wqs9qq.shubhamoulkar-6hak571nvv.motia.cloud/room/signal', {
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
    }

    peers.current.set(peerId, pc)
    return pc
  }

  const removePeer = (peerId: string) => {
    peers.current.get(peerId)?.close()
    peers.current.delete(peerId)
    setRemoteStreams(prev => prev.filter(p => p.userId !== peerId))
  }

  return {
    localStream,
    remoteStreams,
    peers,
    createPeer,
    removePeer,
  }
}
