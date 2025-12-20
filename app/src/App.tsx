import { useState } from 'react'
import { Room } from './Room'

export function App() {
  const [roomId, setRoomId] = useState('')
  const [username, setUsername] = useState('')
  const [joined, setJoined] = useState(false)

  const [userId] = useState(() => crypto.randomUUID())

  if (joined) {
    return (
      <Room
        roomId={roomId}
        userId={userId}
        username={username}
      />
    )
  }

  return (
    <div className="join-page">
      <div className="join-card">
        <h2>Join Room</h2>

        <input
          placeholder="Room ID"
          value={roomId}
          onChange={e => setRoomId(e.target.value)}
        />

        <input
          placeholder="Username"
          value={username}
          onChange={e => setUsername(e.target.value)}
        />

        <button
          disabled={!roomId || !username}
          onClick={() => setJoined(true)}
        >
          Join
        </button>
      </div>
    </div>
  )
}
