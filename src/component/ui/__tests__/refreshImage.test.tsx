import React from 'react'
import { render, screen } from '@testing-library/react'
import { RefreshImage } from '../refreshImage'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}))

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={props.alt} src={props.src} data-testid="slideshow-image" />
  },
}))

describe('RefreshImage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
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
})
