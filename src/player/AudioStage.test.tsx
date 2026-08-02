import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import AudioStage from './AudioStage'

describe('AudioStage', () => {
  it('shows the cleaned title and artist', () => {
    render(
      <AudioStage title="Says" artist="Nils Frahm" fileName="04 - Nils Frahm - Says.mp3" playing />,
    )

    expect(screen.getByText('Says')).toBeInTheDocument()
    expect(screen.getByText('Nils Frahm')).toBeInTheDocument()
  })

  it('keeps the file name below the title once cleaning has changed it', () => {
    render(
      <AudioStage title="Says" artist="Nils Frahm" fileName="04 - Nils Frahm - Says.mp3" playing />,
    )

    expect(screen.getByText('04 - Nils Frahm - Says.mp3')).toBeInTheDocument()
  })

  it('omits the file name when it is already the title', () => {
    render(<AudioStage title="Interlude" fileName="Interlude" playing />)

    expect(screen.getAllByText('Interlude')).toHaveLength(1)
  })

  it('omits the file name when there is none', () => {
    render(<AudioStage title="Audio" playing={false} />)

    expect(screen.getByText('Audio')).toBeInTheDocument()
  })
})
