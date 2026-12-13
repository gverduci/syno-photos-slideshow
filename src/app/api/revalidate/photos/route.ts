import { NextResponse } from 'next/server';
import login from '@/actions/synologyAuth';
import { getPhotos, revalidatePhotos } from '@/actions/photos.action';
import getLogger from '@/utils/logger';

const REVALIDATION_COOLDOWN_MS = 5 * 60 * 1000;
let lastRevalidationAt = 0;
let revalidationInFlight: Promise<void> | null = null;

export async function POST(_request?: Request) {
  const logger = getLogger();
  try {
    const now = Date.now();
    const shouldCooldown = process.env.NODE_ENV !== 'test';
    if (shouldCooldown && now - lastRevalidationAt < REVALIDATION_COOLDOWN_MS && revalidationInFlight) {
      await revalidationInFlight;
    } else {
      revalidationInFlight = (async () => {
        await revalidatePhotos();
        lastRevalidationAt = Date.now();
      })();
      await revalidationInFlight;
    }
    const { synotoken, sid } = await login();
    const photos = await getPhotos(synotoken, sid);
    logger.info('API /api/revalidate/photos SUCCESS');
    return NextResponse.json({ ok: true, photos });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn('API /api/revalidate/photos failed: ' + message);
    if (err instanceof Error && err.stack) logger.debug(err.stack);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
