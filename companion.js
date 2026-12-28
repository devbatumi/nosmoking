import { createCatScene } from './cat-scene.js?v=10';

const day = 86_400_000;
const route = [
  { day: 0, pose: 'limp', active: 13, rest: 20, move: 'Медленно ковыляет', sleep: 'Набирается сил в лежанке', label: 'Худенький кот с бинтами на лапке и туловище' },
  { day: 3, pose: 'recover', active: 11, rest: 17, move: 'Уже увереннее встаёт на лапы', sleep: 'Отдыхает после короткой прогулки', label: 'Кот осторожно ходит с повязкой на лапке' },
  { day: 14, pose: 'explore', active: 10, rest: 13, move: 'Ходит увереннее и пробует катать мяч', sleep: 'Задремал рядом с мячиком', label: 'Окрепший кот ходит и толкает мяч' },
  { day: 30, pose: 'play', active: 9, rest: 10, move: 'Гоняет мяч и подпрыгивает', sleep: 'Переводит дух в лежанке', label: 'Кот играет с мячиком и прыгает' },
  { day: 66, pose: 'dash', active: 9, rest: 8, move: 'Носится за мячом по площадке', sleep: 'Дремлет после игры', label: 'Здоровый кот быстро бегает, прыгает и играет с мячом' },
];

const card = document.getElementById('cat-card');
const portrait = document.getElementById('cat-canvas');
const scene = createCatScene(document.getElementById('cat-playground'), portrait);
const state = document.getElementById('cat-state');
const pause = document.getElementById('cat-pause');
const call = document.getElementById('cat-call');
const next = document.getElementById('cat-next');
const days = document.getElementById('cat-days');
const progress = document.getElementById('cat-bar');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let phase;
let resting = true;
let until = 0;
let pausedAt = 0;

function setActivity(rest, now, tapped = false) {
  resting = rest;
  until = now + (rest ? phase.rest : phase.active) * 1000;
  card.dataset.activity = rest ? 'rest' : 'move';
  state.textContent = rest ? phase.sleep : phase.move;
  portrait.setAttribute('aria-label', rest ? 'Рыжий кот отдыхает в лежанке' : phase.label);
  scene.setState(phase, rest, tapped, reducedMotion.matches);
  call.setAttribute('aria-label', rest ? 'Разбудить котика' : 'Позвать котика');
  call.textContent = rest ? 'Разбудить котика' : 'Позвать котика';
}

function tick(now) {
  if (!phase || pausedAt || now < until || document.hidden) return;
  setActivity(!resting, now);
}

export function renderCompanion(elapsed, mode) {
  scene.setModel(mode === 'model');
  const catDays = Math.min(route.at(-1).day, elapsed / day);
  scene.setDays(catDays);
  card.dataset.night = String(new Date().getHours() < 7 || new Date().getHours() >= 20);
  const index = route.findLastIndex(stage => catDays >= stage.day);
  const newPhase = route[index];
  if (newPhase !== phase) {
    phase = newPhase;
    card.dataset.pose = phase.pose;
    const now = Date.now();
    const startResting = reducedMotion.matches || Math.floor(now / 11_000) % 2 === 0;
    setActivity(startResting, pausedAt || now);
  }
  const total = Math.floor(catDays) + ' / 66 дней';
  if (days.textContent !== total) days.textContent = total;
  const upcoming = route[index + 1];
  const hint = upcoming ? 'Следующая перемена — день ' + upcoming.day : 'Маршрут пройден';
  if (next.textContent !== hint) next.textContent = hint;
  progress.value = catDays;
}

call.addEventListener('click', () => {
  if (!phase || pausedAt) return;
  if (resting) {
    setActivity(false, Date.now(), true);
  } else {
    scene.react();
  }
});

pause.addEventListener('click', () => {
  const now = Date.now();
  if (pausedAt) {
    until += now - pausedAt;
    pausedAt = 0;
  } else {
    pausedAt = now;
  }
  card.dataset.paused = String(Boolean(pausedAt));
  pause.textContent = pausedAt ? 'Продолжить' : 'Пауза';
  pause.setAttribute('aria-label', pausedAt ? 'Продолжить анимацию котика' : 'Приостановить анимацию котика');
  call.disabled = Boolean(pausedAt);
  scene.setPaused(Boolean(pausedAt));
});

reducedMotion.addEventListener('change', () => scene.setReducedMotion(reducedMotion.matches));

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick(Date.now());
});
setInterval(() => tick(Date.now()), 450);
