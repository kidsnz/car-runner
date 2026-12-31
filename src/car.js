import * as THREE from 'three';

// 自分の車。車体・屋根・ホイールは別の部品（別の material）。前は -Z、大きさはメートル。
export function createCar() {
  const group = new THREE.Group();
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.55 });
  const paint = { body: mat('#fff'), roof: mat('#fff'), wheels: mat('#fff') };
  const glass = mat('#2b2f36'), tire = mat('#17181a');
  const head = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff3b30' });

  const chassis = new THREE.Group(); // 傾くのは車体だけ。タイヤは路面に残る
  group.add(chassis);
  const box = (w, h, d, x, y, z, m, parent = chassis) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  box(1.8, 0.55, 4.2, 0, 0.62, 0, paint.body);
  box(1.5, 0.42, 2.0, 0, 1.08, 0.25, glass);
  box(1.56, 0.12, 1.8, 0, 1.34, 0.3, paint.roof);
  for (const x of [-0.62, 0.62]) {
    box(0.4, 0.16, 0.06, x, 0.68, -2.11, head);
    box(0.4, 0.16, 0.06, x, 0.68, 2.11, tail);
  }

  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20).rotateZ(Math.PI / 2);
  const hubGeo = new THREE.BoxGeometry(0.28, 0.38, 0.38); // 四角いので回転が見える
  for (const x of [-0.84, 0.84]) for (const z of [-1.3, 1.3]) {
    const w = new THREE.Group();
    const t = new THREE.Mesh(tireGeo, tire);
    t.castShadow = true;
    w.add(t, new THREE.Mesh(hubGeo, paint.wheels));
    w.position.set(x, 0.36, z);
    group.add(w);
    wheels.push(w);
  }

  return {
    group,
    chassis,
    setPaint(p) { for (const k in paint) paint[k].color.set(p[k]); },
    roll(distance) { for (const w of wheels) w.rotation.x -= distance / 0.36; },
  };
}
