const cache = new Map();
let requestQueue = Promise.resolve();
let lastRequestAt = 0;
let routeQueue = Promise.resolve();
let lastRouteRequestAt = 0;
const routeCache = new Map();
const GEOCODE_SUCCESS_CACHE_MS = 30 * 24 * 60 * 60 * 1000;
const GEOCODE_MISS_CACHE_MS = 30 * 60 * 1000;

const normalize = (value) => String(value || "").trim().toLowerCase();
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const usableCoordinates = (result) => {
  if (result?.lat == null || result?.lon == null || result.lat === "" || result.lon === "") return null;
  const latitude = Number(result.lat);
  const longitude = Number(result.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
};

const describeAddress = (address) => [address.city, address.state, address.postalCode].filter(Boolean).join(", ") || "shipment address";

async function waitForGeocoderSlot() {
  const wait = 1000 - (Date.now() - lastRequestAt);
  if (lastRequestAt && wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

async function queryNominatim(address) {
  const baseUrl = process.env.GEOCODER_BASE_URL || "https://nominatim.openstreetmap.org/search";
  const country = address.country || "India";
  const queries = [
    [address.street, address.locality, address.city, address.state, address.postalCode, country],
    [address.locality, address.city, address.state, address.postalCode, country],
    [address.city, address.state, address.postalCode, country],
  ].map((parts) => parts.filter(Boolean).join(", ").trim()).filter((query, index, all) => query && all.indexOf(query) === index);

  for (let index = 0; index < queries.length; index += 1) {
    const url = new URL(baseUrl);
    url.searchParams.set("q", queries[index]);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "1");
    await waitForGeocoderSlot();

    let response;
    try {
      response = await fetch(url, {
        headers: { "User-Agent": process.env.GEOCODER_USER_AGENT || "ShipEase/1.0 (logistics address lookup)" },
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      console.warn(`Geocoder network failure for ${describeAddress(address)}: ${error.name || "request failed"}.`);
      throw error;
    }
    if (!response.ok) {
      console.warn(`Geocoder returned HTTP ${response.status} for ${describeAddress(address)}.`);
      throw new Error(`Geocoder returned ${response.status}`);
    }

    let results;
    try {
      results = await response.json();
    } catch (error) {
      console.warn(`Geocoder returned invalid JSON for ${describeAddress(address)}.`);
      throw error;
    }
    if (!Array.isArray(results)) {
      console.warn(`Geocoder returned an unexpected response for ${describeAddress(address)}.`);
      throw new Error("Geocoder returned an invalid response.");
    }

    const result = results[0];
    if (!result) {
      console.info(`Geocoder found no match at address detail level ${index + 1} for ${describeAddress(address)}.`);
      continue;
    }
    const coordinates = usableCoordinates(result);
    if (!coordinates) {
      console.warn(`Geocoder returned invalid coordinates at address detail level ${index + 1} for ${describeAddress(address)}.`);
      continue;
    }
    const requestedPincode = String(address.postalCode || "").replace(/\D/g, "");
    const returnedPincode = String(result.address?.postcode || "").replace(/\D/g, "");
    if (requestedPincode && returnedPincode && requestedPincode !== returnedPincode) {
      console.warn(`Geocoder returned a different PIN code for ${describeAddress(address)}; ignoring that result.`);
      continue;
    }
    if (result.address?.country_code && result.address.country_code.toLowerCase() !== "in") {
      console.warn(`Geocoder returned a non-India result for ${describeAddress(address)}.`);
      continue;
    }
    console.info(`Geocoder resolved ${describeAddress(address)} at address detail level ${index + 1}.`);
    return coordinates;
  }

  return null;
}

async function geocodeAddress(address) {
  const key = [address.street, address.locality, address.city, address.state, address.postalCode, address.country].map(normalize).join("|");
  if (!key.replaceAll("|", "")) return null;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.coordinates;
  if (cached) cache.delete(key);

  const request = requestQueue.then(async () => {
    const coordinates = await queryNominatim(address);
    cache.set(key, {
      coordinates,
      expiresAt: Date.now() + (coordinates ? GEOCODE_SUCCESS_CACHE_MS : GEOCODE_MISS_CACHE_MS),
    });
    return coordinates;
  });
  requestQueue = request.catch(() => null);
  return request;
}

async function getDrivingRoute(from, to) {
  const cacheKey = `${from.latitude},${from.longitude}|${to.latitude},${to.longitude}`;
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey);
  const baseUrl = process.env.ROUTING_BASE_URL || "https://router.project-osrm.org/route/v1/driving";
  const url = `${baseUrl}/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;
  const request = routeQueue.then(async () => {
    const wait = 1000 - (Date.now() - lastRouteRequestAt);
    if (lastRouteRequestAt && wait > 0) await sleep(wait);
    lastRouteRequestAt = Date.now();
    const response = await fetch(url, {
      headers: { "User-Agent": process.env.ROUTING_USER_AGENT || "ShipEase/1.0 (logistics route lookup)" },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Routing service returned ${response.status}`);
    const body = await response.json();
    if (body.code !== "Ok" || !body.routes?.[0]?.geometry?.coordinates?.length) return null;
    const route = {
      coordinates: body.routes[0].geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
      distanceMeters: body.routes[0].distance,
      durationSeconds: body.routes[0].duration,
    };
    routeCache.set(cacheKey, route);
    return route;
  });
  routeQueue = request.catch(() => null);
  return request;
}

module.exports = { geocodeAddress, getDrivingRoute };
