const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;
const year = 365 * day;

const milestones = [
  { after: 20 * minute, period: 'Около 20 минут', title: 'Пульс и давление', detail: 'Пульс и артериальное давление начинают снижаться.' },
  { after: 12 * hour, period: 'Около 12 часов', title: 'Угарный газ', detail: 'Уровень угарного газа в крови приближается к обычному.' },
  { after: 14 * day, period: '2–12 недель', title: 'Кровообращение и лёгкие', detail: 'Кровообращение и работа лёгких постепенно улучшаются.' },
  { after: 30 * day, period: '1–9 месяцев', title: 'Дыхание', detail: 'Кашель и одышка могут уменьшиться.' },
  { after: year, period: 'Около 1 года', title: 'Коронарное здоровье', detail: 'Риск ишемической болезни сердца примерно вдвое ниже, чем при продолжении курения.' },
  { after: 5 * year, period: '5–15 лет', title: 'Риск инсульта', detail: 'Риск постепенно приближается к уровню людей, которые не курят.' },
  { after: 10 * year, period: 'Около 10 лет', title: 'Риск рака лёгких', detail: 'Риск рака лёгких примерно вдвое ниже, чем при продолжении курения.' },
  { after: 15 * year, period: 'Около 15 лет', title: 'Долгосрочный риск для сердца', detail: 'Риск ишемической болезни сердца приближается к уровню людей, которые не курят.' },
];

const storageKey = 'nosmoking.progress.v1';
const defaults = { startedAt: null, perDay: 20, packSize: 20, packPrice: 0, currency: 'RUB', minutes: 5, logs: [] };
const currencies = { RUB: '₽', GEL: '₾', USD: '$', EUR: '€', KZT: '₸' };
const main = document.querySelector('main');
const elements = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const form = elements['settings-form'];
const settingsDialog = elements['settings-dialog'];
const logDialog = elements['log-dialog'];
const number = new Intl.NumberFormat('ru-RU');
const decimal = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const precision = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const dateLabel = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'medium' });
let state = readState();

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return saved ? { ...defaults, ...saved } : { ...defaults };
  } catch {
    return { ...defaults };
  }
}

function announce(message) {
  elements.notice.textContent = message;
  elements.notice.hidden = false;
}

function persist(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    return false;
  }
  state = next;
  render();
  return true;
}

function percent(progress) {
  if (progress === 1) return '100%';
  if (progress > 0 && progress < 0.000001) return '<0,0001%';
  return precision.format(Math.floor(progress * 1_000_000) / 10_000) + '%';
}

function packDuration(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const pad = n => String(n).padStart(2, '0');
  return {
    days: Math.floor(seconds / 86400),
    clock: [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':'),
  };
}

function dayWord(value) {
  if (value % 100 >= 11 && value % 100 <= 14) return 'дней';
  if (value % 10 === 1) return 'день';
  if (value % 10 >= 2 && value % 10 <= 4) return 'дня';
  return 'дней';
}

function cigarettesWord(value) {
  if (value % 100 >= 11 && value % 100 <= 14) return 'сигарет';
  if (value % 10 === 1) return 'сигарета';
  if (value % 10 >= 2 && value % 10 <= 4) return 'сигареты';
  return 'сигарет';
}

function durationUntil(ms) {
  const { days, clock } = packDuration(Math.ceil(ms / 1000) * 1000);
  return days ? number.format(days) + ' ' + dayWord(days) + ' ' + clock : clock;
}

function localDate(timestamp) {
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * minute).toISOString().slice(0, 19);
}

function activeLogs() {
  return state.logs.filter(time => time >= state.startedAt);
}

function setText(id, value) {
  if (elements[id].textContent !== value) elements[id].textContent = value;
}

const stageRows = milestones.map(stage => {
  const row = document.createElement('li');
  row.className = 'stage';
  row.innerHTML = '<span class="stage-mark" aria-hidden="true"></span><div><h3></h3><p></p></div><div class="stage-progress"><strong></strong><progress max="1"></progress></div>';
  row.querySelector('h3').textContent = stage.period + ' · ' + stage.title;
  row.querySelector('p').textContent = stage.detail;
  const bar = row.querySelector('progress');
  bar.setAttribute('aria-label', stage.title + ' — время до ориентира');
  elements.timeline.append(row);
  return { row, bar, mark: row.querySelector('.stage-mark'), label: row.querySelector('strong') };
});

function render() {
  const now = Date.now();
  const configured = state.startedAt !== null;
  const logs = activeLogs();
  const streakFrom = logs.at(-1) ?? state.startedAt;
  const elapsed = configured ? Math.max(0, now - streakFrom) : 0;
  const { days, clock } = packDuration(elapsed);
  setText('days', number.format(days));
  setText('day-unit', dayWord(days));
  setText('clock', clock);
  setText('since', configured ? 'С ' + dateLabel.format(streakFrom) : 'Укажи дату последней сигареты, чтобы запустить отсчёт.');
  elements.start.hidden = configured;
  elements.log.hidden = !configured;

  const expected = configured ? Math.max(0, (now - state.startedAt) / day * state.perDay - logs.length) : 0;
  const avoided = Math.floor(expected);
  setText('avoided', configured ? number.format(avoided) : '—');
  setText('avoided-unit', cigarettesWord(avoided));
  setText('savings', configured ? decimal.format(expected / state.packSize * state.packPrice) : '—');
  setText('currency-unit', currencies[state.currency]);
  const savedMinutes = Math.floor(expected * state.minutes);
  const savedTime = savedMinutes >= 60
    ? number.format(Math.floor(savedMinutes / 60)) + ' ч ' + (savedMinutes % 60) + ' мин'
    : number.format(savedMinutes) + ' мин';
  setText('time-saved', configured ? savedTime : '—');
  setText('metrics-note', 'Оценка по прежним привычкам с учётом записанных сигарет.' + (logs.length ? ' Записано: ' + number.format(logs.length) + ' ' + cigarettesWord(logs.length) + '.' : ''));

  const next = milestones.find(stage => elapsed < stage.after);
  setText('next-label', next ? 'Ближайший этап' : 'Этапы восстановления');
  setText('next-title', next ? next.title : 'Все этапы пройдены');
  setText('next-remaining', next ? (configured ? 'Осталось ' + durationUntil(next.after - elapsed) : next.period) : 'Отсчёт продолжается');
  const nextProgress = next ? elapsed / next.after : 1;
  setText('next-percent', percent(nextProgress));
  elements.dial.style.setProperty('--fill', String(nextProgress * 100) + '%');

  for (const [index, stage] of milestones.entries()) {
    const { row, bar, mark, label } = stageRows[index];
    const progress = Math.min(1, elapsed / stage.after);
    row.dataset.active = String(stage === next);
    row.dataset.done = String(progress === 1);
    bar.value = progress;
    const text = percent(progress);
    if (label.textContent !== text) label.textContent = text;
    const symbol = progress === 1 ? '✓' : stage === next ? '→' : '·';
    if (mark.textContent !== symbol) mark.textContent = symbol;
  }
}

function openSettings() {
  const dateField = form.elements.startedAt;
  dateField.value = state.startedAt === null ? '' : localDate(state.startedAt);
  dateField.max = localDate(Date.now());
  dateField.setCustomValidity('');
  for (const key of ['perDay', 'packSize', 'packPrice', 'currency', 'minutes']) {
    form.elements[key].value = state[key];
  }
  settingsDialog.showModal();
}

elements.settings.addEventListener('click', openSettings);
elements.start.addEventListener('click', openSettings);
form.elements.startedAt.addEventListener('input', event => event.target.setCustomValidity(''));

form.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(form);
  const value = fields.get('startedAt');
  const startedAt = value ? new Date(value).getTime() : state.startedAt ?? Date.now();
  if (!Number.isFinite(startedAt) || startedAt > Date.now()) {
    form.elements.startedAt.setCustomValidity('Выбери дату и время не позднее текущего момента.');
    form.elements.startedAt.reportValidity();
    return;
  }
  const next = {
    ...state,
    startedAt,
    perDay: Number(fields.get('perDay')),
    packSize: Number(fields.get('packSize')),
    packPrice: Number(fields.get('packPrice')),
    currency: fields.get('currency'),
    minutes: Number(fields.get('minutes')),
  };
  if (!persist(next)) {
    settingsDialog.close();
    announce('Браузер не смог сохранить настройки. Проверь доступ к хранилищу сайта.');
    return;
  }
  settingsDialog.close();
  elements.notice.hidden = true;
});

elements.log.addEventListener('click', () => {
  const last = activeLogs().at(-1);
  elements.history.hidden = last === undefined;
  if (last !== undefined) setText('last-log', 'Последняя запись: ' + dateLabel.format(last));
  logDialog.showModal();
});

elements['confirm-log'].addEventListener('click', () => {
  const saved = persist({ ...state, logs: [...state.logs, Date.now()] });
  logDialog.close();
  announce(saved ? 'Сигарета записана. Новый отсчёт начался.' : 'Браузер не смог сохранить запись.');
});

elements['undo-log'].addEventListener('click', () => {
  if (!activeLogs().length) return;
  const saved = persist({ ...state, logs: state.logs.slice(0, -1) });
  logDialog.close();
  announce(saved ? 'Последняя запись удалена. Предыдущий отсчёт восстановлен.' : 'Браузер не смог удалить запись.');
});

main.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) {
    state = readState();
    render();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

render();
setInterval(() => {
  if (!document.hidden && state.startedAt !== null) render();
}, 250);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The tracker still works online if service workers are disabled.
  });
}
