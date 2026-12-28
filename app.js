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
    const normalized = {
      ...event,
      id: typeof event.id === 'string' ? event.id : createEventId(),
      title: typeof event.title === 'string' ? event.title : 'Événement',
      time: typeof event.time === 'string' ? event.time : '',
      category,
      completed: category === 'goal' && event.completed === true
    };
    if (normalized.id !== event.id || category !== event.category ||
        normalized.title !== event.title || normalized.time !== event.time ||
        normalized.completed !== event.completed) migratedEvents = true;
    return normalized;
  });
});
if (migratedEvents) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

let calendarDate = new Date();
let chosenDate = new Date(calendarDate);
const key = date => date.getFullYear() + '-' +
  String(date.getMonth() + 1).padStart(2, '0') + '-' +
  String(date.getDate()).padStart(2, '0');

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
    const events = data[dayKey] || [];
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
  (data[key(chosenDate)] || []).forEach(event => {
    const category = EVENT_CATEGORIES[event.category] || EVENT_CATEGORIES.appointment;
    const item = document.createElement('li');
    item.className = 'event-item';
    item.style.setProperty('--event-color', category.color);

    const content = document.createElement('div');
    content.className = 'event-item-content';
    content.append(document.createTextNode(event.title + (event.time ? ' à ' + event.time : '')));
    const kind = document.createElement('span');
    kind.className = 'event-kind';
    kind.textContent = category.label;
    content.append(kind);
    if (event.completed) {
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
      data[key(chosenDate)] = data[key(chosenDate)].filter(item => item.id !== event.id);
      if (!data[key(chosenDate)].length) delete data[key(chosenDate)];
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
  $('saveEvent').textContent = 'Enregistrer les modifications';
  $('cancelEdit').classList.remove('hidden');
  $('title').focus();
}

function resetEventForm() {
  $('form').reset();
  $('eventId').value = '';
  $('saveEvent').textContent = 'Ajouter au calendrier';
  $('cancelEdit').classList.add('hidden');
}

function drawDailyGoals() {
  const today = key(new Date());
  const goals = (data[today] || []).filter(event => event.category === 'goal');
  const completed = goals.filter(event => event.completed).length;
  const next = goals.find(event => !event.completed);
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
    next.completed = checkbox.checked;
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
  if (!title) return;
  const dayEvents = data[key(chosenDate)] ||= [];
  const existing = dayEvents.find(item => item.id === $('eventId').value);
  if (existing) {
    existing.title = title;
    existing.time = $('time').value;
    existing.category = $('category').value;
    if (existing.category !== 'goal') existing.completed = false;
  } else {
    dayEvents.push({
      id: createEventId(),
      title,
      time: $('time').value,
      category: $('category').value,
      completed: false
    });
  }
  resetEventForm();
  saveCalendar();
});
$('cancelEdit').addEventListener('click', resetEventForm);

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

let weatherData = null;
let weatherLoadPromise = null;
let weatherLoadModel = null;
let weatherRequestId = 0;
let weatherMap = null;
let radarLayer = null;
let forecastLayer = null;
let mapForecastData = null;
let mapForecastPromise = null;
let radarFrames = [];
let radarPastCount = 0;
let userPosition = null;
let locationRequestStarted = false;
let userMarker = null;
let userAccuracyCircle = null;
let mapAnimationTimer = null;
let mapTimelineMode = 'radar';
let mapLayerRequestId = 0;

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

function buildWeatherUrl(model) {
  const location = activeWeatherLocation();
  const params = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    timezone: 'Europe/Paris',
    forecast_days: '7',
    models: model,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,wind_gusts_10m',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,rain,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max'
  });
  return 'https://api.open-meteo.com/v1/forecast?' + params.toString();
}

async function loadWeather(force = false) {
  const model = $('weatherSource').value;
  const requestUsesPosition = Boolean(userPosition);
  const cacheKey = requestUsesPosition ? null : 'monapp-weather-v1-' + model;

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
              requestId === weatherRequestId && $('weatherSource').value === model) {
            renderWeather(cached.data, model);
          }
        } catch (error) {}
      }

      const response = await fetch(buildWeatherUrl(model), { cache: 'no-store' });
      if (!response.ok) throw new Error('Le service météo a répondu avec une erreur');
      const data = await response.json();
      if (!data.current || !data.hourly || !data.daily) throw new Error('Les données météo sont incomplètes');

      if (cacheKey) localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), data }));
      if (requestId !== weatherRequestId || $('weatherSource').value !== model) return;
      renderWeather(data, model);
    } catch (error) {
      if (requestId !== weatherRequestId || $('weatherSource').value !== model) return;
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
    '<p class="source-note">Données fournies par <strong>Open-Meteo</strong>, avec le modèle choisi : ' + sourceLabel(model) + '. ' +
    'AROME et ARPEGE sont des modèles météorologiques mis à disposition via Open-Meteo ; ils ne sont pas présentés comme une connexion directe à une API officielle de Météo-France. ' +
    'Dernière récupération : ' + new Date().toLocaleString('fr-FR') + '.</p>';

}

function sourceLabel(model) {
  if (model === 'meteofrance_seamless') return 'AROME + ARPEGE via Open-Meteo';
  if (model === 'arome_seamless') return 'AROME via Open-Meteo';
  if (model === 'arpege_world') return 'ARPEGE via Open-Meteo';
  return 'Meilleur modèle via Open-Meteo';
}

function updateModelExplanation() {
  const model = $('weatherSource').value;
  const explanations = {
    best_match: 'Open‑Meteo choisit automatiquement, parmi les modèles disponibles, celui qui convient le mieux au lieu et à la période. Ce n’est pas une moyenne des modèles.',
    meteofrance_seamless: 'Le modèle combiné Météo‑France enchaîne AROME pour le détail régional à courte échéance et ARPEGE pour prolonger les prévisions. Il est fourni par Open‑Meteo ; ce n’est pas un appel direct à l’API officielle de Météo‑France.',
    arome_seamless: 'AROME est un modèle régional à mailles fines de Météo‑France, utile pour le détail local à courte échéance. Sa portée de prévision est plus courte. Les données arrivent ici via Open‑Meteo.',
    arpege_world: 'ARPEGE est un modèle de Météo‑France à couverture mondiale, utile pour suivre l’évolution à plus grande échéance ; le détail local est moins fin qu’AROME. Les données arrivent ici via Open‑Meteo.'
  };
  $('modelExplanation').textContent = explanations[model] || explanations.best_match;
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
  }
};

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
    if (mapLayerKey() !== 'radar') loadForecastOverlay();
  });
  loadRadarFrames();
  loadMapForecast();
  updateMapTimeLabel();
}

function mapLayerKey() {
  return $('mapLayer').value;
}

function forecastGridCoordinates(center) {
  const points = [];
  const count = 7;
  const latRadius = 0.16;
  const lonRadius = 0.22 / Math.max(Math.cos(center.latitude * Math.PI / 180), 0.5);
  for (let row = 0; row < count; row++) {
    const latitude = center.latitude - latRadius + (2 * latRadius * row) / (count - 1);
    for (let column = 0; column < count; column++) {
      const longitude = center.longitude - lonRadius + (2 * lonRadius * column) / (count - 1);
      points.push({ latitude, longitude });
    }
  }
  return points;
}

async function loadMapForecast(force = false) {
  if (!weatherMap || (mapForecastPromise && !force)) return mapForecastPromise;
  if (!force && mapForecastData?.model === $('weatherSource').value &&
      mapForecastData.center.latitude === (userPosition?.latitude ?? WEATHER_LOCATION.latitude) &&
      mapForecastData.center.longitude === (userPosition?.longitude ?? WEATHER_LOCATION.longitude)) {
    loadForecastOverlay();
    return;
  }

  const model = $('weatherSource').value;
  const center = userPosition || { latitude: WEATHER_LOCATION.latitude, longitude: WEATHER_LOCATION.longitude };
  const points = forecastGridCoordinates(center);
  const id = ++mapLayerRequestId;
  mapStatus('Chargement des prévisions Open‑Meteo sur 49 points autour de la carte…');

  mapForecastPromise = (async () => {
    try {
      const params = new URLSearchParams({
        latitude: points.map(point => point.latitude.toFixed(4)).join(','),
        longitude: points.map(point => point.longitude.toFixed(4)).join(','),
        timezone: 'Europe/Paris',
        forecast_days: '7',
        models: model,
        hourly: 'precipitation_probability,precipitation,temperature_2m,apparent_temperature,cloud_cover,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,dew_point_2m,pressure_msl,uv_index,snowfall'
      });
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, { cache: 'no-store' });
      if (!response.ok) throw new Error('Open‑Meteo a refusé la demande de prévision cartographique.');
      const responseData = await response.json();
      const locations = Array.isArray(responseData) ? responseData : [responseData];
      if (locations.length !== points.length || locations.some(location => !location.hourly?.time?.length)) {
        throw new Error('Les prévisions cartographiques reçues sont incomplètes.');
      }
      if (id !== mapLayerRequestId || model !== $('weatherSource').value) return;
      mapForecastData = { model, center, points, locations, times: locations[0].hourly.time };
      if (mapLayerKey() !== 'radar') {
        $('mapTimeline').max = String(Math.max(0, mapForecastData.times.length - 1));
        $('mapTimeline').value = '0';
        mapTimelineMode = 'forecast';
        updateMapTimeLabel();
        loadForecastOverlay();
      }
      mapStatus('Prévisions Open‑Meteo chargées : 49 points et ' +
        mapForecastData.times.length + ' pas horaires autour de ' +
        (userPosition ? 'votre position' : WEATHER_LOCATION.name) + '.');
    } catch (error) {
      if (id !== mapLayerRequestId) return;
      mapStatus(error.message || 'Impossible de charger les prévisions pour la carte.', true);
    } finally {
      if (id === mapLayerRequestId) mapForecastPromise = null;
    }
  })();
  return mapForecastPromise;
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
      $('mapTimeline').max = String(Math.max(0, radarFrames.length - 1));
      $('mapTimeline').value = String(Math.max(0, radarPastCount - 1));
      mapTimelineMode = 'radar';
      showRadarFrame(Number($('mapTimeline').value));
      updateMapTimeLabel();
      mapStatus('Radar RainViewer chargé : ' + past.length + ' images récentes' +
        (nowcast.length ? ' et ' + nowcast.length + ' images de courte prévision.' : '.'));
    }
  } catch (error) {
    if (mapLayerKey() === 'radar') {
      mapStatus((error.message || 'Le service radar est indisponible.') +
        ' Les couches de prévision Open‑Meteo restent accessibles.', true);
    }
  }
}

function showRadarFrame(index) {
  if (!weatherMap || !radarFrames.length) return;
  if (forecastLayer) {
    weatherMap.removeLayer(forecastLayer);
    forecastLayer = null;
  }
  if (radarLayer) weatherMap.removeLayer(radarLayer);
  const frame = radarFrames[Math.max(0, Math.min(index, radarFrames.length - 1))];
  radarLayer = L.tileLayer(frame.url, {
    tileSize: 256,
    opacity: 0.68,
    maxNativeZoom: 7,
    maxZoom: 12,
    attribution: 'Radar &copy; RainViewer'
  }).addTo(weatherMap);
  $('mapTimeline').max = String(Math.max(0, radarFrames.length - 1));
  $('mapTimeline').value = String(index);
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
  if (!weatherMap || !mapForecastData) return;
  if (radarLayer) {
    weatherMap.removeLayer(radarLayer);
    radarLayer = null;
  }
  if (forecastLayer) weatherMap.removeLayer(forecastLayer);
  const layerKey = mapLayerKey();
  const layer = MAP_LAYERS[layerKey];
  if (!layer) return;

  const hourIndex = Math.min(Number($('mapTimeline').value), mapForecastData.times.length - 1);
  const { points, locations } = mapForecastData;
  const count = 7;
  const latStep = 0.32 / (count - 1);
  const centerLatitude = userPosition?.latitude ?? WEATHER_LOCATION.latitude;
  const lonStep = (0.44 / Math.max(Math.cos(centerLatitude * Math.PI / 180), 0.5)) / (count - 1);
  const renderer = L.canvas();
  forecastLayer = L.layerGroup();

  points.forEach((point, index) => {
    const value = locations[index].hourly[layerKey]?.[hourIndex];
    if (!Number.isFinite(value)) return;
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
  $('mapTimeline').max = String(Math.max(0, mapForecastData.times.length - 1));
  mapTimelineMode = 'forecast';
  updateMapTimeLabel();
  if (!userMarker) mapStatus(layer.label + ' — prévisions Open‑Meteo par pas horaire.');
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
  const time = mapForecastData?.times[Number($('mapTimeline').value)];
  label.textContent = time ? isoHourLabel(time) : '—';
}

function selectMapLayer() {
  stopMapAnimation();
  const layerKey = mapLayerKey();
  if (layerKey === 'radar') {
    if (radarFrames.length) {
        showRadarFrame(Math.max(0, radarPastCount - 1));
      mapStatus('Radar RainViewer : images observées et courte extrapolation si disponible.');
    } else {
      loadRadarFrames();
    }
    return;
  }
  if (radarLayer) {
    weatherMap.removeLayer(radarLayer);
    radarLayer = null;
  }
  if (mapForecastData?.model === $('weatherSource').value) {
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
    loadMapForecast(true);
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
$('mapTimeline').addEventListener('input', () => {
  if (mapTimelineMode === 'radar') showRadarFrame(Number($('mapTimeline').value));
  else loadForecastOverlay();
  updateMapTimeLabel();
});
$('animateMap').addEventListener('click', toggleMapAnimation);
$('locateMe').addEventListener('click', locateMapUser);
$('refreshMap').addEventListener('click', () => {
  mapForecastData = null;
  loadRadarFrames();
  loadMapForecast(true);
});

$('weatherSource').addEventListener('change', () => {
  updateModelExplanation();
  if (weatherData && weatherData.model !== $('weatherSource').value) {
    weatherData = null;
    $('homeWeather').innerHTML = '<span>Chargement de la météo…</span>';
    $('weatherDetail').innerHTML = '';
  }
  loadWeather(true);
  if (weatherMap) {
    mapForecastData = null;
    loadMapForecast(true);
  }
});
$('refreshWeather').addEventListener('click', () => loadWeather(true));

updateModelExplanation();
drawCalendar();
loadWeather();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}