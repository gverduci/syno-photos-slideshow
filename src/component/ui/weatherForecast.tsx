'use client';

import { useEffect, useState } from 'react';
import logger from '@/utils/loggerBrowser';
import { ForecastData, ForecastDay } from '@/app/api/openhab/forecast/route';

const wmoIcon = (code: number | null): string => {
  if (code === null) return 'cloud';

  const icons: Record<number, string> = {
    0: 'sun_max',
    1: 'sun_max',
    2: 'cloud_sun',
    3: 'cloud',
    45: 'cloud_fog',
    48: 'cloud_fog',
    51: 'cloud_drizzle',
    53: 'cloud_drizzle',
    55: 'cloud_drizzle',
    56: 'cloud_sleet',
    57: 'cloud_sleet',
    61: 'cloud_rain',
    63: 'cloud_rain',
    65: 'cloud_rain',
    66: 'cloud_sleet',
    67: 'cloud_sleet',
    71: 'cloud_snow',
    73: 'cloud_snow',
    75: 'cloud_snow',
    77: 'cloud_snow',
    80: 'cloud_heavyrain',
    81: 'cloud_heavyrain',
    82: 'cloud_heavyrain',
    85: 'cloud_snow',
    86: 'cloud_snow',
    95: 'cloud_bolt_rain',
    96: 'cloud_bolt_rain',
    99: 'cloud_bolt_rain',
  };

  return icons[code] ?? 'cloud';
};

export const WeatherForecast = () => {
  const [forecast, setForecast] = useState<ForecastDay[]>([]);

  useEffect(() => {
    const fetchForecast = async () => {
      try {
        const response = await fetch('/api/openhab/forecast');
        if (!response.ok) throw new Error(`API error: ${response.status}`);
        const data = (await response.json()) as ForecastData;
        setForecast(data.forecast || []);
      } catch (error) {
        logger.error(
          { error: error instanceof Error ? error.message : String(error) },
          'Failed to fetch weather forecast',
        );
        setForecast([]);
      }
    };

    fetchForecast();
    const interval = setInterval(fetchForecast, 30000);
    return () => clearInterval(interval);
  }, []);

  if (forecast.length === 0) return null;

  const weekdayLabel = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(date);
  };

  return (
    <div className="absolute left-3 top-1 z-40 flex max-w-[33%] items-start gap-3 rounded-md bg-black/10 px-3 py-2 text-white drop-shadow-[0_2px_4px_rgba(0,0,0,.9)] pointer-events-none">
      {forecast.map((day) => (
        <div key={day.title} className="w-[5.5rem] text-center whitespace-nowrap">
          <div className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-white/70">
            {day.title === 'Today'
              ? 'Today'
              : day.title === 'Tomorrow'
                ? weekdayLabel(1)
                : weekdayLabel(2)}
          </div>
          <div className="my-1 flex h-4 items-center justify-center" aria-label={`Weather code ${day.wmoCode ?? 'unavailable'}`}>
            {day.wmoCode !== null ? (
              <i className="f7-icons text-base leading-4" aria-hidden="true">{wmoIcon(day.wmoCode)}</i>
            ) : (
              <span className="text-sm text-white/50">—</span>
            )}
          </div>
          <div className="text-[1.05rem] leading-none tabular-nums whitespace-nowrap justify-center flex items-center gap-1">
            <div>
              {day.tempMin !== null ? `${day.tempMin.toFixed(1)}°` : '—'}
              <span className="mx-1 text-white/50">/</span>
              {day.tempMax !== null ? `${day.tempMax.toFixed(1)}°` : '—'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
