const BASE=
 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';

const MODEL=
 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

const edges=[
 [0,1],[1,2],[2,3],[3,4],
 [0,5],[5,6],[6,7],[7,8],
 [5,9],[9,10],[10,11],[11,12],
 [9,13],[13,14],[14,15],[15,16],
 [13,17],[17,18],[18,19],[19,20],[17,0]
];

export class HandTracker{

 constructor(video,overlay,onFrame,onStatus){
  this.video=video;
  this.canvas=overlay;
  this.ctx=overlay.getContext('2d');
  this.onFrame=onFrame;
  this.onStatus=onStatus;
  this.states=new Map();
  this.ids=0;
  this.running=false;
  this.loading=false;
  this.detector=null;
  this.stream=null;
  this.generation=0;
  this.lastVideoTime=-1;
  this.lastRun=0;
  this.interval=55;
  this.calibration={x:.5,y:.5,gain:1.24};
  this.collecting=false;
  this.samples=[];
 }

 async start(){
  if(this.running||this.loading)return;

  this.loading=true;
  const ticket=++this.generation;

  try{
   if(!window.isSecureContext||
      !navigator.mediaDevices?.getUserMedia){
    throw new Error('HTTPS / localhost required');
   }

   this.onStatus('permission');

   const stream=await navigator.mediaDevices.getUserMedia({
    audio:false,
    video:{
     facingMode:{ideal:'user'},
     width:{ideal:640},
     height:{ideal:480},
     frameRate:{ideal:24,max:30}
    }
   });

   if(ticket!==this.generation){
    stream.getTracks().forEach(t=>t.stop());
    return;
   }

   this.stream=stream;
   this.video.srcObject=stream;
   this.video.hidden=false;
   await this.video.play();

   if(ticket!==this.generation)return;

   stream.getVideoTracks()[0].onended=()=>{
    if(ticket===this.generation){
     this.stop();
     this.onStatus('disconnected');
    }
   };

   this.onStatus('loading');

   if(!this.detector){
    const {
     HandLandmarker,FilesetResolver
    }=await import(BASE+'/vision_bundle.mjs');

    const files=await FilesetResolver.forVisionTasks(
     BASE+'/wasm'
    );

    const options={
     baseOptions:{
      modelAssetPath:MODEL,
      delegate:'GPU'
     },
     runningMode:'VIDEO',
     numHands:2,
     minHandDetectionConfidence:.63,
     minHandPresenceConfidence:.6,
     minTrackingConfidence:.62
    };

    let detector;

    try{
     detector=await HandLandmarker.createFromOptions(
      files,options
     );
    }catch{
     options.baseOptions.delegate='CPU';
     detector=await HandLandmarker.createFromOptions(
      files,options
     );
    }

    if(ticket!==this.generation){
     detector.close();
     return;
    }

    this.detector=detector;
   }

   this.running=true;
   this.lastVideoTime=-1;
   this.onStatus('ready');

   this.loop(ticket);
  }catch(error){
   if(ticket===this.generation){
    this.stop();
    this.onStatus('error',error);
   }
  }finally{
   if(ticket===this.generation)this.loading=false;
  }
 }

 stop(){
  this.generation++;
  this.running=false;
  this.loading=false;
  this.collecting=false;

  cancelAnimationFrame(this.raf);

  this.stream?.getTracks().forEach(t=>{
   t.onended=null;
   t.stop();
  });

  this.stream=null;
  this.video.pause();
  this.video.srcObject=null;
  this.video.hidden=true;

  this.states.clear();

  this.ctx.clearRect(
   0,0,this.canvas.width,this.canvas.height
  );

  this.onFrame([]);
  this.onStatus('off');
 }

 destroy(){
  this.stop();
  this.detector?.close();
  this.detector=null;
 }

 calibrate(){
  if(!this.running)return;
  this.samples=[];
  this.collecting=true;
  this.onStatus('calibrating');
 }

 loop(ticket){
  if(!this.running||ticket!==this.generation)return;

  this.raf=requestAnimationFrame(()=>this.loop(ticket));

  const now=performance.now();

  if(document.hidden||
     now-this.lastRun<this.interval||
     this.video.readyState<2||
     this.video.currentTime===this.lastVideoTime)return;

  this.lastRun=now;
  this.lastVideoTime=this.video.currentTime;

  try{
   const result=this.detector.detectForVideo(
    this.video,now
   );

   const elapsed=performance.now()-now;
   this.interval=clamp(elapsed*1.5,50,130);

   this.process(result,now);
  }catch(error){
   this.stop();
   this.onStatus('error',error);
  }
 }

 process(result,now){
  const W=this.canvas.clientWidth;
  const H=this.canvas.clientHeight;

  if(!W||!H)return;

  const aspect=this.video.videoWidth/
    Math.max(1,this.video.videoHeight);

  const dist=(a,b)=>Math.hypot(
   (a.x-b.x)*aspect,a.y-b.y
  );

  const detections=result.landmarks.map((p,i)=>{
   const thumb=p[4],index=p[8],wrist=p[0];

   const rawX=1-(thumb.x+index.x)/2;
   const rawY=(thumb.y+index.y)/2;

   const width=Math.max(
    dist(p[5],p[17]),dist(p[0],p[9])*.72,.025
   );

   const ratio=dist(thumb,index)/width;

   const ax=(p[5].x-wrist.x)*aspect;
   const ay=p[5].y-wrist.y;
   const az=p[5].z-wrist.z;

   const bx=(p[17].x-wrist.x)*aspect;
   const by=p[17].y-wrist.y;
   const bz=p[17].z-wrist.z;

   const nx=ay*bz-az*by;
   const ny=az*bx-ax*bz;
   const nz=ax*by-ay*bx;

   const length=Math.hypot(nx,ny,nz)||1;

   const angle=Math.atan2(
    p[9].y-wrist.y,
    -(p[9].x-wrist.x)*aspect
   );

   const label=result.handedness?.[i]?.[0]?.categoryName
    ||result.handednesses?.[i]?.[0]?.categoryName
    ||'?';

   return {
    rawX,rawY,ratio,angle,width,p,
    palm:{x:nx/length,y:ny/length,z:nz/length},
    label:label==='Left'?'Right':
          label==='Right'?'Left':'?'
   };
  });

  const used=new Set();
  const output=[];

  // Match detections against previously seen hands.
  const matches=[];

  for(let i=0;i<detections.length;i++){
   const d=detections[i];

   for(const st of this.states.values()){
    if(now-st.time>240)continue;

    const spatial=Math.hypot(
     d.rawX-st.rawX,d.rawY-st.rawY
    );

    if(spatial>.32)continue;

    const cost=spatial+(st.label!==d.label?.12:0);
    matches.push({i,st,cost});
   }
  }

  matches.sort((a,b)=>a.cost-b.cost);

  const assigned=new Map();

  for(const m of matches){
   if(assigned.has(m.i)||used.has(m.st.id))continue;
   assigned.set(m.i,m.st);
   used.add(m.st.id);
  }

  detections.forEach((d,i)=>{
   let st=assigned.get(i);

   if(!st){
    st={
     id:++this.ids,
     rawX:d.rawX,rawY:d.rawY,
     x:d.rawX,y:d.rawY,
     ratio:d.ratio,
     angle:d.angle,
     palm:{...d.palm},
     label:d.label,
     pinched:false,
     closeFrames:0,
     openFrames:0,
     time:now
    };

    this.states.set(st.id,st);
   }

   st.rawX=d.rawX;
   st.rawY=d.rawY;
   st.time=now;

   const speed=Math.hypot(
    d.rawX-st.x,d.rawY-st.y
   );

   const a=clamp(.26+speed*3,.26,.72);

   st.x+=(d.rawX-st.x)*a;
   st.y+=(d.rawY-st.y)*a;
   st.ratio+=(d.ratio-st.ratio)*.5;

   const delta=Math.atan2(
    Math.sin(d.angle-st.angle),
    Math.cos(d.angle-st.angle)
   );

   st.angle+=delta*.35;

   for(const k of ['x','y','z']){
    st.palm[k]+=(d.palm[k]-st.palm[k])*.3;
   }

   if(st.ratio<.31){
    st.closeFrames++;
    st.openFrames=0;
   }else if(st.ratio>.46){
    st.openFrames++;
    st.closeFrames=0;
   }else{
    st.closeFrames=0;
    st.openFrames=0;
   }

   if(st.closeFrames>=2)st.pinched=true;
   if(st.openFrames>=2)st.pinched=false;

   if(this.collecting&&detections.length===1){
    this.samples.push([st.x,st.y]);

    if(this.samples.length>=25){
     const samples=this.samples;

     this.calibration.x=
      samples.reduce((v,p)=>v+p[0],0)/samples.length;

     this.calibration.y=
      samples.reduce((v,p)=>v+p[1],0)/samples.length;

     this.collecting=false;
     this.onStatus('calibrated');
    }
   }

   const cal=this.calibration;

   const x=clamp(.5+(st.x-cal.x)*cal.gain,0,1);
   const y=clamp(.5+(st.y-cal.y)*cal.gain,0,1);

   output.push({
    id:st.id,
    x:x*W,y:y*H,
    pinched:st.pinched&&!this.collecting,
    angle:st.angle,
    palm:{...st.palm},
    ratio:st.ratio,
    label:st.label,
    landmarks:d.p,
    size:d.width
   });
  });

  for(const [id,st] of this.states){
   if(now-st.time>240)this.states.delete(id);
  }

  this.draw(output,W,H);
  this.onFrame(output);
 }

 draw(hands,W,H){
  const ctx=this.ctx;
  const canvas=this.canvas;

  if(canvas.width!==W||canvas.height!==H){
   canvas.width=W;
   canvas.height=H;
  }

  ctx.clearRect(0,0,W,H);

  if(this.collecting){
   ctx.strokeStyle='#ffcf62';
   ctx.lineWidth=2;
   ctx.beginPath();
   ctx.arc(W/2,H/2,44,0,Math.PI*2);
   ctx.stroke();
  }

  for(const hand of hands){
   const color=hand.pinched?'#ffbf53':'#46e6df';

   const map=p=>[
    (.5+(1-p.x-this.calibration.x)*
     this.calibration.gain)*W,

    (.5+(p.y-this.calibration.y)*
     this.calibration.gain)*H
   ];

   ctx.lineWidth=1.3;
   ctx.strokeStyle=color+'65';

   for(const [a,b] of edges){
    const p=map(hand.landmarks[a]);
    const q=map(hand.landmarks[b]);

    ctx.beginPath();
    ctx.moveTo(...p);
    ctx.lineTo(...q);
    ctx.stroke();
   }

   ctx.fillStyle=color+'99';

   for(const point of hand.landmarks){
    ctx.beginPath();
    ctx.arc(...map(point),2.4,0,Math.PI*2);
    ctx.fill();
   }

   ctx.strokeStyle=color;
   ctx.lineWidth=3;
   ctx.beginPath();
   ctx.arc(hand.x,hand.y,
    hand.pinched?13:21,0,Math.PI*2);
   ctx.stroke();

   ctx.fillStyle=color;
   ctx.beginPath();
   ctx.arc(hand.x,hand.y,4,0,Math.PI*2);
   ctx.fill();

   ctx.font='bold 12px Arial';
   ctx.fillText(
    hand.label==='Right'?'R':hand.label==='Left'?'L':'?',
    hand.x+19,hand.y-18
   );
  }
 }
}
