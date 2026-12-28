const { sin, cos, PI, abs } = Math;
const smooth = t => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
const ginger = ['#ffda88', '#f69543', '#ad472c'];
const cream = ['#fffdf1', '#ffedcb', '#e6ab83'];
const stripe = ['#ef8e47', '#cd582a', '#85331c'];
const wrap = ['#ffffff', '#e1e9fa', '#9d9db8'];

// Orthographic projection. Local X points towards the nose, Y up, Z across the hips.
export function drawModel(ctx, x, floor, size, scene, m, f, time) {
  const day = scene.stage.day;
  const energy = Math.min(1, scene.days / 66);
  const awake = scene.action === "bed" ? 0 : scene.action ? 1 : scene.reduced ? Number(!scene.rest) : m.awake;
  const idle = !scene.action && !scene.reduced && scene.rest;
  const habit = idle ? scene.habit : -1;
  const pulse = idle ? Math.max(0, sin(time * 1.15)) ** 3 : 0;
  const groom = day >= 3 && habit === 1 ? pulse : 0;
  const scratch = day >= 14 && habit === 2 ? pulse : 0;
  const yawn = habit === 3 ? pulse : 0;
  const turn = smooth((f - .535) / .11) - smooth((f - .91) / .09);
  const yaw = scene.action && ['follow','ball','bed'].includes(scene.action) ? (m.direction===1 ? 0 : PI) : PI * turn;
  const gait = 2 * PI * m.traveled / (size * (.29 + energy * .4));
  const moving = scene.action ? scene.gestureStride : awake * smooth((f - .1) / .06) * smooth((.95 - f) / .05)
    * (1 - smooth((f - .51) / .04) + smooth((f - .63) / .05));
  const breath = sin(time * 2.5);
  const bob = moving * (1.2 * sin(2 * gait) + (day === 0 ? 2 * sin(gait) : 0));
  const hip = 14 + (12 + 6 * energy) * awake + bob + .6 * breath;
  const tuck = 1 - awake;
  const chest = hip - 6 * m.stretch;
  const headY = chest + 5 + awake * (5 + energy * 4) + .55 * sin(time * 3);
  const project = (a,b,c) => [a*cos(yaw)-c*sin(yaw), -b + .11*(a*sin(yaw)+c*cos(yaw))];
  ctx.save();
  ctx.translate(x, floor);
  ctx.scale(size / 100, size / 100);
  if(scene.roll){ctx.translate(0,-23);ctx.rotate(scene.roll);ctx.translate(0,23);}

  function oval([u,v], w,h, palette, angle=0) {
    ctx.save();
    ctx.translate(u,v);
    ctx.rotate(angle);
    ctx.scale(w,h);
    if (typeof palette === 'string') ctx.fillStyle = palette;
    else {
      const light = ctx.createRadialGradient(-.36,-.52,.04,0,0,1.08);
      palette.forEach((color,i) => light.addColorStop(i*.5,color));
      ctx.fillStyle = light;
    }
    ctx.beginPath();
    ctx.arc(0,0,1,0,PI*2);
    ctx.fill();
    ctx.restore();
  }
  function line(points, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p);
    ctx.stroke();
  }

  // Tail follows the spine with a delayed wave towards the white tip.
  let tail = project(-15,hip,0);
  for (let i=1;i<=24;i++) {
    const t=i/24;
    const wag=sin(time*(1.7+energy)+2.5*t);
    const next=project(-15 - 29*sin(t*1.95) + t*wag*3,
      hip + t*(awake*(8+energy*23)-9) + t*t*4*wag, t*(9*tuck+5*wag));
    line([tail,next], 7-t, i>20 ? '#ffe4ba' : i%9<3 ? '#c35629' : '#f39241');
    tail=next;
  }

  function legs(side) {
    for (const front of [-1,1]) {
      const injured = day<14 && front===1 && side===1;
      const phase=gait + (side<0 ? PI : 0) + (front<0 ? 1.25+energy*1.5 : 0);
      const reach=front===1 ? m.stretch*8 + (side===1 ? m.swat*12 : 0) : 0;
      const stride=moving*(7+energy*7)*cos(phase);
      const lift=moving*Math.max(0,sin(phase))*(4+energy*6);
      const a=front*14;
      const y=front===1 ? chest : hip;
      const footX=a+stride+reach+3*tuck;
      const groomingLift=side===near ? (front===1 ? groom*16 : scratch*19) : 0;
      const footY=groomingLift+4+lift+(injured ? awake*3 : 0)+reach*.35;
      const joint=project(a,y,side*7);
      const knee=project((a+footX)/2-front*(4+lift*.28),(y+footY)/2,side*8);
      const foot=project(footX+(front===-1?scratch*19:groom*3),footY,side*8);
      line([joint,knee],10,side<0 ? '#b65330' : '#ea7931');
      line([knee,foot],8,injured ? '#c6cee6' : side<0 ? '#c66533' : '#fa9944');
      if (injured) for (const t of [.2,.52,.84]) {
        oval(knee.map((v,i)=>v+(foot[i]-v)*t),4.6,2.4,wrap);
      }
      oval(foot,5.7,4,cream);
    }
  }
  const near=cos(yaw)>=0 ? 1 : -1;
  legs(-near);
  oval(project(0,hip,0),15+12*abs(cos(yaw)),13+energy*3,ginger);
  if (day===0) oval(project(-3,hip,0),6,13.4,wrap);
  oval(project(13,chest,0),10,12,cream);
  legs(near);

  // The head turns independently, looking at the viewer when settling.
  let [hx,hy]=project(16-5*tuck,headY,0);
  if(scene.action==='rub' || scene.action==='pet') {hx+=2*sin(time*4);hy-=2*cos(time*4);}
  hy+=groom*3;
  const look=Number.isFinite(scene.watch) ? scene.watch : cos(yaw)*(.12+awake*.52+.06*sin(time*2));
  const face=(u,v)=>[hx+u*Math.sqrt(1-look*look)+look*15,hy+v];
  for (const side of [-1,1]) {
    const tip=hx+side*(17+3*(1-energy)+sin(time*4+side)*.7);
    const top=hy-23+4*(1-energy);
    line([[hx+side*13,hy-8],[tip,top],[hx+side*5,hy-12]],5,'#ee853b');
    ctx.fillStyle='#ffae91';
    ctx.fill();
  }
  oval([hx,hy],20,17,ginger);
  for (const i of [-1,0,1]) oval(face(i*4,-13+abs(i)),1.3,3.3,'#c45b29',i*.22);
  const blink=smooth((abs((time+1)%3.7-1.85))/.12);
  for (const side of [-1,1]) {
    const eye=face(side*8,-1);
    const open=(["pet","rub"].includes(scene.action) ? .05 : awake)*blink*(.68+.32*energy);
    oval(eye,2.9,.65+3.6*open,'#352136');
    if(open>.3) oval([eye[0]-.7,eye[1]-1],1,1,'white');
    oval(face(side*3.6,6),5.4,4.7,cream);
    for(const dy of [-1,2]) line([face(side*9,6+dy),face(side*20,6+dy*2)],.65,'#fff1c9');
  }
  if(yawn>.1) oval(face(0,10),2.6,3*yawn,'#823b43');
  oval(face(0,3.7),2.3,1.65,'#803743');
  ctx.restore();
}
