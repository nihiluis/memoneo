// Same object as node:crypto webcrypto, typed with the global CryptoKey.
export const crypto = globalThis.crypto

import { v4 as generateUuid } from "uuid"

import { ux as cliUx } from "@oclif/core"

export { cliUx, generateUuid }
