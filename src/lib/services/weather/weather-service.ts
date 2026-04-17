interface LocationCoordinates {
  name: string;
  latitude: number;
  longitude: number;
}

interface CityWeather {
  city: string;
  temperature: number | null;
  time?: string;
  error?: string;
}

interface HijriDate {
  date: string | null;
  day?: string;
  weekday: string | null;
  month: string | null;
  year: string | null;
  fullDate: string | null;
  error?: string;
}

export interface WeatherAndHijriData {
  weather: CityWeather[];
  hijri: HijriDate;
}

const LOCATIONS: Record<string, LocationCoordinates> = {
  mekka: { name: 'Mekka', latitude: 21.3891, longitude: 39.8579 },
  medina: { name: 'Medina', latitude: 24.5247, longitude: 39.5692 },
};

const OPEN_METEO_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const HIJRI_API_URL = 'https://api.aladhan.com/v1/gToH';

async function fetchWeatherForCity(location: LocationCoordinates): Promise<CityWeather> {
  try {
    const url = `${OPEN_METEO_BASE_URL}?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m&timezone=auto`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    return {
      city: location.name,
      temperature: Math.round(data.current.temperature_2m),
      time: data.current.time,
    };
  } catch {
    return {
      city: location.name,
      temperature: null,
      error: 'Failed to fetch weather data',
    };
  }
}

function parseHijriResponse(data: Record<string, unknown>): HijriDate {
  const hijriData = data.data as Record<string, unknown>;
  const hijri = hijriData.hijri as Record<string, unknown>;
  const dateString = hijri.date as string;
  const day = dateString.split('-')[0];
  const weekday = hijri.weekday as Record<string, string>;
  const month = hijri.month as Record<string, string>;
  const year = hijri.year as string;

  return {
    date: dateString,
    day,
    weekday: weekday.en,
    month: month.en,
    year,
    fullDate: `${day} ${month.en} ${year} AH`,
  };
}

async function fetchHijriDate(): Promise<HijriDate> {
  try {
    const response = await fetch(HIJRI_API_URL);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    return parseHijriResponse(data);
  } catch {
    return {
      date: null,
      weekday: null,
      month: null,
      year: null,
      fullDate: null,
      error: 'Failed to fetch Hijri date',
    };
  }
}

export async function fetchWeatherAndHijriData(): Promise<WeatherAndHijriData> {
  const locationEntries = Object.values(LOCATIONS);

  const [weatherData, hijriData] = await Promise.all([
    Promise.all(locationEntries.map(fetchWeatherForCity)),
    fetchHijriDate(),
  ]);

  return { weather: weatherData, hijri: hijriData };
}
