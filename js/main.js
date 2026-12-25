import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { initV2 } from "./systems/v2.js";
import { MOOD, TREE, treeRadiusAt, setupSky, setupLights, makeCity, makeStreet, makeBigTree, glow, glowTexture } from "./systems/holiday.js";

let v2, bigTree;
const $ = (id) => document.getElementById(id);
const canvas = $("game-canvas");
const titleScreen = $("title-screen"), hud = $("hud"), pauseScreen = $("pause-screen"), secretScreen = $("secret-screen");
const loading = $("loading");

let scene, camera, renderer, clock;
let player, playerYaw = 0, pitch = -0.12, cameraMode = "third";
let running = false, paused = false, secretOpen = false;
let score = 0, hits = 0, ammo = 5, maxAmmo = 5;
let snowballs = [], targets = [], pickups = [], particles = [];
let move = {x:0,z:0}, keys = {};
let pointer = {down:false,x:0,y:0,lastX:0,lastY:0};
let ballGeo, ballMat;
let charge = 0, charging = false, toastTimer = 0;
const world = {radius:46};
const raycaster = new THREE.Raycaster();
const clockVec = new THREE.Vector3();
const loader = new GLTFLoader();
const musicTracks = [
  {title:"Season of Love",artist:"Gamma Skies · Victor Lundberg",src:"./assets/audio/season-of-love.mp3"},
  {title:"Oh Dandelion",artist:"Gamma Skies · Victor Lundberg",src:"./assets/audio/oh-dandelion.mp3"}
];
let currentMusicTrack = 0;

function mat(color, roughness=0.9, metalness=0) {
  return new THREE.MeshStandardMaterial({color,roughness,metalness});
}
function box(w,h,d,material,x,y,z,group=scene) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh); return mesh;
}
function cylinder(rt,rb,h,material,x,y,z,segments=10,group=scene) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),material);
  mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; group.add(mesh); return mesh;
}
function sphere(r,material,x,y,z,segments=14,group=scene) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r,segments,Math.max(8,segments-2)),material);
  mesh.position.set(x,y,z); mesh.castShadow=true; group.add(mesh); return mesh;
}
function makeTree(x,z,s=1) {
  const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(s); scene.add(g);
  cylinder(.12,.18,1.1,mat(0x604b3d),0,.55,0,8,g);
  for(let i=0;i<3;i++){
    const h=1.5-i*.12, r=.92-i*.19;
    const c=new THREE.Mesh(new THREE.ConeGeometry(r,h,9),mat(i===0?0x234b48:0x2d6258));
    c.position.y=1.05+i*.72;c.castShadow=true;c.receiveShadow=true;g.add(c);
    const snow=new THREE.Mesh(new THREE.ConeGeometry(r*.55,h*.48,9),mat(0xd6c9cc));
    snow.position.set(0,1.05+i*.72+h*.29,0);snow.castShadow=true;g.add(snow);
  }
  glow(g,0xffb45e,.5,.45,1.15,.55,.9);glow(g,0xffb45e,.5,-.38,1.85,.4,.9);glow(g,0xffb45e,.5,.1,2.55,.3,.9);
  return g;
}
function makeHouse(x,z,rotation=0,scale=1) {
  const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;g.scale.setScalar(scale);scene.add(g);
  const wall=mat(0x8b6655), roof=mat(0x344957), trim=mat(0xe9e1d1), dark=mat(0x28384a);
  box(5,3.1,4,wall,0,1.55,0,g);
  const roofMesh=new THREE.Mesh(new THREE.ConeGeometry(3.65,2.1,4),roof);
  roofMesh.rotation.y=Math.PI/4;roofMesh.position.set(0,4.05,0);roofMesh.scale.set(1,1,.86);roofMesh.castShadow=true;g.add(roofMesh);
  box(1.15,1.65,.12,dark,0,.95,2.06,g);
  glow(g,0xffa94d,2.2,-1.55,1.8,2.3,.45);glow(g,0xffa94d,2.2,1.55,1.8,2.3,.45);
  box(.68,.8,.14,new THREE.MeshBasicMaterial({color:0xffc978}),-1.55,1.8,2.07,g);
  box(.68,.8,.14,new THREE.MeshBasicMaterial({color:0xffc978}),1.55,1.8,2.07,g);
  box(.82,.12,.16,trim,-1.55,1.8,2.16,g);box(.12,.82,.16,trim,-1.55,1.8,2.16,g);
  box(.82,.12,.16,trim,1.55,1.8,2.16,g);box(.12,.82,.16,trim,1.55,1.8,2.16,g);
  box(5.2,.16,4.2,mat(0xf4f6f4),0,3.02,0,g);
  return g;
}
function makeSnowman(x,z,scale=1) {
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);scene.add(g);
  const snow=mat(0xf5f8f8), coal=mat(0x24313c), carrot=mat(0xd98548), scarf=mat(0x9b3e48);
  sphere(.65,snow,0,.68,0,16,g);sphere(.48,snow,0,1.55,0,16,g);
  sphere(.055,coal,-.16,1.68,.42,10,g);sphere(.055,coal,.16,1.68,.42,10,g);
  const nose=new THREE.Mesh(new THREE.ConeGeometry(.09,.42,8),carrot);nose.rotation.x=Math.PI/2;nose.position.set(0,1.52,.51);g.add(nose);
  for(let i=0;i<3;i++)sphere(.055,coal,0,1.08+i*.2,.61,8,g);
  cylinder(.43,.43,.13,scarf,0,1.23,0,12,g);
  cylinder(.36,.36,.12,coal,0,2.04,0,12,g);cylinder(.24,.24,.62,coal,0,2.36,0,12,g);
  return g;
}
function makeTarget(type,x,z,index) {
  const group=new THREE.Group();group.position.set(x,0,z);scene.add(group);
  const wood=mat(0x8a6245), gold=mat(0xe9c779), red=mat(0x9e4650), cream=mat(0xf3e8d3);
  if(type==="bell"){
    const bell=new THREE.Mesh(new THREE.SphereGeometry(.52,16,12,0,Math.PI*2,0,Math.PI*.78),gold);bell.position.y=1.5;bell.castShadow=true;group.add(bell);
    cylinder(.16,.16,.13,gold,0,1.12,0,12,group);cylinder(.055,.055,.35,wood,0,2.1,0,10,group);
  } else if(type==="gift"){
    box(1.1,1.1,1.1,red,0,.65,0,group);box(1.16,.16,1.16,gold,0,1.2,0,group);box(.16,1.2,1.16,gold,0,.65,0,group);
    const bow=sphere(.22,gold,-.2,1.42,0,10,group);bow.scale.set(1,.55,.6);const bow2=bow.clone();bow2.position.x=.2;group.add(bow2);
  } else {
    const board=box(1.55,1.8,.24,wood,0,1.45,0,group);
    cylinder(.65,.65,.15,cream,0,1.55,.18,24,group);
    cylinder(.43,.43,.17,red,0,1.55,.28,24,group);
    cylinder(.2,.2,.19,gold,0,1.55,.39,20,group);
  }
  group.userData={type,index,baseY:0,hit:false,phase:Math.random()*6};
  targets.push(group);
  return group;
}
function makePickup(x,z) {
  const g=new THREE.Group();g.position.set(x,.32,z);scene.add(g);
  sphere(.28,mat(0xf8ffff),0,0,0,12,g);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,6,22),mat(0x8bc7d4));ring.rotation.x=Math.PI/2;ring.position.y=-.15;g.add(ring);
  pickups.push(g);return g;
}
function createWorld() {
  scene=new THREE.Scene();setupSky(scene);setupLights(scene);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(220,220),mat(0xb9aaa8));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const path=new THREE.Mesh(new THREE.PlaneGeometry(8,66),mat(0x8d7a78));path.rotation.x=-Math.PI/2;path.position.set(0,.012,3);path.receiveShadow=true;scene.add(path);
  const plaza=new THREE.Mesh(new THREE.CircleGeometry(10,48),mat(0x9a8582));plaza.rotation.x=-Math.PI/2;plaza.position.set(TREE.x,.018,TREE.z);plaza.receiveShadow=true;scene.add(plaza);
  makeCity(scene);makeStreet(scene);
  // Trees frame the paths and fill the distant village.
  const treeSpots=[[-9,-6],[9,-8],[-20,-17],[-22,8],[-8,17],[7,19],[21,18],[22,-8],[-29,-10],[29,10],[-30,20],[30,-22],[-2,26],[4,-27]];
  treeSpots.forEach((p,i)=>makeTree(p[0],p[1],.8+(i%4)*.13));
  for(let i=0;i<22;i++){const a=Math.random()*Math.PI*2,r=29+Math.random()*9;makeTree(Math.cos(a)*r,Math.sin(a)*r,.8+Math.random()*.45);}
  // The big Christmas tree.
  bigTree=makeBigTree(scene);
  // Targets along the village square.
  makeTarget("bullseye",-5,-4,0);makeTarget("gift",5,-5,1);makeTarget("bell",-8,5,2);makeTarget("bullseye",8,7,3);makeTarget("gift",0,11,4);makeTarget("bell",13,0,5);
  makeSnowman(-4,3,.9);makeSnowman(4,4,.85);makeSnowman(-19,-4,.9);
  // Snowball collection piles.
  makePickup(-2,2);makePickup(3,-2);makePickup(-11,8);makePickup(11,10);makePickup(0,15);
  // Secret cabin: initially closed, opens when enough points are earned.
  const secret=makeHouse(0,31,Math.PI,1.1);secret.userData.secret=true;
  const door=box(1.35,2,.18,mat(0x6d4145),0,1,33.22);door.name="secretDoor";secret.userData.door=door;
  scene.userData.secretHouse=secret;
  // Snow particle field.
  const count=950, positions=new Float32Array(count*3);
  for(let i=0;i<count;i++){positions[i*3]=(Math.random()-.5)*90;positions[i*3+1]=Math.random()*24;positions[i*3+2]=(Math.random()-.5)*90;}
  const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(positions,3));
  const points=new THREE.Points(geo,new THREE.PointsMaterial({color:0xffe9d2,map:glowTexture(),size:.24,transparent:true,opacity:.75,depthWrite:false}));scene.add(points);particles.push(points);
}
function setupPlayer() {
  player=new THREE.Group();player.position.set(0,0,8);player.rotation.y=Math.PI;playerYaw=Math.PI;scene.add(player);
  const body=new THREE.Group();body.name="body";player.add(body);
  const coat=mat(0x7c424b), scarf=mat(0xe5c88e), skin=mat(0xe7b991), dark=mat(0x293746);
  sphere(.38,coat,0,1.05,0,14,body).scale.set(.9,1.25,.62);
  sphere(.25,skin,0,1.75,0,14,body);
  cylinder(.27,.27,.12,dark,0,1.99,0,12,body);
  cylinder(.19,.19,.38,dark,0,2.22,0,12,body);
  cylinder(.4,.4,.12,scarf,0,1.48,0,12,body);
  for(let side of [-1,1]){const arm=cylinder(.1,.12,.72,coat,side*.42,1.12,0,10,body);arm.rotation.z=side*.55;}
  player.userData.body=body;
}
function setupRenderer() {
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  renderer.setSize(window.innerWidth,window.innerHeight);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=MOOD.exposure;
  camera=new THREE.PerspectiveCamera(70,window.innerWidth/window.innerHeight,.1,420);
}
function keepOutOfTree(position,radius) {
  const dx=position.x-TREE.x,dz=position.z-TREE.z,d=Math.hypot(dx,dz);
  if(d<radius){const k=radius/(d||1);position.x=TREE.x+(d?dx*k:0);position.z=TREE.z+(d?dz*k:radius);}
}
function updateCamera(dt) {
  const target=new THREE.Vector3(player.position.x,1.55,player.position.z);
  const forward=new THREE.Vector3(Math.sin(playerYaw),0,Math.cos(playerYaw));
  if(cameraMode==="third"){
    // The closer you get to the big tree (and face it), the more the camera looks up at it.
    const tx=TREE.x-player.position.x,tz=TREE.z-player.position.z,d=Math.hypot(tx,tz);
    const facing=Math.max(0,(forward.x*tx+forward.z*tz)/(d||1));
    const awe=(1-THREE.MathUtils.smoothstep(d,10,44))*facing;
    const back=5.4+awe*3;
    const desired=target.clone().add(new THREE.Vector3(-forward.x*back,2.35-awe*.5,-forward.z*back));
    camera.position.lerp(desired,1-Math.pow(.001,dt));
    keepOutOfTree(camera.position,treeRadiusAt(camera.position.y)+.5);
    camera.lookAt(target.clone().add(new THREE.Vector3(0,.15+awe*3,0)));
    $("crosshair").style.opacity=".4";
  } else {
    camera.position.lerp(target.clone().add(new THREE.Vector3(0,.18,0)),1-Math.pow(.001,dt));
    camera.rotation.order="YXZ";camera.rotation.y=playerYaw+Math.PI;camera.rotation.x=pitch;
    $("crosshair").style.opacity="1";
  }
}
function showToast(message) {
  const t=$("toast");t.textContent=message;t.classList.add("show");toastTimer=2.1;
}
function updateHUD() {
  $("score").textContent=String(score).padStart(4,"0");
  $("ammo").textContent=String(ammo).padStart(2,"0");
  $("hits").textContent=hits;
  $("camera-button").textContent=cameraMode==="third"?"THIRD PERSON":"FIRST PERSON";
  
  
  $("throw-button").disabled=ammo<=0;
  $("mobile-throw").disabled=ammo<=0;
  $("objective-text").textContent=score>=80?"A secret has appeared beyond the village...":"Find a snow pile and collect snowballs";
}
function switchCamera(mode) {
  cameraMode=mode;
  if(player?.userData?.body) player.userData.body.visible = mode !== "first";
  updateHUD();
  showToast(mode==="first"?"FIRST-PERSON VIEW":"THIRD-PERSON VIEW");
}
function collectSnowballs() {
  // The cabin becomes interactable after the player earns enough points.
  if(v2.interact())return;
  if(score>=80 && player.position.distanceTo(new THREE.Vector3(0,0,31))<7){
    openSecret();
    return;
  }
  if(ammo>=maxAmmo){showToast("YOUR POCKETS ARE FULL!");return;}
  let nearest=null,dist=3.2;
  for(const p of pickups){const d=p.position.distanceTo(player.position);if(d<dist){nearest=p;dist=d;}}
  if(!nearest){showToast("NO SNOW PILE NEARBY");return;}
  const amount=Math.min(3,maxAmmo-ammo);ammo+=amount;scene.remove(nearest);pickups=pickups.filter(p=>p!==nearest);
  setTimeout(()=>{scene.add(nearest);pickups.push(nearest);},8000);
  updateHUD();showToast(`+${amount} SNOWBALL${amount>1?"S":""}`);
}
function throwSnowball() {
  if(!running||paused||secretOpen||ammo<=0)return;
  ammo--;updateHUD();v2.threw();
  const dir=new THREE.Vector3(Math.sin(playerYaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(playerYaw)*Math.cos(pitch)).normalize();
  const start=new THREE.Vector3(player.position.x,1.6,player.position.z).addScaledVector(dir,.8);
  ballGeo??=new THREE.SphereGeometry(.19,12,10);ballMat??=mat(0xf8ffff,.55);
  const mesh=new THREE.Mesh(ballGeo,ballMat);mesh.position.copy(start);scene.add(mesh);
  snowballs.push({mesh,velocity:dir.multiplyScalar(17+charge*7).add(new THREE.Vector3(0,2.5+charge*1.2,0)),life:3.2});
  charge=0;charging=false;
}
function hitTarget(target) {
  if(target.userData.hit)return;
  target.userData.hit=true;hits++;
  const type=target.userData.type;
  const points=type==="bell"?25:type==="gift"?20:15;
  score+=points;updateHUD();
  target.rotation.z=.18;target.position.y=.3;v2.targets(hits);
  showToast(type==="bell"?"DING! +25":"NICE SHOT! +"+points);
  if(score>=80&&!scene.userData.secretOpened){scene.userData.secretOpened=true;showToast("A SECRET DOOR HAS OPENED...");}
}
function updateSnowballs(dt) {
  for(let i=snowballs.length-1;i>=0;i--){
    const b=snowballs[i];b.velocity.y-=9.8*dt;b.mesh.position.addScaledVector(b.velocity,dt);b.life-=dt;
    let collided=v2.hit(b.mesh.position);
    for(const t of targets){if(collided||t.userData.hit)continue;const center=t.position.clone().add(new THREE.Vector3(0,1.35,0));if(b.mesh.position.distanceTo(center)<1.0){hitTarget(t);collided=true;break;}}
    if(b.mesh.position.y<.15||b.life<=0||collided){scene.remove(b.mesh);snowballs.splice(i,1);}
  }
}
function updateWorld(dt,time) {
  targets.forEach(t=>{if(t.userData.type==="bell"&&!t.userData.hit)t.rotation.z=Math.sin(time*2+t.userData.phase)*.06;});
  pickups.forEach(p=>{p.rotation.y+=dt*.9;p.position.y=.32+Math.sin(time*2+p.position.x)*.09;});
  for(const p of particles){const pos=p.geometry.attributes.position;for(let i=0;i<pos.count;i++){let y=pos.getY(i)-dt*(1.4+(i%5)*.18);if(y<0)y=24;pos.setY(i,y);pos.setX(i,pos.getX(i)+Math.sin(time+i)*dt*.12);}pos.needsUpdate=true;}
  bigTree.update(time);
  if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$("toast").classList.remove("show");}
  if(score>=80&&scene.userData.secretHouse&&!scene.userData.secretDoorOpen){
    scene.userData.secretDoorOpen=true;
    const door=scene.userData.secretHouse.userData.door;
    if(door)door.rotation.y=-Math.PI/2;
  }
}
function movePlayer(dt) {
  let forward=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-move.z;
  let sideways=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+move.x;
  const v=new THREE.Vector3(sideways,0,forward);
  if(v.lengthSq()>1)v.normalize();
  const f=new THREE.Vector3(Math.sin(playerYaw),0,Math.cos(playerYaw));
  const r=new THREE.Vector3(-Math.cos(playerYaw),0,Math.sin(playerYaw));
  const delta=f.multiplyScalar(v.z).add(r.multiplyScalar(v.x)).multiplyScalar(6*dt);
  player.position.add(delta);
  keepOutOfTree(player.position,TREE.radius-.4);
  player.position.x=THREE.MathUtils.clamp(player.position.x,-39,39);player.position.z=THREE.MathUtils.clamp(player.position.z,-39,39);
  if(v.lengthSq()>.01&&cameraMode==="third")player.rotation.y=Math.atan2(v.x,v.z)+playerYaw;
}
function animate() {
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.04),time=clock.elapsedTime;
  if(running&&!paused&&!secretOpen){movePlayer(dt);updateSnowballs(dt);updateWorld(dt,time);v2.update(dt,time);updateCamera(dt);}
  else if(player)updateCamera(dt);
  if(renderer&&scene&&camera)renderer.render(scene,camera);
}
function startGame() {
  // Browsers require a user gesture before background audio can start.
  startBackgroundMusic();
  titleScreen.classList.add("hidden");pauseScreen.classList.add("hidden");secretScreen.classList.add("hidden");
  hud.classList.remove("hidden");running=true;paused=false;secretOpen=false;
  score=0;hits=0;ammo=5;maxAmmo=5;player.position.set(0,0,8);playerYaw=Math.PI;player.rotation.y=Math.PI;pitch=-.12;
  snowballs.forEach(b=>scene.remove(b.mesh));snowballs=[];keys={};move.x=move.z=0;charge=0;
  targets.forEach(t=>{t.userData.hit=false;t.rotation.z=0;t.position.y=0;});
  scene.userData.secretOpened=scene.userData.secretDoorOpen=false;scene.userData.secretHouse.userData.door.rotation.y=0;
  v2.reset();$("pause-screen").querySelector(".modal-card").dataset.ready="";$("start-button").before($("music"));
  updateHUD();showToast(v2.welcome);
}
function togglePause(force) {
  if(!running||secretOpen)return;
  paused=force??!paused;if(paused){keys={};$("resume-button").before($("music"));}
  pauseScreen.classList.toggle("hidden",!paused);
}
function openSecret() {
  if(score<80){showToast("THE SECRET NEEDS 80 POINTS");return;}
  v2.cabin();secretOpen=true;secretScreen.classList.remove("hidden");
}
function setMusicTrack(index) {
  currentMusicTrack = (index + musicTracks.length) % musicTracks.length;
  const track = musicTracks[currentMusicTrack];
  const audio = $("background-music");
  $("music-track-name").textContent = track.title;
  audio.src = track.src;
  audio.load();
  $("music-status").textContent = `${track.artist} · local audio file`;
  $("music-toggle").textContent = "▶";
  $("music-toggle").setAttribute("aria-label", "Play music");
}
async function startBackgroundMusic() {
  const audio = $("background-music");
  if (!audio.src) setMusicTrack(currentMusicTrack);
  try {
    await audio.play();
    $("music-toggle").textContent = "Ⅱ";
    $("music-toggle").setAttribute("aria-label", "Pause music");
    $("music-status").textContent = `${musicTracks[currentMusicTrack].artist} · now playing`;
  } catch (err) {
    $("music-status").textContent = "Add MP3s to assets/audio/ — see README";
    console.info("Background music is not available yet:", err.message);
  }
}
function setupMusic() {
  const audio = $("background-music");
  audio.volume = Number($("music-volume").value);
  setMusicTrack(0);
  $("music-toggle").addEventListener("click", async () => {
    if (audio.paused) await startBackgroundMusic();
    else { audio.pause(); $("music-toggle").textContent = "▶"; $("music-toggle").setAttribute("aria-label", "Play music"); $("music-status").textContent = `${musicTracks[currentMusicTrack].artist} · paused`; }
  });
  $("music-track").addEventListener("click", async () => {
    const shouldPlay = !audio.paused;
    setMusicTrack(currentMusicTrack + 1);
    if (shouldPlay) await startBackgroundMusic();
  });
  $("music-volume").addEventListener("input", e => { audio.volume = Number(e.target.value); });
  audio.addEventListener("ended", () => { setMusicTrack(currentMusicTrack + 1); startBackgroundMusic(); });
  audio.addEventListener("error", () => {
    $("music-status").textContent = "Missing: add MP3s to assets/audio/ (see README)";
    $("music-toggle").textContent = "▶";
  });
}
function setupInput() {
  setupMusic();
  window.addEventListener("keydown",e=>{
    keys[e.code]=true;
    if(e.code==="Space"){e.preventDefault();charging=true;charge=Math.min(1,charge+.08);}
    if(e.code==="KeyE")collectSnowballs();
    if(e.code==="Escape")togglePause();
    if(e.code==="KeyC")switchCamera(cameraMode==="third"?"first":"third");
  });
  window.addEventListener("keyup",e=>{keys[e.code]=false;if(e.code==="Space")throwSnowball();});
  canvas.addEventListener("pointerdown",e=>{
    if(!running||paused||secretOpen)return;
    if(e.pointerType==="mouse"){pointer.down=true;pointer.lastX=e.clientX;pointer.lastY=e.clientY;canvas.setPointerCapture(e.pointerId);}
    else {pointer.down=true;pointer.lastX=e.clientX;pointer.lastY=e.clientY;}
  });
  canvas.addEventListener("pointermove",e=>{
    if(!pointer.down)return;
    const dx=e.clientX-pointer.lastX,dy=e.clientY-pointer.lastY;pointer.lastX=e.clientX;pointer.lastY=e.clientY;
    playerYaw-=dx*.004;pitch=THREE.MathUtils.clamp(pitch-dy*.003,-.9,.55);
  });
  canvas.addEventListener("pointerup",()=>{pointer.down=false;});
  $("joystick").addEventListener("pointerdown",e=>{e.preventDefault();$("joystick").setPointerCapture(e.pointerId);});
  $("joystick").addEventListener("pointermove",e=>{
    if(!e.buttons)return;const rect=$("joystick").getBoundingClientRect();const dx=e.clientX-(rect.left+rect.width/2),dy=e.clientY-(rect.top+rect.height/2);const len=Math.max(1,Math.hypot(dx,dy));const x=dx/Math.max(1,len/38),y=dy/Math.max(1,len/38);move.x=THREE.MathUtils.clamp(x,-1,1);move.z=THREE.MathUtils.clamp(-y,-1,1);$("joystick").querySelector(".joy-knob").style.transform=`translate(${move.x*27}px,${-move.z*27}px)`;
  });
  $("joystick").addEventListener("pointerup",()=>{move.x=0;move.z=0;$("joystick").querySelector(".joy-knob").style.transform="";});
  $("joystick").addEventListener("pointercancel",()=>{move.x=0;move.z=0;$("joystick").querySelector(".joy-knob").style.transform="";});
  $("start-button").addEventListener("click",startGame);
  document.querySelectorAll(".mode-choice").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".mode-choice").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");switchCamera(b.dataset.mode);}));
  $("camera-button").addEventListener("click",()=>switchCamera(cameraMode==="third"?"first":"third"));
  $("pickup-button").addEventListener("click",collectSnowballs);$("mobile-pickup").addEventListener("click",collectSnowballs);
  $("throw-button").addEventListener("pointerdown",()=>{charging=true;charge=.65;});$("throw-button").addEventListener("pointerup",throwSnowball);
  $("mobile-throw").addEventListener("pointerdown",()=>{charging=true;charge=.55;});$("mobile-throw").addEventListener("pointerup",throwSnowball);
  $("pause-button").addEventListener("click",()=>togglePause(true));$("resume-button").addEventListener("click",()=>togglePause(false));
  $("menu-button").addEventListener("click",()=>{running=false;paused=false;hud.classList.add("hidden");pauseScreen.classList.add("hidden");titleScreen.classList.remove("hidden");$("start-button").before($("music"));});
  $("close-secret").addEventListener("click",()=>{secretOpen=false;secretScreen.classList.add("hidden");});
  $("secret-message").textContent="Merry Christmas. I hope this little world makes you smile as much as you make me smile. Thank you for being my favourite person to share the world with. ❤️";
  // Walk up to the little cabin beyond the village and press E / Pick Up to open it.
  canvas.addEventListener("dblclick",()=>{if(score>=80 && player.position.distanceTo(new THREE.Vector3(0,0,31))<7)openSecret();});
  window.addEventListener("resize",()=>{if(!renderer)return;camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();renderer.setSize(window.innerWidth,window.innerHeight);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));});
}
async function tryLoadOptionalModels() {
  // Drop licensed .glb/.gltf files into assets/models and list their relative paths here.
  // Procedural village props remain as a reliable fallback if no external files are present.
  const optional = [];
  for(const path of optional){
    try{const gltf=await loader.loadAsync(path);scene.add(gltf.scene);}catch(err){console.warn("Optional model skipped:",path,err);}
  }
}
async function init() {
  try{
    setupRenderer();createWorld();setupPlayer();v2=initV2({THREE,scene,player,toast:showToast,block:b=>{secretOpen=b;keys={};},addAmmo:n=>{ammo=Math.min(maxAmmo,ammo+n);updateHUD();}});setupInput();window.game={v2,player,collect:collectSnowballs};clock=new THREE.Clock();
    await tryLoadOptionalModels();
    $("loading").classList.add("done");setTimeout(()=>$("loading").remove(),700);
    animate();
  }catch(err){
    console.error(err);$("loading").classList.add("done");$("error-message").classList.remove("hidden");
    $("error-message").textContent="The game could not start. Please use a modern browser and run it through a local web server (not by double-clicking index.html). "+err.message;
  }
}
init();
