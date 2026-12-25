/** Whether a title can be used as a file name on all supported systems. */
export function isValidFilename(str: string) {
  return !/[\\/:*?"<>|\x00-\x1f]/.test(str)
}

/** Appends a number to the name until `isTaken` returns false. */
export async function getFreeFileName(
  name: string,
  isTaken: (name: string) => Promise<boolean>
) {
  let free = name
  for (let i = 2; await isTaken(free); i++) {
    free = `${name} ${i}`
  }
  return free
}
