import { drawModel } from './cat-model.js?v=10';

const atlasPaths = {
  rest: 'cat-atlas.png',
  motion: 'cat-motion.png',
  recovery: 'cat-recovery.png',
  walk: 'cat-walk.png',
  run: 'cat-run.png',
};

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const ease = t => t * t * (3 - 2 * t);
const between = (t, start, end) => clamp((t - start) / (end - start));
const arc = (t, start, end) => t > start && t < end ? Math.sin(Math.PI * between(t, start, end)) : 0;

function atlasFrame(atlas, index, columns = 2, rows = 2) {
  return { atlas, index, columns, rows };
}

const frames = {
  tired: atlasFrame('motion', 0),
  sleep: atlasFrame('rest', 0),
  attentive: atlasFrame('rest', 1),
  standing: atlasFrame('rest', 3),
  stretch: atlasFrame('rest', 2),
  swat: atlasFrame('recovery', 3),
  limp: Array.from({ length: 4 }, (_, i) => atlasFrame('walk', i, 4, 2)),
  walk: Array.from({ length: 4 }, (_, i) => atlasFrame('walk', i + 4, 4, 2)),
  run: Array.from({ length: 8 }, (_, i) => atlasFrame('run', i, 4, 2)),
};

function loadAtlases() {
  const images = {};
  const downloads = Object.entries(atlasPaths).map(async ([name, path]) => {
    const image = new Image();
    image.src = new URL('./assets/' + path, import.meta.url).href;
    await image.decode();
    images[name] = image;
  });
  return { images, ready: Promise.all(downloads) };
}

function strideFrame(sequence, stride) {
  const phase = (stride % 1 + 1) % 1;
  return sequence[Math.floor(phase * sequence.length)];
}

function restPose(stage) {
  return stage.day < 14 ? frames.tired : frames.sleep;
}

function choreography(stage, fraction, width, size, called) {
  const left = width * .03 + size * .5;
  const strong = stage.day >= 14;
  const running = stage.day >= 66;
  const reach = stage.day === 0 ? .43 : stage.day === 3 ? .58 : .91;
  const walkingLimit = stage.day === 0 ? size * 1.35 : stage.day === 3 ? size * 2.15 : width;
  const right = Math.max(left, Math.min(width - size * .59, left + width * reach, left + walkingLimit));
  const span = right - left;
  const direction = fraction < .59 ? 1 : -1;
  const awake = ease(between(fraction, .015, .105)) * (1 - ease(between(fraction, .925, 1)));
  const out = strong
    ? .60 * ease(between(fraction, .11, .44)) + .40 * ease(between(fraction, .44, .55))
    : ease(between(fraction, .11, .52));
  const back = ease(between(fraction, .63, .94));
  const x = mix(left, right, out - back);
  const turned = arc(fraction, .54, .64);
  const traveled = span * (fraction >= .63 ? 1 + back : out);
  const moving = fraction > .105 && fraction < .945;
  const sprint = running || (stage.day === 30 && fraction > .45 && fraction < .55);
  const stride = traveled / (size * (sprint ? .66 : stage.day === 0 ? .29 : .41));
  const sequence = sprint ? frames.run : stage.day < 14 ? frames.limp : frames.walk;
  const jump = strong && moving
    ? (arc(fraction, .4, .52) * (stage.day >= 30 ? .12 : .055) +
      (called && running ? arc(fraction, .69, .79) * .14 : 0)) * size
    : 0;
  const approach = stage.day < 14 ? frames.limp[0] : frames.standing;
  const actor = moving ? strideFrame(sequence, stride) : approach;
  const swat = strong ? ease(between(fraction, .36, .44)) * (1 - ease(between(fraction, .46, .52))) : 0;
  const stretch = stage.day === 14 ? arc(fraction, .04, .135) : 0;
  const pose = stretch > 0 ? frames.stretch : frames.swat;
  const ballRadius = size * .073;
  const kickFrom = left + span * .6 + size * .36;
  const kickTo = Math.min(width - ballRadius, right + size * .44);
  const roll = ease(between(fraction, .44, .58));
  const returnRoll = ease(between(fraction, .63, .85));
  const ballX = mix(kickFrom, kickTo, roll - returnRoll);
  return { traveled, swat, stretch, x, left, direction, awake, jump, turned, actor, pose, poseWeight: Math.max(swat, stretch), ballX,
    ballLift: (called || stage.day >= 30) ? arc(fraction, .44, .58) * size * .12 : 0 };
}

export function createCatScene(area, canvas) {
  const context = canvas.getContext('2d');
  if (!context) return { setDays() {}, setModel() {}, setState() {}, react() {}, setPaused() {}, setReducedMotion() {} };
  let model = false;
  let images;
  let scene = null;
  let loaded = false;
  let pausedAt = null;
  let frameId = null;
  let lastDrawAt = null;
  let width = 0;
  let height = 0;
  let onscreen = true;

  let days = 0;
  let gesture;
  let lastX = 0;
  let pointer;
  let sound;
  let flight;
  let strideDistance = 0;
  let facing = 1;
  let lastBallY = 0;
  let previousMotionTime = 0;
  function tone(purr) {
    if (!sound) return;
    const oscillator = sound.createOscillator();
    const gain = sound.createGain();
    const t = sound.currentTime;
    oscillator.type = purr ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(purr ? 56 : 620,t);
    oscillator.frequency.exponentialRampToValueAtTime(purr ? 42 : 360,t+.32);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(.055,t+.05);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.36);
    oscillator.connect(gain).connect(sound.destination);
    oscillator.start(); oscillator.stop(t+.37);
  }
  area.addEventListener('pointerdown', e => {
    if (pausedAt !== null || !e.isPrimary || !scene) return;
    const rect=area.getBoundingClientRect();
    const px=e.clientX-rect.left, py=e.clientY-rect.top;
    pointer={id:e.pointerId, px, py, vx:0, vy:0, sample:e.timeStamp, x:px,y:py,at:performance.now(), cat:Math.abs(px-lastX)<height*.37, ball:days>=14 && Math.hypot(px-lastBall,py-lastBallY)<height*.14};
    if(window.AudioContext) { sound ||= new AudioContext(); sound.resume().catch(()=>{}); }
    e.target.setPointerCapture(e.pointerId);
  });
  area.addEventListener('pointermove', e=>{
    if (!pointer || pointer.id !== e.pointerId) return;
    const rect = area.getBoundingClientRect();
    const px = e.clientX-rect.left, py = e.clientY-rect.top;
    const seconds = Math.max(.008,(e.timeStamp-pointer.sample)/1000);
    pointer.vx = clamp((px-pointer.px)/seconds,-width*3,width*3);
    pointer.vy = clamp((py-pointer.py)/seconds,-height*5,height*5);
    Object.assign(pointer,{px,py,sample:e.timeStamp,watch:clamp((px-lastX)/height,-.78,.78)});
    if (!pointer.cat && !pointer.ball && days>=21 && Math.hypot(px-pointer.x,py-pointer.y)>8) pointer.hunt=true;
    schedule();
  });
  let lastBall=0;
  area.addEventListener('pointercancel',()=>{pointer=null});
  area.addEventListener('pointerup', e=>{
    if(!pointer || pointer.id !== e.pointerId || !scene) return;
    const rect=area.getBoundingClientRect(), px=e.clientX-rect.left;
    const stroke=Math.abs(px-pointer.x)+Math.abs(e.clientY-rect.top-pointer.y)>10;
    const bed=px<width*.24 && e.clientY-rect.top>height*.76;
    const kind=pointer.ball?'ball':pointer.cat?(stroke?'pet':performance.now()-pointer.at>450?'rub':'look'):bed?'bed':'follow';
    gesture={kind, from:lastX, ball:lastBall, target:clamp(px,height*.38,width-height*.38), started:performance.now()};
    if(pointer.ball) {
      const fresh=clamp(1-(e.timeStamp-pointer.sample)/140);
      flight={x:px,y:e.clientY-rect.top,vx:pointer.vx*fresh,vy:pointer.vy*fresh};
    }
    if(pointer.cat && !pointer.ball) tone(stroke || kind==='rub');
    pointer=null;
    schedule();
  });
  function drawFrame(frame, x, floor, size, direction, stretch = 1) {
    const image = images[frame.atlas];
    const cellW = image.naturalWidth / frame.columns;
    const cellH = image.naturalHeight / frame.rows;
    const drawnW = size * Math.min(1.2, cellW / cellH);
    context.save();
    context.translate(x, floor);
    context.scale(direction, stretch);
    context.drawImage(image, (frame.index % frame.columns) * cellW, Math.floor(frame.index / frame.columns) * cellH,
      cellW, cellH, -drawnW / 2, -size * .82, drawnW, size);
    context.restore();
  }

  function drawBall(x, y, radius, rotation) {
    context.save();
    context.translate(x, y);
    const color = context.createRadialGradient(-radius * .32, -radius * .32, 0, 0, 0, radius);
    color.addColorStop(0, '#ffefc8');
    color.addColorStop(.52, '#f6bc83');
    color.addColorStop(1, '#bf6594');
    context.fillStyle = color;
    context.beginPath();
    context.arc(0, 0, radius, 0, Math.PI * 2);
    context.fill();
    context.clip();
    context.rotate(rotation);
    context.strokeStyle = '#fff1aa89';
    context.lineWidth = radius * .25;
    context.beginPath();
    context.ellipse(0, 0, radius * .6, radius * 1.32, .35, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function draw(now) {
    if (!scene || width === 0 || (!model && !loaded)) return;
    const size = Math.min(height * .94, width * .54, 220);
    const floor = height * .86;
    lastDrawAt = pausedAt ?? now;
    const elapsed = (lastDrawAt - scene.started) / 1000;
    const fraction = scene.rest ? 0 : clamp(elapsed / scene.stage.active);
    const motion = choreography(scene.stage, fraction, width, size, scene.called);
    const ambientBallX = motion.ballX;
    const still = scene.rest || scene.reduced;
    context.clearRect(0, 0, width, height);
    let x = still ? motion.left : motion.x;
    scene.watch=pointer?.watch;
    scene.days=days;
    scene.action='';
    const age=gesture ? (lastDrawAt-gesture.started)/1000 : 99;
    if(gesture && age<5) {
      const {kind,from,target}=gesture;
      const goal=kind==='bed'?motion.left:kind==='ball'||kind==='follow'?target:from;
      const progress=scene.reduced?1:ease(clamp(age/(1.9-days/80)));
      const at=mix(from,goal,progress);
      x=mix(at,x,ease(between(age,4,5)));
      motion.direction=goal>=from?1:-1;
      motion.traveled=Math.abs(x-from);
      motion.actor=strideFrame(days<14?frames.limp:frames.walk,motion.traveled/(size*.38));
      motion.awake=1;
      scene.action=kind==='bed' && progress<.96 ? 'follow' : kind;
      scene.gestureStride=progress<1 ? Math.sin(Math.PI*progress) : 0;

    }
    const dt=clamp((lastDrawAt-previousMotionTime)/1000,0,.045);
    previousMotionTime=lastDrawAt;
    const radius=size*.073, bottom=floor-radius;
    if(pointer?.ball){
      flight=null;
      motion.ballX=clamp(pointer.px,radius,width-radius);
      motion.ballLift=bottom-clamp(pointer.py,radius,bottom);
    } else if(flight && age<5 && gesture?.kind==='ball'){
      for(let step=0;step<4;step++){
        const h=dt/4;
        flight.vy+=height*5*h;
        flight.x+=flight.vx*h;
        flight.y+=flight.vy*h;
        if(flight.y>=bottom){flight.y=bottom;flight.vy=Math.abs(flight.vy)>24?-Math.abs(flight.vy)*.55:0;}
        if(flight.y<radius){flight.y=radius;flight.vy=Math.abs(flight.vy)*.6;}
        if(flight.x<radius || flight.x>width-radius){flight.x=clamp(flight.x,radius,width-radius);flight.vx*=-.67;}
        flight.vx*=Math.exp(-h*(flight.y>=bottom-.5 ? 2.8 : .25));
      }
      motion.ballX=mix(flight.x,ambientBallX,ease(between(age,4,5)));
      motion.ballLift=scene.reduced?0:(bottom-flight.y)*(1-ease(between(age,4,5)));
    }
    if(pointer?.hunt || (flight && gesture?.kind==='ball' && age<4)){
      const target=clamp(pointer?.hunt ? pointer.px : motion.ballX,size*.47,width-size*.47);
      const delta=target-lastX;
      const limit=size*(.35+days/40)*dt;
      x=scene.reduced?target:lastX+clamp(delta,-limit,limit);
      if(Math.abs(delta)>1) facing=Math.sign(delta);
      strideDistance+=Math.abs(x-lastX);
      motion.direction=facing;
      motion.traveled=strideDistance;
      motion.awake=1;
      motion.turned=motion.poseWeight=0;
      motion.actor=strideFrame(days>=30?frames.run:frames.walk,strideDistance/(size*.48));
      scene.action='follow';
      scene.gestureStride=Math.min(1,Math.abs(delta)/8);
      motion.jump=pointer?.hunt && !scene.reduced ? Math.max(0,Math.sin(strideDistance/(size*.32)))*size*.09 : 0;
    }
    lastBallY=bottom-motion.ballLift;
    lastX=x;
    lastBall=motion.ballX;
    const shelf = days >= 45;
    const shelfX = width*.70, shelfY = floor-size*.18;
    if(shelf) {
      context.fillStyle='#755471';
      context.fillRect(shelfX,shelfY,width*.27,5);
      context.fillStyle='#44344e';
      context.fillRect(shelfX+6,shelfY+5,5,floor-shelfY-5);
      context.fillRect(width*.95-5,shelfY+5,5,floor-shelfY-5);
    }
    const perch=shelf && !still && !scene.action ? ease(between(x,shelfX-size*.15,shelfX+size*.06)) : 0;
    const ground = (still && !scene.action ? floor : floor - motion.jump) - perch*(floor-shelfY);
    scene.roll = !scene.action && !still && days>=45 && scene.called ? ease(between(fraction,.69,.79))*Math.PI*2 : 0;
    if(days>=21){
      context.fillStyle='#a1cfbf';
      context.beginPath();
      context.ellipse(width*.54,floor+2,size*.06,size*.028,-.15,0,Math.PI*2);
      context.fill();
      context.fillStyle='#f6ced6';
      context.beginPath();context.arc(width*.54+size*.028,floor-1,size*.018,0,Math.PI*2);context.fill();
    }

    if (!still) {
      const shadowScale = 1 - motion.jump / size;
      context.fillStyle = '#140e2b55';
      context.beginPath();
      context.ellipse(x, floor + 1, size * .28 * shadowScale, size * .043 * shadowScale, 0, 0, Math.PI * 2);
      context.fill();
    }
    const breathing = scene.reduced ? 1 : 1 + Math.sin(elapsed * 2.4) * .022;
    if (model) {
      drawModel(context, x, ground, size, scene, motion, fraction, scene.reduced ? 0 : elapsed);
    } else if (scene.action === "bed" || (!scene.action && scene.rest) || (!scene.reduced && motion.awake < .48)) {
      drawFrame(restPose(scene.stage), x, floor, size, 1, breathing);
    } else if (scene.reduced) {
      drawFrame(motion.actor, x, ground, size, 1);
    } else {
      const turnFront = scene.stage.day >= 14 && motion.turned > .94;
      const frame = turnFront ? frames.attentive : motion.poseWeight > .52 ? motion.pose : motion.actor;
      const turnWidth = 1 - motion.turned * .24;
      const direction = turnFront ? 1 : motion.direction;
      const wakeStretch = .96 + motion.awake * .04;
      drawFrame(frame, x, ground, size, direction * turnWidth, wakeStretch);
    }
    if (scene.stage.day >= 14) {
      const ballX = motion.ballX;
      drawBall(ballX, floor - size * .075 - (still && !pointer?.ball && !flight ? 0 : motion.ballLift), size * .073, ballX / (size * .073));
    }
    area.dataset.drawn = 'true';
  }

  function schedule() {
    if (frameId !== null || (!model && !loaded) || !scene || document.hidden || !onscreen) return;
    frameId = requestAnimationFrame(now => {
      frameId = null;
      draw(now);
      if (pausedAt === null && !scene.reduced) schedule();
    });
  }

  const resize = new ResizeObserver(entries => {
    ({ width, height } = entries[0].contentRect);
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density, 0, 0, density, 0, 0);
    schedule();
  });
  resize.observe(area);
  const intersection = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    schedule();
  });
  intersection.observe(area);
  document.addEventListener('visibilitychange', schedule);
  return {
    setDays(value) { days=value; },
    setModel(enabled) {
      if (!enabled && !images) {
        const atlases = loadAtlases();
        images = atlases.images;
        atlases.ready.then(() => {
          loaded = true;
          schedule();
        }).catch(() => { /* Keep the fallback illustration visible. */ });
      }
      if (enabled === model) return;
      model = enabled;
      if (!enabled && !loaded) delete area.dataset.drawn;
      schedule();
    },
    setState(stage, rest, called, reduced) {
      scene = { habit: Math.floor(Math.random()*4), stage, rest, called, reduced, started: pausedAt ?? performance.now() };
      schedule();
    },
    react() {
      if (scene) scene.called = true;
    },
    setPaused(paused) {
      const now = performance.now();
      if (paused) {
        pausedAt = lastDrawAt !== null && lastDrawAt >= (scene?.started ?? now) ? lastDrawAt : now;
      } else if (pausedAt !== null) {
        if (scene) scene.started += now - pausedAt;
        if (gesture) gesture.started += now - pausedAt;
        previousMotionTime=now;
        pausedAt = null;
      }
      schedule();
    },
    setReducedMotion(reduced) {
      if (scene) {
        scene.reduced = reduced;
        schedule();
      }
    },
  };
}
