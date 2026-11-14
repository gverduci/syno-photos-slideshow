import React from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { RefreshImage } from '../refreshImage'

const mockPush = jest.fn()
const mockPrefetch = jest.fn()
const mockRouter = {
  push: mockPush,
  prefetch: mockPrefetch,
}

jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
}))

jest.mock('@/utils/loggerBrowser', () => ({
  __esModule: true,
  default: {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}))

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        alt={props.alt}
        src={props.src}
        data-testid="slideshow-image"
        onError={props.onError}
      />
    )
  },
}))

describe('RefreshImage', () => {
  let createdImages: any[] = []
  const originalImage = window.Image

  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
    createdImages = []
    window.Image = class MockImage {
      private _src = ''
      set src(val: string) {
        this._src = val
        createdImages.push(this)
      }
      get src() {
        return this._src
      }
    } as any
  })

  afterEach(() => {
    jest.useRealTimers()
    window.Image = originalImage
  })

  it('renders image successfully without throwing element type invalid error', () => {
    render(<RefreshImage nextIndex={1} src="/api/thumbnail?cache_key=test_1" />)

    const img = screen.getByTestId('slideshow-image')
    expect(img).toBeInTheDocument()
    expect(img).toHaveAttribute('src', '/api/thumbnail?cache_key=test_1')
  })

  it('navigates to next slide after timing timeout', () => {
    render(<RefreshImage nextIndex={2} src="/api/thumbnail?cache_key=test_2" />)

    expect(mockPush).not.toHaveBeenCalled()
    jest.advanceTimersByTime(20000)
    expect(mockPush).toHaveBeenCalledWith('/slideshow/2')
  })

  it('advances to next slide after 2 seconds when image fails to load (onError)', () => {
    render(<RefreshImage nextIndex={3} src="/api/thumbnail?cache_key=corrupted_photo" />)

    const img = screen.getByTestId('slideshow-image')
    fireEvent.error(img)

    expect(mockPush).not.toHaveBeenCalled()

    // After 2 seconds, it should advance
    jest.advanceTimersByTime(2000)
    expect(mockPush).toHaveBeenCalledWith('/slideshow/3')
  })

  it('preloads next image and prefetches next route 5-10s before slide change', () => {
    render(
      <RefreshImage
        nextIndex={2}
        src="/api/thumbnail?cache_key=test_1"
        nextSrc="/api/thumbnail?cache_key=test_2"
      />
    )

    // Slideshow timing is 20s, default preloadLeadTime is 7s -> preload should occur at 13s (13000ms)
    act(() => {
      jest.advanceTimersByTime(12000)
    })
    expect(mockPrefetch).not.toHaveBeenCalled()
    expect(createdImages.length).toBe(0)
    expect(screen.queryByTestId('preload-link')).not.toBeInTheDocument()

    // Advance to 13s -> preload should trigger
    act(() => {
      jest.advanceTimersByTime(1000)
    })
    expect(mockPrefetch).toHaveBeenCalledWith('/slideshow/2')
    expect(createdImages.length).toBe(1)
    expect(createdImages[0].src).toBe('/api/thumbnail?cache_key=test_2')
    const preloadLink = document.querySelector('link[rel="preload"]')
    expect(preloadLink).toBeInTheDocument()
    expect(preloadLink).toHaveAttribute(
      'href',
      '/api/thumbnail?cache_key=test_2'
    )

    // Advance remaining 7s to 20s -> router.push should be called
    act(() => {
      jest.advanceTimersByTime(7000)
    })
    expect(mockPush).toHaveBeenCalledWith('/slideshow/2')
  })

  it('respects custom preloadLeadTimeMs when configured', () => {
    render(
      <RefreshImage
        nextIndex={4}
        src="/api/thumbnail?cache_key=test_1"
        nextSrc="/api/thumbnail?cache_key=test_4"
        preloadLeadTimeMs={5000} // Preload 5s before 20s = at 15s
      />
    )

    act(() => {
      jest.advanceTimersByTime(14000)
    })
    expect(createdImages.length).toBe(0)

    act(() => {
      jest.advanceTimersByTime(1000)
    })
    expect(createdImages.length).toBe(1)
    expect(createdImages[0].src).toBe('/api/thumbnail?cache_key=test_4')
    expect(mockPrefetch).toHaveBeenCalledWith('/slideshow/4')
  })

  it('immediately preloads next image when current image encounters error', () => {
    render(
      <RefreshImage
        nextIndex={5}
        src="/api/thumbnail?cache_key=err_photo"
        nextSrc="/api/thumbnail?cache_key=next_photo"
      />
    )

    const img = screen.getByTestId('slideshow-image')
    fireEvent.error(img)

    // Should immediately preload next image
    expect(createdImages.length).toBe(1)
    expect(createdImages[0].src).toBe('/api/thumbnail?cache_key=next_photo')
    expect(mockPrefetch).toHaveBeenCalledWith('/slideshow/5')

    // And advance after 2 seconds
    act(() => {
      jest.advanceTimersByTime(2000)
    })
    expect(mockPush).toHaveBeenCalledWith('/slideshow/5')
  })
})
