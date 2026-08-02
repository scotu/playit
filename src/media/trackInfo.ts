export interface TrackInfo {
  title: string
  artist?: string
}

const EXTENSION = /\.[a-z0-9]{1,5}$/i
/**
 * A leading track number: "01 ", "01. ", "01 - ", "01_". Capped at two digits,
 * which is how track numbers are actually written — anything longer is far more
 * likely to be part of the name ("666 - Supa Dupa Fly", "1984 - Anthem").
 */
const TRACK_NUMBER = /^\d{1,2}\s*[.\-_)\s]\s*/
const SEPARATOR = / - /

const FALLBACK = 'Audio'

/**
 * Best-effort track details from a file name — all the metadata a Drive listing
 * gives us. Tags are never read, so "Artist - Title.mp3" is split on the first
 * " - " and anything else stays a bare title.
 */
export function describeTrack(fileName: string | undefined): TrackInfo {
  const cleaned = (fileName ?? '')
    .replace(EXTENSION, '')
    .replace(TRACK_NUMBER, '')
    .replace(/_/g, ' ')
    .trim()

  if (cleaned === '') return { title: FALLBACK }

  const at = cleaned.search(SEPARATOR)
  if (at === -1) return { title: cleaned }

  const artist = cleaned.slice(0, at).trim()
  const title = cleaned.slice(at + 3).trim()

  // A separator with nothing on one side tells us nothing — keep the whole name.
  if (artist === '' || title === '') return { title: cleaned }

  return { title, artist }
}
