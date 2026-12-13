import getLogger from "@/utils/logger";
import { AppConfig, getConfig } from "@/utils/config";
import {
  Album,
  Albums,
  Item,
  Items,
  browseSharedAlbumItemsWithThumbs,
  filterItemsWithThumbs,
  getFilters,
  getSharedAlbum,
} from "./synologyApi";
import { revalidateTag } from "next/cache";
import { unstable_cacheLife as cacheLife, unstable_cacheTag as cacheTag } from 'next/cache'
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type Photo = {
  id?: number;
  cache_key: string;
  name: string;
  time: number;
  rating?: number;
};

const PHOTO_FALLBACK_PATH = path.join(process.cwd(), ".next", "cache", "photos-fallback.json");

function isPhotoArray(value: unknown): value is Photo[] {
  return Array.isArray(value) && value.every((photo) =>
    typeof photo === "object" &&
    photo !== null &&
    typeof (photo as Photo).cache_key === "string" &&
    typeof (photo as Photo).name === "string" &&
    typeof (photo as Photo).time === "number"
  );
}

async function loadDiskPhotoFallback(): Promise<Photo[] | undefined> {
  if (process.env.NODE_ENV === "test") {
    return undefined;
  }

  try {
    const value = JSON.parse(await readFile(PHOTO_FALLBACK_PATH, "utf8")) as unknown;
    if (!isPhotoArray(value) || value.length === 0) {
      return undefined;
    }

    globalThis.photos = value;
    return value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      getLogger().warn(`Unable to read photo disk fallback: ${error instanceof Error ? error.message : String(error)}`);
    }
    return undefined;
  }
}

async function saveDiskPhotoFallback(photos: Photo[]): Promise<void> {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  try {
    await mkdir(path.dirname(PHOTO_FALLBACK_PATH), { recursive: true });
    const temporaryPath = `${PHOTO_FALLBACK_PATH}.${process.pid}.tmp`;
    await writeFile(temporaryPath, JSON.stringify(photos), "utf8");
    await rename(temporaryPath, PHOTO_FALLBACK_PATH);
  } catch (error) {
    getLogger().warn(`Unable to save photo disk fallback: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function getPhotoFallback(): Promise<{ photos: Photo[]; source: "memory" | "disk" } | undefined> {
  if (globalThis.photos && globalThis.photos.length > 0) {
    return { photos: globalThis.photos, source: "memory" };
  }

  const diskFallback = await loadDiskPhotoFallback();
  if (diskFallback) {
    return { photos: diskFallback, source: "disk" };
  }

  return undefined;
}

function getMultipleRandom<T>(arr: T[], num: number): T[] {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, num);
}

export const DEFAULT_QUERY_BATCH_SIZE = 1;
export const DEFAULT_QUERY_BATCH_DELAY_MS = 500;

let nasFetchCount = 0;

export async function photosSamePeriod(
  token: string,
  sid: string,
  daysInterval: number,
  startYearOrYears: number | number[],
  minStars: number,
  batchSize: number = DEFAULT_QUERY_BATCH_SIZE,
  batchDelayMs?: number
): Promise<Photo[]> {
  "use cache";
  cacheLife('photos');
  cacheTag('photos');
  nasFetchCount += 1;
  const config = getConfig();
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const year = now.getFullYear();
  const photos: Photo[] = [];

  const years: number[] = [];
  if (typeof startYearOrYears === "number") {
    for (let i = startYearOrYears; i <= year; i++) {
      years.push(i);
    }
  } else if (Array.isArray(startYearOrYears)) {
    const uniqueYears = Array.from(new Set(startYearOrYears))
      .filter((y) => typeof y === "number" && y <= year)
      .sort((a, b) => a - b);
    years.push(...uniqueYears);
  }

  const batches: number[][] = [];
  for (let i = 0; i < years.length; i += batchSize) {
    batches.push(years.slice(i, i + batchSize));
  }

  const isTestEnv = config.env === "test" || process.env.NODE_ENV === "test";
  const delay = batchDelayMs !== undefined ? batchDelayMs : (isTestEnv ? 0 : DEFAULT_QUERY_BATCH_DELAY_MS);

  for (let b = 0; b < batches.length; b++) {
    const batch = batches[b];
    const promises = batch.map((y) => {
      const from =
        new Date(y, now.getMonth(), now.getDate()).getTime() / 1000 - (daysInterval * 24 * 60 * 60);
      const to = from + 2 * daysInterval * 24 * 60 * 60;
      return filterItemsWithThumbs(from, to, [], minStars, token, sid, config);
    });

    const values: PromiseSettledResult<Items>[] = await Promise.allSettled(promises);
    values.forEach((result: PromiseSettledResult<Items>) => {
      if (result.status === "fulfilled" && result.value?.data?.list) {
        getMultipleRandom<Item>(result.value.data.list, 10).forEach(
          (item: Item) => {
            photos.push({
              id: item.id,
              cache_key: item.additional.thumbnail.cache_key,
              name: item.filename,
              time: item.time,
              rating: item.rating ?? item.additional?.rating ?? 0,
            });
          }
        );
      }
    });

    if (b < batches.length - 1 && delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  const shuffledPhoto : Photo[] = getMultipleRandom<Photo>(photos, photos.length)
  return shuffledPhoto;
}

export async function photosSharedAlbum(
  token: string,
  sid: string,
  config: AppConfig
): Promise<Photo[]> {
  "use cache";
  cacheLife('photos');
  cacheTag('photos')
  nasFetchCount += 1;
  const albums: Albums = await getSharedAlbum(token, sid, config);
  const album = albums.data.list.find(
    (a: Album) => a.passphrase === config.synology.passphraseSharedAlbum
  );
  const items: Items = await browseSharedAlbumItemsWithThumbs(
    album?.item_count || 0,
    token,
    sid,
    config
  );
  const photos: Photo[] = [];
  for (const item of items.data.list) {
    photos.push({
      id: item.id,
      cache_key: item.additional.thumbnail.cache_key,
      name: item.filename,
      time: item.time,
      rating: item.rating ?? item.additional?.rating ?? 0,
    });
  }
  return photos;
}

export async function revalidatePhotos(){
  await (revalidateTag as unknown as (tag: string) => Promise<void> | void)("photos");
}

export async function getPhotos(token: string, sid: string): Promise<Photo[]> {
  let photos: Photo[] = [];
  try {
    const config = getConfig();
    const fetchCountBefore = nasFetchCount;
    if (config.synology.passphraseSharedAlbum) {
      photos = await photosSharedAlbum(token, sid, config);
    } else {
      const filters = await getFilters(token, sid, config);
      const timeList = filters?.data?.time;
      const indexedYears = timeList
        ?.map((t) => t.year)
        .filter((y) => typeof y === "number");

      const yearsParam =
        indexedYears && indexedYears.length > 0
          ? indexedYears
          : (timeList && timeList.length > 0
              ? timeList[timeList.length - 1]?.year ?? new Date().getFullYear()
              : new Date().getFullYear());

      photos = await photosSamePeriod(
        token,
        sid,
        config.slideShow.daysInterval,
        yearsParam,
        config.slideShow.minStars
      );
    }

    const fetchedFromNas = nasFetchCount > fetchCountBefore;

    if (photos.length > 0) {
      globalThis.photos = photos;
      const sourceLabel = fetchedFromNas ? "from NAS" : "from cache";
      getLogger().info(`num: ${photos.length} (${sourceLabel})`);
      await saveDiskPhotoFallback(photos);
      return photos;
    }

    const fallback = await getPhotoFallback();
    if (fallback) {
      getLogger().warn(
        fallback.source === "memory"
          ? `Fetched 0 photos; using in-memory fallback (${fallback.photos.length} photos, from cache)`
          : `Fetched 0 photos; using disk fallback (${fallback.photos.length} photos, from cache)`
      );
      return fallback.photos;
    }

    getLogger().info(`num: 0`);
  } catch (error) {
    const digest = error instanceof Error && 'digest' in error ? error.digest : 'N/A';
    const message = error instanceof Error ? error.message : String(error);
    getLogger().error(`Error fetching photos: ${message} - DIGEST: ${digest}`);

    const fallback = await getPhotoFallback();
    if (fallback) {
      getLogger().warn(
        fallback.source === "memory"
          ? `Error fetching photos; returning in-memory fallback (${fallback.photos.length} photos, from cache)`
          : `Error fetching photos; returning disk fallback (${fallback.photos.length} photos, from cache)`
      );
      return fallback.photos;
    }
  }
  return photos;
}
