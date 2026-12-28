const form = document.getElementById('settings-form');
const dialog = document.getElementById('settings-dialog');
const calendar = document.getElementById('calendar');
const calendarDays = document.getElementById('calendar-days');
const monthPicker = document.getElementById('calendar-month');
const yearPicker = document.getElementById('calendar-year');
const calendarToggle = document.getElementById('calendar-toggle');
const previous = document.getElementById('calendar-prev');
const next = document.getElementById('calendar-next');
const error = document.getElementById('settings-error');
const { quitDate, quitTime, perDay, packSize, packPrice, currency, minutes } = form.elements;
const minYear = 1900;
const longDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long' });
const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'long' });
let unchangedStart;
let displayed;

const pad = number => String(number).padStart(2, '0');
const dateText = date => [pad(date.getDate()), pad(date.getMonth() + 1), date.getFullYear()].join('.');
const timeText = date => [pad(date.getHours()), pad(date.getMinutes())].join(':');

function parseDate(value) {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$|^(\d{2})(\d{2})(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [day, month, year] = (match[1] ? match.slice(1, 4) : match.slice(4, 7)).map(Number);
  const date = new Date(year, month - 1, day);
  return year >= minYear && date.getFullYear() === year && date.getMonth() + 1 === month && date.getDate() === day ? date : null;
}

function parseTime(value) {
  const match = /^(\d{1,2}):(\d{2})$|^(\d{2})(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [hours, minutes] = (match[1] ? match.slice(1, 3) : match.slice(3, 5)).map(Number);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

function setDate(stamp) {
  unchangedStart = stamp;
  const date = new Date(stamp);
  quitDate.value = dateText(date);
  quitTime.value = timeText(date);
}

function showError(message, field) {
  error.textContent = message;
  error.hidden = false;
  if (field) {
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }
}

function clearError() {
  error.hidden = true;
  form.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
}

function showCalendar(open) {
  calendar.hidden = !open;
  calendarToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    const now = new Date();
    const selected = parseDate(quitDate.value);
    const date = selected && selected <= now ? selected : now;
    displayed = new Date(date.getFullYear(), date.getMonth(), 1);
    renderCalendar();
  }
}

function renderCalendar() {
  const now = new Date();
  const year = displayed.getFullYear();
  const month = displayed.getMonth();
  const leading = (displayed.getDay() + 6) % 7;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const selected = parseDate(quitDate.value);
  yearPicker.value = String(year);
  monthPicker.value = String(month);
  for (const option of monthPicker.options) {
    option.disabled = year === now.getFullYear() && Number(option.value) > now.getMonth();
  }
  previous.disabled = year === minYear && month === 0;
  next.disabled = year === now.getFullYear() && month === now.getMonth();
  const days = Array.from({ length: leading }, () => document.createElement('span'));
  for (let day = 1; day <= lastDay; day++) {
    const date = new Date(year, month, day);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(day);
    button.setAttribute('aria-label', longDate.format(date));
    button.setAttribute('aria-pressed', String(selected?.getTime() === date.getTime()));
    button.disabled = date > now;
    button.addEventListener('click', () => {
      clearError();
      quitDate.value = dateText(date);
      if (!quitTime.value) quitTime.value = '00:00';
      showCalendar(false);
      calendarToggle.focus();
    });
    days.push(button);
  }
  calendarDays.replaceChildren(...days);
}

function jumpMonth(year, month) {
  const now = new Date();
  const target = new Date(year, month, 1);
  if (target > now) target.setFullYear(now.getFullYear(), now.getMonth(), 1);
  displayed = target;
  renderCalendar();
}

for (let month = 0; month < 12; month++) {
  const label = monthName.format(new Date(2000, month, 1));
  monthPicker.add(new Option(label[0].toUpperCase() + label.slice(1), String(month)));
}
for (let year = new Date().getFullYear(); year >= minYear; year--) {
  yearPicker.add(new Option(String(year), String(year)));
}
calendarToggle.addEventListener('click', () => showCalendar(calendar.hidden));
previous.addEventListener('click', () => jumpMonth(displayed.getFullYear(), displayed.getMonth() - 1));
next.addEventListener('click', () => jumpMonth(displayed.getFullYear(), displayed.getMonth() + 1));
monthPicker.addEventListener('change', () => jumpMonth(displayed.getFullYear(), Number(monthPicker.value)));
yearPicker.addEventListener('change', () => jumpMonth(Number(yearPicker.value), displayed.getMonth()));
document.getElementById('date-now').addEventListener('click', () => {
  setDate(Date.now());
  showCalendar(false);
  clearError();
});
form.addEventListener('input', clearError);

function readStart() {
  if (!quitDate.value.trim() && !quitTime.value.trim() && unchangedStart === null) return Date.now();
  const date = parseDate(quitDate.value);
  if (!date) {
    showError('Укажи существующую дату в формате ДД.ММ.ГГГГ.', quitDate);
    return null;
  }
  const time = parseTime(quitTime.value);
  if (!time) {
    showError('Укажи время в формате ЧЧ:ММ, например 09:30.', quitTime);
    return null;
  }
  const original = unchangedStart === null ? null : new Date(unchangedStart);
  if (original && dateText(date) === dateText(original) &&
      original.getHours() === time.hours && original.getMinutes() === time.minutes) {
    return unchangedStart;
  }
  date.setHours(time.hours, time.minutes, 0, 0);
  if (date.getHours() !== time.hours || date.getMinutes() !== time.minutes || date > Date.now()) {
    showError('Выбери доступное местное время, которое уже наступило.', quitTime);
    return null;
  }
  return date.getTime();
}

function readNumber(field, min, max, decimal = false) {
  const raw = field.value.trim().replace(/\s/g, '').replace(',', '.');
  const valid = decimal ? /^\d+(?:\.\d{1,2})?$/.test(raw) : /^\d+$/.test(raw);
  const value = Number(raw);
  if (valid && value >= min && value <= max) return value;
  const label = field.closest('label').firstChild.textContent.trim();
  showError(label + ' — введи число от ' + min + ' до ' + max + (decimal ? ' с максимум двумя знаками после запятой.' : '.'), field);
  return null;
}

export function openSettings(state) {
  unchangedStart = state.startedAt;
  form.elements.catName.value = state.catName || '';
  form.elements.catMode.value = state.catMode === 'model' ? 'model' : 'classic';
  quitDate.value = '';
  quitTime.value = '';
  if (state.startedAt !== null) setDate(state.startedAt);
  perDay.value = state.perDay;
  packSize.value = state.packSize;
  packPrice.value = String(state.packPrice).replace('.', ',');
  currency.value = state.currency;
  minutes.value = state.minutes;
  clearError();
  showCalendar(false);
  dialog.showModal();
  calendarToggle.focus();
}

export function bindSettings(save) {
  form.addEventListener('submit', event => {
    event.preventDefault();
    clearError();
    const startedAt = readStart();
    if (startedAt === null) return;
    const daily = readNumber(perDay, 1, 200);
    if (daily === null) return;
    const pack = readNumber(packSize, 1, 100);
    if (pack === null) return;
    const price = readNumber(packPrice, 0, 1000000, true);
    if (price === null) return;
    const time = readNumber(minutes, 1, 60);
    if (time === null) return;
    if (save({ catName: form.elements.catName.value.trim(), catMode: form.elements.catMode.value, startedAt, perDay: daily, packSize: pack, packPrice: price, currency: currency.value, minutes: time })) {
      dialog.close();
    } else {
      showError('Браузер не смог сохранить настройки.');
    }
  });
}
