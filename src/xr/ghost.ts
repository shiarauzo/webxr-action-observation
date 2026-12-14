import * as THREE from "three";

export function makeGhostHand(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xb7e0ff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.1, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.03;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.04, 10), mat);
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -0.04;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.004, 8, 16), mat);
  ring.position.z = 0.02;
  g.add(body, tip, ring);
  g.scale.setScalar(1.35);
  g.visible = false;
  return g;
}

export function makeTrail(maxPoints: number, color: number): {
  line: THREE.Line;
  positions: Float32Array;
  push: (p: THREE.Vector3) => void;
  clear: () => void;
} {
  const positions = new Float32Array(maxPoints * 3);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setDrawRange(0, 0);
  const line = new THREE.Line(
    geom,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 })
  );
  let count = 0;
  return {
    line,
    positions,
    push(p: THREE.Vector3) {
      if (count >= maxPoints) {
        positions.copyWithin(0, 3);
        count = maxPoints - 1;
      }
      const i = count * 3;
      positions[i] = p.x;
      positions[i + 1] = p.y;
      positions[i + 2] = p.z;
      count += 1;
      geom.setDrawRange(0, count);
      geom.attributes.position!.needsUpdate = true;
    },
    clear() {
      count = 0;
      geom.setDrawRange(0, 0);
      geom.attributes.position!.needsUpdate = true;
    },
  };
}
