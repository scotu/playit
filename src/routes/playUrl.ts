import { parseDriveTarget } from '../sources/googleDrive'
import { canResolve } from '../sources/registry'

/** Builds the shareable deep link for a source. */
export function buildPlayUrl(src: string): string {
  return `/play?src=${encodeURIComponent(src.trim())}`
}

/**
 * True when `/play` can open this link. The route has two ways in and both must
 * be offered here, or the home screen turns away links it would have played: a
 * folder, which it browses as a playlist, or a file an adapter claims. Folders
 * are deliberately outside the adapter registry — an adapter resolves something
 * playable, and a folder is not.
 */
export function canOpen(input: string): boolean {
  const trimmed = input.trim()
  if (trimmed === '') return false
  return parseDriveTarget(trimmed)?.kind === 'folder' || canResolve(trimmed)
}
