// CON-272, CON-276: windchill-reminder.json and the guide's pictures (windchill-guide/<hash>.jpg) in the Git data
// repository. Loaded on demand. Read by everyone with Git storage; written only with the right to import Windchill
// exports, never in View as or with the sample.
import { assertCanImportWindchill, assertCanManageBroadcasts } from './accessSave'
import { broadcastPictures, broadcastsFile, emptyBroadcasts, parseBroadcasts } from './broadcasts'
import { deleteFile, fileSha, readBinaryFile, siblingConfig, writeBinaryFile, type GitConfig } from './gitStorage'
import { isPictureName, pictureName } from './guideSteps'
import { emptyReminder, guideFolder, mergeReminderText, parseReminder, picturesOf, reminderFile } from './windchillReminder'
import type { GitTracking } from './useGitTracking'
import type { GitSaveQueue } from './useGitSaveQueue'

export const maxPictureBytes = 2_000_000
const isJpeg = (bytes: Uint8Array) => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff

export function windchillGuideStore({ config, token, isSample, trackRead, queueText }: { config: GitConfig; token: string; isSample: boolean } & Pick<GitTracking, 'trackRead'> & Pick<GitSaveQueue, 'queueText'>) {
  const target = siblingConfig(config, reminderFile)
  const picture = (name: string) => { if (!isPictureName(name)) throw new Error('Not a picture of the Windchill guide.'); return siblingConfig(config, `${guideFolder}/${name}`) }
  const noSample = () => { if (isSample) throw new Error('Synthetic sample data is loaded. Saving to Git is disabled.') }
  const check = () => { noSample(); assertCanImportWindchill() }
  // BRD-43: a picture also belongs to a reminder a person with the right to manage reminders adds.
  const checkPicture = () => { noSample(); try { assertCanImportWindchill() } catch { assertCanManageBroadcasts() } }
  return {
    read: () => trackRead(target, token),
    save: (text: string, message: string) => { check(); return queueText(target, token, text, message, mergeReminderText) },
    readPicture: async (name: string) => {
      const bytes = await readBinaryFile(picture(name), token)
      if (!bytes || !isJpeg(bytes) || bytes.length > maxPictureBytes) throw new Error('This picture is not in Git or cannot be shown.')
      return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
    },
    savePicture: async (bytes: Uint8Array) => {
      checkPicture()
      if (!isJpeg(bytes) || bytes.length > maxPictureBytes) throw new Error('The picture is too large. Crop it and add it again.')
      const name = await pictureName(bytes), file = picture(name)
      if (!(await fileSha(file, token))) await writeBinaryFile(file, token, bytes, null, 'Reminders: add a picture')
      return name
    },
    // The pictures of these names that no guide names any more are deleted; both files are read again first, and nothing
    // is deleted when one cannot be read. Gives how many could not be deleted.
    removeUnused: async (names: Iterable<string>) => {
      const old = [...names]
      if (!old.length) return 0
      checkPicture()
      const [reminder, broadcasts] = await Promise.all([trackRead(target, token), trackRead(siblingConfig(config, broadcastsFile), token)])
      const used = new Set([...picturesOf(reminder.text == null ? emptyReminder() : parseReminder(reminder.text)), ...broadcastPictures(broadcasts.text == null ? emptyBroadcasts() : parseBroadcasts(broadcasts.text))])
      let left = 0
      for (const name of old) if (!used.has(name)) await deleteFile(picture(name), token, 'Reminders: remove a picture').catch(() => { left += 1 })
      return left
    },
  }
}
export type WindchillGuideStore = ReturnType<typeof windchillGuideStore>
