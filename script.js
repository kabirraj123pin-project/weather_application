/* ===== weathercast Weather App — script.js ===== */

const API_KEY = 'aa121ecda4fe38719724e355fd9117d4';
const BASE    = 'https://api.openweathermap.org/data/2.5';
const GEO     = 'https://api.openweathermap.org/geo/1.0';

/* ── DOM References ─────────────────────────────────── */
const searchInput  = document.getElementById('searchInput');
const searchBtn    = document.getElementById('searchBtn');
const geoBtn       = document.getElementById('geoBtn');
const suggestions  = document.getElementById('suggestions');
const loaderWrap   = document.getElementById('loaderWrap');
const errorWrap    = document.getElementById('errorWrap');
const weatherMain  = document.getElementById('weatherMain');
const bgLayer      = document.getElementById('bgLayer');

/* ── State ──────────────────────────────────────────── */
let currentUnit   = 'C';      // 'C' or 'F'
let rawData       = null;      // latest API response (Celsius)
let forecastData  = null;

/* ══════════════════════════════════════════════════════
   INIT — spawn background particles & load default city
══════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  spawnParticles(40);
  fetchWeather('New Delhi');   // default city
});

/* ── Search events ──────────────────────────────────── */
searchBtn.addEventListener('click', doSearch);
searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(); });
searchInput.addEventListener('input',   debounce(fetchSuggestions, 350));
searchInput.addEventListener('blur',    () => setTimeout(() => suggestions.classList.remove('open'), 200));

geoBtn.addEventListener('click', () => {
  if (!navigator.geolocation) return alert('Geolocation not supported.');
  geoBtn.style.opacity = '0.5';
  navigator.geolocation.getCurrentPosition(
    pos => {
      geoBtn.style.opacity = '1';
      fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude);
    },
    () => { geoBtn.style.opacity = '1'; alert('Location access denied.'); }
  );
});

function doSearch() {
  const city = searchInput.value.trim();
  if (!city) return;
  suggestions.classList.remove('open');
  fetchWeather(city);
}

/* ══════════════════════════════════════════════════════
   AUTOCOMPLETE SUGGESTIONS
══════════════════════════════════════════════════════ */
async function fetchSuggestions() {
  const q = searchInput.value.trim();
  if (q.length < 2) { suggestions.classList.remove('open'); return; }
  try {
    const res  = await fetch(`${GEO}/direct?q=${encodeURIComponent(q)}&limit=5&appid=${API_KEY}`);
    const data = await res.json();
    if (!data.length) { suggestions.classList.remove('open'); return; }

    suggestions.innerHTML = data.map(c =>
      `<div class="suggestion-item" data-name="${c.name}" data-lat="${c.lat}" data-lon="${c.lon}">
         📍 ${c.name}<span>${c.state ? c.state + ', ' : ''}${c.country}</span>
       </div>`
    ).join('');
    suggestions.classList.add('open');

    suggestions.querySelectorAll('.suggestion-item').forEach(el => {
      el.addEventListener('click', () => {
        searchInput.value = el.dataset.name;
        suggestions.classList.remove('open');
        fetchWeatherByCoords(el.dataset.lat, el.dataset.lon);
      });
    });
  } catch { /* silent */ }
}

/* ══════════════════════════════════════════════════════
   FETCH WEATHER (by city name)
══════════════════════════════════════════════════════ */
async function fetchWeather(city) {
  showLoader();
  try {
    const [weather, forecast] = await Promise.all([
      fetch(`${BASE}/weather?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`).then(r => r.json()),
      fetch(`${BASE}/forecast?q=${encodeURIComponent(city)}&units=metric&cnt=40&appid=${API_KEY}`).then(r => r.json())
    ]);
    if (weather.cod !== 200) throw new Error('not found');
    rawData = weather; forecastData = forecast;
    renderWeather(weather, forecast);
  } catch {
    showError();
  }
}

async function fetchWeatherByCoords(lat, lon) {
  showLoader();
  try {
    const [weather, forecast] = await Promise.all([
      fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`).then(r => r.json()),
      fetch(`${BASE}/forecast?lat=${lat}&lon=${lon}&units=metric&cnt=40&appid=${API_KEY}`).then(r => r.json())
    ]);
    if (weather.cod !== 200) throw new Error('not found');
    rawData = weather; forecastData = forecast;
    renderWeather(weather, forecast);
  } catch {
    showError();
  }
}

/* ══════════════════════════════════════════════════════
   RENDER
══════════════════════════════════════════════════════ */
function renderWeather(w, fc) {
  // --- Location & meta ---
  document.getElementById('cityName').textContent   = w.name;
  document.getElementById('countryCode').textContent = w.sys.country;
  document.getElementById('heroDate').textContent   = formatDate(new Date());

  // --- Temperature ---
  renderTemp(w.main.temp, w.main.feels_like);

  // --- Description & icon ---
  document.getElementById('heroDesc').textContent = w.weather[0].description;
  document.getElementById('heroIcon').textContent = weatherEmoji(w.weather[0].id, isDayTime(w));

  // --- Quick stats ---
  document.getElementById('humidity').textContent  = w.main.humidity + '%';
  document.getElementById('windSpeed').textContent = msToKmh(w.wind.speed) + ' km/h';
  document.getElementById('visibility').textContent= (w.visibility / 1000).toFixed(1) + ' km';
  document.getElementById('pressure').textContent  = w.main.pressure + ' hPa';

  // --- Sunrise / Sunset ---
  const tz = w.timezone;
  document.getElementById('sunrise').textContent = unixToTime(w.sys.sunrise, tz);
  document.getElementById('sunset').textContent  = unixToTime(w.sys.sunset,  tz);
  animateSunArc(w.sys.sunrise, w.sys.sunset, tz);

  // --- Rings ---
  const cloudPct = w.clouds.all;
  document.getElementById('cloudCover').textContent = cloudPct;
  animateRing('cloudArc', cloudPct, '#00D4FF');

  const uv = w.uvi !== undefined ? Math.round(w.uvi) : '--';
  document.getElementById('uvIndex').textContent = uv;
  if (typeof uv === 'number') animateRing('uvArc', Math.min(uv * 10, 100), '#FFD166');

  // --- Wind compass ---
  document.getElementById('windSpeedEx').textContent = msToKmh(w.wind.speed) + ' km/h';
  document.getElementById('windGust').textContent    = w.wind.gust ? msToKmh(w.wind.gust) + ' km/h' : 'N/A';
  document.getElementById('windDir').textContent     = (w.wind.deg || 0) + '°';
  rotateCompass(w.wind.deg || 0);

  // --- Hourly ---
  renderHourly(fc.list.slice(0, 8));

  // --- 5-Day ---
  renderForecast(fc.list);

  // --- Background ---
  updateBackground(w.weather[0].id, isDayTime(w));

  showWeather();
}

/* ── Temperature rendering & unit switching ─────────── */
function renderTemp(tempC, feelsC) {
  const t = currentUnit === 'C' ? Math.round(tempC) : toF(tempC);
  const f = currentUnit === 'C' ? Math.round(feelsC) : toF(feelsC);
  const sym = currentUnit === 'C' ? '°C' : '°F';

  document.getElementById('heroTemp').textContent = t + '°';
  document.getElementById('feelsLike').textContent = f + sym;
}

window.switchUnit = function(unit) {
  if (!rawData) return;
  currentUnit = unit;
  document.getElementById('btnC').classList.toggle('active', unit === 'C');
  document.getElementById('btnF').classList.toggle('active', unit === 'F');
  renderTemp(rawData.main.temp, rawData.main.feels_like);
  if (forecastData) renderHourly(forecastData.list.slice(0, 8));
  if (forecastData) renderForecast(forecastData.list);
};

/* ── Hourly Scroll ──────────────────────────────────── */
function renderHourly(list) {
  const wrap = document.getElementById('hourlyScroll');
  const now  = Math.floor(Date.now() / 1000);

  wrap.innerHTML = list.map((item, i) => {
    const isNow  = i === 0;
    const temp   = currentUnit === 'C' ? Math.round(item.main.temp) + '°C' : toF(item.main.temp) + '°F';
    const hour   = new Date(item.dt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const emoji  = weatherEmoji(item.weather[0].id, true);
    return `<div class="hourly-item ${isNow ? 'now' : ''}">
      <span class="hourly-time ${isNow ? 'now-label' : ''}">${isNow ? 'Now' : hour}</span>
      <span class="hourly-icon">${emoji}</span>
      <span class="hourly-temp">${temp}</span>
    </div>`;
  }).join('');
}

/* ── 5-Day Forecast ─────────────────────────────────── */
function renderForecast(list) {
  const days = {};
  list.forEach(item => {
    const d = new Date(item.dt * 1000);
    const key = d.toDateString();
    if (!days[key]) days[key] = { min: item.main.temp_min, max: item.main.temp_max, ids: [], date: d };
    days[key].min = Math.min(days[key].min, item.main.temp_min);
    days[key].max = Math.max(days[key].max, item.main.temp_max);
    days[key].ids.push(item.weather[0].id);
  });

  const keys   = Object.keys(days).slice(0, 5);
  const allMax = keys.map(k => days[k].max);
  const globalMin = Math.min(...keys.map(k => days[k].min));
  const globalMax = Math.max(...allMax);
  const range  = globalMax - globalMin || 1;

  const wrap = document.getElementById('forecastList');
  wrap.innerHTML = keys.map(k => {
    const d    = days[k];
    const name = k === new Date().toDateString() ? 'Today' : d.date.toLocaleDateString('en', { weekday: 'short' });
    const min  = currentUnit === 'C' ? Math.round(d.min) + '°' : toF(d.min) + '°';
    const max  = currentUnit === 'C' ? Math.round(d.max) + '°' : toF(d.max) + '°';
    const icon = weatherEmoji(d.ids[Math.floor(d.ids.length / 2)], true);
    const barW = Math.round(((d.max - globalMin) / range) * 100);

    return `<div class="forecast-item">
      <span class="fc-day">${name}</span>
      <span class="fc-icon">${icon}</span>
      <div class="fc-bar-wrap">
        <span class="fc-min">${min}</span>
        <div class="fc-bar-track"><div class="fc-bar-fill" style="width:${barW}%"></div></div>
        <span class="fc-max">${max}</span>
      </div>
    </div>`;
  }).join('');
}

/* ═══════════════════════════════════════════════════════
   BACKGROUND THEME
═══════════════════════════════════════════════════════ */
function updateBackground(id, isDay) {
  bgLayer.className = 'bg-layer';
  if (!isDay) { bgLayer.classList.add('clear'); return; }
  if (id >= 200 && id < 300) bgLayer.classList.add('storm');
  else if (id >= 300 && id < 600) bgLayer.classList.add('rain');
  else if (id >= 600 && id < 700) bgLayer.classList.add('snow');
  else if (id === 800) bgLayer.classList.add('sunny');
  else bgLayer.classList.add('clear');
}

/* ═══════════════════════════════════════════════════════
   ANIMATIONS
═══════════════════════════════════════════════════════ */
function animateRing(id, pct, color) {
  const arc = document.getElementById(id);
  if (!arc) return;
  const circumference = Math.PI * 32; // ~100.5
  const filled = (pct / 100) * circumference;
  arc.style.stroke = color;
  setTimeout(() => { arc.style.strokeDasharray = `${filled} ${circumference}`; }, 200);
}

function animateSunArc(sunriseTs, sunsetTs, tz) {
  const now     = Date.now() / 1000;
  const total   = sunsetTs - sunriseTs;
  const elapsed = Math.min(Math.max(now - sunriseTs, 0), total);
  const pct     = elapsed / total;
  const arcLen  = 130;

  setTimeout(() => {
    const fill  = document.getElementById('sunArcPath');
    const dot   = document.getElementById('sunDot');
    if (!fill || !dot) return;
    const drawn = pct * arcLen;
    fill.style.strokeDashoffset = arcLen - drawn;

    // Move dot along arc (approximation)
    const angle = Math.PI - pct * Math.PI;
    const cx = 50 + 45 * Math.cos(angle);
    const cy = 50 - 45 * Math.sin(angle);
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', cy);
  }, 400);
}

function rotateCompass(deg) {
  document.getElementById('compassNeedle').style.transform = `translate(-50%, -100%) rotate(${deg}deg)`;
}

/* ─────── Particles ─────────────────────────────────── */
function spawnParticles(count) {
  const wrap = document.getElementById('particles');
  for (let i = 0; i < count; i++) {
    const p  = document.createElement('div');
    p.className = 'particle';
    const d  = (2 + Math.random() * 4).toFixed(1) + 's';
    const dl = (Math.random() * 4).toFixed(1) + 's';
    p.style.cssText = `left:${Math.random()*100}%;top:${Math.random()*100}%;--d:${d};animation-delay:${dl};opacity:${Math.random()*0.5+0.1}`;
    wrap.appendChild(p);
  }
}

/* ═══════════════════════════════════════════════════════
   STATE HELPERS
═══════════════════════════════════════════════════════ */
function showLoader() {
  loaderWrap.style.display = 'flex';
  errorWrap.classList.add('hidden');
  weatherMain.classList.add('hidden');
}
function showError() {
  loaderWrap.style.display = 'none';
  errorWrap.classList.remove('hidden');
  weatherMain.classList.add('hidden');
}
function showWeather() {
  loaderWrap.style.display = 'none';
  errorWrap.classList.add('hidden');
  weatherMain.classList.remove('hidden');
}

/* ═══════════════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════════════ */
function msToKmh(ms) { return Math.round(ms * 3.6); }
function toF(c)      { return Math.round(c * 9 / 5 + 32); }

function isDayTime(w) {
  const now = Math.floor(Date.now() / 1000);
  return now >= w.sys.sunrise && now <= w.sys.sunset;
}

function unixToTime(ts, tz) {
  const d = new Date((ts + tz) * 1000);
  return d.toISOString().slice(11, 16);   // HH:MM in UTC adjusted
}

function formatDate(d) {
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function debounce(fn, ms) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

/* ── Weather emoji map ──────────────────────────────── */
function weatherEmoji(id, isDay = true) {
  if (id >= 200 && id < 300) return '⛈';
  if (id >= 300 && id < 400) return '🌦';
  if (id >= 500 && id < 510) return isDay ? '🌧' : '🌧';
  if (id === 511)             return '🌨';
  if (id >= 520 && id < 600) return '🌦';
  if (id >= 600 && id < 610) return '❄️';
  if (id >= 610 && id < 620) return '🌨';
  if (id >= 620 && id < 700) return '⛄';
  if (id >= 700 && id < 800) return '🌫';
  if (id === 800) return isDay ? '☀️' : '🌙';
  if (id === 801) return isDay ? '🌤' : '🌙';
  if (id === 802) return '⛅';
  if (id >= 803)  return '☁️';
  return '🌡';
}