import * as T from 'three';
import {RoundedBoxGeometry} from
 'three/addons/geometries/RoundedBoxGeometry.js';

export const catalog = [
 ['سيارة رياضية','Sports car','🏎️'],
 ['دراجة نارية','Motorcycle','🏍️'],
 ['طائرة','Airplane','✈️'],
 ['هاتف ذكي','Smartphone','📱'],
 ['حاسوب محمول','Laptop','💻'],
 ['كاميرا تصوير','Camera','📷'],
 ['ساعة يد','Wristwatch','⌚'],
 ['سماعات','Headphones','🎧'],
 ['يد تحكم ألعاب','Gamepad','🎮'],
 ['كرسي','Chair','🪑'],
 ['طاولة','Table','▤'],
 ['مصباح','Lamp','💡'],
 ['زجاجة','Bottle','🧴'],
 ['كوب','Mug','☕'],
 ['مزهرية','Vase','🏺'],
 ['كتاب','Book','📘'],
 ['كرة أرضية','Globe','🌍'],
 ['ساعة حائط','Wall clock','🕒'],
 ['منزل','House','🏠'],
 ['أريكة','Sofa','🛋️'],
 ['مجموعة تروس','Gear set','⚙️'],
 ['محرك','Engine','🔩'],
 ['روبوت','Robot','🤖'],
 ['صاروخ','Rocket','🚀'],
 ['قارب','Boat','⛵'],
 ['كرة سلة','Basketball','🏀'],
 ['قطع شطرنج','Chess set','♟️'],
 ['لوحة مفاتيح','Keyboard','⌨️'],
 ['دراجة هوائية','Bicycle','🚲'],
 ['مروحة كهربائية','Electric fan','✣']
];

const PI=Math.PI;
const V=(x,y,z)=>new T.Vector3(x,y,z);

export function buildModel(id){
 if(!catalog[id]) throw new Error('Unknown model: '+id);

 const root=new T.Group();
 const cache=new Map();

 const dark=0x17212d;
 const black=0x090e15;
 const steel=0xa9b7c7;
 const white=0xe7edf3;
 const blue=0x1977ce;
 const red=0xc8283e;
 const gold=0xd69b43;
 const brown=0x865433;
 const cyan=0x29c7d4;
 const glass=0x234a65;

 function mat(c,metal=.18,rough=.4){
  const k=[c,metal,rough].join('/');
  if(!cache.has(k)){
   cache.set(k,new T.MeshStandardMaterial({
    color:c,metalness:metal,roughness:rough,
    side:T.DoubleSide
   }));
  }
  return cache.get(k);
 }

 function mesh(geo,c,x=0,y=0,z=0,m=.18,r=.4){
  const obj=new T.Mesh(geo,mat(c,m,r));
  obj.position.set(x,y,z);
  obj.castShadow=true;
  obj.receiveShadow=true;
  root.add(obj);
  return obj;
 }

 function box(w,h,d,c,x=0,y=0,z=0,rad=.025){
  const radius=Math.min(rad,w/2,h/2,d/2);
  const geo=radius>0
   ?new RoundedBoxGeometry(w,h,d,2,radius)
   :new T.BoxGeometry(w,h,d);
  return mesh(geo,c,x,y,z);
 }

 function cyl(rt,rb,h,c,x=0,y=0,z=0,n=28){
  return mesh(new T.CylinderGeometry(rt,rb,h,n),
   c,x,y,z,c===steel?.78:.2,.32);
 }

 function ball(rx,ry,rz,c,x=0,y=0,z=0){
  const o=mesh(new T.SphereGeometry(1,28,18),c,x,y,z);
  o.scale.set(rx,ry,rz);
  return o;
 }

 function ring(radius,tube,c,x=0,y=0,z=0,arc=PI*2){
  return mesh(new T.TorusGeometry(radius,tube,10,40,arc),
   c,x,y,z);
 }

 function rod(a,b,r,c){
  const p=V(...a),q=V(...b);
  const delta=q.clone().sub(p);
  const o=cyl(r,r,delta.length(),c,0,0,0,12);
  o.position.copy(p).lerp(q,.5);
  o.quaternion.setFromUnitVectors(
   V(0,1,0),delta.normalize()
  );
  return o;
 }

 function lathe(points,c,x=0,y=0,z=0){
  return mesh(new T.LatheGeometry(
   points.map(p=>new T.Vector2(...p)),40
  ),c,x,y,z);
 }

 function profile(points,depth,c,x=0,y=0,z=0){
  const shape=new T.Shape();
  points.forEach(([a,b],i)=>{
   if(i===0)shape.moveTo(a,b);
   else shape.lineTo(a,b);
  });
  shape.closePath();
  return mesh(new T.ExtrudeGeometry(shape,{
   depth,bevelEnabled:true,
   bevelSegments:2,bevelSize:.015,bevelThickness:.015
  }),c,x,y,z-depth/2);
 }

 function tube(points,r,c){
  const curve=new T.CatmullRomCurve3(
   points.map(p=>V(...p))
  );
  return mesh(new T.TubeGeometry(curve,32,r,8,false),c);
 }

 function wheel(x,y,z,r=.38,w=.2,bike=false){
  ring(r,bike?.035:.09,black,x,y,z);

  const rim=ring(r*.76,bike?.019:.036,steel,x,y,z);

  if(!bike){
   const tire=cyl(r+.035,r+.035,w,black,x,y,z);
   tire.rotation.x=PI/2;

   for(const s of [-1,1]){
    const disc=cyl(r*.77,r*.77,.022,steel,
     x,y,z+s*w*.52);
    disc.rotation.x=PI/2;

    const hub=cyl(r*.58,r*.58,.026,dark,
     x,y,z+s*w*.58);
    hub.rotation.x=PI/2;
   }
  }

  const count=bike?20:6;

  for(let i=0;i<count;i++){
   const a=i*PI*2/count;
   const dz=bike?0:w*.62;
   const sides=bike?[0]:[-1,1];

   for(const s of sides){
    rod([x,y,z+s*dz],
     [x+Math.cos(a)*r*.77,
      y+Math.sin(a)*r*.77,z+s*dz],
     bike?.007:.022,steel);
   }
  }

  const axle=cyl(.065,.065,w+.09,steel,x,y,z);
  axle.rotation.x=PI/2;
  return rim;
 }

 function clockFace(r,z){
  const face=cyl(r,r,.12,white,0,0,z);
  face.rotation.x=PI/2;
  ring(r,.045,steel,0,0,z+.07);

  for(let i=0;i<60;i++){
   const a=i*PI/30;
   const major=i%5===0;
   const p=box(major?.035:.012,
    major?.12:.05,.015,dark,
    Math.sin(a)*r*.86,
    Math.cos(a)*r*.86,z+.075,0);
   p.rotation.z=-a;
  }

  rod([0,0,z+.1],[-r*.38,r*.39,z+.1],.025,dark);
  rod([0,0,z+.12],[r*.58,r*.3,z+.12],.017,dark);
  rod([0,0,z+.14],[0,-r*.66,z+.14],.009,red);
  ball(.05,.05,.04,gold,0,0,z+.15);
 }

 function gear(x,y,r,n,c){
  const shape=new T.Shape();

  for(let i=0;i<n*4;i++){
   const a=i*2*PI/(n*4);
   const rr=r*(i%4===1||i%4===2?1:.85);
   const px=Math.cos(a)*rr,py=Math.sin(a)*rr;
   if(i===0)shape.moveTo(px,py);
   else shape.lineTo(px,py);
  }

  shape.closePath();
  const hole=new T.Path();
  hole.absarc(0,0,r*.22,0,PI*2,true);
  shape.holes.push(hole);

  mesh(new T.ExtrudeGeometry(shape,{
   depth:.15,bevelEnabled:true,
   bevelSize:.012,bevelThickness:.012,bevelSegments:2
  }),c,x,y,0,.78,.28);

  ring(r*.34,.035,steel,x,y,.16);
 }

 switch(id){

 case 0:{
  // Sports coupe: profiled chassis, canopy, wheels and trim.
  profile([
   [-1.7,.26],[-1.65,.58],[-1.28,.75],
   [-.68,.86],[-.27,1.18],[.55,1.17],
   [.98,.83],[1.53,.67],[1.69,.43],
   [1.55,.25]
  ],1.26,red);

  box(3.3,.19,1.4,red,0,.32,0,.08);

  for(const s of [-1,1]){
   const z=s*.657;

   profile([
    [-.64,.85],[-.24,1.13],
    [.48,1.13],[.91,.85]
   ],.025,glass,0,0,z);

   rod([.12,.84,z],[.12,1.16,z],.025,dark);

   box(1.24,.025,.025,dark,.02,.76,z);
   box(.19,.035,.04,steel,.32,.7,z);

   wheel(-1.07,.36,s*.72,.32,.22);
   wheel(1.06,.36,s*.72,.32,.22);

   box(.24,.095,.18,red,.58,.9,s*.76,.04);
   box(.08,.12,.38,white,1.62,.55,s*.39,.035);
   box(.08,.12,.4,red,-1.65,.52,s*.4,.025);

   const exhaust=cyl(.065,.065,.23,steel,-1.7,.28,s*.4);
   exhaust.rotation.z=PI/2;
  }

  box(.95,.065,1.23,red,.12,1.19,0,.03);

  const windshield=box(.49,.035,1.18,glass,.75,1.0,0);
  windshield.rotation.z=-.65;

  const rear=box(.47,.04,1.18,glass,-.47,1.0,0);
  rear.rotation.z=.63;

  box(.065,.17,.63,black,1.7,.35,0);

  for(let i=-3;i<=3;i++){
   box(.04,.14,.018,steel,1.742,.35,i*.075,0);
  }

  box(.19,.05,1.4,dark,-1.45,.88,0);
  for(const s of [-1,1]){
   box(.05,.2,.05,dark,-1.45,.78,.44*s);
  }
  break;
 }

 case 1:{
  wheel(-.93,.48,0,.41,.19);
  wheel(.93,.48,0,.41,.19);

  for(const s of [-1,1]){
   rod([-.93,.48,s*.1],[0,.55,s*.12],.055,steel);
   rod([0,.55,s*.12],[.52,1.26,s*.12],.055,red);
   rod([-.93,.48,s*.1],[-.52,1.12,s*.1],.045,red);
   rod([-.52,1.12,s*.1],[.52,1.26,s*.12],.04,red);
   rod([.93,.48,s*.1],[.53,1.52,s*.1],.05,steel);

   tube([
    [-.1,.8,s*.2],[-.2,.37,s*.24],
    [-.6,.33,s*.27],[-1.05,.48,s*.3]
   ],.045,steel);
  }

  ball(.46,.26,.32,red,.14,1.12,0);
  box(.7,.13,.42,black,-.52,1.14,0,.06);
  box(.48,.45,.4,dark,-.05,.68,0,.08);

  for(let i=0;i<7;i++){
   box(.44,.025,.47,steel,-.04,.49+i*.058,0,.01);
  }

  rod([.5,1.5,-.43],[.5,1.5,.43],.032,steel);
  ball(.15,.15,.16,white,.67,1.31,0);

  for(const s of [-1,1]){
   rod([.5,1.5,s*.32],[.53,1.71,s*.43],.018,steel);
   ball(.1,.06,.04,black,.53,1.73,s*.43);
  }
  break;
 }

 case 2:{
  ball(1.65,.27,.27,white,0,.82,0);

  const wing=profile([
   [-.8,0],[.45,-.28],[1.0,-1.8],
   [.55,-1.92],[-.25,-.48],
   [-.25,.48],[.55,1.92],[1,1.8],[.45,.28]
  ],.07,white,-.2,.77,0);
  wing.rotation.x=PI/2;

  profile([
   [-1.5,.91],[-1.42,1.53],
   [-1.15,1.47],[-.92,.93]
  ],.09,blue);

  box(.47,.065,1.12,blue,-1.25,.93,0);

  for(const s of [-1,1]){
   for(let i=0;i<10;i++){
    ball(.042,.043,.022,glass,-.92+i*.19,.89,s*.254);
   }

   const engine=cyl(.18,.21,.68,steel,0,.54,s*.78);
   engine.rotation.z=PI/2;

   const inlet=cyl(.155,.155,.025,black,.346,.54,s*.78);
   inlet.rotation.z=PI/2;

   rod([0,.55,s*.78],[0,.79,s*.78],.06,steel);
  }

  ball(.27,.115,.22,glass,1.21,.935,0);
  break;
 }

 case 3:{
  box(1.06,2.12,.13,steel,0,0,0,.064);
  box(1.01,2.07,.025,black,0,0,.076,.012);
  box(.95,1.99,.016,glass,0,0,.096,.008);

  box(.3,.06,.025,black,0,.91,.112,.012);

  for(let row=0;row<4;row++){
   for(let col=0;col<4;col++){
    box(.145,.145,.012,
     [cyan,blue,red,gold][(row+col)%4],
     -.33+col*.22,.54-row*.25,.11,.005);
   }
  }

  box(.44,.45,.07,dark,-.24,.72,-.1,.035);

  for(const [x,y] of [[-.34,.82],[-.14,.82],[-.34,.62]]){
   const lens=cyl(.084,.084,.05,black,x,y,-.15);
   lens.rotation.x=PI/2;
   ring(.078,.012,steel,x,y,-.18);
  }

  box(.025,.29,.06,steel,.541,.32,0);
  box(.025,.16,.06,steel,-.541,.48,0);
  break;
 }

 case 4:{
  box(2.5,.12,1.65,steel,0,.1,0,.055);

  for(let r=0;r<5;r++){
   for(let c=0;c<12;c++){
    box(.164,.025,.135,dark,
     -1.02+c*.185,.176,-.61+r*.166,.01);
   }
  }

  box(.85,.025,.4,0x8496a9,0,.174,.48,.01);

  const screen=box(2.5,1.55,.085,steel,0,.94,-.92,.04);
  screen.rotation.x=-.15;

  const display=box(2.35,1.4,.025,glass,0,.94,-.861,.01);
  display.rotation.x=-.15;

  const hinge=cyl(.065,.065,2.18,dark,0,.18,-.76);
  hinge.rotation.z=PI/2;
  break;
 }

 case 5:{
  box(1.8,1.1,.54,dark,0,.64,0,.12);
  box(.45,1.12,.65,black,-.69,.64,.09,.1);
  box(.64,.28,.4,dark,.1,1.27,0,.05);

  for(const [r,z,c] of [
   [.54,.32,steel],[.5,.43,black],
   [.47,.59,dark],[.45,.78,black],
   [.38,.86,glass]
  ]){
   const lens=cyl(r,r,.17,c,.14,.66,z);
   lens.rotation.x=PI/2;
  }

  for(let i=0;i<5;i++){
   ring(.476,.012,steel,.14,.66,.49+i*.055);
  }

  cyl(.16,.16,.12,steel,-.61,1.25,0);
  cyl(.12,.12,.07,red,.64,1.23,0);
  box(1.13,.71,.05,glass,.1,.66,-.29);
  break;
 }

 case 6:{
  box(.64,2.9,.15,brown,0,0,-.12,.07);

  for(let i=0;i<6;i++){
   ball(.038,.038,.013,black,0,-.72-i*.12,-.035);
  }

  box(.72,.28,.18,steel,0,1.25,-.09,.04);
  clockFace(.58,0);

  const crown=cyl(.085,.085,.15,steel,.65,0,0);
  crown.rotation.z=PI/2;
  break;
 }

 case 7:{
  ring(.92,.1,dark,0,.58,0,PI);
  ring(.92,.041,steel,0,.62,.03,PI);

  for(const s of [-1,1]){
   rod([s*.92,.59,0],[s*.92,-.07,0],.055,steel);

   const cup=cyl(.42,.42,.3,dark,s*.93,-.1,0);
   cup.rotation.z=PI/2;

   const pad=cyl(.36,.36,.17,black,s*.75,-.1,0);
   pad.rotation.z=PI/2;

   const trim=ring(.32,.025,cyan,s*1.09,-.1,0);
   trim.rotation.y=PI/2;
  }
  break;
 }

 case 8:{
  box(1.95,.77,.48,white,0,.25,0,.22);

  for(const s of [-1,1]){
   const handle=ball(.36,.7,.3,white,s*.8,-.03,0);
   handle.rotation.z=s*.32;

   const thumb=cyl(.15,.16,.14,dark,s*.36,.12,.28);
   thumb.rotation.x=PI/2;
   ring(.135,.024,black,s*.36,.12,.355);
  }

  box(.33,.085,.065,black,-.7,.43,.277);
  box(.085,.33,.065,black,-.7,.43,.277);

  [red,blue,gold,cyan].forEach((c,i)=>{
   const a=i*PI/2;
   ball(.065,.065,.035,c,
    .7+Math.cos(a)*.145,.43+Math.sin(a)*.145,.277);
  });

  box(.47,.2,.065,dark,0,.5,.265);
  break;
 }

 case 9:{
  box(1.3,.2,1.25,brown,0,1,0,.07);

  for(const x of [-.51,.51]){
   for(const z of [-.49,.49]){
    rod([x*1.12,0,z*1.12],[x,1,z],.065,brown);
   }
   rod([x,.98,-.51],[x,2.08,-.6],.06,brown);
  }

  for(let i=0;i<4;i++){
   box(1.1,.15,.1,brown,0,1.34+i*.22,-.56);
  }

  box(1.15,.13,1.1,0x597688,0,1.15,0,.06);
  break;
 }

 case 10:{
  box(2.6,.15,1.55,brown,0,1.18,0,.055);
  box(2.32,.19,1.28,0x553323,0,1.02,0);

  for(const x of [-1.05,1.05]){
   for(const z of [-.56,.56]){
    cyl(.095,.065,1.02,brown,x,.51,z);
    cyl(.076,.08,.07,steel,x,.035,z);
   }
  }
  break;
 }

 case 11:{
  cyl(.38,.45,.1,dark,0,.06,0);
  cyl(.045,.06,.9,steel,0,.53,0);
  ball(.11,.11,.11,gold,0,1,0);

  rod([0,1,0],[.38,1.62,0],.045,steel);

  lathe([
   [.12,0],[.14,.03],[.35,.48],
   [.36,.51],[.33,.51],[.105,.04],[.1,0]
  ],gold,.38,1.12,0);

  const bulb=ball(.135,.18,.135,white,.38,1.15,0);
  bulb.material=bulb.material.clone();
  bulb.material.emissive.set(0xffcf8b);
  bulb.material.emissiveIntensity=1.6;
  break;
 }

 case 12:{
  lathe([
   [0,0],[.36,0],[.4,.08],[.4,1.15],
   [.36,1.28],[.18,1.46],[.15,1.55],
   [.15,1.89],[.17,1.91],[.17,1.97],
   [.12,1.97],[.12,1.49],[.35,1.2],
   [.35,.09],[0,.09]
  ],0x168b7f);

  cyl(.18,.18,.17,steel,0,2.015,0);
  cyl(.406,.406,.55,white,0,.72,0);
  ring(.405,.014,gold,0,.98,0).rotation.x=PI/2;
  break;
 }

 case 13:{
  lathe([
   [0,0],[.42,0],[.46,.09],
   [.49,1],[.48,1.04],[.43,1.04],
   [.42,.12],[0,.12]
  ],white);

  tube([
   [.44,.83,0],[.8,.85,0],[.91,.6,0],
   [.78,.32,0],[.43,.28,0]
  ],.079,white);

  cyl(.424,.424,.018,0x442516,0,.9,0);
  ring(.47,.02,gold,0,1.03,0).rotation.x=PI/2;
  break;
 }

 case 14:{
  lathe([
   [0,0],[.32,0],[.35,.1],[.54,.38],
   [.62,.7],[.58,1],[.39,1.25],
   [.2,1.42],[.19,1.71],[.28,1.84],
   [.29,1.89],[.23,1.89],[.15,1.69],
   [.16,1.42],[.35,1.2],[.54,1],
   [.57,.7],[.5,.38],[.28,.1],[0,.1]
  ],blue);

  for(const [r,y] of [[.53,.38],[.62,.71],[.28,1.87]]){
   ring(r,.018,gold,0,y,0).rotation.x=PI/2;
  }
  break;
 }

 case 15:{
  box(1.32,.29,1.86,0xeee1c9,0,.21,0,.02);
  box(1.42,.06,1.96,blue,0,.035,0);
  box(1.42,.06,1.96,blue,0,.385,0);
  box(.12,.4,1.97,0x124379,-.67,.21,0,.04);

  for(let i=0;i<10;i++){
   box(.008,.005,1.75,0xb9aa92,.663,.092+i*.025,0,0);
  }

  box(.75,.008,.05,gold,.04,.42,-.42,0);
  box(.55,.008,.03,gold,.04,.42,-.29,0);
  break;
 }

 case 16:{
  ball(.84,.84,.84,0x1669aa,0,1.1,0);

  // Raised geographic silhouettes on a sphere.
  const lands=[
   [[-168,65],[-134,70],[-110,53],[-80,48],
    [-65,45],[-82,25],[-101,19],[-118,29],[-135,55]],
   [[-80,10],[-54,8],[-35,-8],[-47,-26],
    [-68,-55],[-77,-12]],
   [[-17,32],[11,37],[34,29],[50,9],[32,-34],
    [15,-30],[5,-4],[-15,10]],
   [[-10,37],[5,60],[31,70],[80,72],[160,64],
    [145,42],[109,20],[79,9],[62,25],[35,35]],
   [[112,-12],[139,-10],[154,-26],[145,-39],[116,-33]],
   [[-55,60],[-25,69],[-42,82],[-62,76]]
  ];

  function earthPoint(lon,lat){
   const a=lon*PI/180,b=lat*PI/180;
   return V(.847*Math.cos(b)*Math.sin(a),
    1.1+.847*Math.sin(b),
    .847*Math.cos(b)*Math.cos(a));
  }

  function patch(a,b,c,level,vertices){
   if(level===0){
    for(const p of [a,b,c]){
     vertices.push(...earthPoint(...p).toArray());
    }
    return;
   }

   const mid=(u,v)=>[(u[0]+v[0])/2,(u[1]+v[1])/2];
   const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);

   patch(a,ab,ca,level-1,vertices);
   patch(ab,b,bc,level-1,vertices);
   patch(ca,bc,c,level-1,vertices);
   patch(ab,bc,ca,level-1,vertices);
  }

  for(const land of lands){
   const verts=[];
   const pts=land.map(p=>new T.Vector2(...p));
   const triangles=T.ShapeUtils.triangulateShape(pts,[]);

   for(const [a,b,c] of triangles){
    patch(land[a],land[b],land[c],4,verts);
   }

   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
   geo.computeVertexNormals();
   mesh(geo,0x63a26c);
  }

  ring(.95,.035,steel,0,1.1,0).rotation.z=.4;
  cyl(.06,.08,.38,steel,0,.19,0);
  cyl(.42,.51,.09,brown,0,.045,0);
  break;
 }

 case 17:{
  const body=cyl(1.04,1.04,.18,brown);
  body.rotation.x=PI/2;
  clockFace(.96,.1);
  break;
 }

 case 18:{
  box(2,1.55,1.6,0xe5d6bb,0,.775,0);

  profile([
   [-1.18,1.56],[0,2.4],[1.18,1.56]
  ],1.93,0x93402e);

  box(.44,.91,.07,brown,0,.455,.82);
  ball(.034,.034,.035,gold,.14,.44,.87);

  for(const s of [-1,1]){
   box(.43,.49,.06,glass,s*.64,.96,.82);
   box(.045,.52,.08,white,s*.64,.96,.856);
   box(.46,.045,.08,white,s*.64,.96,.856);
   box(.06,.53,.67,glass,s*1.01,.87,0);
  }

  box(.26,.8,.3,0x8e5540,.65,2.01,-.3);
  box(2.5,.09,2.1,0x71825b,0,-.045,0);
  break;
 }

 case 19:{
  const fabric=0x426a82;
  box(2.8,.39,1.25,fabric,0,.36,0,.17);
  box(2.75,.91,.31,fabric,0,.92,-.51,.14);

  for(const s of [-1,1]){
   box(.33,.68,1.3,fabric,s*1.28,.63,0,.15);

   for(const z of [-.42,.42]){
    cyl(.064,.08,.2,brown,s*1.1,.1,z);
   }
  }

  for(let i=-1;i<=1;i++){
   box(.71,.25,.98,0x527c98,i*.74,.66,.12,.11);
   const back=box(.72,.65,.24,0x527c98,
    i*.74,1.04,-.29,.11);
   back.rotation.x=-.12;
  }
  break;
 }

 case 20:{
  gear(-.55,.1,.75,20,steel);
  gear(.56,.1,.49,13,gold);
  gear(.12,1.01,.5,13,steel);
  break;
 }

 case 21:{
  box(1.55,.78,1.14,dark,0,.68,0,.075);
  box(1.68,.2,1.24,steel,0,.25,0);

  for(const s of [-1,1]){
   const head=box(1.64,.38,.52,steel,0,1.16,s*.45,.06);
   head.rotation.x=s*.29;

   const cover=box(1.67,.19,.49,red,0,1.39,s*.51,.065);
   cover.rotation.x=s*.29;

   for(let i=0;i<4;i++){
    const x=-.6+i*.4;

    const piston=cyl(.14,.14,.54,steel,x,.91,s*.45);
    piston.rotation.x=s*.3;

    cyl(.045,.045,.11,gold,x,1.54,s*.54,12);

    tube([
     [x,1.12,s*.69],
     [x,.94,s*.91],
     [x,.56,s*.92],
     [x-.15,.39,s*.8]
    ],.053,steel);
   }

   for(let i=0;i<7;i++){
    box(1.46,.026,.05,steel,0,.46+i*.078,s*.59,0);
   }
  }

  for(let i=-1;i<=1;i++){
   const pulley=cyl(.17,.17,.16,black,.84,.59+i*.32,0);
   pulley.rotation.z=PI/2;
   const hub=cyl(.075,.075,.19,steel,.86,.59+i*.32,0);
   hub.rotation.z=PI/2;
  }

  for(let i=0;i<4;i++){
   const x=-.58+i*.385;
   tube([
    [x,1.31,-.32],[x,1.64,-.16],
    [x,1.64,.16],[x,1.31,.32]
   ],.063,steel);
  }
  break;
 }

 case 22:{
  box(.9,.86,.55,white,0,1.27,0,.13);
  box(.88,.61,.61,white,0,2.1,0,.14);
  box(.73,.32,.09,dark,0,2.12,.3,.04);

  for(const s of [-1,1]){
   ball(.075,.095,.04,cyan,s*.19,2.12,.36);
   ball(.16,.16,.16,steel,s*.54,1.51,0);
   box(.23,.58,.27,white,s*.59,1.14,0,.08);
   ball(.15,.16,.15,dark,s*.59,.79,0);

   box(.31,.68,.34,white,s*.24,.47,0,.08);
   ball(.15,.15,.15,steel,s*.24,.81,0);
   box(.37,.17,.56,dark,s*.24,.11,.095,.07);
  }

  cyl(.09,.09,.19,steel,0,1.76,0);
  box(.49,.24,.045,glass,0,1.31,.295);
  ring(.13,.02,cyan,0,1.31,.326);
  break;
 }

 case 23:{
  lathe([
   [0,0],[.28,0],[.33,.2],
   [.33,1.65],[.28,1.86],[.17,2.13],[0,2.38]
  ],white);

  cyl(.15,.25,.28,steel,0,-.1,0);

  for(let i=0;i<4;i++){
   const fin=profile([
    [.29,.12],[.65,-.06],[.63,.29],[.3,.82]
   ],.09,red);
   fin.rotation.y=i*PI/2;
  }

  ring(.15,.035,steel,0,1.42,.319);
  ball(.139,.139,.04,glass,0,1.42,.31);
  cyl(.335,.335,.13,red,0,.91,0);
  break;
 }

 case 24:{
  profile([
   [-1.42,.64],[-1.15,.23],
   [-.89,.09],[.87,.09],[1.43,.64]
  ],.85,blue);

  box(2.78,.07,.94,brown,0,.66,0);
  rod([-.1,.66,0],[-.1,2.47,0],.035,steel);
  rod([-.1,.86,0],[1.03,.86,0],.025,steel);

  profile([
   [-.04,.93],[-.04,2.37],[1.02,.93]
  ],.025,white);

  profile([
   [-.17,1],[-.17,2.09],[-1.12,.99]
  ],.025,0xe8b052);

  for(const s of [-1,1]){
   for(let i=-2;i<=2;i++){
    ball(.06,.06,.024,glass,i*.36,.46,s*.439);
   }
  }
  break;
 }

 case 25:{
  ball(1,1,1,0xd66a24);

  for(const a of [0,PI/2]){
   ring(1.002,.014,black).rotation.y=a;
  }
  ring(1.002,.014,black).rotation.x=PI/2;

  for(const s of [-1,1]){
   const pts=[];
   for(let i=0;i<=64;i++){
    const a=i*2*PI/64;
    const x=s*(.43+.21*Math.cos(2*a));
    const rr=Math.sqrt(1.006-x*x);
    pts.push([x,rr*Math.cos(a),rr*Math.sin(a)]);
   }
   tube(pts,.013,black);
  }
  break;
 }

 case 26:{
  box(2.46,.11,2.46,brown,0,.055,0);

  for(let x=0;x<8;x++){
   for(let z=0;z<8;z++){
    box(.294,.018,.294,(x+z)%2?0x60432e:0xeee0bf,
     (x-3.5)*.295,.12,(z-3.5)*.295,0);
   }
  }

  for(const s of [-1,1]){
   const c=s===1?white:dark;

   for(let i=0;i<8;i++){
    const x=(i-3.5)*.295;

    lathe([
     [0,0],[.115,0],[.115,.04],[.076,.07],
     [.045,.18],[.079,.22],[0,.24]
    ],c,x,.14,s*.737);

    ball(.075,.075,.075,c,x,.41,s*.737);

    const z=s*1.032;
    const h=[.32,.36,.42,.52,.56,.42,.36,.32][i];

    lathe([
     [0,0],[.126,0],[.12,.055],[.08,.1],
     [.055,h*.68],[.105,h*.85],[.1,h],[0,h]
    ],c,x,.14,z);

    if(i===4){
     box(.035,.17,.035,c,x,.14+h+.075,z);
     box(.12,.035,.035,c,x,.14+h+.095,z);
    }else if(i===0||i===7){
     for(let j=0;j<4;j++){
      box(.06,.08,.06,c,
       x+Math.cos(j*PI/2)*.075,
       .14+h+.03,z+Math.sin(j*PI/2)*.075);
     }
    }else if(i===1||i===6){
     const knight=box(.12,.17,.15,c,x,.14+h+.045,z,.035);
     knight.rotation.x=.45;
    }else{
     ball(.075,.1,.075,c,x,.14+h+.055,z);
    }
   }
  }
  break;
 }

 case 27:{
  box(3.36,.14,1.24,dark,0,.08,0,.065);

  for(let r=0;r<5;r++){
   for(let c=0;c<14;c++){
    if(r===4&&c>=4&&c<=9)continue;

    box(.195,.095,.185,
     c===0||c===13?0x35526b:0x263645,
     -1.49+c*.229,.194,-.46+r*.224,.024);
   }
  }

  box(1.34,.095,.185,0x35526b,0,.194,.436,.024);

  for(let i=0;i<3;i++){
   ball(.018,.012,.018,cyan,1.27+i*.09,.161,-.555);
  }
  break;
 }

 case 28:{
  wheel(-1.03,.55,0,.53,.08,true);
  wheel(1.03,.55,0,.53,.08,true);

  const frame=[
   [[-1.03,.55,0],[-.3,1.32,0]],
   [[-1.03,.55,0],[0,.5,0]],
   [[0,.5,0],[-.3,1.32,0]],
   [[-.3,1.32,0],[.62,1.25,0]],
   [[.62,1.25,0],[0,.5,0]],
   [[.62,1.25,0],[1.03,.55,0]],
   [[.62,1.25,0],[.56,1.52,0]],
   [[-.3,1.32,0],[-.36,1.52,0]]
  ];

  for(const [a,b] of frame)rod(a,b,.035,blue);

  box(.38,.085,.19,black,-.38,1.54,0,.04);
  rod([.56,1.52,-.35],[.56,1.52,.35],.026,steel);
  ring(.17,.023,steel,0,.5,.08);

  for(const s of [-1,1]){
   rod([0,.5,s*.1],[s*.15,.5,s*.1],.021,steel);
   box(.14,.035,.1,black,s*.15,.5,s*.14);
   rod([-1.03,.55+s*.06,.08],[0,.5+s*.16,.08],.009,dark);
  }
  break;
 }

 case 29:{
  cyl(.44,.51,.11,white,0,.055,0);
  cyl(.06,.08,1.26,steel,0,.71,0);

  const motor=cyl(.24,.24,.48,dark,0,1.64,-.16);
  motor.rotation.x=PI/2;

  for(let i=0;i<5;i++){
   const a=i*PI*2/5;
   const blade=ball(.19,.43,.045,cyan,
    Math.sin(a)*.34,
    1.64+Math.cos(a)*.34,.095);
   blade.rotation.z=-a;
  }

  for(const z of [-.08,.21]){
   ring(.82,.025,steel,0,1.64,z);

   for(let i=0;i<22;i++){
    const a=i*PI/11;
    rod([0,1.64,z],
     [Math.cos(a)*.82,1.64+Math.sin(a)*.82,z],
     .009,steel);
   }
  }

  for(const r of [.25,.47,.67]){
   ring(r,.009,steel,0,1.64,.21);
  }

  ball(.16,.16,.09,white,0,1.64,.24);
  break;
 }

 }

 root.updateMatrixWorld(true);

 const bounds=new T.Box3().setFromObject(root);
 const center=bounds.getCenter(new T.Vector3());
 const size=bounds.getSize(new T.Vector3());

 const factor=2.2/Math.max(size.x,size.y,size.z,.001);

 root.position.copy(center).multiplyScalar(-factor);
 root.scale.setScalar(factor);

 const wrapper=new T.Group();
 wrapper.add(root);
 wrapper.name=catalog[id][1];
 wrapper.userData.model=id;

 wrapper.updateMatrixWorld(true);

 const normalized=new T.Box3().setFromObject(wrapper);
 wrapper.position.y=-normalized.min.y;

 return wrapper;
}
