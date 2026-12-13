'use client';

import { useEffect, useState } from 'react';
import logger from '@/utils/loggerBrowser';

type Props = {
  photoId?: number;
  initialRating?: number;
  nextIndex: number;
};

export const PhotoRating = ({ photoId, initialRating = 0, nextIndex }: Props) => {
  const [rating, setRating] = useState(initialRating);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRating(initialRating);
  }, [photoId, initialRating, nextIndex]);

  const changeRating = async (newRating: number) => {
    if (!photoId || saving) return;

    setSaving(true);
    const previousRating = rating;
    setRating(newRating);

    try {
      const response = await fetch('/api/rating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: photoId, rating: newRating }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || `Rating update failed (${response.status})`);
      }
    } catch (error) {
      setRating(previousRating);
      logger.error(
        { error: error instanceof Error ? error.message : String(error) },
        'Failed to update photo rating',
      );
    } finally {
      setSaving(false);
    }
  };

  if (!photoId) return null;

  return (
    <div
      className="absolute right-0 top-1 z-20 flex gap-1 px-4 py-3"
      role="radiogroup"
      aria-label="Photo rating"
      style={{ textShadow: '0 2px 6px rgba(0,0,0,.8)' }}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          aria-checked={rating === star}
          disabled={saving}
          onClick={() => changeRating(rating === star ? 0 : star)}
          className="touch-manipulation border-0 bg-transparent p-1 text-3xl leading-none cursor-pointer"
          style={{ color: star <= rating ? '#facc15' : 'rgba(255,255,255,.55)' }}
        >
          ★
        </button>
      ))}
    </div>
  );
};
