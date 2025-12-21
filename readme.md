# Motia Meeting - Peer-to-Peer Video Calling

Motia Meeting is a real-time **peer-to-peer video calling** application built using [Motia](https://motia.dev) and WebRTC. It allows multiple users to join a room and communicate through video and audio with minimal latency.  

This project demonstrates a simple yet powerful setup for building P2P video chat apps with Motia.

## Table of Contents

- [Motia Meeting – Peer-to-Peer Video Calling](#motia-meeting---peer-to-peer-video-calling)
- [Features](#features)
- [Demo](#demo)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Installation Steps](#installation-steps)
- [Usage](#usage)
- [Motia Workbench](#motia-workbench)
- [Signaling Architecture](#signaling-architecture)
- [How Motia Solves Real-Time Signaling?](#how-motia-solves-real-time-signaling)
- [Motia APIs Used](#motia-apis-used)
  - [Join Room (`POST /room/join`)](#join-room-post-roomjoin)
  - [WebRTC Signaling (`POST /room/signal`)](#webrtc-signaling-post-roomsignal)
  - [Leave Room (`POST /room/leave`)](#leave-room-post-roomleave)
- [Demo video](https://youtu.be/XKELKBHOujA)


## Features

- ✅ Peer-to-peer video and audio streaming  
- ✅ Multi-user room support (up to 2 users per room)  
- ✅ Real-time updates with Motia streams  
- ✅ Responsive and minimal UI  
- ✅ Local and remote video feed handling  

## Demo

 https://motia-meeting.netlify.app/  

### Tech stack
- WebRTC
- React 
- Motia as signaling server

## Project structure

```
motia-meeting/
│
├─ app/                  # React frontend application
├─ signaling/            # Motia signaling server
├─ .env                  # Environment variables for API keys, configs
└─ README.md             # Project documentation

```

### Installation Steps

1. Clone the repository:

```bash
git clone https://github.com/ShubhamOulkar/motia-meeting.git
cd motia-meeting
```

2. Install app dependencies
```
cd app
pnpm install
``` 
3. Create environment variables

4. Run client
```
pnpm dev
```

5. Install motia signaling server dependencies
```
cd signaling
pnpm install
```
6. Run motia
```
pnpm dev 
```

## Usage

1. Enter a Room ID and Username.

2. Click Join Room to start the video call.

3. If another user joins the same Room ID, the video call starts automatically.

## Motia Workbench
![](/docs/Workbench.png)

## Signaling Architecture
![](/docs/arch.png)

## How motia solves real-time signaling?

Signaling is the most complex part of a real-time video calling system because it involves User presence tracking, Room membership validation, Offer / Answer exchange, ICE candidate forwarding, Handling joins, leaves, and reconnects in real time.

Motia simplifies this complexity by acting as a real-time signaling backbone with a clean, event-driven architecture.

Instead of managing WebSocket servers, Custom message routing, In-memory room state, Race conditions during join/leave. Motia provides structured APIs, streams, and state management out of the box.

## Motia APIs Used

1. Join Room (POST /room/join)

    This API is responsible for:

- Creating or validating a room

- Limiting the room to maximum two users

- Broadcasting a user-joined event to the existing peer


2. WebRTC Signaling (POST /room/signal) 

    This is the core signaling endpoint.

    It handles:

- SDP offers

- SDP answers

- ICE candidates


3. Leave Room (POST /room/leave)

    This API ensures clean disconnection:

- Removes the user from room state

- Notifies the remaining peer

- Prevents stale connections

> Note: You might get error WebRTC: ICE failed, add a TURN server and see about:webrtc for more details. I recommend to use TURN server sevice from twilio.