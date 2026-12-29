import { drawModel, selectCoat } from './cat-model.js?v=14';

// Paw-tip projections at the contact frame of each original rig animation.
const leftContact = [.26529, .01242];
const rightContact = [.23428, .03627];

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const ease = t => t * t * (3 - 2 * t);
const between = (t, start, end) => clamp((t - start) / (end - start));
const arc = (t, start, end) => t > start && t < end ? Math.sin(Math.PI * between(t, start, end)) : 0;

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
  const jump = strong && moving
    ? (arc(fraction, .4, .52) * (stage.day >= 30 ? .12 : .055) +
      (called && running ? arc(fraction, .69, .79) * .14 : 0)) * size
    : 0;
  const swat = strong ? ease(between(fraction, .36, .44)) * (1 - ease(between(fraction, .46, .52))) : 0;
  const stretch = stage.day === 14 ? arc(fraction, .04, .135) : 0;
  const ballRadius = size * .073;
  const kickFrom = left + span * .6 + size * .36;
  const ballX = Math.min(width-ballRadius, kickFrom);
  return { traveled, swat, stretch, x, left, direction, awake, jump, turned, ballX,
    ballLift: 0 };
}

export function createCatScene(area, canvas) {
  const context = canvas.getContext('2d');
  if (!context) return { setSupport() {}, setDays() {}, setModel() {}, setState() {}, react() {}, setPaused() {}, setReducedMotion() {} };
  let model = false;
  let hover = null;
  let support = false;
  let heading = 0;
  let hunt = null;
  let swipe = null;
  let lastStrike = -Infinity;
  function trackTarget(x, y, now) {
    if (!hunt) hunt = {x, y, moved:now, phase:'stalk'};
    const movement = Math.hypot(x-hunt.x,y-hunt.y);
    if (movement < 1.5) return;
    if (hunt.phase === 'freeze' && now-hunt.moved > 280) {
      hunt.phase = 'spring';
      hunt.at = now;
      hunt.from = lastX;
      hunt.goal = hunt.x;
      hunt.fromDepth = depth;
      hunt.goalY = hunt.y;
    }
    Object.assign(hunt,{x,y,moved:now});
  }
  function stopHold() {
    if (voice.loop) { voice.pause(); voice.loop = false; }
    pointer = null;
  }
  let depth = 0;
  let lastFloor = 0;
  let lastSize = 0;
  area.addEventListener('pointerleave', () => {
    if (hover && days >= 21) gesture = {kind:'settle', from:lastX, target:lastX, started:performance.now()};
    hover = null;
    if (!pointer) hunt = null;
  });

  let scene = null;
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
  const voice = new Audio();
  voice.preload = 'none';
  function tone(purr, loop = false) {
    if (area.closest('.cat-card').dataset.muted === 'true') return;
    voice.src = new URL(purr ? './assets/purr.wav' : './assets/voice-cat.wav', import.meta.url).href;
    voice.loop = loop;
    voice.volume = purr ? .45 : .3;
    voice.play().catch(() => {});
  }
  area.addEventListener('catmute', () => voice.pause());
  let flight;
  let strideDistance = 0;
  let facing = 1;
  let lastBallY = 0;
  let previousMotionTime = 0;
  area.addEventListener('pointerdown', e => {
    if (pausedAt !== null || !e.isPrimary || !scene) return;
    const rect=area.getBoundingClientRect();
    const px=e.clientX-rect.left, py=e.clientY-rect.top;
    hover=null;
    pointer={id:e.pointerId, px, py, vx:0, vy:0, sample:e.timeStamp, x:px,y:py,at:performance.now(), cat:Math.abs(px-lastX)<lastSize*.4 && py>lastFloor-lastSize*.95 && py<lastFloor+lastSize*.09, ball:days>=14 && Math.hypot(px-lastBall,py-lastBallY)<height*.14};
    if (support && pointer.cat) tone(true,true);
    e.target.setPointerCapture(e.pointerId);
  });
  area.addEventListener('pointermove', e=>{
    if (support) return;
    if (!pointer && e.pointerType === 'mouse' && pausedAt === null) {
      const rect = area.getBoundingClientRect();
      hover = {x:e.clientX-rect.left, y:e.clientY-rect.top};
      trackTarget(hover.x, hover.y, performance.now());
      schedule();
      return;
    }
    if (!pointer || pointer.id !== e.pointerId) return;
    const rect = area.getBoundingClientRect();
    const px = e.clientX-rect.left, py = e.clientY-rect.top;
    const seconds = Math.max(.008,(e.timeStamp-pointer.sample)/1000);
    pointer.vx = clamp((px-pointer.px)/seconds,-width*3,width*3);
    pointer.vy = clamp((py-pointer.py)/seconds,-height*5,height*5);
    Object.assign(pointer,{px,py,sample:e.timeStamp,watch:clamp((px-lastX)/height,-.78,.78)});
    if (pointer.cat && !pointer.ball && !pointer.purred && Math.hypot(px-pointer.x,py-pointer.y)>7) {
      tone(true);
      pointer.purred = true;
    }
    if (!pointer.cat && !pointer.ball && days>=21 && Math.hypot(px-pointer.x,py-pointer.y)>8) pointer.hunt=true;
    if (pointer.hunt) trackTarget(px,py,performance.now());
    schedule();
  });
  let lastBall=0;
  area.addEventListener('pointercancel',()=>{stopHold();hunt=null;});
  area.addEventListener('lostpointercapture',stopHold);
  area.addEventListener('keydown', e => {
    if (!support || pausedAt !== null || ![' ', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    if (e.repeat) return;
    pointer={cat:true,px:lastX,py:lastFloor,x:lastX,y:lastFloor,at:performance.now()};
    tone(true,true);
    schedule();
  });
  area.addEventListener('keyup', e => {
    if (support && [' ', 'Enter'].includes(e.key)) { e.preventDefault(); stopHold(); schedule(); }
  });
  area.addEventListener('focusout', () => {if(support)stopHold();});
  area.addEventListener('pointerup', e=>{
    if(!pointer || pointer.id !== e.pointerId || !scene) return;
    const rect=area.getBoundingClientRect(), px=e.clientX-rect.left;
    if (support) {stopHold();schedule();return;}
    hunt=null;
    const stroke=Math.abs(px-pointer.x)+Math.abs(e.clientY-rect.top-pointer.y)>10;
    const bed=px<width*.24 && e.clientY-rect.top>height*.76;
    const kind=pointer.ball?'ball':pointer.cat?(stroke?'pet':performance.now()-pointer.at>450?'rub':'look'):bed?'bed':'follow';
    gesture={kind, from:lastX, ball:lastBall, target:clamp(px,height*.38,width-height*.38), started:performance.now()};
    if(pointer.ball) {
      const fresh=clamp(1-(e.timeStamp-pointer.sample)/140);
      flight={x:px,y:e.clientY-rect.top,vx:pointer.vx*fresh,vy:pointer.vy*fresh};
    }
    if(pointer.cat && !pointer.ball && !pointer.purred) tone(stroke || kind==='rub');
    pointer=null;
    schedule();
  });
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
    if (!scene || width === 0) return;
    const size = Math.min(height * .94, width * .53, 310);
    selectCoat(model, days, schedule);
    const floor = height * .86;
    lastSize = size;
    lastDrawAt = pausedAt ?? now;
    const elapsed = (lastDrawAt - scene.started) / 1000;
    const fraction = scene.rest ? 0 : clamp(elapsed / scene.stage.active);
    const motion = choreography(scene.stage, fraction, width, size, scene.called);
    const ambientBallX = motion.ballX;
    const still = scene.rest || scene.reduced;
    context.clearRect(0, 0, width, height);
    let x = still ? motion.left : motion.x;
    const focus = pointer ?? hover;
    const focusX = pointer ? pointer.px : hover?.x;
    const focusY = pointer ? pointer.py : hover?.y;
    scene.watch = focus ? clamp((focusX-lastX)/(size*.65),-1,1) : undefined;
    scene.days=days;
    scene.action='';
    scene.extra=null;
    const age=gesture ? (lastDrawAt-gesture.started)/1000 : 99;
    scene.actionAge = age;
    if (age>=5) {gesture=null;flight=null;}
    if(!support && gesture && age<5) {
      const {kind,from,target}=gesture;
      const goal=kind==='bed'?motion.left:kind==='ball'||kind==='follow'?target:from;
      const progress=scene.reduced?1:ease(clamp(age/(1.9-days/80)));
      const at=mix(from,goal,progress);
      x=mix(at,x,ease(between(age,4,5)));
      motion.direction=goal>=from?1:-1;
      motion.traveled=Math.abs(x-from);
      motion.awake=1;
      scene.action=kind==='bed' && progress<.96 ? 'follow' : kind;
      scene.gestureStride=goal!==from && progress<1 ? Math.sin(Math.PI*progress) : 0;

    }
    const dt=clamp((lastDrawAt-previousMotionTime)/1000,0,.045);
    previousMotionTime=lastDrawAt;
    const radius=size*.073, bottom=floor-radius;
    if(!support && !flight && !gesture && !pointer && !hover && !still && days>=14 && motion.swat>.05){
      flight={x:motion.ballX,y:bottom,vx:0,vy:0};
      gesture={kind:'ball',from:lastX,target:motion.ballX,started:lastDrawAt};
    }
    const ballAge = gesture?.kind==='ball' ? (lastDrawAt-gesture.started)/1000 : Infinity;
    if(!support && pointer?.ball){
      flight=null;
      motion.ballX=clamp(pointer.px,radius,width-radius);
      motion.ballLift=bottom-clamp(pointer.py,radius,bottom);
    } else if(flight && ballAge<5){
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
      motion.ballX=mix(flight.x,ambientBallX,ease(between(ballAge,4,5)));
      motion.ballLift=scene.reduced?0:(bottom-flight.y)*(1-ease(between(ballAge,4,5)));
    }
    if(!support && (pointer?.hunt || hover && days>=21 || (flight && ballAge<4))){
      const target=clamp(pointer?.hunt ? pointer.px : hover?.x ?? (motion.ballX - (Math.sign(motion.ballX-lastX) || facing)*size*.26),size*.47,width-size*.47);
      const delta=target-lastX;
      const limit=size*(.35+days/40)*dt;
      x=scene.reduced?target:lastX+clamp(delta,-limit,limit);
      if(Math.abs(delta)>1) facing=Math.sign(delta);
      strideDistance+=Math.abs(x-lastX);
      motion.direction=facing;
      motion.traveled=strideDistance;
      motion.awake=1;
      scene.action='follow';
      scene.gestureStride=Math.min(1,Math.abs(delta)/8);
      motion.jump=pointer?.hunt && !scene.reduced ? Math.max(0,Math.sin(strideDistance/(size*.32)))*size*.09 : 0;
    }
    const tracking = !support && (pointer?.hunt || hover) && days >= 21;
    const desiredDepth = tracking ? clamp(focusY-floor, -Math.min(height*.31, floor-size*.86), 0) : 0;
    depth = scene.reduced ? desiredDepth : mix(depth, desiredDepth, 1-Math.exp(-dt*5));
    if (pointer?.cat && !pointer.ball) {
      x = lastX;
      motion.direction = facing;
      scene.gestureStride = 0;
      const stroked = Math.hypot(pointer.px-pointer.x,pointer.py-pointer.y)>7;
      scene.action = stroked || lastDrawAt-pointer.at>450 ? 'pet' : 'watch';
    } else if (tracking && Math.abs(focusX-x)<size*.27 && focusY < floor+depth-size*.6) {
      scene.action = 'catch';
    }
    if (tracking && hunt && !scene.reduced) {
      if (hunt.phase === 'stalk' && lastDrawAt-hunt.moved>280) hunt.phase='freeze';
      if (hunt.phase === 'spring') {
        const t=clamp((lastDrawAt-hunt.at)/470);
        const goal=clamp(hunt.goal,size*.40,width-size*.40);
        x=mix(hunt.from,goal,ease(t));
        depth=mix(hunt.fromDepth,clamp(hunt.goalY-floor,-height*.25,0),ease(t));
        motion.jump=size*.24*Math.sin(Math.PI*t);
        scene.extra={row:2,phase:t,direction:goal>=hunt.from?1:-1};
        if(t===1){hunt.phase='stalk';hunt.moved=lastDrawAt;}
      } else {
        const frozen=hunt.phase==='freeze';
        x=frozen?lastX:mix(lastX,x,.65);
        motion.jump=0;
        scene.extra={row:1,phase:frozen?.5:(elapsed%1),direction:facing};
      }
    }
    if (flight && ballAge<4 && !pointer && !support && !scene.reduced) {
      const side = flight.x>=x ? 1 : -1;
      const pawX=x+side*size*.30;
      const near=Math.abs(flight.x-pawX)<size*.27 && Math.abs(flight.y-(floor-size*.13))<size*.20;
      if (!swipe && near && lastDrawAt-lastStrike>650) {
        swipe={at:lastDrawAt,side,row:side<0?3:4,x};
        lastStrike=lastDrawAt;
      }
      if(swipe){
        const t=clamp((lastDrawAt-swipe.at)/420);
        x=swipe.x;
        scene.extra={row:swipe.row,phase:t,direction:swipe.side};
        if(!swipe.checked && t>=4/11){
          swipe.checked=true;
          const tip=swipe.row===3 ? leftContact : rightContact;
          if(Math.hypot(flight.x-(x+swipe.side*size*tip[0]), flight.y-(floor+size*tip[1]))<radius+size*.09){
            flight.vx=swipe.side*size*1.9; flight.vy=-size*.8;
          }
        }
        if(t===1) swipe=null;
      }
    } else swipe=null;
    if(support){
      const target=width*.51;
      const dx=target-lastX;
      x=scene.reduced?target:lastX+clamp(dx,-dt*size*.85,dt*size*.85);
      motion.jump=0;
      motion.direction=Math.abs(dx)>2?Math.sign(dx):facing;
      strideDistance+=Math.abs(x-lastX);
      motion.traveled=strideDistance;
      scene.gestureStride=Math.abs(dx)>2?1:0;
      scene.watch=undefined;
      scene.action=pointer?.cat?'pet':scene.gestureStride?'follow':'settle';
      if(!scene.gestureStride)motion.direction=heading>.5?-1:1;
      if(pointer?.cat)x=lastX;
    }
    const targetHeading=motion.direction<0?1:0;
    heading=scene.reduced?targetHeading:heading+clamp(targetHeading-heading,-dt*2.7,dt*2.7);
    if ((!scene.extra || scene.extra.row===1) && heading>.001 && heading<.999 && !pointer?.cat)
      scene.extra={row:0,phase:heading,direction:1};
    lastBallY=bottom-motion.ballLift;
    lastX=x;
    lastBall=motion.ballX;
    const shelf = !support && days >= 45;
    const shelfX = width*.70, shelfY = floor-size*.18;
    if(shelf) {
      context.fillStyle='#755471';
      context.fillRect(shelfX,shelfY,width*.27,5);
      context.fillStyle='#44344e';
      context.fillRect(shelfX+6,shelfY+5,5,floor-shelfY-5);
      context.fillRect(width*.95-5,shelfY+5,5,floor-shelfY-5);
    }
    const perch=shelf && !still && !scene.action ? ease(between(x,shelfX-size*.15,shelfX+size*.06)) : 0;
    const ground = depth + (still && !scene.action ? floor : floor - motion.jump) - perch*(floor-shelfY);
    lastFloor = ground;
    scene.roll = !scene.action && !still && days>=45 && scene.called ? ease(between(fraction,.69,.79))*Math.PI*2 : 0;
    if(!support && days>=21){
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
      context.ellipse(x, floor + depth + 1, size * .28 * shadowScale, size * .043 * shadowScale, 0, 0, Math.PI * 2);
      context.fill();
    }
    const drawn = drawModel(context, x, ground, size, scene, motion, fraction, scene.reduced ? 0 : elapsed);
    if (!support && scene.stage.day >= 14) {
      const ballX = motion.ballX;
      drawBall(ballX, floor - size * .075 - (still && !pointer?.ball && !flight ? 0 : motion.ballLift), size * .073, ballX / (size * .073));
    }
    area.dataset.drawn = String(drawn);
  }

  function schedule() {
    if (frameId !== null || !scene || document.hidden || !onscreen) return;
    frameId = requestAnimationFrame(now => {
      frameId = null;
      draw(now);
      if (pausedAt === null && !scene.reduced) schedule();
    });
  }

  const resize = new ResizeObserver(entries => {
    const previousWidth=width;
    ({ width, height } = entries[0].contentRect);
    if(previousWidth>0 && width>0) lastX=clamp(lastX*width/previousWidth,0,width);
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
  document.addEventListener('visibilitychange', () => {if(document.hidden)stopHold();schedule();});
  return {
    setSupport(enabled) {
      support=enabled;
      voice.pause();
      gesture=flight=swipe=hunt=hover=null;
      stopHold();
      depth=0;
      schedule();
    },
    setDays(value) { days=value; },
    setModel(enabled) {
      if (enabled === model) return;
      model = enabled;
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
        stopHold();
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
