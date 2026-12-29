import { milestoneGroups, milestones } from './milestones.js';
import { renderCompanion, setSupport } from './companion.js?v=14';
import { bindSettings, openSettings } from './settings.js?v=14';

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

const storageKey = 'nosmoking.progress.v1';
const defaults = { startedAt: null, perDay: 20, packSize: 20, packPrice: 0, currency: 'RUB', minutes: 5, logs: [], journal: [] };
const currencies = { RUB: '₽', GEL: '₾', USD: '$', EUR: '€', KZT: '₸' };
const elements = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const logDialog = elements['log-dialog'];
const supportDialog = elements['support-dialog'];
const journalDialog = elements['journal-dialog'];
const journalForm = elements['journal-form'];
const catAnchor = document.createComment('cat');
elements['cat-card'].before(catAnchor);
let pauseUntil = 0;
let pauseTimer;
let shownPhase;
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
  renderJournal();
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

function activeLogs() {
  return state.logs.filter(time => time >= state.startedAt);
}

function setText(id, value) {
  if (elements[id].textContent !== value) elements[id].textContent = value;
}

const phases = milestoneGroups.map(group => {
  const phase = document.createElement('details');
  phase.className = 'phase';
  const summary = document.createElement('summary');
  summary.textContent = group.label;
  const count = document.createElement('span');
  count.className = 'phase-count';
  summary.append(count);
  const list = document.createElement('ol');
  list.className = 'stages';
  const rows = group.stages.map(stage => {
    const row = document.createElement('li');
    row.className = 'stage';
    row.innerHTML = '<span class="stage-mark" aria-hidden="true"></span><div><span class="stage-period"></span><h3></h3></div><div class="stage-progress"><strong></strong><progress max="1"></progress></div>';
    row.querySelector('.stage-period').textContent = stage.period;
    const heading = row.querySelector('h3');
    heading.textContent = stage.title;
    if (stage.detail) {
      const description = document.createElement('p');
      description.textContent = stage.detail;
      heading.after(description);
    }
    const bar = row.querySelector('progress');
    bar.setAttribute('aria-label', stage.title + ' — время до ориентира');
    list.append(row);
    return { stage, row, bar, mark: row.querySelector('.stage-mark'), label: row.querySelector('strong') };
  });
  phase.append(summary, list);
  elements.timeline.append(phase);
  return { phase, count, rows };
});

function renderMilestones(elapsed, configured) {
  const next = milestones.find(stage => elapsed < stage.after);
  const nextProgress = next ? elapsed / next.after : 1;
  const completed = milestones.filter(stage => elapsed >= stage.after).length;
  setText('next-label', next ? 'Ближайший этап' : 'Маршрут пройден');
  setText('next-title', next ? next.title : 'Все этапы пройдены');
  setText('next-period', next ? next.period : '');
  setText('next-remaining', next ? (configured ? 'Осталось ' + durationUntil(next.after - elapsed) : 'Отсчёт начнётся после настройки') : 'Отсчёт продолжается');
  setText('next-percent', percent(nextProgress));
  setText('completed', completed + ' из ' + milestones.length + ' этапов пройдено');
  elements['next-bar'].value = nextProgress;

  const activePhase = phases.find(({ rows }) => rows.some(({ stage }) => stage === next)) ?? phases.at(-1);
  if (activePhase !== shownPhase) {
    activePhase.phase.open = true;
    shownPhase = activePhase;
  }
  for (const { count, rows } of phases) {
    let done = 0;
    for (const { stage, row, bar, mark, label } of rows) {
      const progress = Math.min(1, elapsed / stage.after);
      if (progress === 1) done++;
      row.dataset.active = String(stage === next);
      row.dataset.done = String(progress === 1);
      bar.value = progress;
      const text = percent(progress);
      if (label.textContent !== text) label.textContent = text;
      const symbol = progress === 1 ? '✓' : stage === next ? '→' : '·';
      if (mark.textContent !== symbol) mark.textContent = symbol;
    }
    const text = done + '/' + rows.length;
    if (count.textContent !== text) count.textContent = text;
  }
}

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

  const interval = day / state.perDay;
  const untilNextCigarette = interval * (avoided + logs.length + 1) - (now - state.startedAt);
  setText('next-cigarette', configured ? durationUntil(untilNextCigarette) : 'После начала отсчёта');
  const recovery = logs.reduce((balance, at, i) => Math.max(0, Math.min(66 * day, balance + at - (logs[i - 1] ?? state.startedAt)) - day), 0);
  renderCompanion(configured ? recovery + elapsed : 0, state.catMode);
  setText('cat-title', state.catName || 'Котик');
  renderMilestones(elapsed, configured);
}

const showSettings = () => openSettings(state);
elements.settings.addEventListener('click', showSettings);
elements.start.addEventListener('click', showSettings);
bindSettings(values => {
  const saved = persist({ ...state, ...values });
  if (saved) elements.notice.hidden = true;
  return saved;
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

function renderJournal() {
  const entries = state.journal;
  const handled = entries.filter(entry => entry.overcame).length;
  setText('journal-summary', entries.length ? 'Записей: ' + entries.length + ' · Переждал без сигареты: ' + handled : 'Отмечай силу тяги и что её вызвало, чтобы увидеть повторяющиеся ситуации.');
  const rows = entries.slice().reverse().map(entry => {
    const row = document.createElement('li');
    const date = document.createElement('time');
    date.dateTime = new Date(entry.time).toISOString();
    date.textContent = dateLabel.format(entry.time);
    const title = document.createElement('strong');
    title.textContent = 'Тяга ' + entry.craving + '/10' + (entry.trigger ? ' · ' + entry.trigger : '') + (entry.overcame ? ' · Переждал' : '');
    row.append(date, title);
    if (entry.note) {
      const note = document.createElement('p');
      note.textContent = entry.note;
      row.append(note);
    }
    return row;
  });
  elements['journal-list'].replaceChildren(...rows);
}

function openJournal(overcame = false) {
  journalForm.reset();
  journalForm.elements.overcame.checked = overcame;
  setText('craving-value', journalForm.elements.craving.value + '/10');
  journalDialog.showModal();
}

function updatePause() {
  const seconds = Math.max(0, Math.ceil((pauseUntil - Date.now()) / 1000));
  setText('pause-clock', Math.floor(seconds / 60).toString().padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0'));
  elements['pause-bar'].value = seconds;
  elements['pause-status'].hidden = seconds !== 0;
  elements['restart-pause'].hidden = seconds !== 0;
  if (!seconds) clearInterval(pauseTimer);
}

function restartPause() {
  clearInterval(pauseTimer);
  pauseUntil = Date.now() + minute;
  updatePause();
  pauseTimer = setInterval(updatePause, 250);
}

elements.support.addEventListener('click', () => {
  supportDialog.querySelector('.pause-display').before(elements['cat-card']);
  supportDialog.showModal();
  setSupport(true);
  restartPause();
});
supportDialog.addEventListener('close', () => {
  clearInterval(pauseTimer);
  catAnchor.after(elements['cat-card']);
  setSupport(false);
});
elements['restart-pause'].addEventListener('click', restartPause);
elements['record-overcame'].addEventListener('click', () => {
  supportDialog.close();
  openJournal(true);
});
elements['open-journal'].addEventListener('click', () => openJournal());
journalForm.elements.craving.addEventListener('input', event => setText('craving-value', event.target.value + '/10'));
journalForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(journalForm);
  const entry = {
    time: Date.now(),
    craving: Number(fields.get('craving')),
    trigger: fields.get('trigger'),
    note: fields.get('note').trim(),
    overcame: fields.has('overcame'),
  };
  if (persist({ ...state, journal: [...state.journal, entry] })) {
    journalDialog.close();
    elements.notice.hidden = true;
    elements.journal.scrollIntoView();
    return;
  }
  announce('Браузер не смог сохранить запись дневника.');
  journalDialog.close();
});
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key === null) {
    state = readState();
    render();
    renderJournal();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) render();
});

// Safari exposes pinch gestures separately from CSS touch-action.
for (const event of ['gesturestart', 'gesturechange']) {
  document.addEventListener(event, gesture => gesture.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', event => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false });

render();
renderJournal();
setInterval(() => {
  if (!document.hidden && state.startedAt !== null) render();
}, 250);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // The tracker still works online if service workers are disabled.
  });
}
