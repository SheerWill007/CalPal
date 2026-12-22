import { randomBytes } from 'node:crypto'
import { generateVAPIDKeys } from 'web-push'

/** Prints fresh secrets for a new deployment. Changing the VAPID pair later disconnects every device. */
const v = generateVAPIDKeys()
console.log(`BETTER_AUTH_SECRET=${randomBytes(32).toString('hex')}\nVAPID_PUBLIC_KEY=${v.publicKey}\nVAPID_PRIVATE_KEY=${v.privateKey}`)
