import { ApiRouteConfig, Handlers } from 'motia'
import twilio from 'twilio'

export const config: ApiRouteConfig = {
    type: 'api',
    name: 'GetTwilioTurnToken',
    method: 'GET',
    path: '/webrtc/turn',
    emits: [],
    flows: ['signaling'],
}

export const handler: Handlers['GetTwilioTurnToken'] = async () => {

    const accountSid = process.env.TWILIO_ACCOUNT_SID
    const authToken = process.env.TWILIO_AUTH_TOKEN

    if (!accountSid || !authToken) {
        throw new Error(
            'Missing TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN environment variables',
        )
    }

    const client = twilio(accountSid, authToken)
    const token = await client.tokens.create()

    return {
        status: 200, body: {
            iceServers: token.iceServers,
        },
    }
}
