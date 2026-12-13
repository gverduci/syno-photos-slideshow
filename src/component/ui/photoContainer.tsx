import login from "@/actions/synologyAuth";
import { Photo } from "./photo";
import { Photo as PhotoType, getPhotos } from "@/actions/photos.action";
import { unstable_cacheLife as cacheLife, unstable_cacheTag as nextCacheTag } from 'next/cache'
import getLogger from "@/utils/logger";

type Props = {
    currentIndex: number;
  };

let fetchCachedPhotosExecutions = 0;

// Funzione separata che applica la cache globalmente (non parametrica)
async function fetchCachedPhotos(): Promise<{ token: string; sid: string; photos: PhotoType[] }> {
  "use cache";
  cacheLife('photos');
  nextCacheTag('photos');
  fetchCachedPhotosExecutions += 1;
  const { synotoken, sid } = await login();
  const token = synotoken;
  
  // Retry logic per getPhotos se ritorna array vuoto
  let photos: PhotoType[] = [];
  const maxRetries = 5;
  const delayMs = 2000;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    photos = await getPhotos(token, sid);
    if (photos.length > 0) {
      break;
    }
    // Se array vuoto e non è l'ultimo tentativo, attendi prima di ritentare
    if (attempt < maxRetries) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  // Se non sono state recuperate foto, lancia un errore per evitare che Next.js memorizzi in cache il risultato vuoto
  if (photos.length === 0) {
    throw new Error('No photos fetched; avoid caching empty results');
  }
  
  return { token, sid, photos };
}

async function getCachedPhotos(): Promise<{ token: string; sid: string; photos: PhotoType[] }> {
  const executionsBefore = fetchCachedPhotosExecutions;
  try {
    const result = await fetchCachedPhotos();
    if (fetchCachedPhotosExecutions === executionsBefore) {
      getLogger().info(`num: ${result.photos.length} (from cache)`);
    }
    return result;
  } catch (error) {
    const fallbackPhotos = globalThis.photos || [];
    const auth = globalThis.auth;
    getLogger().warn(
      `Cached photos fetch failed or returned empty: ${
        error instanceof Error ? error.message : String(error)
      }. Using in-memory fallback (${fallbackPhotos.length} photos, from cache).`
    );
    return {
      token: auth?.synotoken || '',
      sid: auth?.sid || '',
      photos: fallbackPhotos,
    };
  }
}

export default async function PhotoContainer({currentIndex}: Props){ 
  const { token, sid, photos } = await getCachedPhotos();

    return (
      <>
        <Photo currentIndex={currentIndex} token={token} sid={sid} photos={photos}/>
      </>
    );
}
