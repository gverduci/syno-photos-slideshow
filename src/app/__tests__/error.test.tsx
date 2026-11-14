import React from 'react'
import { render, screen, act, fireEvent } from '@testing-library/react'
import ErrorComponent from '../error'
import GlobalErrorComponent from '../global-error'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}))

jest.mock('@/utils/loggerBrowser', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
  },
}))

describe('Error Boundaries Auto-Recovery (Task 2.1)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  describe('Error component', () => {
    it('renders error message and countdown', () => {
      const mockReset = jest.fn()
      const testError = new Error('Test crash')

      render(<ErrorComponent error={testError} reset={mockReset} />)

      expect(screen.getByText('Something went wrong (error)!')).toBeInTheDocument()
      expect(screen.getByText('Test crash')).toBeInTheDocument()
      expect(screen.getByText(/Automatic retry in 10s/)).toBeInTheDocument()
    })

    it('automatically calls reset and navigates to home after 10 seconds', () => {
      const mockReset = jest.fn()
      const testError = new Error('Test timeout crash')

      render(<ErrorComponent error={testError} reset={mockReset} />)

      expect(mockReset).not.toHaveBeenCalled()
      expect(mockPush).not.toHaveBeenCalled()

      act(() => {
        jest.advanceTimersByTime(10000)
      })

      expect(mockReset).toHaveBeenCalledTimes(1)
      expect(mockPush).toHaveBeenCalledWith('/')
    })

    it('allows manual recovery via Try again button', () => {
      const mockReset = jest.fn()
      const testError = new Error('Manual retry test')

      render(<ErrorComponent error={testError} reset={mockReset} />)

      const button = screen.getByRole('button', { name: /try again/i })
      fireEvent.click(button)

      expect(mockReset).toHaveBeenCalledTimes(1)
      expect(mockPush).toHaveBeenCalledWith('/')
    })
  })

  describe('GlobalError component', () => {
    let consoleErrorSpy: jest.SpyInstance

    beforeEach(() => {
      consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation((msg, ...args) => {
        if (typeof msg === 'string' && msg.includes('cannot be a child of')) return
        // Otherwise ignore in this test
      })
    })

    afterEach(() => {
      consoleErrorSpy.mockRestore()
    })

    it('renders error message and automatically recovers after 10 seconds', () => {
      const mockReset = jest.fn()
      const testError = new Error('Global crash')

      render(<GlobalErrorComponent error={testError} reset={mockReset} />)

      expect(screen.getByText('Something went wrong (global error)!')).toBeInTheDocument()
      expect(screen.getByText('Global crash')).toBeInTheDocument()

      act(() => {
        jest.advanceTimersByTime(10000)
      })

      expect(mockReset).toHaveBeenCalledTimes(1)
      expect(mockPush).toHaveBeenCalledWith('/')
    })
  })
})
