import { getConfig } from '@/utils/config';
import { api, getCgiUrl, withTokenAndSid } from '@/utils/utils';
import { login } from '@/actions/synologyAuth';
import { revalidatePhotos } from '@/actions/photos.action';
import getLogger from '@/utils/logger';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json() as { id?: number; rating?: number };
    const id = Number(body.id);
    const rating = Number(body.rating);

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Missing or invalid photo id' }, { status: 400 });
    }
    if (!Number.isInteger(rating) || rating < 0 || rating > 5) {
      return NextResponse.json({ error: 'Rating must be between 0 and 5' }, { status: 400 });
    }

    const config = getConfig();
    let auth = await login();
    if (!auth.sid) auth = await login(true);
    if (!auth.sid) {
      return NextResponse.json({ error: 'Synology authentication failed' }, { status: 500 });
    }

    const url = `${getCgiUrl(config)}?api=${api('Browse.Item', config)}&method=set&version=2&id=%5B${id}%5D&rating=${rating}`;
    const response = await fetch(withTokenAndSid(url, auth.synotoken, auth.sid), {
      method: 'GET',
      cache: 'no-store',
    });
    const json = await response.json().catch(() => null);

    if (!response.ok || json?.success !== true) {
      const message = json?.error ? JSON.stringify(json.error) : `${response.status} ${response.statusText}`;
      throw new Error(`Synology rating update failed: ${message}`);
    }

    await revalidatePhotos();
    getLogger().info(`Synology rating updated: photo=${id} rating=${rating}`);
    return NextResponse.json({ ok: true, id, rating });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    getLogger().error(`Failed to update Synology rating: ${message}`);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
