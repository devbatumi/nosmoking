// Frames rendered with brocketdesign/cat-cursor's original rig, poses and Metal renderer.
let currentName;
let image;
let actions;
export function selectCoat(black, days, redraw) {
  const name = (black ? 'midnight' : 'marmalade') + (days < 3 ? '-0' : days < 14 ? '-3' : '');
  if (name === currentName) return;
  currentName = name;
  image = new Image();
  actions = new Image();
  actions.onload = redraw;
  actions.src = new URL('./assets/' + name + '-actions.webp', import.meta.url).href;
  image.onload = redraw;
  image.src = new URL('./assets/' + name + '.webp', import.meta.url).href;
}

export function drawModel(ctx, x, floor, size, scene, motion, fraction, time) {
  if (!image?.naturalWidth) return false;
  let row = 0;
  let phase = time / 3;
  const walking = scene.action ? scene.gestureStride > .015 :
    !scene.rest && motion.awake > .65 && fraction > .105 && fraction < .94;
  if (scene.action === 'pet' || scene.action === 'rub') {
    row = 3; phase = time / 2;
  } else if (scene.action === 'look' && scene.actionAge < 1.1) {
    row = 8; phase = scene.actionAge / 1.1;
  } else if (scene.action === 'catch') {
    row = 11; phase = time / .6;

  } else if (!scene.action && motion.stretch > .05) {
    row = 6; phase = time / 1.3;
  } else if (walking) {
    row = scene.days >= 30 ? 2 : 1;
    phase = motion.traveled / (size * (row === 2 ? .54 : .33));
  } else if (Number.isFinite(scene.watch) && scene.action !== 'bed') {
    row = 10; phase = Math.min(11/12, Math.max(0, .5 + scene.watch * motion.direction * .5));
  } else if (scene.days >= 14 && scene.rest && !scene.action && time % 16 > 2 && time % 16 < 6) {
    row = 9; phase = (time % 16 - 2) / 3.8;
  } else if (scene.action === 'bed' || scene.rest && !scene.action && time % 12 > 6) {
    row = 5;
  } else if (!scene.rest && !scene.action && fraction < .10) {
    row = 7; phase = Math.min(.999, fraction * 10);
  }
  let sheet = image;
  let rows = 12;
  let direction = motion.direction;
  if (scene.extra && actions?.naturalWidth) {
    sheet = actions;
    rows = 5;
    row = scene.extra.row;
    phase = scene.extra.phase * 11 / 12;
    direction = scene.extra.direction;
  }
  const frame = scene.reduced && !scene.extra ? 0 : Math.min(11, Math.floor(phase * 12 + .00001) % 12);
  const w = sheet.naturalWidth / 12;
  const h = sheet.naturalHeight / rows;
  const scale = size / 128;
  ctx.save();
  ctx.translate(x, floor);
  ctx.scale(direction, 1);
  if (scene.roll) {ctx.translate(0,-size*.3);ctx.rotate(scene.roll);ctx.translate(0,size*.3);}
  ctx.drawImage(sheet, frame*w, row*h, w, h, -80*scale, -126*scale, 160*scale, 150*scale);
  ctx.restore();
  return true;
}
