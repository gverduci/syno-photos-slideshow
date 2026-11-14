// Mock NextResponse from 'next/server' BEFORE importing route
jest.mock('next/server', () => ({
  NextResponse: {
    json: jest.fn((data, options) => ({
      status: options?.status || 200,
      json: jest.fn(async () => data),
      text: jest.fn(async () => JSON.stringify(data)),
    })),
  },
}))

jest.mock('@/utils/config', () => ({
  getConfig: jest.fn(),
}))

jest.mock('@/actions/synologyAuth', () => ({
  login: jest.fn(),
}))

jest.mock('@/utils/logger', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  })),
}))

import { GET } from '../route'
import { getConfig } from '@/utils/config'
import { login } from '@/actions/synologyAuth'

const mockConfig = {
  env: 'test',
  host: 'localhost',
  port: 3000,
  logger: { level: 'debug' },
  lang: 'en',
  synology: {
    baseUrl: 'http://synology.test/photo',
    username: 'testuser',
    password: 'testpass',
    passphraseSharedAlbum: '',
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

function createMockRequest(url: string): Request {
  return {
    url,
    method: 'GET',
    headers: new Headers(),
  } as unknown as Request
}

describe('GET /api/thumbnail', () => {
  const originalFetch = global.fetch

  beforeAll(() => {
    if (typeof global.Response === 'undefined') {
      global.Response = class MockResponse {
        body: any
        status: number
        headers: any
        constructor(body: any, init?: any) {
          this.body = body
          this.status = init?.status || 200
          this.headers = new Map(Object.entries(init?.headers || {}))
        }
      } as any
    }
  })

  beforeEach(() => {
    jest.clearAllMocks()
    ;(getConfig as jest.Mock).mockReturnValue(mockConfig)
    ;(login as jest.Mock).mockResolvedValue({
      cookie: 'test-cookie',
      synotoken: 'test-token',
      sid: 'test-sid',
    })
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('should return 400 when cache_key is missing', async () => {
    const request = createMockRequest('http://localhost:3000/api/thumbnail')
    const response = await GET(request)

    expect(response.status).toBe(400)
    const json = await response.json()
    expect(json.error).toContain('Missing required parameter: cache_key')
  })

  it('should successfully fetch thumbnail using server authentication without token/sid in query', async () => {
    const imageBuffer = new Uint8Array([1, 2, 3])
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: {
        get: jest.fn((name: string) => {
          if (name.toLowerCase() === 'content-type') return 'image/jpeg'
          return null
        }),
      },
      body: imageBuffer,
    } as any)

    const request = createMockRequest('http://localhost:3000/api/thumbnail?cache_key=100_1609459200')
    const response = await GET(request)

    expect(response.status).toBe(200)
    expect(login).toHaveBeenCalledWith(false)
    expect(global.fetch).toHaveBeenCalledTimes(1)
    const fetchUrl = (global.fetch as jest.Mock).mock.calls[0][0]
    expect(fetchUrl).toContain('cache_key=100_1609459200')
    expect(fetchUrl).toContain('SynoToken=test-token')
    expect(fetchUrl).toContain('_sid=test-sid')
  })

  it('should transparently renew session and retry when initial fetch returns 400 or session expired', async () => {
    const imageBuffer = new Uint8Array([4, 5, 6])

    // First fetch fails with 400 (session expired), second fetch succeeds
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        headers: {
          get: jest.fn((name: string) => {
            if (name.toLowerCase() === 'content-type') return 'application/json'
            return null
          }),
        },
      } as any)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: {
          get: jest.fn((name: string) => {
            if (name.toLowerCase() === 'content-type') return 'image/jpeg'
            return null
          }),
        },
        body: imageBuffer,
      } as any)

    // First login returns old auth, second returns renewed auth
    ;(login as jest.Mock)
      .mockResolvedValueOnce({
        cookie: 'old-cookie',
        synotoken: 'old-token',
        sid: 'expired-sid',
      })
      .mockResolvedValueOnce({
        cookie: 'new-cookie',
        synotoken: 'new-token',
        sid: 'renewed-sid',
      })

    const request = createMockRequest('http://localhost:3000/api/thumbnail?cache_key=200_1609459200')
    const response = await GET(request)

    expect(response.status).toBe(200)
    // Should have requested fresh login
    expect(login).toHaveBeenCalledWith(true)
    expect(global.fetch).toHaveBeenCalledTimes(2)
    // Second fetch should use renewed sid and token
    const secondFetchUrl = (global.fetch as jest.Mock).mock.calls[1][0]
    expect(secondFetchUrl).toContain('_sid=renewed-sid')
    expect(secondFetchUrl).toContain('SynoToken=new-token')
  })

  it('should return error response when thumbnail fetch fails even after session renewal', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      headers: {
        get: jest.fn(() => 'application/json'),
      },
      json: jest.fn().mockResolvedValue({ error: { code: 119 }, success: false }),
    } as any)

    ;(login as jest.Mock).mockResolvedValue({
      cookie: 'test-cookie',
      synotoken: 'test-token',
      sid: 'test-sid',
    })

    const request = createMockRequest('http://localhost:3000/api/thumbnail?cache_key=300_1609459200')
    const response = await GET(request)

    expect(response.status).toBe(400)
    const json = await response.json()
    expect(json.error).toContain('Synology API error: 400')
  })
})
