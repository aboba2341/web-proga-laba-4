import { fetchForecast, searchCities } from './weather-api.js';
import { loadPreferences, savePreferences } from './weather-storage.js';

const cityForm = document.querySelector('#city-form');
const cityQuery = document.querySelector('#city-query');
const cityFeedback = document.querySelector('#city-feedback');
const suggestions = document.querySelector('#city-suggestions');
const cityList = document.querySelector('#city-list');
const locateButton = document.querySelector('#locate');
const locationFeedback = document.querySelector('#location-feedback');
const refreshButton = document.querySelector('#refresh');
const placeTitle = document.querySelector('#place-title');
const currentLabel = document.querySelector('#current-label');
const forecastFeedback = document.querySelector('#forecast-feedback');
const currentWeather = document.querySelector('#current-weather');
const outlook = document.querySelector('#outlook');
const forecastDays = document.querySelector('#forecast-days');
const dayTemplate = document.querySelector('#day-template');

const preferences = loadPreferences();
const places = preferences.places;
const dayNames = ['Сегодня', 'Завтра', 'Послезавтра'];
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
let activePlace = preferences.activePlace;
let searchTimer;
let searchRequest;
let forecastRequest;

function showFeedback(element, message, error = false) {
  element.textContent = message;
  element.hidden = !message;
  element.toggleAttribute('data-error', error);
}

function formatValue(value, unit) {
  if (!Number.isFinite(value)) return '—';
  const rounded = numberFormat.format(value);
  return `${rounded === '-0' ? '0' : rounded}${unit}`;
}

function describeWeather(code, isDay = true) {
  if (code === 0) return ['Ясно', isDay ? '☀︎' : '☾'];
  if (code === 1 || code === 2) return ['Переменная облачность', '☁︎'];
  if (code === 3) return ['Пасмурно', '☁︎'];
  if (code === 45 || code === 48) return ['Туман', '≋'];
  if (code >= 51 && code <= 57) return ['Морось', '☂︎'];
  if (code >= 61 && code <= 67) return ['Дождь', '☂︎'];
  if (code >= 71 && code <= 77) return ['Снег', '❄︎'];
  if (code >= 80 && code <= 82) return ['Ливень', '☂︎'];
  if (code === 85 || code === 86) return ['Снегопад', '❄︎'];
  if (code >= 95 && code <= 99) return ['Гроза', 'ϟ'];
  return ['Нет данных о погоде', '—'];
}

function renderForecast({ current, daily }) {
  const [condition, symbol] = describeWeather(current.weather_code, current.is_day === 1);
  document.querySelector('#condition').textContent = condition;
  document.querySelector('#weather-symbol').textContent = symbol;
  document.querySelector('#temperature').textContent = formatValue(current.temperature_2m, '°');
  document.querySelector('#feels-like').textContent = formatValue(current.apparent_temperature, '°');
  document.querySelector('#humidity').textContent = formatValue(current.relative_humidity_2m, '%');
  document.querySelector('#wind').textContent = formatValue(current.wind_speed_10m, ' км/ч');

  const days = daily.time.map((date, index) => {
    const item = dayTemplate.content.firstElementChild.cloneNode(true);
    const dateLabel = item.querySelector('time');
    const [dayCondition] = describeWeather(daily.weather_code[index]);

    item.querySelector('h3').textContent = dayNames[index];
    dateLabel.dateTime = date;
    dateLabel.textContent = dateFormat.format(new Date(`${date}T00:00:00Z`));
    item.querySelector('.day-condition').textContent = dayCondition;
    item.querySelector('.day-high').textContent = formatValue(daily.temperature_2m_max[index], '°');
    item.querySelector('.day-low').textContent = formatValue(daily.temperature_2m_min[index], '°');
    const rain = formatValue(daily.precipitation_probability_max[index], '%');
    item.querySelector('.day-rain').textContent = `Осадки ${rain}`;
    return item;
  });

  forecastDays.replaceChildren(...days);
  currentLabel.hidden = false;
  currentWeather.hidden = false;
  outlook.hidden = false;
}

async function loadForecast() {
  forecastRequest?.abort();
  const request = new AbortController();
  forecastRequest = request;
  currentLabel.hidden = true;
  currentWeather.hidden = true;
  outlook.hidden = true;
  refreshButton.disabled = true;
  showFeedback(forecastFeedback, 'Загружаем прогноз…');

  try {
    const data = await fetchForecast(activePlace, request.signal);
    if (request === forecastRequest) {
      renderForecast(data);
      showFeedback(forecastFeedback, '');
    }
  } catch {
    if (request === forecastRequest) {
      showFeedback(forecastFeedback, 'Не удалось загрузить прогноз. Нажми «Обновить», чтобы попробовать снова.');
    }
  } finally {
    if (request === forecastRequest) {
      refreshButton.disabled = false;
    }
  }
}

function cityItem(place, onChoose) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'city-choice';
  button.textContent = place.name;

  if (place.detail) {
    const detail = document.createElement('span');
    detail.className = 'city-detail';
    detail.textContent = place.detail;
    button.append(detail);
  }
  button.addEventListener('click', () => onChoose(place));
  item.append(button);
  return item;
}

function renderPlaces(focusSelected = false) {
  const items = [...places.values()].map(place => {
    const item = cityItem(place, selected => selectPlace(selected, true));
    item.firstElementChild.setAttribute('aria-pressed', place.id === activePlace?.id);
    return item;
  });

  cityList.replaceChildren(...items);
  cityList.hidden = items.length === 0;
  if (focusSelected) {
    cityList.querySelector('[aria-pressed="true"]')?.focus();
  }
}

function showActivePlace(focusSelected = false) {
  placeTitle.textContent = activePlace.name;
  renderPlaces(focusSelected);
  loadForecast();
}

function selectPlace(place, focusSelected = false) {
  activePlace = place;
  savePreferences(places, place.id);
  showActivePlace(focusSelected);
}

function clearCitySearch() {
  clearTimeout(searchTimer);
  searchRequest?.abort();
  searchRequest = undefined;
  suggestions.replaceChildren();
  suggestions.hidden = true;
  cityQuery.removeAttribute('aria-invalid');
  showFeedback(cityFeedback, '');
}

function addCity(city) {
  clearCitySearch();
  cityQuery.value = '';
  places.set(city.id, city);
  selectPlace(city, true);
}

function normalizeCityName(name) {
  return name.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

async function loadCities(query, submitted = false) {
  const request = new AbortController();
  searchRequest = request;
  showFeedback(cityFeedback, 'Ищем города…');

  try {
    const cities = await searchCities(query, request.signal);
    if (searchRequest !== request) return;

    if (cities.length === 0) {
      cityQuery.setAttribute('aria-invalid', 'true');
      showFeedback(cityFeedback, 'Город не найден. Проверь название.', true);
      return;
    }

    if (submitted) {
      const exact = cities.filter(city => normalizeCityName(city.name) === normalizeCityName(query));
      if (exact.length === 1) {
        addCity(exact[0]);
        return;
      }
    }

    suggestions.replaceChildren(...cities.map(city => cityItem(city, addCity)));
    suggestions.hidden = false;
    showFeedback(cityFeedback, submitted ? 'Выбери город из списка.' : '');
  } catch {
    if (searchRequest === request) {
      showFeedback(cityFeedback, 'Не удалось выполнить поиск. Попробуй ещё раз.', true);
    }
  }
}

function requestLocation() {
  if (!navigator.geolocation) {
    showFeedback(locationFeedback, 'Геолокация недоступна. Введи город вручную.');
    return;
  }

  const placeBeforeRequest = activePlace;
  locateButton.disabled = true;
  showFeedback(locationFeedback, 'Определяем местоположение…');

  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locateButton.disabled = false;
    showFeedback(locationFeedback, '');
    const place = {
      id: 'location',
      name: 'Текущее местоположение',
      latitude: Number(coords.latitude.toFixed(2)),
      longitude: Number(coords.longitude.toFixed(2)),
    };

    places.set(place.id, place);
    if (activePlace === placeBeforeRequest) {
      selectPlace(place);
    } else {
      savePreferences(places, activePlace.id);
      renderPlaces();
    }
  }, error => {
    locateButton.disabled = false;
    const reason = error.code === 1 ? 'Нет доступа к геолокации.' : 'Не удалось определить местоположение.';
    showFeedback(locationFeedback, `${reason} Введи город вручную.`);
  }, { timeout: 8000, maximumAge: 300000 });
}

cityQuery.addEventListener('input', () => {
  clearCitySearch();
  const query = cityQuery.value.trim();
  if (query.length >= 2) {
    searchTimer = setTimeout(() => loadCities(query), 250);
  }
});

cityForm.addEventListener('submit', event => {
  event.preventDefault();
  clearCitySearch();
  const query = cityQuery.value.trim();
  if (query.length < 2) {
    showFeedback(cityFeedback, 'Введи как минимум две буквы.', true);
    return;
  }
  loadCities(query, true);
});

refreshButton.addEventListener('click', loadForecast);
locateButton.addEventListener('click', requestLocation);

if (activePlace) {
  showActivePlace();
} else {
  requestLocation();
}
