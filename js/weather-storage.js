const storageKey = 'atmosfera:places';

function isSavedPlace(place) {
  return typeof place?.id === 'string' && place.id.length > 0
    && typeof place.name === 'string' && place.name.trim().length > 0
    && (place.detail === undefined || typeof place.detail === 'string')
    && Number.isFinite(place.latitude) && Math.abs(place.latitude) <= 90
    && Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180;
}

export function loadPreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    // Continue with an empty list if storage is unavailable or malformed.
  }

  const storedPlaces = Array.isArray(saved?.places) ? saved.places : [];
  const places = new Map(storedPlaces.filter(isSavedPlace).map(place => [place.id, place]));
  const activePlace = places.get(saved?.activePlaceId) ?? places.values().next().value ?? null;
  return { places, activePlace };
}

export function savePreferences(places, activePlaceId) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ places: [...places.values()], activePlaceId }));
  } catch {
    // City selection remains available for the current page.
  }
}
