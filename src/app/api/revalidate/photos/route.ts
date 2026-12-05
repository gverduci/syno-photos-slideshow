import { NextResponse } from 'next/server';
import login from '@/actions/synologyAuth';
import { getPhotos, revalidatePhotos } from '@/actions/photos.action';
import getLogger from '@/utils/logger';

export async function POST(_request?: Request) {
  const logger = getLogger();
  try {
    await revalidatePhotos();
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
