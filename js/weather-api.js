const cityEndpoint = 'https://geocoding-api.open-meteo.com/v1/search';
const forecastEndpoint = 'https://api.open-meteo.com/v1/forecast';

async function requestJson(endpoint, params, signal) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const timeout = AbortSignal.timeout(12000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetch(url, { signal: requestSignal, cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Open-Meteo: HTTP ${response.status}`);
  }
  return response.json();
}

export async function searchCities(query, signal) {
  const data = await requestJson(cityEndpoint, { name: query, language: 'ru', count: 10 }, signal);

  return (data.results ?? [])
    .filter(result => result.feature_code?.startsWith('PPL') && result.name
      && Number.isFinite(result.latitude) && Number.isFinite(result.longitude))
    .map(result => ({
      id: `city-${result.id}`,
      name: result.name,
      detail: [...new Set([result.admin2, result.admin1, result.country])].filter(Boolean).join(', '),
      latitude: result.latitude,
      longitude: result.longitude,
    }));
}

export async function fetchForecast(place, signal) {
  const data = await requestJson(forecastEndpoint, {
    latitude: place.latitude,
    longitude: place.longitude,
    timezone: 'auto',
    forecast_days: 3,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  }, signal);

  if (!data.current || data.daily?.time?.length !== 3) {
    throw new Error('Open-Meteo: неполный прогноз');
  }
  return data;
}
