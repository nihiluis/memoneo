import {
  serializeMarkdownNote,
  type MarkdownFileInfo,
  type NoteSyncDevice,
} from "@memoneo/shared"
import * as fs from "fs"
import * as path from "path"

import { md5HashText } from "../../lib/files.js"
import { decryptText, encryptText } from "../../lib/key.js"
import { decodeBase64String, encodeBase64String } from "../base64.js"
import { MemoneoConfig } from "../config.js"
import { MemoneoFileCache } from "../fileCache.js"
import { getFreeFileName } from "./file.js"

interface SyncDeviceConfig {
  key: CryptoKey
  config: MemoneoConfig
  cache: MemoneoFileCache
  saveCache: () => Promise<void>
}

export function createSyncDevice({
  key,
  config,
  cache,
  saveCache,
}: SyncDeviceConfig): NoteSyncDevice {
  const getFilePath = (file: Pick<MarkdownFileInfo, "path" | "fileName">) =>
    path.join(config.baseDirectory, file.path, `${file.fileName}.md`)

  return {
    hashText: md5HashText,

    async encrypt(text) {
      const { ctStr, ivStr } = await encryptText(text, key)
      return {
        body: encodeBase64String(ctStr),
        body_iv: encodeBase64String(ivStr),
      }
    },

    decrypt: note =>
      decryptText(
        decodeBase64String(note.body),
        decodeBase64String(note.body_iv),
        key
      ),

    async createConflictCopy(file, title) {
      const fileName = await getFreeFileName(
        title.replace(/[\\/:*?"<>|\x00-\x1f]/g, " "),
        async name => fs.existsSync(getFilePath({ path: file.path, fileName: name }))
      )
      const text = serializeMarkdownNote(
        // Without an ID, so the next sync uploads it as a new note.
        { id: "", title: fileName, date: new Date().toISOString(), version: 0 },
        file.text
      )
      // "wx" fails instead of replacing a file created in the meantime.
      fs.writeFileSync(getFilePath({ path: file.path, fileName }), text, {
        flag: "wx",
      })
    },

    // Synchronous, to leave a text editor as little time as possible to save
    // between the read and the write.
    async updateFile(file, update) {
      const filePath = getFilePath(file)
      const storedText = fs.existsSync(filePath)
        ? fs.readFileSync(filePath, "utf-8")
        : undefined
      const updated = update(storedText)
      if (updated && storedText !== undefined) {
        fs.writeFileSync(filePath, updated.text)
      }
    },

    // Saved after every note, because a later note can fail and stop the sync.
    async rememberSynced(note, text) {
      cache.updateNoteCacheData(note.id, {
        lastMd5Hash: md5HashText(text.trim()),
        lastSync: note.updated_at,
        lastTitle: note.title,
      })
      await saveCache()
    },
  }
}
