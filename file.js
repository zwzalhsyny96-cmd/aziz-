import * as T from 'three';

import {GLTFLoader} from
 'three/addons/loaders/GLTFLoader.js';

import {GLTFExporter} from
 'three/addons/exporters/GLTFExporter.js';

import {RoomEnvironment} from
 'three/addons/environments/RoomEnvironment.js';

import {clone as cloneSkeleton} from
 'three/addons/utils/SkeletonUtils.js';

import {catalog,buildModel} from './models.js';
import {HandTracker} from './hands.js';

const $=id=>document.getElementById(id);

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const PI=Math.PI;

let english=false;
let mode='move';
let selection=[];
let dirty=true;
let saveTimer;
let toastTimer;
let restoring=false;
let revision=0;
let booting=true;

const tr=(ar,en)=>english?en:ar;

const words={
 library:['المكتبة','Library'],
 properties:['الخصائص','Properties'],
 camera:['تشغيل الكاميرا','Start camera'],
 stop:['إيقاف','Stop'],
 calibrate:['معايرة','Calibrate'],
 save:['حفظ','Save'],
 open:['فتح','Open'],
 import:['استيراد','Import'],
 reset:['إعادة الضبط','Reset'],
 test:['فحص','Test'],
 move:['تحريك','Move'],
 rotate:['تدوير','Rotate'],
 scale:['الحجم','Scale'],
 orbit:['المشهد','Orbit'],
 focus:['تركيز','Focus'],
 scene:['عناصر المشهد','Scene objects'],
 multi:['اختيار متعدد','Multi-select'],
 transform:['التحويلات','Transform'],
 position:['الموقع','Position'],
 rotation:['الدوران بالدرجات','Rotation °'],
 uniform:['حجم متناسب','Uniform scale'],
 material:['الخامات','Materials'],
 metal:['المعدنية','Metalness'],
 rough:['الخشونة','Roughness'],
 duplicate:['نسخ','Duplicate'],
 delete:['حذف','Delete'],
 lock:['قفل / فتح','Lock / unlock'],
 visible:['إخفاء / إظهار','Hide / show'],
 group:['تجميع','Group'],
 ungroup:['فك التجميع','Ungroup'],
 restore:['استعادة الموقع','Restore'],
 arrange:['ترتيب','Arrange'],
 environment:['بيئة العرض','Environment'],
 light:['شدة الإضاءة','Light intensity'],
 grid:['شبكة الإحداثيات','Grid'],
 shadows:['الظلال','Shadows'],
 close:['إغلاق','Close']
};

function toast(text){
 clearTimeout(toastTimer);
 $('toast').textContent=text;
 $('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,4200);
}

function error(e){
 console.error(e);
 toast(tr('خطأ: ','Error: ')+(e?.message||e));
}

function modal(title,text='',report=''){
 $('dialogTitle').textContent=title;
 $('dialogBody').textContent=text;
 $('report').textContent=report;

 if(!$('dialog').open)$('dialog').showModal();
}

$('closeDialog').onclick=()=>$('dialog').close();

const canvas=$('render');
const viewport=$('viewport');

const renderer=new T.WebGLRenderer({
 canvas,antialias:true,alpha:true,
 powerPreference:'high-performance'
});

renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;

const scene=new T.Scene();
const camera=new T.PerspectiveCamera(43,1,.025,250);

const world=new T.Group();
world.name='Studio';
scene.add(world);

const hemi=new T.HemisphereLight(0xb9dfff,0x192435,1.3);
scene.add(hemi);

const key=new T.DirectionalLight(0xfff0dc,3);
key.position.set(5,9,5);
key.castShadow=true;
key.shadow.mapSize.set(1024,1024);
key.shadow.camera.left=-9;
key.shadow.camera.right=9;
key.shadow.camera.top=9;
key.shadow.camera.bottom=-9;
key.shadow.normalBias=.015;
scene.add(key);

const rim=new T.DirectionalLight(0x69baff,2);
rim.position.set(-5,5,-4);
scene.add(rim);

const pmrem=new T.PMREMGenerator(renderer);
const room=new RoomEnvironment();
const environment=pmrem.fromScene(room,.045);

scene.environment=environment.texture;
scene.environmentIntensity=.55;

room.dispose();
pmrem.dispose();

const floor=new T.Mesh(
 new T.PlaneGeometry(80,80),
 new T.MeshStandardMaterial({
  color:0x101c2a,
  metalness:.18,roughness:.76
 })
);

floor.rotation.x=-PI/2;
floor.position.y=-.014;
floor.receiveShadow=true;
scene.add(floor);

const grid=new T.GridHelper(40,80,0x397e92,0x233b51);
grid.material.transparent=true;
grid.material.opacity=.56;
scene.add(grid);

const axes=new T.AxesHelper(1.3);
axes.position.set(-2.8,.012,-2.8);
scene.add(axes);

const target=V(0,.85,0);

let yaw=.55;
let pitch=.28;
let distance=6.2;

function updateCamera(){
 pitch=clamp(pitch,-1.45,1.49);
 distance=clamp(distance,.45,90);

 camera.position.set(
  target.x+distance*Math.sin(yaw)*Math.cos(pitch),
  target.y+distance*Math.sin(pitch),
  target.z+distance*Math.cos(yaw)*Math.cos(pitch)
 );

 camera.lookAt(target);
 camera.updateMatrixWorld();
 dirty=true;
}

function home(){
 target.set(0,.85,0);
 yaw=.55;
 pitch=.28;
 distance=6.2;
 updateCamera();
}

function resize(){
 const w=viewport.clientWidth;
 const h=viewport.clientHeight;
 if(!w||!h)return;

 camera.aspect=w/h;
 camera.updateProjectionMatrix();
 renderer.setSize(w,h,false);

 dirty=true;
}

new ResizeObserver(resize).observe(viewport);

resize();
home();

const helpers=new Map();

function showSelection(){
 for(const helper of helpers.values()){
  scene.remove(helper);
  helper.dispose();
 }

 helpers.clear();

 for(const obj of selection){
  if(!obj.visible)continue;

  const helper=new T.BoxHelper(
   obj,obj.userData.locked?0xffbd61:0x46e6df
  );

  helper.material.transparent=true;
  helper.material.opacity=.78;
  helper.material.depthTest=false;
  helper.renderOrder=10;

  scene.add(helper);
  helpers.set(obj,helper);
 }

 dirty=true;
}

function label(obj){
 if(!obj)return '—';

 const id=obj.userData.model;

 if(Number.isInteger(id)&&catalog[id]){
  return catalog[id][english?1:0];
 }

 if(obj.userData.group)return tr('مجموعة','Group');

 return obj.name||tr('مجسم مستورد','Imported model');
}

function refreshObjects(){
 const panel=$('objects');
 panel.replaceChildren();

 world.children.forEach((obj,i)=>{
  const b=document.createElement('button');

  b.textContent=
   `${i+1} · ${label(obj)} `+
   (obj.userData.locked?'🔒 ':'')+
   (!obj.visible?'◌':'');

  b.classList.toggle('active',selection.includes(obj));

  b.onclick=()=>select(obj,$('multi').checked);

  panel.append(b);
 });

 $('selection').textContent=selection.length>1
  ?`${selection.length} ${tr('عناصر محددة','selected')}`
  :label(selection[0]);

 $('stats').textContent=
  `${world.children.length} ${tr('مجسم','objects')}`;
}

function select(obj,add=false){
 if(!obj)selection=[];
 else if(add){
  selection=selection.includes(obj)
   ?selection.filter(o=>o!==obj)
   :[...selection,obj];
 }else selection=[obj];

 showSelection();
 refreshObjects();
 refreshFields();
}

function editable(){
 return selection.filter(o=>!o.userData.locked);
}

function snapshotTransform(obj){
 return {
  p:obj.position.toArray(),
  q:obj.quaternion.toArray(),
  s:obj.scale.toArray()
 };
}

function applyTransform(obj,data){
 obj.position.fromArray(data.p);
 obj.quaternion.fromArray(data.q);
 obj.scale.fromArray(data.s);
 obj.updateMatrixWorld(true);
}

function remember(obj){
 obj.userData.original=snapshotTransform(obj);
}

function changed(){
 dirty=true;
 if(restoring||booting)return;

 revision++;
 clearTimeout(saveTimer);

 $('saveState').textContent=tr('تعديلات غير محفوظة','Unsaved');

 saveTimer=setTimeout(()=>{
  saveScene('autosave').catch(error);
 },850);
}

function placeModel(obj){
 const n=world.children.length;

 if(n){
  const a=n*2.399963;
  const r=2.2*Math.sqrt(n);
  obj.position.x=Math.cos(a)*r;
  obj.position.z=Math.sin(a)*r;
 }

 obj.userData.locked=false;
 remember(obj);
 world.add(obj);
 select(obj);
 changed();

 if(n>0)focus();
}

function renderLibrary(){
 const q=$('search').value.trim().toLowerCase();
 $('library').replaceChildren();

 catalog.forEach(([ar,en,icon],id)=>{
  if(q&&!`${ar} ${en}`.toLowerCase().includes(q))return;

  const b=document.createElement('button');
  const img=document.createElement('b');
  const name=document.createElement('span');

  img.textContent=icon;
  name.textContent=english?en:ar;

  b.append(img,name);

  b.onclick=()=>{
   try{
    placeModel(buildModel(id));

    if(innerWidth<=1050)$('assets').hidden=true;
   }catch(e){error(e)}
  };

  $('library').append(b);
 });
}

$('search').oninput=renderLibrary;

function focus(){
 const list=selection.length?selection:world.children;
 const box=new T.Box3();

 for(const obj of list){
  if(obj.visible)box.expandByObject(obj);
 }

 if(box.isEmpty())return;

 box.getCenter(target);

 const s=box.getSize(V()).length();
 distance=Math.max(1.2,s*1.62/Math.min(camera.aspect,1));

 updateCamera();
 changed();
}

$('focus').onclick=focus;
$('home').onclick=()=>{home();changed()};

$('libToggle').onclick=()=>{
 $('assets').hidden=!$('assets').hidden;
 if(innerWidth<=1050&&!$('assets').hidden){
  $('properties').hidden=true;
 }
};

$('propToggle').onclick=()=>{
 $('properties').hidden=!$('properties').hidden;
 if(innerWidth<=1050&&!$('properties').hidden){
  $('assets').hidden=true;
 }
};

if(innerWidth<=1050){
 $('assets').hidden=true;
 $('properties').hidden=true;
}

for(const b of document.querySelectorAll('[data-mode]')){
 b.onclick=()=>{
  mode=b.dataset.mode;
  cancelHands();
  document.querySelectorAll('[data-mode]').forEach(x=>{
   x.classList.toggle('active',x===b);
  });
 };
}

const fields={};

for(const type of ['position','rotation','scale']){
 fields[type]={};

 for(const axis of ['x','y','z']){
  const label=document.createElement('label');
  const input=document.createElement('input');

  label.textContent=axis.toUpperCase();
  input.type='number';
  input.step=type==='rotation'?'1':'0.05';

  input.onchange=()=>{
   const obj=selection[0];
   const val=input.valueAsNumber;

   if(!obj||obj.userData.locked||!Number.isFinite(val)){
    refreshFields();
    return;
   }

   if(type==='position'){
    obj.position[axis]=clamp(val,-100,100);
   }

   if(type==='rotation'){
    obj.rotation[axis]=T.MathUtils.degToRad(val);
   }

   if(type==='scale'){
    const v=clamp(val,.01,100);

    if($('uniform').checked||obj.userData.group){
     const factor=v/Math.max(.00001,obj.scale[axis]);
     obj.scale.multiplyScalar(factor);
    }else{
     obj.scale[axis]=v;
    }
   }

   changed();
   refreshFields();
  };

  label.append(input);
  $(type).append(label);
  fields[type][axis]=input;
 }
}

function refreshFields(){
 const obj=selection[0];

 for(const type of Object.keys(fields)){
  for(const axis of ['x','y','z']){
   const input=fields[type][axis];

   input.disabled=!obj||!!obj.userData.locked;

   if(document.activeElement===input)continue;

   input.value=obj?
    Number((type==='rotation'
     ?T.MathUtils.radToDeg(obj.rotation[axis])
     :obj[type][axis]).toFixed(3)):'';
  }
 }
}

function materials(obj,fn){
 const seen=new Set();

 obj.traverse(child=>{
  if(!child.isMesh)return;

  const mats=Array.isArray(child.material)
   ?child.material:[child.material];

  for(const m of mats){
   if(!m||seen.has(m))continue;
   seen.add(m);
   fn(m);
  }
 });
}

for(const id of ['color','metal','rough']){
 $(id).oninput=()=>{
  for(const obj of editable()){
   materials(obj,m=>{
    if(id==='color')m.color?.set($('color').value);
    if(id==='metal'&&'metalness'in m){
     m.metalness=+$('metal').value;
    }
    if(id==='rough'&&'roughness'in m){
     m.roughness=+$('rough').value;
    }
   });
  }

  changed();
 };
}

$('light').oninput=()=>{
 key.intensity=+$('light').value;
 changed();
};

$('grid').onchange=()=>{
 grid.visible=$('grid').checked;
 changed();
};

$('shadows').onchange=()=>{
 renderer.shadowMap.enabled=$('shadows').checked;
 key.castShadow=$('shadows').checked;

 scene.traverse(o=>{
  if(o.isMesh){
   const ms=Array.isArray(o.material)?o.material:[o.material];
   ms.forEach(m=>m.needsUpdate=true);
  }
 });

 changed();
};

function independentClone(obj){
 const copy=cloneSkeleton(obj);
 const clonedMaterials=new Map();

 copy.traverse(o=>{
  if(!o.isMesh)return;

  o.geometry=o.geometry.clone();

  const duplicate=m=>{
   if(!clonedMaterials.has(m)){
    clonedMaterials.set(m,m.clone());
   }
   return clonedMaterials.get(m);
  };

  o.material=Array.isArray(o.material)
   ?o.material.map(duplicate)
   :duplicate(o.material);
 });

 return copy;
}

function disposeModel(obj){
 const geometries=new Set();
 const mats=new Set();

 obj.traverse(o=>{
  if(o.geometry)geometries.add(o.geometry);

  if(o.material){
   const list=Array.isArray(o.material)?o.material:[o.material];
   list.forEach(m=>mats.add(m));
  }
 });

 geometries.forEach(g=>g.dispose());
 mats.forEach(m=>m.dispose());
}

$('duplicate').onclick=()=>{
 const copies=[];

 for(const src of selection){
  const obj=independentClone(src);

  obj.userData.locked=false;
  obj.position.x+=.6;
  obj.position.z+=.4;

  remember(obj);
  world.add(obj);
  copies.push(obj);
 }

 selection=copies;
 showSelection();
 refreshObjects();
 refreshFields();
 changed();
};

$('delete').onclick=()=>{
 cancelHands();

 const list=editable();

 for(const obj of list){
  world.remove(obj);
  disposeModel(obj);
 }

 select(null);
 changed();
};

$('lock').onclick=()=>{
 cancelHands();

 for(const obj of selection){
  obj.userData.locked=!obj.userData.locked;
 }

 showSelection();
 refreshFields();
 refreshObjects();
 changed();
};

$('visible').onclick=()=>{
 cancelHands();

 for(const obj of selection)obj.visible=!obj.visible;

 showSelection();
 refreshObjects();
 changed();
};

$('restore').onclick=()=>{
 for(const obj of editable()){
  if(obj.userData.original){
   applyTransform(obj,obj.userData.original);
  }
 }

 refreshFields();
 changed();
};

$('group').onclick=()=>{
 const list=editable();

 if(list.length<2){
  toast(tr('اختر مجسمين غير مقفلين','Select two unlocked objects'));
  return;
 }

 cancelHands();

 const bounds=new T.Box3();
 list.forEach(o=>bounds.expandByObject(o));

 const group=new T.Group();
 group.userData.group=true;
 group.name='Group';

 bounds.getCenter(group.position);
 world.add(group);
 group.updateMatrixWorld(true);

 list.forEach(o=>group.attach(o));

 remember(group);
 select(group);
 changed();
};

$('ungroup').onclick=()=>{
 cancelHands();

 const children=[];

 for(const group of editable()){
  if(!group.userData.group)continue;

  group.updateMatrixWorld(true);

  for(const child of [...group.children]){
   world.attach(child);
   if(!group.visible)child.visible=false;
   children.push(child);
  }

  world.remove(group);
 }

 if(children.length){
  selection=children;
  showSelection();
  refreshObjects();
  refreshFields();
  changed();
 }
};

$('arrange').onclick=()=>{
 const list=selection.length>1?editable():
  world.children.filter(o=>!o.userData.locked);

 const columns=Math.ceil(Math.sqrt(list.length));

 list.forEach((obj,i)=>{
  obj.position.x=(i%columns-(columns-1)/2)*3;
  obj.position.z=(Math.floor(i/columns)-
   (Math.ceil(list.length/columns)-1)/2)*3;

  obj.updateMatrixWorld(true);

  const bounds=new T.Box3().setFromObject(obj);
  obj.position.y-=bounds.min.y;
 });

 select(null);
 focus();
 changed();
};

// ---------- Picking and screen-space movement ----------

const ray=new T.Raycaster();

function setRay(x,y){
 const ndc=new T.Vector2(
  x/viewport.clientWidth*2-1,
  1-y/viewport.clientHeight*2
 );

 camera.updateMatrixWorld();
 world.updateMatrixWorld(true);

 ray.setFromCamera(ndc,camera);
}

function pick(x,y){
 setRay(x,y);

 const hits=ray.intersectObjects(
  world.children.filter(o=>o.visible),true
 );

 for(const hit of hits){
  let obj=hit.object;
  let visible=true;

  while(obj&&obj.parent!==world){
   if(!obj.visible)visible=false;
   obj=obj.parent;
  }

  if(obj&&visible&&obj.visible)return obj;
 }

 return null;
}

function dragPlane(obj,x,y){
 const normal=camera.getWorldDirection(V());

 const plane=new T.Plane().setFromNormalAndCoplanarPoint(
  normal,obj.position
 );

 setRay(x,y);

 const point=ray.ray.intersectPlane(plane,V());

 return {
  plane,
  offset:point?obj.position.clone().sub(point):V(),
  start:obj.position.clone()
 };
}

function moveOnPlane(obj,drag,x,y,smoothing=1){
 setRay(x,y);

 const point=ray.ray.intersectPlane(drag.plane,V());

 if(point){
  point.add(drag.offset);

  if(point.distanceTo(obj.position)>10)return;

  obj.position.lerp(point,smoothing);
  changed();
 }
}

function scaleObject(obj,factor){
 if(!Number.isFinite(factor)||factor<=0)return;

 const low=Math.min(obj.scale.x,obj.scale.y,obj.scale.z);
 const high=Math.max(obj.scale.x,obj.scale.y,obj.scale.z);

 factor=clamp(factor,.01/Math.max(low,.00001),100/high);

 obj.scale.multiplyScalar(factor);
 changed();
}

// ---------- Touch, pen and mouse ----------

const pointers=new Map();
let touchDrag=null;
let touchPair=null;
let lastTap=null;

function pointerXY(e){
 const rect=canvas.getBoundingClientRect();

 return {
  x:e.clientX-rect.left,
  y:e.clientY-rect.top
 };
}

canvas.addEventListener('pointerdown',e=>{
 e.preventDefault();

 cancelHands();
 canvas.setPointerCapture(e.pointerId);

 const p=pointerXY(e);
 pointers.set(e.pointerId,p);

 if(pointers.size===2){
  const [a,b]=[...pointers.values()];

  touchPair={
   d:Math.max(8,Math.hypot(a.x-b.x,a.y-b.y)),
   x:(a.x+b.x)/2,
   y:(a.y+b.y)/2
  };

  touchDrag=null;
  return;
 }

 if(pointers.size!==1)return;

 const obj=pick(p.x,p.y);
 const now=performance.now();

 const doubleTap=lastTap&&now-lastTap.t<330&&
  Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<30;

 if(obj&&mode!=='orbit'){
  if(doubleTap){
   select(obj,false);
  }else if($('multi').checked){
   select(obj,true);
  }else if(!selection.includes(obj)){
   select(obj);
  }
 }else if(!obj&&!$('multi').checked&&!doubleTap){
  select(null);
 }

 lastTap={...p,t:now};

 const draggable=obj&&!obj.userData.locked&&
  mode!=='orbit'&&selection.includes(obj);

 touchDrag={
  last:p,
  obj:draggable?obj:null,
  drag:draggable?dragPlane(obj,p.x,p.y):null
 };
});

canvas.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId))return;

 e.preventDefault();

 const p=pointerXY(e);
 pointers.set(e.pointerId,p);

 if(pointers.size===2&&touchPair){
  const [a,b]=[...pointers.values()];

  const d=Math.max(8,Math.hypot(a.x-b.x,a.y-b.y));

  const x=(a.x+b.x)/2;
  const y=(a.y+b.y)/2;

  if(mode==='scale'&&editable().length){
   editable().forEach(o=>scaleObject(o,d/touchPair.d));
  }else{
   distance*=touchPair.d/d;

   const right=V(1,0,0).applyQuaternion(camera.quaternion);
   const up=V(0,1,0).applyQuaternion(camera.quaternion);

   const factor=distance*.0015;

   target.addScaledVector(right,-(x-touchPair.x)*factor);
   target.addScaledVector(up,(y-touchPair.y)*factor);

   updateCamera();
   changed();
  }

  touchPair={d,x,y};
  refreshFields();
  return;
 }

 if(pointers.size!==1||!touchDrag)return;

 const dx=p.x-touchDrag.last.x;
 const dy=p.y-touchDrag.last.y;
 const obj=touchDrag.obj;

 if(obj&&!obj.userData.locked&&obj.parent===world){
  if(mode==='move'){
   const previous=obj.position.clone();

   moveOnPlane(obj,touchDrag.drag,p.x,p.y);

   const delta=obj.position.clone().sub(previous);

   for(const other of editable()){
    if(other!==obj)other.position.add(delta);
   }
  }

  if(mode==='rotate'){
   for(const o of editable()){
    o.rotateOnWorldAxis(V(0,1,0),dx*.012);
    o.rotateOnWorldAxis(V(1,0,0),dy*.012);
   }
   changed();
  }

  if(mode==='scale'){
   editable().forEach(o=>scaleObject(o,Math.exp(-dy*.009)));
  }

  refreshFields();
 }else{
  yaw-=dx*.008;
  pitch+=dy*.008;
  updateCamera();
  changed();
 }

 touchDrag.last=p;
});

function pointerEnd(e){
 pointers.delete(e.pointerId);
 touchDrag=null;
 touchPair=null;
}

canvas.addEventListener('pointerup',pointerEnd);
canvas.addEventListener('pointercancel',pointerEnd);
canvas.addEventListener('lostpointercapture',pointerEnd);

canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 distance*=Math.exp(clamp(e.deltaY,-100,100)*.0018);
 updateCamera();
 changed();
},{passive:false});

canvas.addEventListener('contextmenu',e=>e.preventDefault());

// ---------- Camera hand interactions ----------

const grips=new Map();
const previousPinch=new Map();

let dual=null;
let handsBlocked=false;
let lastHandsTime=0;

function cancelHands(){
 grips.clear();
 dual=null;
 previousPinch.clear();
 handsBlocked=true;
 $('gesture').textContent='—';
}

function handleHands(hands){
 const now=performance.now();
 lastHandsTime=now;

 if(pointers.size||restoring)return;

 if(!hands.length){
  grips.clear();
  previousPinch.clear();
  dual=null;
  handsBlocked=false;
  $('gesture').textContent='—';
  return;
 }

 if(handsBlocked){
  if(hands.every(h=>!h.pinched)){
   handsBlocked=false;
   previousPinch.clear();
  }else return;
 }

 const ids=new Set(hands.map(h=>h.id));

 for(const id of grips.keys()){
  if(!ids.has(id))grips.delete(id);
 }

 for(const id of previousPinch.keys()){
  if(!ids.has(id))previousPinch.delete(id);
 }

 for(const h of hands){
  if(!h.pinched){
   grips.delete(h.id);
   previousPinch.set(h.id,false);
   continue;
  }

  if(!previousPinch.get(h.id)){
   const obj=mode==='orbit'?null:pick(h.x,h.y);

   if(obj&&!obj.userData.locked){
    grips.set(h.id,{
     obj,
     drag:dragPlane(obj,h.x,h.y),
     x:h.x,y:h.y,
     angle:h.angle,
     palm:{...h.palm}
    });

    const list=[...new Set(
     [...grips.values()].map(g=>g.obj).filter(Boolean)
    )];

    selection=list;
    showSelection();
    refreshObjects();
    refreshFields();
   }else if(!obj&&mode==='orbit'){
    grips.set(h.id,{
     obj:null,x:h.x,y:h.y,angle:h.angle
    });
   }else if(!obj&&grips.size===1&&selection.length===1){
    const first=[...grips.values()][0];

    if(first.obj&&!first.obj.userData.locked){
     grips.set(h.id,{
      obj:first.obj,
      drag:dragPlane(first.obj,h.x,h.y),
      x:h.x,y:h.y,
      angle:h.angle,
      palm:{...h.palm}
     });
    }
   }
  }

  previousPinch.set(h.id,true);
 }

 const active=hands.filter(h=>h.pinched&&grips.has(h.id));

 if(active.length===2){
  const [a,b]=active;
  const ga=grips.get(a.id);
  const gb=grips.get(b.id);

  if(ga.obj&&ga.obj===gb.obj){
   const d=Math.max(25,Math.hypot(a.x-b.x,a.y-b.y));
   const x=(a.x+b.x)/2;
   const y=(a.y+b.y)/2;
   const angle=Math.atan2(b.y-a.y,b.x-a.x);

   if(!dual||dual.obj!==ga.obj||
      dual.ids!==[a.id,b.id].join('/')){
    dual={
     obj:ga.obj,
     ids:[a.id,b.id].join('/'),
     d,angle,
     drag:dragPlane(ga.obj,x,y)
    };
   }else{
    const factor=clamp(d/dual.d,.92,1.08);

    scaleObject(ga.obj,1+(factor-1)*.75);

    const da=Math.atan2(
     Math.sin(angle-dual.angle),
     Math.cos(angle-dual.angle)
    );

    ga.obj.rotateOnWorldAxis(
     camera.getWorldDirection(V()),
     clamp(da,-.12,.12)
    );

    moveOnPlane(ga.obj,dual.drag,x,y,.55);

    dual.d=d;
    dual.angle=angle;
   }

   $('gesture').textContent=tr(
    '◉ تحكم ثنائي — حجم ودوران',
    '◉ Two-hand scale / rotate'
   );

   refreshFields();
   return;
  }
 }

 if(dual){
  for(const h of active){
   const grip=grips.get(h.id);

   if(grip.obj){
    grip.drag=dragPlane(grip.obj,h.x,h.y);
    grip.angle=h.angle;
    grip.x=h.x;
    grip.y=h.y;
    grip.palm={...h.palm};
   }
  }

  dual=null;
 }

 for(const h of active){
  const g=grips.get(h.id);

  const dx=clamp(h.x-g.x,-45,45);
  const dy=clamp(h.y-g.y,-45,45);

  if(!g.obj){
   yaw-=dx*.006;
   pitch+=dy*.006;
   updateCamera();
   changed();
  }else if(!g.obj.userData.locked&&g.obj.parent===world){
   const obj=g.obj;

   const da=Math.atan2(
    Math.sin(h.angle-g.angle),
    Math.cos(h.angle-g.angle)
   );

   if(mode==='move'){
    moveOnPlane(obj,g.drag,h.x,h.y,.54);

    if(Math.abs(da)>.012){
     obj.rotateOnWorldAxis(
      camera.getWorldDirection(V()),
      clamp(da,-.09,.09)
     );
    }
   }

   if(mode==='rotate'){
    obj.rotateOnWorldAxis(V(0,1,0),dx*.009);
    obj.rotateOnWorldAxis(V(1,0,0),dy*.009);

    obj.rotateOnWorldAxis(
     camera.getWorldDirection(V()),
     clamp(da,-.1,.1)
    );

    if(g.palm){
     const tilt=h.palm.x-g.palm.x;
     obj.rotateOnWorldAxis(
      V(0,1,0),clamp(tilt,-.08,.08)
     );
    }

    changed();
   }

   if(mode==='scale'){
    scaleObject(obj,Math.exp(-dy*.006));
   }

   g.palm={...h.palm};
  }

  g.x=h.x;
  g.y=h.y;
  g.angle=h.angle;
 }

 $('gesture').textContent=active.length
  ?tr(`◉ إمساك: ${active.length}`,`◉ Grabbing: ${active.length}`)
  :tr(`تتبع ${hands.length} يد`,`Tracking ${hands.length} hand(s)`);

 refreshFields();
}

function trackingStatus(type,e){
 const messages={
  off:['● اللمس متاح','● Touch available'],
  permission:['بانتظار إذن الكاميرا','Waiting for permission'],
  loading:['تحميل تتبع اليدين…','Loading hand tracker…'],
  ready:['● التتبع نشط','● Tracking active'],
  disconnected:['انقطعت الكاميرا','Camera disconnected'],
  calibrating:[
   'ثبت يدك الواحدة في وسط الكاميرا',
   'Hold one hand at camera center'
  ],
  calibrated:['✓ تمت المعايرة','✓ Calibrated'],
  error:['تعذر تشغيل الكاميرا','Camera unavailable']
 };

 $('tracking').textContent=messages[type]?.[english?1:0]||type;

 const on=!['off','error','disconnected'].includes(type);

 $('startCam').disabled=on;
 $('stopCam').disabled=!on;

 $('calibrate').disabled=
  !['ready','calibrated','calibrating'].includes(type);

 if(type==='error'){
  if(e?.name==='NotAllowedError'){
   toast(tr(
    'لم تُمنح صلاحية الكاميرا. التحكم باللمس متاح.',
    'Camera denied. Touch controls remain available.'
   ));
  }else error(e);
 }
}

const tracker=new HandTracker(
 $('camera'),$('overlay'),handleHands,trackingStatus
);

$('startCam').onclick=()=>tracker.start();

$('stopCam').onclick=()=>{
 tracker.stop();
 cancelHands();
};

$('calibrate').onclick=()=>{
 cancelHands();
 tracker.calibrate();
};

document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  cancelHands();

  if(!booting){
   saveScene('autosave').catch(console.error);
  }
 }
});

window.addEventListener('pagehide',()=>{
 tracker.stop();
});

// ---------- Persistence ----------

const dbPromise=new Promise((resolve,reject)=>{
 const request=indexedDB.open('HolographicStudio',1);

 request.onupgradeneeded=()=>{
  const db=request.result;

  if(!db.objectStoreNames.contains('scenes')){
   db.createObjectStore('scenes');
  }
 };

 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
});

async function dbPut(key,value){
 const db=await dbPromise;

 return new Promise((resolve,reject)=>{
  const tx=db.transaction('scenes','readwrite');

  tx.objectStore('scenes').put(value,key);

  tx.oncomplete=()=>resolve();
  tx.onerror=()=>reject(tx.error);
  tx.onabort=()=>reject(tx.error||new Error('Save aborted'));
 });
}

async function dbGet(key){
 const db=await dbPromise;

 return new Promise((resolve,reject)=>{
  const req=db.transaction('scenes')
   .objectStore('scenes').get(key);

  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
 });
}

function materialState(obj){
 const output=[];

 materials(obj,m=>{
  output.push({
   color:m.color?.getHex(),
   metal:m.metalness,
   rough:m.roughness
  });
 });

 return output;
}

function restoreMaterials(obj,data=[]){
 let i=0;

 materials(obj,m=>{
  const saved=data[i++];
  if(!saved)return;

  if(saved.color!==undefined)m.color?.setHex(saved.color);
  if(saved.metal!==undefined)m.metalness=saved.metal;
  if(saved.rough!==undefined)m.roughness=saved.rough;
 });
}

function serializeObject(obj){
 const data={
  transform:snapshotTransform(obj),
  visible:obj.visible,
  locked:!!obj.userData.locked,
  original:obj.userData.original,
  name:obj.name
 };

 if(obj.userData.group){
  data.group=true;
  data.children=obj.children.map(serializeObject);
 }else{
  data.model=obj.userData.model;
  data.materials=materialState(obj);

  if(obj.userData.importKey){
   data.importKey=obj.userData.importKey;
  }
 }

 return data;
}

function sceneData(){
 return {
  version:1,
  objects:world.children.map(serializeObject),
  camera:{yaw,pitch,distance,target:target.toArray()},
  environment:{
   intensity:key.intensity,
   grid:grid.visible,
   shadows:renderer.shadowMap.enabled
  }
 };
}

async function saveScene(slot='manual'){
 if(restoring||booting)return;

 const current=revision;
 const data=sceneData();

 await dbPut(slot,data);

 if(current===revision){
  $('saveState').textContent=tr(
   '✓ محفوظ محلياً','✓ Saved locally'
  );
 }

 if(slot==='manual'){
  toast(tr('تم حفظ المشهد','Scene saved'));
 }
}

$('save').onclick=()=>saveScene().catch(error);

async function deserializeObject(data){
 let obj;

 if(data.group){
  obj=new T.Group();
  obj.userData.group=true;

  for(const item of data.children){
   obj.add(await deserializeObject(item));
  }
 }else if(data.importKey){
  const files=await dbGet(data.importKey);

  if(!files)throw new Error('Missing imported asset');

  obj=await parseImported(files);
  obj.userData.importKey=data.importKey;
  restoreMaterials(obj,data.materials);
 }else{
  obj=buildModel(data.model);
  restoreMaterials(obj,data.materials);
 }

 obj.name=data.name||obj.name;
 obj.visible=data.visible!==false;
 obj.userData.locked=!!data.locked;
 obj.userData.original=data.original;

 applyTransform(obj,data.transform);

 return obj;
}

function clearWorld(){
 cancelHands();
 select(null);

 for(const obj of [...world.children]){
  world.remove(obj);
  disposeModel(obj);
 }

 refreshObjects();
}

async function loadScene(slot='manual'){
 const data=await dbGet(slot);

 if(!data){
  if(slot==='manual')toast(tr('لا يوجد حفظ يدوي','No manual save'));
  return false;
 }

 restoring=true;
 clearTimeout(saveTimer);

 const next=[];

 try{
  for(const obj of data.objects){
   next.push(await deserializeObject(obj));
  }

  clearWorld();
  world.add(...next);

  const c=data.camera;
  yaw=c.yaw;
  pitch=c.pitch;
  distance=c.distance;
  target.fromArray(c.target);

  const env=data.environment;
  key.intensity=env.intensity;
  grid.visible=env.grid;

  $('light').value=env.intensity;
  $('grid').checked=env.grid;
  $('shadows').checked=env.shadows;

  renderer.shadowMap.enabled=env.shadows;
  key.castShadow=env.shadows;

  updateCamera();
  refreshObjects();
  refreshFields();

  $('saveState').textContent=tr(
   '✓ تم استرجاع المشهد','✓ Scene restored'
  );

  return true;
 }catch(e){
  next.forEach(disposeModel);
  throw e;
 }finally{
  restoring=false;
 }
}

$('open').onclick=async()=>{
 if(restoring)return;

 try{
  const ok=await loadScene('manual');
  if(ok)changed();
 }catch(e){error(e)}
};

$('reset').onclick=()=>{
 const yes=confirm(tr(
  'مسح عناصر المشهد الحالي؟',
  'Clear the current scene?'
 ));

 if(!yes)return;

 clearWorld();
 home();
 changed();
};

// ---------- GLB and glTF import/export ----------

async function parseImported(files){
 const main=files.find(f=>/\.(glb|gltf)$/i.test(f.name));

 if(!main)throw new Error('GLB / glTF file required');

 const urls=new Map();

 for(const file of files){
  urls.set(file.name,URL.createObjectURL(file));
 }

 const manager=new T.LoadingManager();

 manager.setURLModifier(url=>{
  if(url.startsWith('data:')||url.startsWith('blob:')){
   return url;
  }

  const name=decodeURIComponent(url.split('/').pop());

  if(urls.has(name))return urls.get(name);

  throw new Error('Missing local file: '+name);
 });

 try{
  const loader=new GLTFLoader(manager);

  const input=/\.gltf$/i.test(main.name)
   ?await main.text():await main.arrayBuffer();

  const gltf=await loader.parseAsync(input,'');

  const model=gltf.scene;
  model.updateMatrixWorld(true);

  const bounds=new T.Box3().setFromObject(model);

  if(bounds.isEmpty())throw new Error('Empty model');

  const size=bounds.getSize(V());
  const center=bounds.getCenter(V());

  const factor=2.2/Math.max(size.x,size.y,size.z,.001);

  const normalizer=new T.Group();
  normalizer.add(model);

  normalizer.scale.setScalar(factor);
  normalizer.position.copy(center).multiplyScalar(-factor);

  const root=new T.Group();
  root.name=main.name;
  root.add(normalizer);

  root.traverse(child=>{
   if(child.isMesh){
    child.castShadow=true;
    child.receiveShadow=true;
   }
  });

  root.updateMatrixWorld(true);
  root.position.y=-new T.Box3().setFromObject(root).min.y;

  return root;
 }finally{
  for(const url of urls.values())URL.revokeObjectURL(url);
 }
}

$('import').onclick=()=>$('file').click();

$('file').onchange=async e=>{
 const files=[...e.target.files];
 e.target.value='';

 if(!files.length)return;

 try{
  const bytes=files.reduce((sum,f)=>sum+f.size,0);

  if(bytes>100*1024*1024){
   throw new Error(tr(
    'المجموعة أكبر من 100 ميجابايت',
    'Files exceed 100 MB'
   ));
  }

  const obj=await parseImported(files);

  const key='asset-'+crypto.randomUUID();

  await dbPut(key,files);

  obj.userData.importKey=key;
  placeModel(obj);

  toast(tr('تم استيراد المجسم','Model imported'));
 }catch(e){error(e)}
};

function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');

 a.href=url;
 a.download=name;

 document.body.append(a);
 a.click();
 a.remove();

 setTimeout(()=>URL.revokeObjectURL(url),15000);
}

$('export').onclick=async()=>{
 if(!world.children.length){
  toast(tr('المشهد فارغ','Empty scene'));
  return;
 }

 $('export').disabled=true;

 try{
  const exporter=new GLTFExporter();

  const output=await exporter.parseAsync(world,{
   binary:true,
   onlyVisible:true,
   trs:true,
   maxTextureSize:2048
  });

  downloadBlob(
   new Blob([output],{type:'model/gltf-binary'}),
   'Holographic-Studio.glb'
  );

  toast(tr('تم إنشاء ملف GLB','GLB generated'));
 }catch(e){
  error(e);
 }finally{
  $('export').disabled=false;
 }
};

// ---------- Built-in diagnostics ----------

$('test').onclick=async()=>{
 const button=$('test');
 button.disabled=true;

 const lines=[];
 let passed=0;

 modal(
  tr('الفحص التشخيصي','Diagnostics'),
  tr('يجري فحص المجسمات والرسومات…',
     'Checking geometry and rendering…')
 );

 function log(text){
  lines.push(text);
  $('report').textContent=lines.join('\n');
 }

 const testScene=new T.Scene();

 testScene.add(new T.HemisphereLight(
  0xffffff,0x334455,2
 ));

 const testCamera=new T.PerspectiveCamera(45,1,.01,100);
 testCamera.position.set(3,3,5);
 testCamera.lookAt(0,1,0);

 const rt=new T.WebGLRenderTarget(96,96);
 const gl=renderer.getContext();

 try{
  log('WebGL: '+gl.getParameter(gl.VERSION));

  for(let i=0;i<catalog.length;i++){
   let obj;

   try{
    obj=buildModel(i);

    let count=0;
    let triangles=0;

    obj.traverse(o=>{
     if(!o.isMesh)return;

     count++;

     const geo=o.geometry;
     const position=geo.getAttribute('position');

     if(!position)throw new Error('Missing position');

     for(const number of position.array){
      if(!Number.isFinite(number)){
       throw new Error('Non-finite geometry');
      }
     }

     triangles+=(geo.index?.count||position.count)/3;
    });

    if(!count)throw new Error('No mesh');

    const size=new T.Box3().setFromObject(obj).getSize(V());

    if(Math.min(size.x,size.y,size.z)<=0){
     throw new Error('Flat or empty geometry');
    }

    obj.rotation.y=.42;
    obj.scale.multiplyScalar(1.12);
    obj.position.x=.2;
    obj.updateMatrixWorld(true);

    testScene.add(obj);

    renderer.setRenderTarget(rt);
    renderer.render(testScene,testCamera);
    renderer.setRenderTarget(null);

    const code=gl.getError();

    if(code!==gl.NO_ERROR){
     throw new Error('WebGL '+code);
    }

    log(
     `PASS ${i+1}. ${catalog[i][1]} | `+
     `${count} meshes | ${Math.round(triangles)} triangles`
    );

    passed++;
   }catch(e){
    log(`FAIL ${i+1}. ${catalog[i][1]}: ${e.message}`);
   }finally{
    renderer.setRenderTarget(null);

    if(obj){
     testScene.remove(obj);
     disposeModel(obj);
    }
   }

   await new Promise(resolve=>requestAnimationFrame(resolve));
  }

  log(`Geometry/render: ${passed}/30`);

  try{
   const sample=buildModel(13);

   sample.position.set(1,2,3);
   sample.rotation.set(.2,.4,.6);
   sample.scale.set(1.1,1.2,1.3);

   const data=serializeObject(sample);

   await dbPut('diagnostic-test',data);

   const saved=await dbGet('diagnostic-test');
   const restored=await deserializeObject(saved);

   const same=
    sample.position.distanceTo(restored.position)<1e-6&&
    sample.scale.distanceTo(restored.scale)<1e-6&&
    sample.quaternion.angleTo(restored.quaternion)<1e-5;

   log(same?'PASS IndexedDB transforms':'FAIL IndexedDB transforms');

   const exporter=new GLTFExporter();
   const binary=await exporter.parseAsync(sample,{binary:true});

   const loader=new GLTFLoader();
   const imported=await loader.parseAsync(binary,'');

   const box=new T.Box3().setFromObject(imported.scene);

   log(!box.isEmpty()
    ?`PASS GLB round-trip: ${binary.byteLength} bytes`
    :'FAIL GLB round-trip');

   disposeModel(sample);
   disposeModel(restored);
   disposeModel(imported.scene);
  }catch(e){
   log('FAIL persistence / GLB: '+e.message);
  }

  log('Camera stream: '+(tracker.running?'ACTIVE':'NOT TESTED'));
  log('Physical hand gestures: MANUAL TEST REQUIRED');
  log('Touch gestures: MANUAL TEST REQUIRED');

  $('dialogBody').textContent=tr(
   'انتهى الفحص البرمجي. لا يشمل إثبات أداء الإيماءات الحقيقية.',
   'Diagnostics complete. Physical gestures require manual testing.'
  );

 }catch(e){
  log('ERROR: '+e.message);
 }finally{
  rt.dispose();
  renderer.setRenderTarget(null);
  button.disabled=false;
  dirty=true;
 }
};

// ---------- Localization ----------

function translate(){
 document.documentElement.lang=english?'en':'ar';
 document.documentElement.dir=english?'ltr':'rtl';

 document.querySelectorAll('[data-i]').forEach(el=>{
  const entry=words[el.dataset.i];
  if(entry)el.textContent=entry[english?1:0];
 });

 $('lang').textContent=english?'عربي':'EN';

 $('search').placeholder=tr('البحث عن مجسم','Search models');

 renderLibrary();
 refreshObjects();

 if(!tracker.running&&!tracker.loading){
  trackingStatus('off');
 }else if(tracker.running){
  trackingStatus('ready');
 }
}

$('lang').onclick=()=>{
 english=!english;
 translate();
};

$('help').onclick=()=>{
 modal(
  tr('طريقة التحكم','Controls'),
  tr(
   'أضف مجسماً من المكتبة. اسحب المجسم لتحريكه، واسحب المساحة الفارغة لتدوير المشهد. استخدم إصبعين لتقريب الكاميرا. في وضع الحجم يتحكم إصبعان بحجم الجسم المحدد. شغّل الكاميرا ثم عاير اليد في المنتصف. ضع المؤشر على الجسم وضم الإبهام والسبابة للإمساك به. افتح الأصابع للتحرير. اقرص باليد الثانية فوق الجسم نفسه لتغيير الحجم، أو فوق جسم آخر للإمساك به مستقلاً. اختر وضع المشهد لتدوير الكاميرا باليد. استخدم حقول XYZ لضبط العمق والقيم الدقيقة.',
   'Add a model. Drag an object to move it, or drag empty space to orbit. Pinch with two fingers to zoom. In Scale mode, two fingers resize the selected object. Start the camera and calibrate one hand at the center. Pinch over an object to grab it. Release to drop. Pinch with your other hand over the same model to scale, or over another object to grab independently. Use Orbit mode for camera rotation. XYZ fields control depth and exact values.'
  )
 );
};

// ---------- Rendering ----------

let frames=0;
let lastFPS=performance.now();
let lastDraw=0;

function render(now){
 requestAnimationFrame(render);

 if(document.hidden)return;

 if(tracker.running&&now-lastHandsTime>400&&grips.size){
  cancelHands();
 }

 if(!dirty&&now-lastDraw<1500)return;

 if(now-lastDraw<16)return;

 for(const helper of helpers.values()){
  helper.update();
 }

 renderer.render(scene,camera);

 dirty=false;
 lastDraw=now;
 frames++;

 if(now-lastFPS>=1000){
  const rate=Math.round(frames*1000/(now-lastFPS));

  $('fps').textContent=
   `${rate} FPS · ${renderer.info.render.calls} calls · `+
   `${Math.round(renderer.info.render.triangles/1000)}k △`;

  frames=0;
  lastFPS=now;
 }
}

canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();
 tracker.stop();

 toast(tr(
  'فُقد اتصال الرسومات. بانتظار الاستعادة.',
  'WebGL context lost. Waiting for recovery.'
 ));
});

canvas.addEventListener('webglcontextrestored',()=>{
 dirty=true;
 toast(tr('تمت استعادة الرسومات','Graphics restored'));
});

translate();
renderLibrary();
refreshFields();

requestAnimationFrame(render);

async function boot(){
 try{
  const restored=await loadScene('autosave');

  if(!restored){
   placeModel(buildModel(0));
   home();
  }
 }catch(e){
  error(e);

  if(!world.children.length){
   placeModel(buildModel(0));
  }
 }finally{
  booting=false;
  dirty=true;
 }
}

boot();
