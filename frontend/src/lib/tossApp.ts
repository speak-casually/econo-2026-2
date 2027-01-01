// The appName registered in the Apps in Toss console. It cannot change after registration and is part of every
// intoss:// link.
export const APP_NAME = 'eveday'

// The send code of the gift-open push in the console; send-open-push on the server sends with the same one.
export const PUSH_TEMPLATE = 'eveday-gift-open'

// Off until the console approves that message: before then asking for consent fails. Turning it on needs a new bundle.
export const PUSH_READY: boolean = false
