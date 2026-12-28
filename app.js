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
  if (view === 'weather') loadWeather();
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
  const params = new URLSearchParams({
    latitude: WEATHER_LOCATION.latitude,
    longitude: WEATHER_LOCATION.longitude,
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
  const cacheKey = 'monapp-weather-v1-' + model;

  if (!force && weatherData && weatherData.model === model) return;
  if (!force && weatherLoadPromise && weatherLoadModel === model) return weatherLoadPromise;

  $('weatherError').classList.add('hidden');
  const requestId = ++weatherRequestId;
  weatherLoadModel = model;

  weatherLoadPromise = (async () => {
    try {
      if (!force) {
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

      localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), data }));
      if (requestId !== weatherRequestId || $('weatherSource').value !== model) return;
      renderWeather(data, model);
    } catch (error) {
      if (requestId !== weatherRequestId || $('weatherSource').value !== model) return;
      if (!weatherData || weatherData.model !== model) {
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

  $('homeWeather').innerHTML =
    '<div class="weather-summary-main">' +
      '<div><div style="font-size:14px;text-align:left;opacity:.9">Cugnaux · maintenant</div>' +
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
      '<h2>Maintenant — ' + WEATHER_LOCATION.name + '</h2>' +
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
  if (model === 'arome_seamless') return 'AROME via Open-Meteo';
  if (model === 'arpege_world') return 'ARPEGE via Open-Meteo';
  return 'Meilleur modèle via Open-Meteo';
}

$('weatherSource').addEventListener('change', () => {
  if (weatherData && weatherData.model !== $('weatherSource').value) {
    weatherData = null;
    $('homeWeather').innerHTML = '<span>Chargement de la météo…</span>';
    $('weatherDetail').innerHTML = '';
  }
  loadWeather(true);
});
$('refreshWeather').addEventListener('click', () => loadWeather(true));

drawCalendar();
loadWeather();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}