import { login, performLogin } from '../synologyAuth'
import { AppConfig } from '@/utils/config'

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}

jest.mock('@/utils/logger', () => ({
  __esModule: true,
  default: jest.fn(() => mockLogger),
}))

jest.mock('@/utils/config', () => ({
  getConfig: jest.fn(),
}))

const mockConfig: AppConfig = {
  env: 'test',
  host: 'localhost',
  port: 3000,
  logger: { level: 'debug' },
  lang: 'en',
  synology: {
    baseUrl: 'http://synology.test/photo',
    username: 'testuser',
    password: 'testpass',
  },
  slideShow: {
    timing: 10,
    daysInterval: 7,
    useSharedSpace: false,
    minStars: 1,
    transition: 'none',
  },
  openhab: {
    baseUrl: 'openhab.test',
    currentTitleItem: '',
    currentArtistItem: '',
  },
}

describe('synologyAuth.ts', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
    globalThis.auth = { cookie: '', synotoken: '', sid: '' }
    const getConfigMock = require('@/utils/config').getConfig as jest.Mock
    getConfigMock.mockReturnValue(mockConfig)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('should successfully log in on first attempt', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: {
        get: jest.fn().mockReturnValue('id=cookie123'),
      },
      json: jest.fn().mockResolvedValue({
        success: true,
        data: {
          sid: 'sid-12345',
          synotoken: 'synotoken-67890',
          did: 'did-abc',
        },
      }),
    } as any)

    const result = await performLogin()

    expect(result.sid).toBe('sid-12345')
    expect(result.synotoken).toBe('synotoken-67890')
    expect(result.cookie).toBe('id=cookie123')
    expect(globalThis.auth).toEqual(result)
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('should retry on failure and succeed on second attempt', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        ok: true,
        headers: {
          get: jest.fn().mockReturnValue('id=cookie_retry'),
        },
        json: jest.fn().mockResolvedValue({
          success: true,
          data: {
            sid: 'sid-retry-success',
            synotoken: 'token-retry-success',
            did: 'did-xyz',
          },
        }),
      } as any)

    const result = await performLogin()

    expect(result.sid).toBe('sid-retry-success')
    expect(global.fetch).toHaveBeenCalledTimes(2)
  })

  it('should fail after maximum retries when all attempts fail', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('NAS Offline'))

    const result = await performLogin()

    expect(result.sid).toBe('')
    expect(result.synotoken).toBe('')
    // 1 initial + 2 retries = 3 attempts total
    expect(global.fetch).toHaveBeenCalledTimes(3)
  })

  it('should reuse globalThis.auth if already logged in and forceFresh is false', async () => {
    globalThis.auth = {
      cookie: 'existing-cookie',
      synotoken: 'existing-token',
      sid: 'existing-sid',
    }
    global.fetch = jest.fn()

    const result = await login(false)

    expect(result.sid).toBe('existing-sid')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('should force a new login when forceFresh is true even if globalThis.auth exists', async () => {
    globalThis.auth = {
      cookie: 'old-cookie',
      synotoken: 'old-token',
      sid: 'old-sid',
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: {
        get: jest.fn().mockReturnValue('new-cookie'),
      },
      json: jest.fn().mockResolvedValue({
        success: true,
        data: {
          sid: 'brand-new-sid',
          synotoken: 'brand-new-token',
          did: 'brand-new-did',
        },
      }),
    } as any)

    const result = await login(true)

    expect(result.sid).toBe('brand-new-sid')
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })
})
