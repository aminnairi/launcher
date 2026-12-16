import AcUnit from '@mui/icons-material/AcUnit';
import Bedtime from '@mui/icons-material/Bedtime';
import Cloud from '@mui/icons-material/Cloud';
import CloudQueue from '@mui/icons-material/CloudQueue';
import Foggy from '@mui/icons-material/Foggy';
import Grain from '@mui/icons-material/Grain';
import Snowing from '@mui/icons-material/Snowing';
import Thunderstorm from '@mui/icons-material/Thunderstorm';
import Umbrella from '@mui/icons-material/Umbrella';
import WbSunny from '@mui/icons-material/WbSunny';

const navigatorLanguage = (): string | undefined =>
  typeof navigator !== 'undefined' && navigator.language !== ''
    ? navigator.language
    : undefined;

export interface CurrentWeather {
  time: string;
  temperature: number;
  humidity: number;
  feelsLike: number;
  isDay: boolean;
  code: number;
  windSpeed: number;
  windDirection: number;
  precipitation: number;
}

export interface HourlyPrecipitation {
  time: string;
  probability: number | null;
  amount: number;
}

export interface DailyWeather {
  date: string;
  code: number;
  tempMax: number;
  tempMin: number;
  precipProbabilityMax: number | null;
  windSpeedMax: number;
}

export interface WeatherData {
  current: CurrentWeather;
  hourlyPrecipitation: ReadonlyArray<HourlyPrecipitation>;
  daily: ReadonlyArray<DailyWeather>;
}

interface OpenMeteoResponse {
  current: {
    time: string;
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    is_day: number;
    weather_code: number;
    wind_speed_10m: number;
    wind_direction_10m: number;
    precipitation: number;
  };
  hourly: {
    time: Array<string>;
    precipitation_probability: Array<number | null>;
    precipitation: Array<number>;
  };
  daily: {
    time: Array<string>;
    weather_code: Array<number>;
    temperature_2m_max: Array<number>;
    temperature_2m_min: Array<number>;
    precipitation_probability_max: Array<number | null>;
    wind_speed_10m_max: Array<number>;
  };
}

/** Fetch current conditions + 7-day forecast from the Open-Meteo API (no key required). */
export const fetchWeather = async (
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<WeatherData> => {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,precipitation',
    hourly: 'precipitation_probability,precipitation',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'auto',
    forecast_days: '7',
  });
  const language =
    navigatorLanguage();
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
    signal,
    headers: language !== undefined ? { 'Accept-Language': language } : undefined,
  });
  if (!response.ok) throw new Error(`Weather request failed (${response.status})`);
  const data = (await response.json()) as OpenMeteoResponse;

  return {
    current: {
      time: data.current.time,
      temperature: data.current.temperature_2m,
      humidity: data.current.relative_humidity_2m,
      feelsLike: data.current.apparent_temperature,
      isDay: data.current.is_day === 1,
      code: data.current.weather_code,
      windSpeed: data.current.wind_speed_10m,
      windDirection: data.current.wind_direction_10m,
      precipitation: data.current.precipitation,
    },
    hourlyPrecipitation: (() => {
      // Start at the current hour (times are local to the forecast timezone).
      const currentHour = data.current.time.slice(0, 13);
      const startIndex = Math.max(
        0,
        data.hourly.time.findIndex((time) => time.slice(0, 13) >= currentHour),
      );
      return data.hourly.time.slice(startIndex, startIndex + 12).map((time, offset) => {
        const index = startIndex + offset;
        return {
          time,
          probability: data.hourly.precipitation_probability[index] ?? null,
          amount: data.hourly.precipitation[index] ?? 0,
        };
      });
    })(),
    daily: data.daily.time.map((date, index) => ({
      date,
      code: data.daily.weather_code[index] ?? 0,
      tempMax: data.daily.temperature_2m_max[index] ?? 0,
      tempMin: data.daily.temperature_2m_min[index] ?? 0,
      precipProbabilityMax: data.daily.precipitation_probability_max[index] ?? null,
      windSpeedMax: data.daily.wind_speed_10m_max[index] ?? 0,
    })),
  };
};

export type WeatherIcon = typeof WbSunny;

export interface WeatherInfo {
  label: string;
  Icon: WeatherIcon;
}

/** Map a WMO weather code (Open-Meteo) to a short label and a summarizing icon. */
export const weatherInfo = (code: number, isDay: boolean): WeatherInfo => {
  if (code === 0) {
    return isDay
      ? { label: 'Clear sky', Icon: WbSunny }
      : { label: 'Clear night', Icon: Bedtime };
  }
  if (code === 1 || code === 2) return { label: 'Partly cloudy', Icon: CloudQueue };
  if (code === 3) return { label: 'Overcast', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Fog', Icon: Foggy };
  if (code === 51 || code === 53 || code === 55) return { label: 'Drizzle', Icon: Grain };
  if (code === 56 || code === 57) return { label: 'Freezing drizzle', Icon: Grain };
  if (code === 61 || code === 63 || code === 65) return { label: 'Rain', Icon: Umbrella };
  if (code === 66 || code === 67) return { label: 'Freezing rain', Icon: Umbrella };
  if (code === 71 || code === 73 || code === 75 || code === 77) {
    return { label: 'Snow', Icon: AcUnit };
  }
  if (code === 80 || code === 81 || code === 82) return { label: 'Rain showers', Icon: Umbrella };
  if (code === 85 || code === 86) return { label: 'Snow showers', Icon: Snowing };
  if (code === 95) return { label: 'Thunderstorm', Icon: Thunderstorm };
  if (code === 96 || code === 99) return { label: 'Thunderstorm with hail', Icon: Thunderstorm };
  return { label: 'Unknown', Icon: Cloud };
};

/** Compass point for a wind direction in degrees (the direction wind blows *from*). */
export const compassPoint = (degrees: number): string => {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return points[index] ?? 'N';
};
