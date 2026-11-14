import { getConfig } from '@/utils/config';
import { getItemThumbnailUrlByCacheKey } from '@/utils/utils';
import { login } from '@/actions/synologyAuth';
import getLogger from '@/utils/logger';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const cacheKey = url.searchParams.get('cache_key');

  if (!cacheKey) {
    return NextResponse.json(
      { error: 'Missing required parameter: cache_key' },
      { status: 400 }
    );
  }

  const config = getConfig();
  let auth = await login(false);
  if (!auth.sid) {
    auth = await login(true);
  }

  if (!auth.sid) {
    return NextResponse.json(
      { error: 'Synology authentication failed' },
      { status: 500 }
    );
  }

  let thumbnailUrl = getItemThumbnailUrlByCacheKey(cacheKey, auth.synotoken, auth.sid, config);

  try {
    let res = await fetch(thumbnailUrl, { cache: 'no-store' });

    // Check if response indicates session expired or authentication error
    const isAuthError =
      res.status === 400 ||
      res.status === 401 ||
      res.status === 403 ||
      Boolean(res.headers.get('content-type')?.includes('application/json'));

    if (isAuthError) {
      getLogger().warn(
        `Thumbnail fetch received potential auth error or session expired (status: ${res.status}). Renewing session...`
      );
      auth = await login(true);
      if (auth.sid) {
        thumbnailUrl = getItemThumbnailUrlByCacheKey(cacheKey, auth.synotoken, auth.sid, config);
        res = await fetch(thumbnailUrl, { cache: 'no-store' });
      }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Synology API error: ${res.status} ${res.statusText}` },
        { status: res.status }
      );
    }

    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (contentType.includes('application/json')) {
      const errJson = await res.json().catch(() => null);
      return NextResponse.json(
        { error: 'Synology API returned error instead of image', details: errJson },
        { status: 502 }
      );
    }

    return new Response(res.body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Failed to fetch thumbnail: ${error}` },
      { status: 500 }
    );
  }
}
