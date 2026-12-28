const $ = id => document.getElementById(id);
const STORAGE_KEY = 'monapp-evenements-v1';
const EVENT_CATEGORIES = {
  appointment: { label: 'Rendez-vous', color: '#2473d1' },
  personal: { label: 'Personnel', color: '#15966a' },
  goal: { label: 'Défi du jour', color: '#e28b20' },
  important: { label: 'Important', color: '#d64b55' }
};

let data = {};
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) data = saved;
} catch (error) {}

function createEventId() {
  return globalThis.crypto?.randomUUID?.() || 'event-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}

let migratedEvents = false;
Object.keys(data).forEach(date => {
  if (!Array.isArray(data[date])) {
    delete data[date];
    migratedEvents = true;
    return;
  }
  data[date] = data[date].filter(event => event && typeof event === 'object').map(event => {
    const category = EVENT_CATEGORIES[event.category] ? event.category : 'appointment';
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(event.startDate || '') ? event.startDate : date;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(event.endDate || '') && event.endDate >= startDate
      ? event.endDate
      : startDate;
    const completedDates = Array.isArray(event.completedDates)
      ? [...new Set(event.completedDates.filter(completedDate =>
        /^\d{4}-\d{2}-\d{2}$/.test(completedDate) &&
        completedDate >= startDate && completedDate <= endDate))]
      : category === 'goal' && event.completed === true ? [startDate] : [];
    const { completed, ...eventData } = event;
    const normalized = {
      ...eventData,
      id: typeof event.id === 'string' ? event.id : createEventId(),
      title: typeof event.title === 'string' ? event.title : 'Événement',
      time: typeof event.time === 'string' ? event.time : '',
      category,
      startDate,
      endDate,
      completedDates: category === 'goal' ? completedDates : []
    };
    if (normalized.id !== event.id || category !== event.category ||
        normalized.title !== event.title || normalized.time !== event.time ||
        startDate !== event.startDate || endDate !== event.endDate ||
        JSON.stringify(normalized.completedDates) !== JSON.stringify(event.completedDates || []) ||
        Object.hasOwn(event, 'completed')) migratedEvents = true;
    return normalized;
  });
});
if (migratedEvents) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

let calendarDate = new Date();
let chosenDate = new Date(calendarDate);
const key = date => date.getFullYear() + '-' +
  String(date.getMonth() + 1).padStart(2, '0') + '-' +
  String(date.getDate()).padStart(2, '0');

function eventsOnDate(dateKey) {
  return Object.entries(data).flatMap(([startKey, events]) =>
    events.filter(event => {
      const startDate = event.startDate || startKey;
      const endDate = event.endDate || startDate;
      return dateKey >= startDate && dateKey <= endDate;
    })
  );
}

function isEventCompletedOnDate(event, dateKey) {
  return Array.isArray(event.completedDates) && event.completedDates.includes(dateKey);
}

function show(view) {
  ['home', 'weather', 'cal'].forEach(id => $(id).classList.toggle('hidden', id !== view));
  document.querySelectorAll('nav button[data-view]').forEach(button =>
    button.classList.toggle('active', button.dataset.view === view));
  if (view === 'cal') drawCalendar();
  if (view === 'weather') {
    loadWeather();
    initializeWeatherMap();
    if (!locationRequestStarted) {
      locationRequestStarted = true;
      locateMapUser();
    }
  }
  if (view === 'home') drawDailyGoals();
}

document.querySelectorAll('nav button[data-view]').forEach(button =>
  button.addEventListener('click', () => show(button.dataset.view)));
$('homeWeather').addEventListener('click', () => show('weather'));

function drawCalendar() {
  $('month').textContent = calendarDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  $('days').replaceChildren();
  const start = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
  const offset = (start.getDay() + 6) % 7;
  const todayKey = key(new Date());

  for (let i = 0; i < 42; i++) {
    const day = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1 - offset + i);
    const dayKey = key(day);
    const events = eventsOnDate(dayKey);
    const button = document.createElement('button');
    button.type = 'button';
    button.classList.toggle('other-month', day.getMonth() !== calendarDate.getMonth());
    button.classList.toggle('today', dayKey === todayKey);
    button.classList.toggle('selected-day', dayKey === key(chosenDate));
    button.setAttribute('aria-label', day.toLocaleDateString('fr-FR', { dateStyle: 'full' }) +
      (events.length ? ', ' + events.length + (events.length === 1 ? ' élément' : ' éléments') : ''));

    const dayNumber = document.createElement('span');
    dayNumber.textContent = String(day.getDate());
    button.append(dayNumber);
    const dots = document.createElement('span');
    dots.className = 'day-dots';
    dots.setAttribute('aria-hidden', 'true');
    events.slice(0, 5).forEach(event => {
      const dot = document.createElement('i');
      dot.className = 'day-dot';
      dot.style.backgroundColor = EVENT_CATEGORIES[event.category]?.color || EVENT_CATEGORIES.appointment.color;
      dots.append(dot);
    });
    button.append(dots);
    button.addEventListener('click', () => {
      chosenDate = day;
      calendarDate = new Date(day.getFullYear(), day.getMonth(), 1);
      resetEventForm();
      drawCalendar();
    });
    $('days').append(button);
  }

  $('date').textContent = chosenDate.toLocaleDateString('fr-FR', { dateStyle: 'full' });
  $('events').replaceChildren();
  eventsOnDate(key(chosenDate)).forEach(event => {
    const category = EVENT_CATEGORIES[event.category] || EVENT_CATEGORIES.appointment;
    const item = document.createElement('li');
    item.className = 'event-item';
    item.style.setProperty('--event-color', category.color);

    const content = document.createElement('div');
    content.className = 'event-item-content';
    content.append(document.createTextNode(event.title + (event.time ? ' à ' + event.time : '')));
    if (event.endDate > event.startDate) {
      const dateRange = document.createElement('span');
      dateRange.className = 'event-date-range';
      dateRange.textContent = ' · ' + new Date(event.startDate + 'T12:00:00').toLocaleDateString('fr-FR', {
        day: 'numeric', month: 'short'
      }) + ' – ' + new Date(event.endDate + 'T12:00:00').toLocaleDateString('fr-FR', {
        day: 'numeric', month: 'short'
      });
      content.append(dateRange);
    }
    const kind = document.createElement('span');
    kind.className = 'event-kind';
    kind.textContent = category.label;
    content.append(kind);
    if (isEventCompletedOnDate(event, key(chosenDate))) {
      const completed = document.createElement('span');
      completed.className = 'completed-label';
      completed.textContent = '✓ Terminé';
      content.append(completed);
    }

    const actions = document.createElement('span');
    actions.className = 'event-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Modifier';
    edit.addEventListener('click', () => editEvent(event));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Supprimer';
    remove.addEventListener('click', () => {
      if (!confirm('Supprimer cet élément du calendrier ?')) return;
      const startDate = event.startDate || key(chosenDate);
      data[startDate] = (data[startDate] || []).filter(item => item.id !== event.id);
      if (!data[startDate].length) delete data[startDate];
      resetEventForm();
      saveCalendar();
    });

    actions.append(edit, remove);
    item.append(content, actions);
    $('events').append(item);
  });
}

function editEvent(event) {
  $('eventId').value = event.id;
  $('title').value = event.title;
  $('time').value = event.time;
  $('category').value = event.category;
  $('startDate').value = event.startDate || key(chosenDate);
  $('endDate').value = event.endDate || event.startDate || key(chosenDate);
  $('saveEvent').textContent = 'Enregistrer les modifications';
  $('cancelEdit').classList.remove('hidden');
  $('title').focus();
}

function resetEventForm() {
  $('form').reset();
  $('eventId').value = '';
  $('startDate').value = key(chosenDate);
  $('endDate').value = key(chosenDate);
  $('saveEvent').textContent = 'Ajouter au calendrier';
  $('cancelEdit').classList.add('hidden');
}

function drawDailyGoals() {
  const today = key(new Date());
  const goals = eventsOnDate(today).filter(event => event.category === 'goal');
  const completed = goals.filter(event => isEventCompletedOnDate(event, today)).length;
  const next = goals.find(event => !isEventCompletedOnDate(event, today));
  const section = $('dailyGoals');
  section.replaceChildren();

  const heading = document.createElement('div');
  heading.className = 'daily-goals-heading';
  const headingCopy = document.createElement('div');
  const title = document.createElement('h2');
  title.id = 'dailyGoalsTitle';
  title.textContent = '🎯 Défis du jour';
  const date = document.createElement('div');
  date.className = 'daily-goals-date';
  date.textContent = new Date().toLocaleDateString('fr-FR', { dateStyle: 'full' });
  headingCopy.append(title, date);
  heading.append(headingCopy);
  if (goals.length) {
    const progress = document.createElement('span');
    progress.className = 'daily-goals-progress';
    progress.textContent = completed + ' / ' + goals.length + ' terminés';
    heading.append(progress);
  }
  section.append(heading);

  const message = document.createElement('p');
  message.className = 'daily-goals-message';
  if (!goals.length) {
    message.textContent = 'Aucun défi prévu aujourd’hui. Vous pouvez en ajouter dans le calendrier.';
    section.append(message);
    return;
  }
  if (!next) {
    message.classList.add('celebration');
    message.textContent = '🎉 Bravo ! Tous tes défis du jour sont réussis. Profite de ta journée !';
    section.append(message);
    return;
  }

  message.textContent = 'Voici le prochain défi à relever :';
  section.append(message);
  const row = document.createElement('label');
  row.className = 'daily-goal-row';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.setAttribute('aria-label', 'Marquer « ' + next.title + ' » comme réussi');
  checkbox.addEventListener('change', () => {
    const completedDates = Array.isArray(next.completedDates) ? next.completedDates : [];
    next.completedDates = checkbox.checked
      ? [...new Set([...completedDates, today])]
      : completedDates.filter(date => date !== today);
    saveCalendar();
  });
  const copy = document.createElement('span');
  const goalTitle = document.createElement('span');
  goalTitle.className = 'daily-goal-title';
  goalTitle.textContent = next.title;
  copy.append(goalTitle);
  if (next.time) {
    const time = document.createElement('span');
    time.className = 'daily-goal-time';
    time.textContent = 'Prévu à ' + next.time;
    copy.append(time);
  }
  row.append(checkbox, copy);
  section.append(row);
}

function saveCalendar() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  drawCalendar();
  drawDailyGoals();
}

$('prev').addEventListener('click', () => {
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
  chosenDate = new Date(calendarDate);
  resetEventForm();
  drawCalendar();
});
$('next').addEventListener('click', () => {
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
  chosenDate = new Date(calendarDate);
  resetEventForm();
  drawCalendar();
});
$('form').addEventListener('submit', event => {
  event.preventDefault();
  const title = $('title').value.trim();
  const startDate = $('startDate').value;
  const endDate = $('endDate').value;
  if (!title || !startDate || !endDate) return;
  if (endDate < startDate) {
    alert('La date de fin doit être le même jour ou après la date de début.');
    return;
  }
  const eventId = $('eventId').value;
  const oldStartDate = eventId
    ? Object.keys(data).find(date => data[date].some(item => item.id === eventId))
    : null;
  const existing = oldStartDate ? data[oldStartDate].find(item => item.id === eventId) : null;
  if (existing) {
    if (oldStartDate !== startDate) {
      data[oldStartDate] = data[oldStartDate].filter(item => item.id !== eventId);
      if (!data[oldStartDate].length) delete data[oldStartDate];
      (data[startDate] ||= []).push(existing);
    }
    existing.title = title;
    existing.time = $('time').value;
    existing.category = $('category').value;
    existing.startDate = startDate;
    existing.endDate = endDate;
    existing.completedDates = existing.category === 'goal'
      ? (existing.completedDates || []).filter(date => date >= startDate && date <= endDate)
      : [];
  } else {
    (data[startDate] ||= []).push({
      id: createEventId(),
      title,
      time: $('time').value,
      category: $('category').value,
      startDate,
      endDate,
      completedDates: []
    });
  }
  resetEventForm();
  saveCalendar();
});
$('cancelEdit').addEventListener('click', resetEventForm);

resetEventForm();
drawDailyGoals();
setInterval(drawDailyGoals, 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) drawDailyGoals();
});

const WEATHER_LOCATION = {
  name: 'Cugnaux',
  region: 'près de Toulouse',
  latitude: 43.5387,
  longitude: 1.3444
};

const WEATHER_CODES = {
  0: ['Ciel dégagé', '☀️'],
  1: ['Plutôt dégagé', '🌤️'],
  2: ['Partiellement nuageux', '⛅'],
  3: ['Couvert', '☁️'],
  45: ['Brouillard', '🌫️'],
  48: ['Brouillard givrant', '🌫️'],
  51: ['Bruine légère', '🌦️'],
  53: ['Bruine', '🌦️'],
  55: ['Bruine forte', '🌦️'],
  56: ['Bruine verglaçante légère', '🌧️'],
  57: ['Bruine verglaçante', '🌧️'],
  61: ['Pluie faible', '🌧️'],
  63: ['Pluie', '🌧️'],
  65: ['Pluie forte', '🌧️'],
  66: ['Pluie verglaçante légère', '🌧️'],
  67: ['Pluie verglaçante', '🌧️'],
  71: ['Neige faible', '🌨️'],
  73: ['Neige', '🌨️'],
  75: ['Neige forte', '❄️'],
  77: ['Grains de neige', '🌨️'],
  80: ['Averses faibles', '🌦️'],
  81: ['Averses', '🌦️'],
  82: ['Averses fortes', '⛈️'],
  85: ['Averses de neige faibles', '🌨️'],
  86: ['Averses de neige fortes', '🌨️'],
  95: ['Orages', '⛈️'],
  96: ['Orages avec grêle légère', '⛈️'],
  99: ['Orages avec grêle', '⛈️']
};

const FORECAST_MODELS = [
  { id: 'meteofrance_seamless', label: 'Météo‑France (AROME + ARPEGE)', near: 0.4, far: 0.25 },
  { id: 'ecmwf_ifs025', label: 'ECMWF IFS', near: 0.25, far: 0.4 },
  { id: 'icon_seamless', label: 'DWD ICON', near: 0.25, far: 0.2 },
  { id: 'ncep_gfs_seamless', label: 'NOAA GFS', near: 0.1, far: 0.15 }
];
const FORECAST_MODEL_IDS = FORECAST_MODELS.map(model => model.id);
const FORECAST_MODEL_KEY = 'multi-model-consensus-v1';
const CURRENT_VARIABLES = [
  'temperature_2m', 'apparent_temperature', 'relative_humidity_2m',
  'precipitation', 'rain', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m'
];
const HOURLY_VARIABLES = [
  'temperature_2m', 'apparent_temperature', 'precipitation_probability',
  'precipitation', 'rain', 'weather_code', 'wind_speed_10m',
  'wind_gusts_10m', 'relative_humidity_2m'
];
const DAILY_VARIABLES = [
  'weather_code', 'temperature_2m_max', 'temperature_2m_min',
  'precipitation_sum', 'precipitation_probability_max',
  'wind_speed_10m_max', 'wind_gusts_10m_max'
];
const MAP_FORECAST_VARIABLES = [
  'precipitation_probability', 'precipitation', 'temperature_2m',
  'apparent_temperature', 'cloud_cover', 'wind_speed_10m',
  'wind_gusts_10m', 'relative_humidity_2m', 'dew_point_2m',
  'pressure_msl', 'uv_index', 'snowfall'
];

let weatherData = null;
let weatherLoadPromise = null;
let weatherLoadModel = null;
let weatherRequestId = 0;
let weatherMap = null;
let radarLayer = null;
let forecastLayer = null;
let mapForecastData = null;
let mapForecastPromise = null;
let marineForecastData = null;
let marineForecastPromise = null;
let radarFrames = [];
let radarPastCount = 0;
let radarDisplayEndIndex = 0;
let userPosition = null;
let locationRequestStarted = false;
let userMarker = null;
let userAccuracyCircle = null;
let mapAnimationTimer = null;
let mapTimelineMode = 'radar';
let mapForecastRequestId = 0;
let marineForecastRequestId = 0;

function activeWeatherLocation() {
  if (!userPosition) return WEATHER_LOCATION;
  return {
    name: 'Votre position',
    latitude: userPosition.latitude,
    longitude: userPosition.longitude
  };
}

function weatherDescription(code) {
  return WEATHER_CODES[code] || ['Conditions indéterminées', '🌡️'];
}

function number(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(digits);
}

function isoHourLabel(iso) {
  const [datePart, timePart = '00:00'] = iso.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) +
    ' · ' + timePart.slice(0, 5);
}

function isoDayLabel(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return date.toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  });
}

function metric(label, value) {
  return '<div class="metric"><span>' + label + '</span><strong>' + value + '</strong></div>';
}

function buildWeatherUrl() {
  const location = activeWeatherLocation();
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    timezone: 'Europe/Paris',
    forecast_days: '7',
    models: FORECAST_MODEL_IDS.join(','),
    current: CURRENT_VARIABLES.join(','),
    hourly: HOURLY_VARIABLES.join(','),
    daily: DAILY_VARIABLES.join(',')
  });
  return 'https://api.open-meteo.com/v1/forecast?' + params.toString();
}

function weightedModelValue(section, variable, index = null, leadHours = 0) {
  const values = FORECAST_MODELS.flatMap(model => {
    const series = section[variable + '_' + model.id];
    const value = index === null ? series : series?.[index];
    return Number.isFinite(value)
      ? [{ value, weight: leadHours <= 48 ? model.near : model.far }]
      : [];
  });
  if (!values.length) return null;
  const totalWeight = values.reduce((total, entry) => total + entry.weight, 0);
  return values.reduce((total, entry) => total + entry.value * entry.weight, 0) / totalWeight;
}

function weightedWeatherCode(section, index = null, leadHours = 0) {
  const weights = new Map();
  FORECAST_MODELS.forEach(model => {
    const series = section['weather_code_' + model.id];
    const value = index === null ? series : series?.[index];
    if (!Number.isFinite(value)) return;
    const weight = leadHours <= 48 ? model.near : model.far;
    const code = Math.round(value);
    weights.set(code, (weights.get(code) || 0) + weight);
  });
  return [...weights.entries()].sort((first, second) => second[1] - first[1])[0]?.[0] ?? null;
}

function combineModelSection(section, variables, isDaily = false) {
  if (!section) return null;
  const combined = { time: section.time };
  variables.forEach(variable => {
    if (variable === 'weather_code') {
      if (Array.isArray(section.time)) {
        combined[variable] = section.time.map((_, index) =>
          weightedWeatherCode(section, index, index * (isDaily ? 24 : 1)));
      } else {
        combined[variable] = weightedWeatherCode(section);
      }
      return;
    }
    if (Array.isArray(section.time)) {
      combined[variable] = section.time.map((_, index) => {
        const leadHours = index * (isDaily ? 24 : 1);
        return weightedModelValue(section, variable, index, leadHours);
      });
    } else {
      combined[variable] = weightedModelValue(section, variable);
    }
  });
  return combined;
}

function combineModelForecast(data) {
  return {
    ...data,
    current: combineModelSection(data.current, CURRENT_VARIABLES),
    hourly: combineModelSection(data.hourly, HOURLY_VARIABLES),
    daily: combineModelSection(data.daily, DAILY_VARIABLES, true)
  };
}

async function loadWeather(force = false) {
  const model = FORECAST_MODEL_KEY;
  const requestUsesPosition = Boolean(userPosition);
  const cacheKey = requestUsesPosition ? null : 'monapp-weather-v2-' + model;

  if (!force && weatherData && weatherData.model === model) return;
  if (!force && weatherLoadPromise && weatherLoadModel === model) return weatherLoadPromise;

  $('weatherError').classList.add('hidden');
  const requestId = ++weatherRequestId;
  weatherLoadModel = model;

  weatherLoadPromise = (async () => {
    try {
      if (!force && cacheKey) {
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey));
          if (cached && cached.data && Date.now() - cached.savedAt < 30 * 60 * 1000 &&
              requestId === weatherRequestId) {
            renderWeather(cached.data, model);
          }
        } catch (error) {}
      }

      const response = await fetch(buildWeatherUrl(), { cache: 'no-store' });
      if (!response.ok) throw new Error('Le service météo a répondu avec une erreur');
      const data = combineModelForecast(await response.json());
      if (!Number.isFinite(data.current?.temperature_2m) ||
          !Number.isFinite(data.hourly?.temperature_2m?.[0]) ||
          !data.daily?.time?.length) {
        throw new Error('Aucun modèle n’a fourni assez de données météo pour établir une synthèse.');
      }

      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), data }));
      if (requestId !== weatherRequestId) return;
      renderWeather(data, model);
    } catch (error) {
      if (requestId !== weatherRequestId) return;
      if ((!weatherData || weatherData.model !== model) && cacheKey) {
        try {
          const cached = JSON.parse(localStorage.getItem(cacheKey));
          if (cached && cached.data) renderWeather(cached.data, model);
        } catch (cacheError) {}
      }
      if (!weatherData || weatherData.model !== model) {
        weatherData = null;
        $('homeWeather').innerHTML = '<span>⚠️ Météo indisponible — vérifiez votre connexion</span>';
        $('weatherDetail').innerHTML = '';
        $('weatherError').textContent = 'Impossible de récupérer la météo pour cette source. Vérifiez votre connexion Internet puis réessayez.';
      } else {
        $('weatherError').textContent = 'Impossible d’actualiser la météo. Les dernières données disponibles pour cette source sont conservées.';
      }
      $('weatherError').classList.remove('hidden');
    } finally {
      if (requestId === weatherRequestId) {
        weatherLoadPromise = null;
        weatherLoadModel = null;
      }
    }
  })();

  return weatherLoadPromise;
}

function renderWeather(data, model) {
  weatherData = { ...data, model };
  const current = data.current;
  const [condition, icon] = weatherDescription(current.weather_code);
  const daily = data.daily;
  const currentHourIndex = current.time
    ? data.hourly.time.findIndex(time => time >= current.time)
    : 0;
  const rainRiskIndex = currentHourIndex >= 0 ? currentHourIndex : 0;
  const rainRisk = data.hourly.precipitation_probability?.[rainRiskIndex] ??
    daily.precipitation_probability_max?.[0];
  const locationName = activeWeatherLocation().name;

  $('homeWeather').innerHTML =
    '<div class="weather-summary-main">' +
      '<div><div style="font-size:14px;text-align:left;opacity:.9">' + locationName + ' · maintenant</div>' +
      '<div class="current-temp">' + number(current.temperature_2m, 0) + '°</div>' +
      '<div>' + condition + '</div></div>' +
      '<div class="weather-icon">' + icon + '</div>' +
    '</div>' +
    '<div class="weather-grid">' +
      metric('Ressenti', number(current.apparent_temperature, 0) + '°') +
      metric('Min / Max', number(daily.temperature_2m_min?.[0], 0) + '° / ' + number(daily.temperature_2m_max?.[0], 0) + '°') +
      metric('Pluie', number(rainRisk, 0) + ' %') +
      metric('Vent', number(current.wind_speed_10m, 0) + ' km/h') +
      metric('Humidité', number(current.relative_humidity_2m, 0) + ' %') +
      metric('Source', sourceLabel(model)) +
    '</div>';

  const nowIndex = currentHourIndex;
  const hourlyStart = nowIndex >= 0 ? nowIndex : 0;
  let hourlyCards = '';
  for (let i = hourlyStart; i < Math.min(hourlyStart + 24, data.hourly.time.length); i++) {
    const [, hourlyIcon] = weatherDescription(data.hourly.weather_code[i]);
    hourlyCards += '<div class="hour-card">' +
      '<span>' + isoHourLabel(data.hourly.time[i]) + '</span>' +
      '<div style="font-size:28px">' + hourlyIcon + '</div>' +
      '<strong>' + number(data.hourly.temperature_2m[i], 0) + '°</strong>' +
      '<div>' + number(data.hourly.precipitation_probability[i], 0) + ' % pluie</div>' +
      '<div>' + number(data.hourly.precipitation[i], 1) + ' mm</div>' +
      '<div>Vent ' + number(data.hourly.wind_speed_10m[i], 0) + ' km/h</div>' +
      '<div>Rafales ' + number(data.hourly.wind_gusts_10m[i], 0) + ' km/h</div>' +
      '<div>Hum. ' + number(data.hourly.relative_humidity_2m[i], 0) + ' %</div>' +
    '</div>';
  }

  let dailyCards = '';
  for (let i = 0; i < data.daily.time.length; i++) {
    const [, dailyIcon] = weatherDescription(data.daily.weather_code[i]);
    dailyCards += '<div class="day-card">' +
      '<strong>' + isoDayLabel(data.daily.time[i]) + '</strong>' +
      '<div style="font-size:32px">' + dailyIcon + '</div>' +
      '<div class="temps">' + number(data.daily.temperature_2m_min[i], 0) + '° / ' + number(data.daily.temperature_2m_max[i], 0) + '°</div>' +
      '<div>Pluie : ' + number(data.daily.precipitation_probability_max[i], 0) + '%</div>' +
      '<div>Précip. : ' + number(data.daily.precipitation_sum[i], 1) + ' mm</div>' +
      '<div>Vent : ' + number(data.daily.wind_speed_10m_max[i], 0) + ' km/h</div>' +
      '<div>Rafales : ' + number(data.daily.wind_gusts_10m_max[i], 0) + ' km/h</div>' +
    '</div>';
  }

  $('weatherDetail').innerHTML =
    '<div class="section-card">' +
      '<h2>Maintenant — ' + locationName + '</h2>' +
      '<div class="weather-summary-main"><div><div class="current-temp" style="color:#2473d1">' + number(current.temperature_2m, 1) + '°</div><div>' + condition + '</div></div><div class="weather-icon">' + icon + '</div></div>' +
      '<div class="detail-grid">' +
        metric('Température ressentie', number(current.apparent_temperature, 1) + ' °C') +
        metric('Humidité', number(current.relative_humidity_2m, 0) + ' %') +
        metric('Précipitations actuelles', number(current.precipitation, 1) + ' mm') +
        metric('Pluie', number(current.rain, 1) + ' mm') +
        metric('Vent', number(current.wind_speed_10m, 1) + ' km/h') +
        metric('Rafales', number(current.wind_gusts_10m, 1) + ' km/h') +
      '</div>' +
    '</div>' +
    '<div class="section-card"><h2>Prévisions heure par heure</h2><div class="hourly-scroll">' + hourlyCards + '</div></div>' +
    '<div class="section-card"><h2>Prochains jours</h2><div class="daily-grid">' + dailyCards + '</div></div>' +
    '<p class="source-note">Données fournies par <strong>Open-Meteo</strong> : ' + sourceLabel(model) + '. ' +
    'AROME et ARPEGE sont des modèles météorologiques mis à disposition via Open-Meteo ; ce n’est pas une connexion directe à l’API officielle de Météo-France. ' +
    'Dernière récupération : ' + new Date().toLocaleString('fr-FR') + '.</p>';

}

function sourceLabel(model) {
  if (model === FORECAST_MODEL_KEY) {
    return 'Synthèse pondérée ' + FORECAST_MODELS.map(source => source.label).join(', ');
  }
  return 'Modèles via Open‑Meteo';
}

function updateModelExplanation() {
  $('modelExplanation').textContent =
    'Cette synthèse combine Météo‑France (AROME + ARPEGE), ECMWF IFS, DWD ICON et NOAA GFS via Open‑Meteo. Jusqu’à 48 h, Météo‑France et ICON pèsent davantage ; au-delà, le poids d’ECMWF augmente. Ces poids sont un choix de l’application, pas une calibration validée : la synthèse reste une estimation, pas une prévision officielle ni un appel direct à l’API de Météo‑France.';
}

const MAP_LAYERS = {
  precipitation_probability: {
    label: 'Risque de précipitation',
    unit: '%',
    min: 0,
    max: 100,
    fields: ['precipitation_probability'],
    stops: ['#edf7ff', '#a7d6fa', '#4b9bea', '#285bb5']
  },
  precipitation: {
    label: 'Précipitations prévues',
    unit: 'mm',
    min: 0,
    max: 12,
    fields: ['precipitation'],
    stops: ['#edf7ff', '#80c3f4', '#367fd1', '#7439b5']
  },
  temperature_2m: {
    label: 'Température',
    unit: '°C',
    min: -5,
    max: 35,
    fields: ['temperature_2m'],
    stops: ['#3751a5', '#55a7e8', '#56b875', '#f0d54e', '#e84e45']
  },
  cloud_cover: {
    label: 'Couverture nuageuse',
    unit: '%',
    min: 0,
    max: 100,
    fields: ['cloud_cover'],
    stops: ['#fff', '#d2dfec', '#849bb4', '#34485e']
  },
  apparent_temperature: {
    label: 'Température ressentie',
    unit: '°C',
    min: -5,
    max: 35,
    fields: ['apparent_temperature'],
    stops: ['#3751a5', '#55a7e8', '#56b875', '#f0d54e', '#e84e45']
  },
  wind_speed_10m: {
    label: 'Vitesse du vent',
    unit: 'km/h',
    min: 0,
    max: 80,
    fields: ['wind_speed_10m'],
    stops: ['#e7f7e9', '#77c68c', '#3482a4', '#7556a5', '#cf4d6c']
  },
  wind_gusts_10m: {
    label: 'Rafales',
    unit: 'km/h',
    min: 0,
    max: 100,
    fields: ['wind_gusts_10m'],
    stops: ['#e7f7e9', '#77c68c', '#3482a4', '#7556a5', '#cf4d6c']
  },
  relative_humidity_2m: {
    label: 'Humidité',
    unit: '%',
    min: 0,
    max: 100,
    fields: ['relative_humidity_2m'],
    stops: ['#fff', '#d6e9fa', '#6ca9d8', '#245582']
  },
  dew_point_2m: {
    label: 'Point de rosée',
    unit: '°C',
    min: -10,
    max: 25,
    fields: ['dew_point_2m'],
    stops: ['#e7e5fa', '#a8a6e8', '#55a6ce', '#287256']
  },
  pressure_msl: {
    label: 'Pression au niveau de la mer',
    unit: 'hPa',
    min: 970,
    max: 1040,
    fields: ['pressure_msl'],
    stops: ['#6546a5', '#4b8ad1', '#52bba1', '#e5d95a', '#df704a']
  },
  uv_index: {
    label: 'Indice UV',
    unit: '',
    min: 0,
    max: 11,
    fields: ['uv_index'],
    stops: ['#69b869', '#ead84b', '#e68b38', '#d7484c', '#7543a8']
  },
  snowfall: {
    label: 'Chutes de neige',
    unit: 'cm',
    min: 0,
    max: 10,
    fields: ['snowfall'],
    stops: ['#f5faff', '#c5e7fc', '#80b9e8', '#7977c7']
  },
  wave_height: {
    label: 'Hauteur des vagues',
    unit: 'm',
    min: 0,
    max: 8,
    fields: ['wave_height'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  wave_period: {
    label: 'Période des vagues',
    unit: 's',
    min: 0,
    max: 20,
    fields: ['wave_period'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  wave_direction: {
    label: 'Direction des vagues',
    unit: '°',
    min: 0,
    max: 360,
    fields: ['wave_direction'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  swell_wave_height: {
    label: 'Hauteur de la houle',
    unit: 'm',
    min: 0,
    max: 6,
    fields: ['swell_wave_height'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  swell_wave_period: {
    label: 'Période de la houle',
    unit: 's',
    min: 0,
    max: 20,
    fields: ['swell_wave_period'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  swell_wave_direction: {
    label: 'Direction de la houle',
    unit: '°',
    min: 0,
    max: 360,
    fields: ['swell_wave_direction'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  wind_wave_height: {
    label: 'Hauteur des vagues de vent',
    unit: 'm',
    min: 0,
    max: 6,
    fields: ['wind_wave_height'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  wind_wave_period: {
    label: 'Période des vagues de vent',
    unit: 's',
    min: 0,
    max: 15,
    fields: ['wind_wave_period'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  wind_wave_direction: {
    label: 'Direction des vagues de vent',
    unit: '°',
    min: 0,
    max: 360,
    fields: ['wind_wave_direction'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  sea_surface_temperature: {
    label: 'Température de la mer',
    unit: '°C',
    min: -2,
    max: 32,
    fields: ['sea_surface_temperature'],
    stops: ['#3751a5', '#55a7e8', '#56b875', '#f0d54e', '#e84e45']
  },
  ocean_current_velocity: {
    label: 'Vitesse du courant',
    unit: 'km/h',
    min: 0,
    max: 5,
    fields: ['ocean_current_velocity'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  },
  ocean_current_direction: {
    label: 'Direction du courant',
    unit: '°',
    min: 0,
    max: 360,
    fields: ['ocean_current_direction'],
    stops: ['#e7f7ff', '#7ec8e3', '#347fbd', '#423b9e']
  }
};

const MARINE_LAYER_KEYS = new Set([
  'wave_height', 'wave_period', 'wave_direction',
  'swell_wave_height', 'swell_wave_period', 'swell_wave_direction',
  'wind_wave_height', 'wind_wave_period', 'wind_wave_direction',
  'sea_surface_temperature', 'ocean_current_velocity', 'ocean_current_direction'
]);

function mapStatus(message, isError = false) {
  const status = $('mapStatus');
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function initializeWeatherMap() {
  if (weatherMap) {
    setTimeout(() => weatherMap.invalidateSize(), 50);
    if (!mapForecastData && !mapForecastPromise) loadMapForecast();
    return;
  }
  if (!window.L) {
    mapStatus('La carte ne peut pas se charger : vérifiez la connexion Internet puis rechargez la page.');
    return;
  }

  const mapOrigin = [WEATHER_LOCATION.latitude, WEATHER_LOCATION.longitude];
  weatherMap = L.map('weatherMap', { preferCanvas: true }).setView(mapOrigin, 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(weatherMap);

  weatherMap.on('moveend', () => {
    loadActiveMapLayer();
  });
  loadRadarFrames();
  loadMapForecast();
  updateMapTimeLabel();
}

function mapLayerKey() {
  return $('mapLayer').value;
}

function currentMapCenter() {
  const center = weatherMap.getCenter();
  return { latitude: center.lat, longitude: center.lng };
}

function currentMapBounds() {
  const bounds = weatherMap.getBounds();
  return {
    south: bounds.getSouth(),
    north: bounds.getNorth(),
    west: bounds.getWest(),
    east: bounds.getEast()
  };
}

function mapViewMatches(data) {
  if (!data || data.zoom !== weatherMap.getZoom()) return false;
  const center = currentMapCenter();
  const bounds = currentMapBounds();
  const centerLatTolerance = data.latitudeStep * 0.15;
  const centerLngTolerance = data.longitudeStep * 0.15;
  const boundsLatitudeSpan = bounds.north - bounds.south;
  const boundsLongitudeSpan = bounds.east - bounds.west;
  return Math.abs(center.latitude - data.center.latitude) <= centerLatTolerance &&
    Math.abs(center.longitude - data.center.longitude) <= centerLngTolerance &&
    Math.abs(boundsLatitudeSpan - data.viewLatitudeSpan) <= data.viewLatitudeSpan * 0.1 &&
    Math.abs(boundsLongitudeSpan - data.viewLongitudeSpan) <= data.viewLongitudeSpan * 0.1;
}

function forecastGridCoordinates() {
  const bounds = currentMapBounds();
  const viewLatitudeSpan = Math.max(bounds.north - bounds.south, 0.001);
  const viewLongitudeSpan = Math.max(bounds.east - bounds.west, 0.001);
  const latitudePadding = viewLatitudeSpan * 0.05;
  const longitudePadding = viewLongitudeSpan * 0.05;
  const south = bounds.south - latitudePadding;
  const west = bounds.west - longitudePadding;
  const latitudeSpan = viewLatitudeSpan + latitudePadding * 2;
  const longitudeSpan = viewLongitudeSpan + longitudePadding * 2;
  const points = [];
  const zoom = weatherMap.getZoom();
  const count = zoom >= 13 ? 13 : zoom >= 10 ? 11 : 9;
  const latitudeStep = latitudeSpan / count;
  const longitudeStep = longitudeSpan / count;
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const latitude = south + latitudeStep * (row + 0.5);
      const longitude = west + longitudeStep * (column + 0.5);
      points.push({ latitude, longitude });
    }
  }
  return {
    points,
    center: currentMapCenter(),
    latitudeStep,
    longitudeStep,
    viewLatitudeSpan,
    viewLongitudeSpan,
    zoom,
  };
}

async function loadMapForecast(force = false) {
  if (!weatherMap || (mapForecastPromise && !force)) return mapForecastPromise;
  if (!force && mapForecastData?.model === FORECAST_MODEL_KEY &&
      mapViewMatches(mapForecastData)) {
    loadForecastOverlay();
    return;
  }

  const model = FORECAST_MODEL_KEY;
  const grid = forecastGridCoordinates();
  const { points } = grid;
  const id = ++mapForecastRequestId;
  mapStatus('Chargement des prévisions Open‑Meteo pour couvrir toute la carte…');

  mapForecastPromise = (async () => {
    try {
      const params = new URLSearchParams({
        latitude: points.map(point => point.latitude.toFixed(4)).join(','),
        longitude: points.map(point => point.longitude.toFixed(4)).join(','),
        timezone: 'Europe/Paris',
        forecast_days: '7',
        models: FORECAST_MODEL_IDS.join(','),
        hourly: MAP_FORECAST_VARIABLES.join(',')
      });
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { cache: 'no-store' });
      if (!response.ok) throw new Error('Open‑Meteo a refusé la demande de prévision cartographique.');
      const responseData = await response.json();
      const sourceLocations = Array.isArray(responseData) ? responseData : [responseData];
      const locations = sourceLocations.map(location => ({
        ...location,
        hourly: combineModelSection(location.hourly, MAP_FORECAST_VARIABLES)
      }));
      if (locations.length !== points.length || locations.some(location => !location.hourly?.time?.length)) {
        throw new Error('Les prévisions cartographiques reçues sont incomplètes.');
      }
      if (id !== mapForecastRequestId) return;
      mapForecastData = { model, ...grid, points, locations, times: locations[0].hourly.time };
      if (mapLayerKey() !== 'radar' && !MARINE_LAYER_KEYS.has(mapLayerKey())) {
        $('mapTimeline').max = String(Math.max(0, mapForecastData.times.length - 1));
        $('mapTimeline').value = '0';
        mapTimelineMode = 'forecast';
        updateMapTimeLabel();
        loadForecastOverlay();
        mapStatus('Prévisions Open‑Meteo affichées sur toute la carte, avec ' +
          points.length + ' zones et ' + mapForecastData.times.length + ' pas horaires.');
      }
    } catch (error) {
      if (id !== mapForecastRequestId) return;
      mapStatus(error.message || 'Impossible de charger les prévisions pour la carte.', true);
    } finally {
      if (id === mapForecastRequestId) {
        mapForecastPromise = null;
        if (mapLayerKey() !== 'radar' && !MARINE_LAYER_KEYS.has(mapLayerKey()) &&
            !mapViewMatches(grid)) loadMapForecast();
      }
    }
  })();
  return mapForecastPromise;
}

async function loadMarineForecast(force = false) {
  if (!weatherMap || (marineForecastPromise && !force)) return marineForecastPromise;
  if (!force && marineForecastData && mapViewMatches(marineForecastData)) {
    loadMarineOverlay();
    return;
  }

  const grid = forecastGridCoordinates();
  const { points } = grid;
  const id = ++marineForecastRequestId;
  mapStatus('Chargement des prévisions marines Open‑Meteo sur toute la carte…');
  marineForecastPromise = (async () => {
    try {
      const params = new URLSearchParams({
        latitude: points.map(point => point.latitude.toFixed(4)).join(','),
        longitude: points.map(point => point.longitude.toFixed(4)).join(','),
        timezone: 'Europe/Paris',
        forecast_days: '7',
        hourly: [
          'wave_height', 'wave_period', 'wave_direction',
          'wind_wave_height', 'wind_wave_period', 'wind_wave_direction',
          'swell_wave_height', 'swell_wave_period', 'swell_wave_direction',
          'sea_surface_temperature', 'ocean_current_velocity', 'ocean_current_direction'
        ].join(',')
      });
      const response = await fetch('https://marine-api.open-meteo.com/v1/marine?' + params, { cache: 'no-store' });
      if (!response.ok) throw new Error('Le service de prévisions marines Open‑Meteo a répondu avec une erreur.');
      const responseData = await response.json();
      const locations = Array.isArray(responseData) ? responseData : [responseData];
      if (locations.length !== points.length || locations.some(location => !location.hourly?.time?.length)) {
        throw new Error('Les prévisions marines reçues sont incomplètes.');
      }
      if (id !== marineForecastRequestId) return;
      marineForecastData = { ...grid, points, locations, times: locations[0].hourly.time };
      if (MARINE_LAYER_KEYS.has(mapLayerKey())) {
        $('mapTimeline').max = String(Math.max(0, marineForecastData.times.length - 1));
        $('mapTimeline').value = '0';
        mapTimelineMode = 'forecast';
        updateMapTimeLabel();
        loadMarineOverlay();
      }
    } catch (error) {
      if (id !== marineForecastRequestId) return;
      mapStatus((error.message || 'Impossible de charger les prévisions marines.') +
        ' Les prévisions marines sont fournies par Open‑Meteo.', true);
    } finally {
      if (id === marineForecastRequestId) {
        marineForecastPromise = null;
        if (MARINE_LAYER_KEYS.has(mapLayerKey()) && !mapViewMatches(grid)) {
          loadMarineForecast();
        }
      }
    }
  })();
  return marineForecastPromise;
}

function loadActiveMapLayer() {
  if (mapLayerKey() === 'radar') return;
  if (MARINE_LAYER_KEYS.has(mapLayerKey())) loadMarineForecast();
  else loadMapForecast();
}

async function loadRadarFrames() {
  try {
    const response = await fetch('https://api.rainviewer.com/public/weather-maps.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Le service radar est momentanément indisponible.');
    const data = await response.json();
    const past = data.radar?.past || [];
    const nowcast = data.radar?.nowcast || [];
    const frames = [...past, ...nowcast].filter(frame => frame.path);
    if (!data.host || !frames.length) throw new Error('Aucune image radar n’est disponible pour le moment.');

    radarPastCount = past.filter(frame => frame.path).length;
    radarFrames = frames.map(frame => ({
      time: frame.time,
      url: data.host + frame.path + '/256/{z}/{x}/{y}/2/1_1.png'
    }));
    if (mapLayerKey() === 'radar') {
      configureRadarTimeline();
      $('mapTimeline').value = String(Math.max(0, radarPastCount - 1));
      mapTimelineMode = 'radar';
      showRadarFrame(Number($('mapTimeline').value));
      updateMapTimeLabel();
      mapStatus('Radar RainViewer chargé : ' + past.length + ' images récentes' +
        (nowcast.length ? ' et ' + nowcast.length + ' images de courte prévision, jusqu’à ' +
          $('radarAdvance').selectedOptions[0].textContent + ' selon leur disponibilité.' : '.'));
    }
  } catch (error) {
    if (mapLayerKey() === 'radar') {
      mapStatus((error.message || 'Le service radar est indisponible.') +
        ' Les couches de prévision Open‑Meteo restent accessibles.', true);
    }
  }
}

function configureRadarTimeline() {
  const requestedMinutes = Number($('radarAdvance').value);
  const cutoff = Date.now() / 1000 + requestedMinutes * 60;
  radarDisplayEndIndex = Math.max(0, radarPastCount - 1);
  for (let index = radarPastCount; index < radarFrames.length; index++) {
    if (radarFrames[index].time > cutoff) break;
    radarDisplayEndIndex = index;
  }
  $('mapTimeline').max = String(radarDisplayEndIndex);
  $('mapTimeline').value = String(Math.min(Number($('mapTimeline').value), radarDisplayEndIndex));
}

function showRadarFrame(index) {
  if (!weatherMap || !radarFrames.length) return;
  if (forecastLayer) {
    weatherMap.removeLayer(forecastLayer);
    forecastLayer = null;
  }
  if (radarLayer) weatherMap.removeLayer(radarLayer);
  const frame = radarFrames[Math.max(0, Math.min(index, radarDisplayEndIndex))];
  radarLayer = L.tileLayer(frame.url, {
    tileSize: 256,
    opacity: 0.68,
    maxNativeZoom: 7,
    maxZoom: 19,
    keepBuffer: 4,
    updateWhenIdle: true,
    updateWhenZooming: false,
    attribution: 'Radar &copy; RainViewer'
  }).addTo(weatherMap);
  $('mapTimeline').max = String(radarDisplayEndIndex);
  $('mapTimeline').value = String(Math.min(index, radarDisplayEndIndex));
  mapTimelineMode = 'radar';
  $('legendRange').previousElementSibling.style.background =
    'linear-gradient(90deg,#d9efff,#2185e5,#f4d94c,#e44446)';
  updateMapTimeLabel(frame.time);
}

function interpolateColor(stops, value) {
  const normalized = Math.min(1, Math.max(0, (value - 0) / 1));
  const position = normalized * (stops.length - 1);
  const first = Math.floor(position);
  const second = Math.min(stops.length - 1, first + 1);
  const fraction = position - first;
  const from = stops[first].match(/[a-f\d]{2}/gi).map(hex => parseInt(hex, 16));
  const to = stops[second].match(/[a-f\d]{2}/gi).map(hex => parseInt(hex, 16));
  return '#' + from.map((channel, index) =>
    Math.round(channel + (to[index] - channel) * fraction).toString(16).padStart(2, '0')
  ).join('');
}

function loadForecastOverlay() {
  if (!mapForecastData) return;
  drawGridOverlay(mapForecastData, mapLayerKey());
}

function loadMarineOverlay() {
  if (!marineForecastData) return;
  const layerKey = mapLayerKey();
  const valueCount = drawGridOverlay(marineForecastData, layerKey);
  if (!valueCount) {
    mapStatus('Aucune donnée marine disponible autour de cette zone — elle est peut-être à terre. Déplacez la carte vers la mer pour consulter les vagues et les courants.');
    return;
  }
  mapStatus('Prévisions marines Open‑Meteo affichées sur ' + valueCount +
    ' zones océaniques. Les zones à terre, sans données, restent transparentes.');
}

function drawGridOverlay(forecastData, layerKey) {
  if (!weatherMap || !forecastData) return 0;
  if (radarLayer) {
    weatherMap.removeLayer(radarLayer);
    radarLayer = null;
  }
  if (forecastLayer) weatherMap.removeLayer(forecastLayer);
  const layer = MAP_LAYERS[layerKey];
  if (!layer) return 0;

  const hourIndex = Math.min(Number($('mapTimeline').value), forecastData.times.length - 1);
  const { points, locations } = forecastData;
  const latStep = forecastData.latitudeStep;
  const lonStep = forecastData.longitudeStep;
  const renderer = L.canvas();
  forecastLayer = L.layerGroup();
  let valueCount = 0;

  points.forEach((point, index) => {
    const value = locations[index].hourly[layerKey]?.[hourIndex];
    if (!Number.isFinite(value)) return;
    valueCount++;
    const ratio = Math.min(1, Math.max(0, (value - layer.min) / (layer.max - layer.min)));
    const color = interpolateColor(layer.stops, ratio);
    const bounds = [
      [point.latitude - latStep / 2, point.longitude - lonStep / 2],
      [point.latitude + latStep / 2, point.longitude + lonStep / 2]
    ];
    L.rectangle(bounds, {
      color,
      fillColor: color,
      fillOpacity: 0.45,
      opacity: 0,
      interactive: false,
      renderer
    }).addTo(forecastLayer);
  });
  forecastLayer.addTo(weatherMap);
  $('legendTitle').textContent = layer.label;
  $('legendRange').textContent = layer.min + ' à ' + layer.max + (layer.unit ? ' ' + layer.unit : '');
  $('legendRange').previousElementSibling.style.background =
    'linear-gradient(90deg,' + layer.stops.join(',') + ')';
  $('mapTimeline').max = String(Math.max(0, forecastData.times.length - 1));
  mapTimelineMode = 'forecast';
  updateMapTimeLabel();
  return valueCount;
}

function updateMapTimeLabel(radarTime) {
  const label = $('mapTimeLabel');
  if (mapTimelineMode === 'radar' && radarTime) {
    label.textContent = new Date(radarTime * 1000).toLocaleString('fr-FR', {
      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
    });
    $('legendTitle').textContent = 'Intensité radar';
    $('legendRange').textContent = 'Faible → forte';
    return;
  }
  if (mapTimelineMode === 'radar' && radarFrames.length) {
    const frame = radarFrames[Number($('mapTimeline').value)];
    if (frame) {
      label.textContent = new Date(frame.time * 1000).toLocaleString('fr-FR', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      $('legendTitle').textContent = 'Intensité radar';
      $('legendRange').textContent = 'Faible → forte';
      return;
    }
  }
  const forecastData = MARINE_LAYER_KEYS.has(mapLayerKey()) ? marineForecastData : mapForecastData;
  const time = forecastData?.times[Number($('mapTimeline').value)];
  label.textContent = time ? isoHourLabel(time) : '—';
}

function selectMapLayer() {
  stopMapAnimation();
  const layerKey = mapLayerKey();
  $('radarAdvanceControl').classList.toggle('hidden', layerKey !== 'radar');
  if (layerKey === 'radar') {
    if (radarFrames.length) {
      showRadarFrame(Math.max(0, radarPastCount - 1));
      mapStatus('Radar RainViewer : images observées et courte extrapolation si disponible.');
    } else {
      loadRadarFrames();
    }
    return;
  }
  if (MARINE_LAYER_KEYS.has(layerKey)) {
    if (forecastLayer) {
      weatherMap.removeLayer(forecastLayer);
      forecastLayer = null;
    }
    if (radarLayer) {
      weatherMap.removeLayer(radarLayer);
      radarLayer = null;
    }
    loadMarineForecast();
    return;
  }
  if (mapForecastData?.model === FORECAST_MODEL_KEY) {
    loadForecastOverlay();
  } else {
    loadMapForecast(true);
  }
}

function toggleMapAnimation() {
  if (mapAnimationTimer) {
    stopMapAnimation();
    return;
  }
  const slider = $('mapTimeline');
  const max = Number(slider.max);
  if (!max) return;
  $('animateMap').textContent = '⏸ Pause';
  mapAnimationTimer = setInterval(() => {
    slider.value = String((Number(slider.value) + 1) % (max + 1));
    if (mapTimelineMode === 'radar') showRadarFrame(Number(slider.value));
    else if (MARINE_LAYER_KEYS.has(mapLayerKey())) loadMarineOverlay();
    else loadForecastOverlay();
  }, 650);
}

function stopMapAnimation() {
  if (mapAnimationTimer) clearInterval(mapAnimationTimer);
  mapAnimationTimer = null;
  $('animateMap').textContent = '▶ Animer';
}

function locateMapUser() {
  if (!navigator.geolocation) {
    mapStatus('La géolocalisation n’est pas disponible dans ce navigateur.', true);
    return;
  }
  $('locateMe').disabled = true;
  mapStatus('En attente de votre autorisation de géolocalisation…');
  navigator.geolocation.getCurrentPosition(position => {
    userPosition = {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy
    };
    weatherData = null;
    $('homeWeather').innerHTML = '<span>Chargement de la météo pour votre position…</span>';
    $('weatherDetail').replaceChildren();
    $('weatherError').classList.add('hidden');
    loadWeather(true);
    if (userMarker) weatherMap.removeLayer(userMarker);
    if (userAccuracyCircle) weatherMap.removeLayer(userAccuracyCircle);
    userMarker = L.circleMarker([userPosition.latitude, userPosition.longitude], {
      radius: 9,
      color: '#fff',
      weight: 3,
      fillColor: '#e53935',
      fillOpacity: 1
    }).addTo(weatherMap).bindTooltip('Votre position');
    userAccuracyCircle = L.circle([userPosition.latitude, userPosition.longitude], {
      radius: userPosition.accuracy,
      color: '#e53935',
      weight: 1,
      fillColor: '#e53935',
      fillOpacity: 0.08
    }).addTo(weatherMap);
    weatherMap.setView([userPosition.latitude, userPosition.longitude], 11);
    $('locateMe').disabled = false;
    mapForecastData = null;
    marineForecastData = null;
    loadActiveMapLayer();
    mapStatus('Point rouge : votre position. Précision approximative : ' +
      Math.round(userPosition.accuracy) + ' m. Elle reste dans cette page et n’est pas enregistrée.');
  }, error => {
    $('locateMe').disabled = false;
    const messages = {
      1: 'Autorisation refusée. Vous pouvez l’autoriser dans les réglages du navigateur.',
      2: 'Votre position est momentanément indisponible.',
      3: 'La demande de localisation a expiré.'
    };
    mapStatus(messages[error.code] || 'La position n’a pas pu être déterminée.', true);
  }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
}

$('mapLayer').addEventListener('change', selectMapLayer);
$('radarAdvance').addEventListener('change', () => {
  configureRadarTimeline();
  if (mapLayerKey() === 'radar' && radarFrames.length) {
    showRadarFrame(Number($('mapTimeline').value));
  }
});
$('mapTimeline').addEventListener('input', () => {
  if (mapTimelineMode === 'radar') showRadarFrame(Number($('mapTimeline').value));
  else if (MARINE_LAYER_KEYS.has(mapLayerKey())) loadMarineOverlay();
  else loadForecastOverlay();
  updateMapTimeLabel();
});
$('animateMap').addEventListener('click', toggleMapAnimation);
$('locateMe').addEventListener('click', locateMapUser);
$('refreshMap').addEventListener('click', () => {
  mapForecastData = null;
  marineForecastData = null;
  loadRadarFrames();
  loadActiveMapLayer();
});

$('refreshWeather').addEventListener('click', () => loadWeather(true));

updateModelExplanation();
drawCalendar();
loadWeather();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}