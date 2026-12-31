import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createLion } from './lion.js';

// ライオンを回して見るページ。?yaw=度&pitch=度&dist=距離 で、その角度に止める（写真と比べる用）
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true, preserveDrawingBuffer: params.has('yaw') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9cdd2');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight('#fff1dc', 2.2);
sun.position.set(-1.1, 4.8, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.9, bottom: -1.4, near: 1, far: 9 });
sun.shadow.normalBias = 0.012; sun.shadow.radius = 5;
scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 }));
floor.receiveShadow = true;
scene.add(floor, createLion());

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.86, 0);
controls.enableDamping = true; controls.enablePan = false;
controls.minDistance = 1.8; controls.maxDistance = 9; controls.maxPolarAngle = Math.PI * 0.56;
controls.autoRotate = !params.has('yaw') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 1.6;
controls.addEventListener('start', () => { controls.autoRotate = false; document.body.classList.add('used'); });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
const yaw = THREE.MathUtils.degToRad(+(params.get('yaw') ?? 28)), pitch = THREE.MathUtils.degToRad(+(params.get('pitch') ?? 12));
const far = +(params.get('dist') ?? Math.max(4.6, 3.6 / camera.aspect));
camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(far).add(controls.target);
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
