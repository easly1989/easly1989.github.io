// Pesaro's weather, and what the window makes of it, for the scene (issue #160, ticket 10). It is the CSS room's (room.js, "the weather in
// Pesaro, outside it") taken over as it is, down to what is kept in the session and the checks' ?weather=<look>-day|night (clear, partly,
// overcast, fog, rain, snow, storm) and &wind=1, so that a visit shares one answer between the two rooms; the CSS room goes at ticket 15 and
// takes its copy with it.
// The state is { day, code, cloud, precip, wind, temp, rise, set } (cloud in %, wind in km/h, rise and set in ms, when known).

const URL = "https://api.open-meteo.com/v1/forecast?latitude=43.91&longitude=12.91&current=temperature_2m,weather_code,is_day,cloud_cover,precipitation,wind_speed_10m&daily=sunrise,sunset&timezone=auto&forecast_days=1";
const FORCE = {};
for (const [name, code, cloud, precip] of [["clear", 0, 0, 0], ["partly", 2, 50, 0], ["overcast", 3, 100, 0], ["fog", 45, 100, 0], ["rain", 63, 100, 2], ["snow", 73, 100, 1], ["storm", 95, 100, 6]]) {
  FORCE[name + "-day"] = { day: true, code, cloud, precip, wind: 6, temp: name === "snow" ? -1 : 18 };
  FORCE[name + "-night"] = { day: false, code, cloud, precip, wind: 6, temp: name === "snow" ? -3 : 11 };
}
const KEPT = 1; // (the shape of what is kept: a new one is never read back as the old)
// the forced looks' names, and one of them as a state (the debug panel's: a wind or not)
export const LOOKS = Object.keys(FORCE);
export const forced = (name, wind = false) => ({ ...FORCE[name], ...(wind ? { wind: 45 } : null) });

// the answer now, if there is one already (forced, or kept for 15 minutes, a failure for one); otherwise null, and `then(w)` is called if
// the request brings one. Until then, or if it never does, the window is as it always was.
export function loadWeather(then) {
  const q = new URLSearchParams(location.search);
  if (Object.prototype.hasOwnProperty.call(FORCE, q.get("weather"))) return { ...FORCE[q.get("weather")], ...(q.get("wind") === "1" ? { wind: 45 } : null) };
  let kept = null;
  try {
    kept = JSON.parse(sessionStorage.getItem("weather"));
  } catch (e) {}
  if (kept && kept.v === KEPT && Date.now() - kept.at < (kept.w ? 15 : 1) * 60000) return kept.w;
  const stop = new AbortController(),
    late = setTimeout(() => stop.abort(), 5000);
  fetch(URL, { signal: stop.signal })
    .then((r) => {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(read)
    .catch((e) => {
      console.debug("No weather for the window:", e && e.message);
      return null;
    })
    .then((w) => {
      clearTimeout(late);
      try {
        sessionStorage.setItem("weather", JSON.stringify({ v: KEPT, at: Date.now(), w }));
      } catch (e) {}
      if (w) then(w);
    });
  return null;
}

// what of Open-Meteo's answer the window uses; an answer without the sky and how warm it is throws, one without rain or wind has none
function read(j) {
  const c = j.current,
    n = (v) => {
      if (typeof v !== "number" || !isFinite(v)) throw new Error("not the answer asked for");
      return v;
    },
    or0 = (v) => (v == null ? 0 : n(v));
  const w = { day: n(c.is_day) === 1, code: n(c.weather_code), cloud: n(c.cloud_cover), precip: or0(c.precipitation), wind: or0(c.wind_speed_10m), temp: n(c.temperature_2m) };
  // (its times are Pesaro's, without their offset)
  const at = (s) => Date.parse(s + "Z") - n(j.utc_offset_seconds) * 1000;
  try {
    w.rise = n(at(j.daily.sunrise[0]));
    w.set = n(at(j.daily.sunset[0]));
  } catch (e) {}
  return w;
}

// whether the sun is up: by sunrise and sunset, to the minute, when known, or else by Open-Meteo's is_day, which holds for its quarter of an hour
const sunUp = (w) => (w.rise < w.set ? Date.now() > w.rise && Date.now() < w.set : w.day);
// how much daylight there is, from 0 by night to 1 by day, rising through the 40 minutes round sunrise and falling through those round sunset
function daylight(w) {
  if (!(w.rise < w.set)) return w.day ? 1 : 0;
  const m = Math.min(Date.now() - w.rise, w.set - Date.now()) / 60000;
  return Math.min(1, Math.max(0, 0.5 + m / 40));
}
// what the window shows of it, from the WMO weather code (an unknown one is a clear sky)
export function look(w) {
  const c = w.code;
  if (c === 2) return "partly";
  if (c === 3) return "overcast";
  if (c === 45 || c === 48) return "fog";
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return "rain";
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
  if (c >= 95 && c <= 99) return "storm";
  return "clear";
}
// The window's light, from the weather: whether the sky is the day's, the colour of what comes in, the sun's or the moon's; how strong its beam is
// (none from about 85% cloud, an overcast sky, and fading out from 50%); how much daylight fills the room (0 by night, and under a sky all cloud less,
// as far as the words on the desk still read at 4.5:1); and how soft its shadows are (fog, rain, snow and a storm let no beam through and leave it all
// diffuse; snow brightens what comes in a little. None goes below an overcast sky's: a storm's dark is the window's, the words on the desk would not
// read at 4.5:1 in a room any darker)
export function windowLight(w) {
  const sun = daylight(w),
    up = sunUp(w),
    l = look(w),
    wet = l !== "clear" && l !== "partly" && l !== "overcast",
    clear = wet ? 0 : Math.min(1, Math.max(0, (85 - w.cloud) / 35));
  const fill = sun * Math.min(1, (1 - (0.28 * Math.max(w.cloud, wet ? 100 : 0)) / 100) * (l === "snow" ? 1.05 : 1));
  return { day: up, colour: up ? "#ffe4a0" : "#b9c8fa", beam: clear * (up ? sun : 1 - sun), fill, soft: wet ? 1 : w.cloud / 100 };
}
