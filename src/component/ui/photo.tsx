'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshImage } from './refreshImage';
import { MediaPlayer } from './mediaPlayer';
import { PhotoDate } from './photoDate';
import { RoomClimatePanel } from './roomClimatePanel';
import { Photo as PhotoType } from '@/actions/photos.action';
import { RedirectToHome } from './redirectToHome';
import { PhotoRating } from './photoRating';
import { WeatherForecast } from './weatherForecast';

type Props = {
  currentIndex: number;
  token?: string;
  sid?: string;
  photos: PhotoType[];
};

export const Photo = ({ currentIndex: initialIndex, token, sid, photos: initialPhotos }: Props) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [photos, setPhotos] = useState(initialPhotos);
  const revalidatingRef = useRef(false);

  const revalidateAndRefresh = useCallback(async () => {
    if (revalidatingRef.current) return;
    revalidatingRef.current = true;
    try {
      const response = await fetch('/api/revalidate/photos', { method: 'POST' });
      const data = await response.json().catch(() => null);
      if (response.ok && Array.isArray(data?.photos) && data.photos.length > 0) {
        setPhotos(data.photos);
      }
    } finally {
      revalidatingRef.current = false;
    }
  }, []);

  const advance = useCallback(() => {
    if (photos.length === 0) return;
    const nextIndex = currentIndex + 1 > photos.length - 1 ? 0 : currentIndex + 1;
    setCurrentIndex(nextIndex);
    if (currentIndex > 0 && nextIndex === 0) {
      void revalidateAndRefresh();
    }
  }, [currentIndex, photos.length, revalidateAndRefresh]);

  const goPrevious = useCallback(() => {
    if (photos.length === 0) return;
    const previousIndex = currentIndex - 1 < 0 ? photos.length - 1 : currentIndex - 1;
    setCurrentIndex(previousIndex);
  }, [currentIndex, photos.length]);

  useEffect(() => {
    setCurrentIndex(initialIndex);
  }, [initialIndex]);

  if (photos.length > 0 && currentIndex <= photos.length - 1) {
    const photo = photos[currentIndex];
    const src = `/api/thumbnail?cache_key=${encodeURIComponent(photo.cache_key)}`;
    const nextIndex = currentIndex + 1 > photos.length - 1 ? 0 : currentIndex + 1;
    const nextPhoto = photos[nextIndex];
    const nextSrc = nextPhoto
      ? `/api/thumbnail?cache_key=${encodeURIComponent(nextPhoto.cache_key)}`
      : undefined;

    return (
      <div className="relative h-screen">
        <RefreshImage src={src} nextSrc={nextSrc} onAdvance={advance} />
        <PhotoRating photoId={photo.id} initialRating={photo.rating} nextIndex={nextIndex} />
        <MediaPlayer />
        <PhotoDate datePhoto={photo.time * 1000} />
        <WeatherForecast />
        <RoomClimatePanel />
        <button
          type="button"
          aria-label="Foto precedente"
          onClick={goPrevious}
          className="absolute inset-y-0 left-0 z-50 w-[25%] border-0 bg-transparent p-0 cursor-pointer"
        />
      </div>
    );
  }

  return <RedirectToHome />;
};
