import { describe, it, expect } from 'vitest'
import { describeTrack } from './trackInfo'

describe('describeTrack', () => {
  it('drops the file extension', () => {
    expect(describeTrack('Interlude.mp3')).toEqual({ title: 'Interlude' })
  })

  it('splits "artist - title" on the first separator', () => {
    expect(describeTrack('Boards of Canada - Roygbiv.flac')).toEqual({
      title: 'Roygbiv',
      artist: 'Boards of Canada',
    })
  })

  it('keeps later separators inside the title', () => {
    expect(describeTrack('Aphex Twin - Flim - live.mp3')).toEqual({
      title: 'Flim - live',
      artist: 'Aphex Twin',
    })
  })

  it('strips a leading track number', () => {
    expect(describeTrack('03 - Windowlicker.mp3')).toEqual({ title: 'Windowlicker' })
    expect(describeTrack('07. Avril 14th.m4a')).toEqual({ title: 'Avril 14th' })
  })

  it('does not mistake a year for a track number', () => {
    expect(describeTrack('1984 - Anthem.mp3')).toEqual({ title: 'Anthem', artist: '1984' })
  })

  it('reads a longer leading number as the artist, not a track number', () => {
    expect(describeTrack('666 - Supa Dupa Fly (Remix v4).mp3')).toEqual({
      title: 'Supa Dupa Fly (Remix v4)',
      artist: '666',
    })
  })

  it('reads underscores as spaces', () => {
    expect(describeTrack('night_drive.webm')).toEqual({ title: 'night drive' })
  })

  it('keeps the whole name when a side of the separator is empty', () => {
    expect(describeTrack('Untitled - .mp3')).toEqual({ title: 'Untitled -' })
  })

  it('falls back when there is no name at all', () => {
    expect(describeTrack(undefined)).toEqual({ title: 'Audio' })
    expect(describeTrack('  ')).toEqual({ title: 'Audio' })
  })
})
