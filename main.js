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
let faceCalibrated=false, baseHeadYaw=0, basePitch=0, headYaw=0, headPitch=0, mouthOpen=0, faceSeen=false, lastFaceDetect=0, faceStatusTimer=0;
let armGroups=[], latestFacePoints=null, latestHandPoints=null;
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
  else if(faceCalibrated && faceSeen){forward=mouthOpen>.30?1:0;const targetYaw=THREE.MathUtils.clamp((headYaw-baseHeadYaw)*2.2,-.85,.85);yaw=THREE.MathUtils.damp(yaw,targetYaw,5,dt);}
  else if(calibrated){side=THREE.MathUtils.clamp((smoothX-baseX)*3.8,-1,1);forward=THREE.MathUtils.clamp(smoothDepth*3.4,-1,1);}
  const dir=new THREE.Vector3(side,0,-forward); if(dir.length()>1)dir.normalize();
  dir.applyAxisAngle(new THREE.Vector3(0,1,0),yaw); player.position.addScaledVector(dir,speed*dt);
  if(mode==='touch'){if(touch.lookLeft)yaw+=dt*1.4;if(touch.lookRight)yaw-=dt*1.4;}
  player.position.x=THREE.MathUtils.clamp(player.position.x,-28,28); player.position.z=THREE.MathUtils.clamp(player.position.z,-78,8); player.rotation.y=yaw;camera.rotation.x=THREE.MathUtils.clamp(headPitch,-.55,.55);
}
function drawLandmarks(points){
  const w=handCanvas.width=video.videoWidth||320, h=handCanvas.height=video.videoHeight||240; if(!points)return;
  handCtx.fillStyle='#bda5ff'; for(const p of points){handCtx.beginPath();handCtx.arc(p.x*w,p.y*h,Math.max(2,w*.006),0,Math.PI*2);handCtx.fill();}
  handCtx.strokeStyle='#bda5ff';handCtx.lineWidth=2;
  const links=[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  for(const [a,b] of links){handCtx.beginPath();handCtx.moveTo(points[a].x*w,points[a].y*h);handCtx.lineTo(points[b].x*w,points[b].y*h);handCtx.stroke();}
}
function palmMetrics(p){const dx=p[5].x-p[17].x,dy=p[5].y-p[17].y;return {x:(p[0].x+p[5].x+p[17].x)/3,size:Math.hypot(dx,dy)};}
async function startCamera(){
  const button=document.querySelector('#cameraBtn');
  if(button){button.disabled=true;button.textContent='MEMBUKA KAMERA...';}
  try{
    if(!window.isSecureContext)throw new Error('Situs belum dianggap aman. Buka melalui HTTPS.');
    if(!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia!=='function')throw new Error('Browser tidak menyediakan akses kamera. Buka link langsung di Chrome.');
    if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;}
    video.pause();video.srcObject=null;video.muted=true;video.playsInline=true;
    statusEl.textContent='MEMINTA IZIN KAMERA...';
    try{cameraStream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}});}
    catch(firstError){console.warn('Mencoba pengaturan kamera dasar:',firstError);cameraStream=await navigator.mediaDevices.getUserMedia({audio:false,video:true});}
    video.srcObject=cameraStream;
    if(video.readyState<1){
      await new Promise((resolve,reject)=>{
        let timer;
        const cleanup=()=>{clearTimeout(timer);video.removeEventListener('loadedmetadata',ready);video.removeEventListener('error',failed);};
        const ready=()=>{cleanup();resolve();},failed=()=>{cleanup();reject(new Error('Video gagal membaca kamera.'));};
        video.addEventListener('loadedmetadata',ready,{once:true});video.addEventListener('error',failed,{once:true});
        timer=setTimeout(()=>{cleanup();reject(new Error('Kamera tersambung tetapi gambar tidak muncul. Tutup aplikasi lain yang memakai kamera.'));},12000);
        if(video.readyState>=1)ready();
      });
    }
    await video.play();
    statusEl.textContent='KAMERA AKTIF · MEMUAT PELACAK...';
    helpEl.textContent='Kamera sudah menyala. Sedang memuat deteksi wajah dan tangan.';
  }catch(e){
    if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;}
    const reason=({NotAllowedError:'Izin kamera ditolak. Izinkan kamera untuk situs ini di pengaturan situs Chrome.',NotFoundError:'Kamera tidak ditemukan.',NotReadableError:'Kamera sedang dipakai aplikasi lain. Tutup Kamera/WhatsApp/Meet.',OverconstrainedError:'Pengaturan kamera tidak didukung.',SecurityError:'Akses kamera diblokir browser.'})[e.name]||e.message||'Kesalahan tidak diketahui';
    statusEl.textContent='KAMERA GAGAL DIAKTIFKAN';
    helpEl.textContent=(e.name||'Error')+': '+reason;
    console.error('Camera startup error:',e);
    if(button){button.disabled=false;button.textContent='AKTIFKAN KAMERA';}
    return;
  }
  try{
    const vision=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    faceLandmarker=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true});
    statusEl.textContent='KAMERA + DETEKSI WAJAH AKTIF';
    helpEl.textContent='Hadapkan wajah ke kamera. Tekan KALIBRASI WAJAH saat kepala lurus.';
  }catch(e){
    faceLandmarker=null;statusEl.textContent='KAMERA AKTIF · MODEL WAJAH GAGAL';
    helpEl.textContent='Kamera menyala, tetapi model wajah gagal dimuat: '+e.message+'. Coba jaringan lain.';
    console.error('Face model error:',e);
  }
  try{
    const vision=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
    landmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numHands:1});
  }catch(e){landmarker=null;console.warn('Hand model unavailable:',e);}
  mode='face';calibrated=false;faceCalibrated=false;
  document.querySelector('#calibrateBtn').disabled=!faceLandmarker;
  if(!faceLandmarker)statusEl.textContent='KAMERA AKTIF · DETEKSI WAJAH BELUM SIAP';
  if(button){button.disabled=false;button.textContent='KAMERA AKTIF';}
}
function drawFace(points){
  const w=handCanvas.width=video.videoWidth||320,h=handCanvas.height=video.videoHeight||240;
  if(!points)return;
  const outline=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109,10];
  handCtx.save();handCtx.strokeStyle='#63f5d0';handCtx.lineWidth=Math.max(2,w*.006);handCtx.fillStyle='#63f5d0';
  handCtx.beginPath();outline.forEach((id,i)=>{const q=points[id];if(!q)return;const x=q.x*w,y=q.y*h;i?handCtx.lineTo(x,y):handCtx.moveTo(x,y);});handCtx.stroke();
  [1,33,263,61,291,13,14,152].forEach(id=>{const q=points[id];if(q){handCtx.beginPath();handCtx.arc(q.x*w,q.y*h,Math.max(2,w*.009),0,Math.PI*2);handCtx.fill();}});
  handCtx.restore();
}
function detectFace(){
  if(!faceLandmarker||video.readyState<2)return;
  const now=performance.now();if(now-lastFaceDetect<75)return;lastFaceDetect=now;
  const r=faceLandmarker.detectForVideo(video,now),p=r.faceLandmarks?.[0];
  if(!p){faceSeen=false;mouthOpen=0;if(faceCalibrated&&now-faceStatusTimer>500){statusEl.textContent='WAJAH TIDAK TERDETEKSI · HADAPKAN WAJAH';faceStatusTimer=now;}return;}
  faceSeen=true;latestFacePoints=p;
  const nose=p[1],leftEye=p[33],rightEye=p[263],eyeMidX=(leftEye.x+rightEye.x)/2,eyeWidth=Math.max(.001,Math.abs(rightEye.x-leftEye.x));
  const yawMetric=(nose.x-eyeMidX)/eyeWidth;
  const eyeMidY=(p[159].y+p[386].y)/2,pitchMetric=(nose.y-eyeMidY)/eyeWidth;
  if(faceCalibrated){headYaw=THREE.MathUtils.damp(headYaw,yawMetric,.35,.075);headPitch=THREE.MathUtils.clamp((basePitch-pitchMetric)*3.2,-.55,.55);}
  const cats=r.faceBlendshapes?.[0]?.categories||[],jaw=cats.find(x=>x.categoryName==='jawOpen');mouthOpen=jaw?jaw.score:0;
  if(now-faceStatusTimer>250){statusEl.textContent=faceCalibrated?(mouthOpen>.30?'WAJAH TERDETEKSI · MAJU':'WAJAH TERDETEKSI · BERHENTI'):'WAJAH TERDETEKSI · TEKAN KALIBRASI WAJAH';faceStatusTimer=now;}
}
function detectHand(){
  if(!landmarker||video.readyState<2)return;
  if(video.currentTime!==lastVideoTime){lastVideoTime=video.currentTime;const result=landmarker.detectForVideo(video,performance.now());const points=result.landmarks?.[0];latestHandPoints=points||null;
    if(points){const m=palmMetrics(points);smoothX+=(m.x-smoothX)*.22;const depth=(m.size-baseSize)/Math.max(baseSize,.001);smoothDepth+=(depth-smoothDepth)*.18;
      if(armGroups.length===2){for(let i=0;i<2;i++){const wrist=points[0];armGroups[i].rotation.x=THREE.MathUtils.clamp((wrist.y-.5)*.7,-.35,.35);armGroups[i].rotation.z=THREE.MathUtils.clamp((wrist.x-.5)*(i===0?-.45:.45),-.3,.3);}}
      if(!faceCalibrated && mode!=='face')statusEl.textContent='TANGAN TERDETEKSI · TEKAN KALIBRASI';
    }else{latestHandPoints=null;}
  }
}
function calibrate(){if(!faceLandmarker||video.readyState<2)return;const r=faceLandmarker.detectForVideo(video,performance.now()),p=r.faceLandmarks?.[0];if(!p){statusEl.textContent='WAJAH BELUM TERDETEKSI';helpEl.textContent='Pastikan wajah terlihat utuh, cukup cahaya, lalu coba lagi.';return;}const eyeMidX=(p[33].x+p[263].x)/2,eyeWidth=Math.max(.001,Math.abs(p[263].x-p[33].x));baseHeadYaw=(p[1].x-eyeMidX)/eyeWidth;basePitch=(p[1].y-(p[159].y+p[386].y)/2)/eyeWidth;headYaw=baseHeadYaw;headPitch=0;faceCalibrated=true;calibrated=false;mode='face';statusEl.textContent='KALIBRASI WAJAH SELESAI';helpEl.textContent='Buka mulut untuk maju. Menolehkan kepala kiri/kanan untuk mengarahkan karakter. Mulut tertutup = berhenti. Menunduk/mendongak = pandangan ikut bergerak.';}
function drawTrackingOverlay(){const w=handCanvas.width=video.videoWidth||320,h=handCanvas.height=video.videoHeight||240;handCtx.clearRect(0,0,w,h);if(latestFacePoints)drawFace(latestFacePoints);if(latestHandPoints)drawLandmarks(latestHandPoints);}
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);detectHand();detectFace();drawTrackingOverlay();updateMovement(dt);renderer.render(scene,camera);document.querySelector('#fps').textContent=`${Math.round(1/Math.max(dt,.001))} FPS · MOBILE`;}
document.querySelector('#cameraBtn').addEventListener('click',startCamera);
document.querySelector('#calibrateBtn').addEventListener('click',calibrate);
document.querySelector('#touchBtn').addEventListener('click',()=>{mode='touch';calibrated=false;document.querySelector('#touchPad').classList.remove('hidden');faceCalibrated=false;statusEl.textContent='MODE SENTUH AKTIF';helpEl.textContent='Gunakan tombol arah di kiri bawah untuk bergerak dan ↶ ↷ untuk melihat.';});
document.querySelectorAll('[data-move]').forEach(b=>{const key=b.dataset.move;const on=e=>{e.preventDefault();touch[key]=true;};const off=e=>{e.preventDefault();touch[key]=false;};b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);});
addEventListener('resize',()=>{if(!camera||!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
initWorld();animate();loading.style.display='none';
