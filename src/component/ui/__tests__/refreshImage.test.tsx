import React from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { RefreshImage } from '../refreshImage'

jest.mock('@/utils/loggerBrowser', () => ({
  __esModule: true,
  default: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}))

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={props.alt}
      src={props.src}
      data-testid="slideshow-image"
      onError={props.onError}
      onLoad={props.onLoad}
    />
  ),
}))

describe('RefreshImage', () => {
  let createdImages: any[] = []
  const originalImage = window.Image

  beforeEach(() => {
    jest.useFakeTimers()
    createdImages = []
    window.Image = class MockImage {
      private _src = ''
      set src(val: string) {
        this._src = val
        createdImages.push(this)
      }
      get src() { return this._src }
    } as any
  })

  afterEach(() => {
    jest.useRealTimers()
    window.Image = originalImage
  })

  it('renders the current image', () => {
    render(<RefreshImage src="/api/thumbnail?cache_key=test_1" />)
    expect(screen.getByTestId('slideshow-image')).toHaveAttribute(
      'src', '/api/thumbnail?cache_key=test_1'
    )
  })

  it('advances locally after the slideshow timing', () => {
    const onAdvance = jest.fn()
    render(<RefreshImage src="/api/thumbnail?cache_key=test_2" onAdvance={onAdvance} />)
    jest.advanceTimersByTime(20000)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('advances locally after an image error', () => {
    const onAdvance = jest.fn()
    render(<RefreshImage src="/api/thumbnail?cache_key=corrupted" onAdvance={onAdvance} />)
    fireEvent.error(screen.getByTestId('slideshow-image'))
    jest.advanceTimersByTime(2000)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('preloads the next image 5-10 seconds before the transition', () => {
    render(
      <RefreshImage
        src="/api/thumbnail?cache_key=test_1"
        nextSrc="/api/thumbnail?cache_key=test_2"
      />
    )

    act(() => jest.advanceTimersByTime(12000))
    expect(createdImages).toHaveLength(0)

    act(() => jest.advanceTimersByTime(1000))
    expect(createdImages).toHaveLength(1)
    expect(createdImages[0].src).toBe('/api/thumbnail?cache_key=test_2')
  })

  it('preloads immediately on image error', () => {
    render(
      <RefreshImage
        src="/api/thumbnail?cache_key=err_photo"
        nextSrc="/api/thumbnail?cache_key=next_photo"
      />
    )

    fireEvent.error(screen.getByTestId('slideshow-image'))
    expect(createdImages).toHaveLength(1)
    expect(createdImages[0].src).toBe('/api/thumbnail?cache_key=next_photo')
  })
})
