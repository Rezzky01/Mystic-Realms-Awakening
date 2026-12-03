import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { FilesetResolver, HandLandmarker, FaceLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm';

const game = document.querySelector('#game');
const video = document.querySelector('#video');
const handCanvas = document.querySelector('#handCanvas');
const handCtx = handCanvas.getContext('2d');
const statusEl = document.querySelector('#status');
const helpEl = document.querySelector('#help');
const loading = document.querySelector('#loading');

let scene, camera, renderer, clock, landmarker, faceLandmarker;
let cameraStream = null, lastVideoTime = -1, calibrated = false;
let baseX = 0.5, baseSize = 0.18, smoothX = 0, smoothDepth = 0;
let faceCalibrated=false, baseGaze=0, basePitch=0, gazeX=0, headPitch=0, mouthOpen=0, faceSeen=false;
let armGroups=[];
let touch = {forward:false,back:false,left:false,right:false,lookLeft:false,lookRight:false};
let mode = 'hand', yaw = 0, pitch = 0;
const player = new THREE.Group();
const move = new THREE.Vector3();

function mat(color, roughness=1){return new THREE.MeshStandardMaterial({color,roughness});}
function addBox(x,y,z,sx,sy,sz,color){const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat(color));m.position.set(x,y,z);scene.add(m);return m;}
function initWorld(){
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x91a9b8); scene.fog = new THREE.Fog(0x91a9b8,18,75);
  camera = new THREE.PerspectiveCamera(72,innerWidth/innerHeight,.1,120); camera.position.set(0,1.65,0); player.add(camera); scene.add(player);
  renderer = new THREE.WebGLRenderer({antialias:false,powerPreference:'low-power'}); renderer.domElement.className='webgl'; renderer.setPixelRatio(Math.min(devicePixelRatio,1.5)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=false; renderer.outputColorSpace=THREE.SRGBColorSpace; game.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xdceaff,0x293523,2.1));
  const sun = new THREE.DirectionalLight(0xffe4bd,2.2); sun.position.set(-8,16,5); scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180,180),mat(0x40533d)); ground.rotation.x=-Math.PI/2; ground.position.y=-.08; scene.add(ground);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(7,100),mat(0x75634c)); path.rotation.x=-Math.PI/2; path.position.set(0,-.045,-38); scene.add(path);
  for(let i=0;i<44;i++){
    const z=-5-(i*2.0), side=(i%2?1:-1)*(5+(i%4)*1.6), h=3.5+(i%5)*.65;
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.28,h,5),mat(0x493629)); trunk.position.set(side,h/2,z); scene.add(trunk);
    const crown=new THREE.Mesh(new THREE.ConeGeometry(1.7+(i%3)*.25,3.8,6),mat(i%3===0?0x294a38:0x345a40)); crown.position.set(side,h+1.3,z); scene.add(crown);
  }
  for(const x of [-3.2,3.2]){const p=addBox(x,2,-27,.7,4,.8,0x777c80);p.rotation.z=x<0?-.04:.04;}
  addBox(0,4,-27,7,.7,.9,0x777c80);
  for(let i=0;i<8;i++){const c=new THREE.Mesh(new THREE.OctahedronGeometry(.35),new THREE.MeshStandardMaterial({color:0x8c75ff,emissive:0x3820a0,emissiveIntensity:1.4}));c.position.set((i%2?1:-1)*(2.8+(i%3)*.5),.5,-9-i*4);scene.add(c);}
  const armMat=mat(0x8b654e); const sleeveMat=mat(0x302b50);
  for(const side of [-1,1]){const arm=new THREE.Group();const sleeve=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,.55,7),sleeveMat);sleeve.rotation.z=side*.28;sleeve.position.set(side*.37,-.32,-.48);arm.add(sleeve);const hand=new THREE.Mesh(new THREE.SphereGeometry(.13,7,6),armMat);hand.position.set(side*.4,-.61,-.55);arm.add(hand);camera.add(arm);armGroups.push(arm);}
  clock=new THREE.Clock();
}
function updateMovement(dt){
  const speed=4.2; let forward=0, side=0;
  if(mode==='touch'){forward=(touch.forward?1:0)-(touch.back?1:0);side=(touch.right?1:0)-(touch.left?1:0);}
  else if(faceCalibrated && faceSeen){forward=mouthOpen>.34?1:0;side=mouthOpen>.34?THREE.MathUtils.clamp((gazeX-baseGaze)*5.5,-1,1):0;}
  else if(calibrated){side=THREE.MathUtils.clamp((smoothX-baseX)*3.8,-1,1);forward=THREE.MathUtils.clamp(smoothDepth*3.4,-1,1);}
  const dir=new THREE.Vector3(side,0,-forward); if(dir.length()>1)dir.normalize();
  dir.applyAxisAngle(new THREE.Vector3(0,1,0),yaw); player.position.addScaledVector(dir,speed*dt);
  if(mode==='touch'){if(touch.lookLeft)yaw+=dt*1.4;if(touch.lookRight)yaw-=dt*1.4;}
  player.position.x=THREE.MathUtils.clamp(player.position.x,-28,28); player.position.z=THREE.MathUtils.clamp(player.position.z,-78,8); player.rotation.y=yaw;camera.rotation.x=THREE.MathUtils.clamp(headPitch,-.48,.48);
}
function drawLandmarks(points){
  const w=handCanvas.width=video.videoWidth||320, h=handCanvas.height=video.videoHeight||240; handCtx.clearRect(0,0,w,h); if(!points)return;
  handCtx.fillStyle='#bda5ff'; for(const p of points){handCtx.beginPath();handCtx.arc(p.x*w,p.y*h,Math.max(2,w*.006),0,Math.PI*2);handCtx.fill();}
  handCtx.strokeStyle='#bda5ff';handCtx.lineWidth=2;
  const links=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  for(const [a,b] of links){handCtx.beginPath();handCtx.moveTo(points[a].x*w,points[a].y*h);handCtx.lineTo(points[b].x*w,points[b].y*h);handCtx.stroke();}
}
function palmMetrics(p){const dx=p[5].x-p[17].x,dy=p[5].y-p[17].y;return {x:(p[0].x+p[5].x+p[17].x)/3,size:Math.hypot(dx,dy)};}
async function startCamera(){
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Browser tidak mendukung kamera. Gunakan HTTPS di Chrome.');
    statusEl.textContent='MEMUAT HAND TRACKING...';
    cameraStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}}); video.srcObject=cameraStream; await video.play();
    const vision=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    landmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:1});
    faceLandmarker=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
    mode='face'; calibrated=false; faceCalibrated=false; document.querySelector('#calibrateBtn').disabled=false; statusEl.textContent='KAMERA AKTIF · HADAP KE KAMERA';
    helpEl.textContent='Hadapkan wajah ke kamera lalu tekan KALIBRASI. Buka mulut untuk maju; lirik kiri/kanan untuk mengarahkan gerak.';
  }catch(e){statusEl.textContent='KAMERA GAGAL DIAKTIFKAN';helpEl.textContent=e.message+' · Coba Mode Sentuh.';console.error(e);}
}
function detectFace(){
  if(!faceLandmarker||video.readyState<2)return;
  const r=faceLandmarker.detectForVideo(video,performance.now()); const p=r.faceLandmarks?.[0];
  if(!p){faceSeen=false;mouthOpen=0;return;} faceSeen=true;
  const eyeL=p[33], eyeR=p[263], irisL=p[468], irisR=p[473], nose=p[1];
  if(!eyeL||!eyeR||!irisL||!irisR||!nose)return;
  const left=(irisL.x-(p[33].x+p[133].x)/2)/Math.max(.001,Math.abs(p[133].x-p[33].x));
  const right=(irisR.x-(p[362].x+p[263].x)/2)/Math.max(.001,Math.abs(p[263].x-p[362].x));
  gazeX=(left+right)/2;
  const eyeMid=(p[159].y+p[386].y)/2; const pitch=(nose.y-eyeMid);
  headPitch=faceCalibrated?THREE.MathUtils.clamp((basePitch-pitch)*5.0,-.48,.48):0;
  const cats=r.faceBlendshapes?.[0]?.categories||[]; const jaw=cats.find(x=>x.categoryName==='jawOpen'); mouthOpen=jaw?jaw.score:0;
  if(faceCalibrated)statusEl.textContent=mouthOpen>.34?'WAJAH AKTIF · MAJU':'WAJAH AKTIF · BERHENTI';
}
function detectHand(){
  if(!landmarker||video.readyState<2)return;
  if(video.currentTime!==lastVideoTime){lastVideoTime=video.currentTime;const result=landmarker.detectForVideo(video,performance.now());const points=result.landmarks?.[0];drawLandmarks(points);
    if(points){const m=palmMetrics(points);smoothX+=(m.x-smoothX)*.22;const depth=(m.size-baseSize)/Math.max(baseSize,.001);smoothDepth+=(depth-smoothDepth)*.18;
      if(armGroups.length===2){for(let i=0;i<2;i++){const wrist=points[0];armGroups[i].rotation.x=THREE.MathUtils.clamp((wrist.y-.5)*.7,-.35,.35);armGroups[i].rotation.z=THREE.MathUtils.clamp((wrist.x-.5)*(i===0?-.45:.45),-.3,.3);}}
      if(!calibrated)statusEl.textContent='TANGAN TERDETEKSI · TEKAN KALIBRASI';else statusEl.textContent=`TRACKING AKTIF · ${Math.round(m.x*100)}%`;
    }else{handCtx.clearRect(0,0,handCanvas.width,handCanvas.height);statusEl.textContent='TANGAN TIDAK TERLIHAT';}
  }
}
function calibrate(){if(!faceLandmarker||video.readyState<2)return;const r=faceLandmarker.detectForVideo(video,performance.now()),p=r.faceLandmarks?.[0];if(!p){statusEl.textContent='WAJAH BELUM TERDETEKSI';helpEl.textContent='Posisikan wajah menghadap kamera dan coba lagi.';return;}const cats=r.faceBlendshapes?.[0]?.categories||[];const jaw=cats.find(x=>x.categoryName==='jawOpen');baseGaze=((p[468].x-(p[33].x+p[133].x)/2)/Math.max(.001,Math.abs(p[133].x-p[33].x))+(p[473].x-(p[362].x+p[263].x)/2)/Math.max(.001,Math.abs(p[263].x-p[362].x)))/2;basePitch=p[1].y-(p[159].y+p[386].y)/2;gazeX=baseGaze;headPitch=0;mouthOpen=jaw?.score||0;faceCalibrated=true;calibrated=false;statusEl.textContent='KALIBRASI WAJAH SELESAI';helpEl.textContent='Buka mulut untuk maju. Sambil mulut terbuka, lirik kiri/kanan untuk belok. Tutup mulut untuk berhenti. Anggukkan kepala untuk menggerakkan pandangan.';}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);detectHand();detectFace();updateMovement(dt);renderer.render(scene,camera);document.querySelector('#fps').textContent=`${Math.round(1/Math.max(dt,.001))} FPS · MOBILE`;}
document.querySelector('#cameraBtn').addEventListener('click',startCamera);
document.querySelector('#calibrateBtn').addEventListener('click',calibrate);
document.querySelector('#touchBtn').addEventListener('click',()=>{mode='touch';calibrated=false;document.querySelector('#touchPad').classList.remove('hidden');faceCalibrated=false;statusEl.textContent='MODE SENTUH AKTIF';helpEl.textContent='Gunakan tombol arah di kiri bawah untuk bergerak dan ↶ ↷ untuk melihat.';});
document.querySelectorAll('[data-move]').forEach(b=>{const key=b.dataset.move;const on=e=>{e.preventDefault();touch[key]=true;};const off=e=>{e.preventDefault();touch[key]=false;};b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);});
addEventListener('resize',()=>{if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
initWorld();animate();loading.style.display='none';
