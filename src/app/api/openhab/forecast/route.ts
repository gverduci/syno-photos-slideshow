import { getConfig } from '@/utils/config';

export interface ForecastDay {
  title: 'Today' | 'Tomorrow' | 'Day after tomorrow';
  wmoCode: number | null;
  tempMin: number | null;
  tempMax: number | null;
}

export interface ForecastData {
  forecast: ForecastDay[];
}

const parseState = (item: any): number | null => {
  if (!item || typeof item.state !== 'string') return null;
  if (item.state === '' || item.state === 'NULL' || item.state === 'UNDEF') return null;
  const value = parseFloat(item.state);
  return Number.isFinite(value) ? value : null;
};

export async function GET() {
  const config = getConfig();
  const openhabUrl = config.openhab?.baseUrl || process.env.OPENHAB_BASE_URL;
  const forecast = config.openhab?.forecast;

  if (!openhabUrl || !forecast) {
    return Response.json({ forecast: [] });
  }

  const itemNames = {
    todayWmoCode: forecast.todayWmoCode,
    tomorrowWmoCode: forecast.tomorrowWmoCode,
    day2WmoCode: forecast.day2WmoCode,
    todayTempMin: forecast.todayTempMin,
    tomorrowTempMin: forecast.tomorrowTempMin,
    day2TempMin: forecast.day2TempMin,
    todayTempMax: forecast.todayTempMax,
    tomorrowTempMax: forecast.tomorrowTempMax,
    day2TempMax: forecast.day2TempMax,
  };

  const fetchItem = async (itemName?: string): Promise<number | null> => {
    if (!itemName) return null;
    try {
      const response = await fetch(`${openhabUrl}/rest/items/${encodeURIComponent(itemName)}`, {
        cache: 'no-store',
      });
      if (!response.ok) return null;
      return parseState(await response.json());
    } catch {
      return null;
    }
  };

  const values = await Promise.all(
    Object.entries(itemNames).map(async ([key, itemName]) => [key, await fetchItem(itemName)]),
  );
  const state = Object.fromEntries(values) as Record<string, number | null>;

  return Response.json({
    forecast: [
      { title: 'Today', wmoCode: state.todayWmoCode, tempMin: state.todayTempMin, tempMax: state.todayTempMax },
      { title: 'Tomorrow', wmoCode: state.tomorrowWmoCode, tempMin: state.tomorrowTempMin, tempMax: state.tomorrowTempMax },
      { title: 'Day after tomorrow', wmoCode: state.day2WmoCode, tempMin: state.day2TempMin, tempMax: state.day2TempMax },
    ],
  } satisfies ForecastData);
}
