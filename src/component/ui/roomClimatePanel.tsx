'use client';

import { useEffect, useState } from 'react';
import logger from '@/utils/loggerBrowser';
import { RoomData } from '@/app/api/openhab/rooms/route';

export const RoomClimatePanel = () => {
  const [rooms, setRooms] = useState<RoomData[]>([]);

  useEffect(() => {
    const fetchRoomData = async () => {
      try {
        const response = await fetch('/api/openhab/rooms');
        if (!response.ok) throw new Error(`API error: ${response.status}`);
        const data = await response.json();
        setRooms(data.rooms || []);
      } catch (error) {
        logger.error(
          { error: error instanceof Error ? error.message : String(error) },
          'Failed to fetch room data',
        );
        setRooms([]);
      }
    };

    fetchRoomData();
    const interval = setInterval(fetchRoomData, 30000);
    return () => clearInterval(interval);
  }, []);

  if (rooms.length === 0) return null;

  const hsbToColor = (hsb: string | null | undefined, fallback: string) => {
    if (!hsb) return fallback;

    const [h, s, v] = hsb.split(',').map(Number);
    if (![h, s, v].every(Number.isFinite)) return fallback;

    const saturation = s / 100;
    const value = v / 100;
    const lightness = ((2 - saturation) * value) / 2;
    const hslSaturation = lightness === 0
      ? 0
      : lightness === 1
        ? 0
        : lightness < 0.5
          ? (saturation * value) / (lightness * 2)
          : (saturation * value) / (2 - lightness * 2);

    return `hsl(${h} ${hslSaturation * 100}% ${lightness * 100}%)`;
  };

  return (
    <div className="absolute bottom-0 left-0 z-40 max-w-[78%] pointer-events-none">
      <div className="flex items-end justify-center gap-5 rounded-md bg-black/10 px-4 py-2 drop-shadow-[0_2px_4px_rgba(0,0,0,.9)]">
        {rooms.map((room) => {
          const moldColor = hsbToColor(room.moldRiskColor, '#86efac');
          const discomfortColor = hsbToColor(room.disconfortColor, '#7dd3fc');

          return (
            <div key={room.name} className="relative min-w-0 whitespace-nowrap text-white drop-shadow-[0_2px_4px_rgba(0,0,0,.9)]">
              <h4 className="text-[0.65rem] font-medium uppercase tracking-[0.16em] text-white/70 text-center truncate">
                {room.name}
              </h4>

              <div className="mt-0.5 flex items-baseline justify-center gap-2 text-[1.05rem] leading-none tabular-nums">
                {room.temperature !== null && (
                  <span className="font-semibold">
                    {room.temperature.toFixed(1)}°C
                  </span>
                )}
                {room.humidity !== null && (
                  <span className="font-semibold">
                    {room.humidity.toFixed(0)}%
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex h-1 items-center justify-center gap-1" aria-hidden="true">
                {room.indoor && room.moldRisk !== null && (
                  <span className="h-1 flex-1 rounded-full opacity-75" style={{ backgroundColor: moldColor }} />
                )}
                {room.disconfort && (
                  <span className="h-1 flex-1 rounded-full opacity-75" style={{ backgroundColor: discomfortColor }} />
                )}
              </div>

              <div className="mt-1 flex items-center justify-center gap-2 text-[0.62rem] leading-none text-white/75">
                {room.indoor && room.moldRisk !== null && (
                  <span className="max-w-28 truncate">{room.moldRisk}</span>
                )}
                {room.disconfort && (
                  <span className="max-w-28 truncate">{room.disconfort}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
