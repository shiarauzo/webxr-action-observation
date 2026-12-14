import * as THREE from "three";
import {
  CURSOR_RADIUS,
  RAY_LENGTH,
  SAMPLE_HZ,
  TARGET_RADIUS,
  TARGETS,
  TRAIL_MAX,
  TRAIL_SAMPLE_M,
  VIEW_DISTANCE,
  VIEW_DROP,
} from "../config";
import type { ExpertRecording, PoseSample, Sample, Vec3 } from "../types";
import { poseAt, stepAtTime } from "./expert";
import { makeGhostHand, makeTrail } from "./ghost";
import { layoutPlate } from "./wrap-text";

export type SceneMode =
  | "idle"
  | "ready"
  | "practice"
  | "observe"
  | "rest"
  | "test"
  | "record"
  | "replay";

export interface SceneHooks {
  onSelect: () => void;
  onFps: (fps: number) => void;
}

const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpFwd = new THREE.Vector3();
const mouseNdc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const depthPlane = new THREE.Plane();
const hitPoint = new THREE.Vector3();

export class XrScene {
  renderer!: THREE.WebGLRenderer;
  camera!: THREE.PerspectiveCamera;
  scene!: THREE.Scene;
  taskRoot!: THREE.Group;
  cursor!: THREE.Mesh;
  targets: THREE.Mesh[] = [];
  private ghost!: THREE.Group;
  private ghostTrail = makeTrail(TRAIL_MAX, 0x9fd4ff);
  private userTrail = makeTrail(TRAIL_MAX, 0xe8c36a);
  private hud!: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mesh: THREE.Mesh };
  private rayLine!: THREE.Line;
  private tip!: THREE.Mesh;
  private controllers: THREE.XRTargetRaySpace[] = [];
  private activeController: THREE.XRTargetRaySpace | null = null;
  private mode: SceneMode = "idle";
  private expert: ExpertRecording | null = null;
  private ghostClock = 0;
  private ghostPlaying = false;
  private ghostLoopsLeft = 0;
  private onGhostDone: (() => void) | null = null;
  private restUntil = 0;
  private onRestDone: (() => void) | null = null;
  private recording: PoseSample[] = [];
  private recordingOn = false;
  private recStart = 0;
  private lastSampleT = 0;
  samples: Sample[] = [];
  private lastCursor = new THREE.Vector3();
  private lastTrailP = new THREE.Vector3();
  private fpsEma = 72;
  private lastFrameT = 0;
  private hooks: SceneHooks;
  presenting = false;

  constructor(hooks: SceneHooks) {
    this.hooks = hooks;
  }

  mount(host: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0e12);

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.02, 30);
    this.camera.position.set(0, 1.34, 0.12);
    this.camera.lookAt(0, 1.28, -VIEW_DISTANCE);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const key = new THREE.DirectionalLight(0xffffff, 0.55);
    key.position.set(0.25, 1.5, 0.4);
    this.scene.add(key);

    const floor = new THREE.GridHelper(4, 16, 0x2a3344, 0x181e28);
    this.scene.add(floor);

    this.taskRoot = new THREE.Group();
    this.taskRoot.position.set(0, 1.28, -VIEW_DISTANCE);
    this.scene.add(this.taskRoot);

    const geom = new THREE.SphereGeometry(1, 20, 16);
    for (let i = 0; i < TARGETS.length; i += 1) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x6d7380,
        roughness: 0.5,
        metalness: 0.04,
        emissive: 0x000000,
        transparent: true,
        opacity: 0.55,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.scale.setScalar(TARGET_RADIUS);
      mesh.position.set(TARGETS[i]!.x, TARGETS[i]!.y, TARGETS[i]!.z);
      mesh.userData.index = i;
      this.taskRoot.add(mesh);
      this.targets.push(mesh);
    }

    this.cursor = new THREE.Mesh(
      new THREE.SphereGeometry(CURSOR_RADIUS, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x7ed0ff })
    );
    this.cursor.position.copy(this.taskRoot.position);
    this.scene.add(this.cursor);

    this.tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.01, 0.028, 10),
      new THREE.MeshBasicMaterial({ color: 0x7ed0ff })
    );
    this.tip.rotation.x = -Math.PI / 2;
    this.scene.add(this.tip);

    const rayGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -RAY_LENGTH),
    ]);
    this.rayLine = new THREE.Line(rayGeom, new THREE.LineBasicMaterial({ color: 0x7ed0ff }));
    this.scene.add(this.rayLine);

    this.ghost = makeGhostHand();
    this.taskRoot.add(this.ghost);
    this.taskRoot.add(this.ghostTrail.line);
    this.scene.add(this.userTrail.line);

    this.hud = makePlate(0.72, 0.2, 1536, 448);
    this.hud.mesh.position.set(0, 0.34, 0.06);
    this.taskRoot.add(this.hud.mesh);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType("local-floor");
    this.renderer.xr.setFoveation(1);
    host.appendChild(this.renderer.domElement);

    for (let i = 0; i < 2; i += 1) {
      const c = this.renderer.xr.getController(i);
      c.addEventListener("select", () => this.hooks.onSelect());
      c.addEventListener("connected", () => {
        if (!this.activeController) this.activeController = c;
      });
      this.scene.add(c);
      this.controllers.push(c);
    }

    this.renderer.xr.addEventListener("sessionstart", () => {
      this.presenting = true;
      this.renderer.setPixelRatio(1);
      window.setTimeout(() => this.recenter(), 100);
    });
    this.renderer.xr.addEventListener("sessionend", () => {
      this.presenting = false;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    });

    window.addEventListener("resize", () => this.resize());
    window.addEventListener("mousemove", (e) => this.onMouseMove(e));
    window.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    window.addEventListener("mousedown", (e) => this.onMouseDown(e));

    this.setTargetsVisible(false);
    this.showPlate([" "]);
    this.hud.mesh.visible = false;
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  recenter() {
    const cam = this.renderer.xr.getCamera();
    cam.updateMatrixWorld();
    cam.getWorldPosition(tmpPos);
    cam.getWorldQuaternion(tmpQuat);
    tmpFwd.set(0, 0, -1).applyQuaternion(tmpQuat);
    tmpFwd.y = 0;
    if (tmpFwd.lengthSq() < 1e-6) tmpFwd.set(0, 0, -1);
    tmpFwd.normalize();
    const pos = tmpPos.clone().addScaledVector(tmpFwd, VIEW_DISTANCE);
    pos.y = tmpPos.y + VIEW_DROP;
    this.taskRoot.position.copy(pos);
    const look = tmpPos.clone();
    look.y = pos.y;
    this.taskRoot.lookAt(look);
  }

  async enterXr() {
    if (!navigator.xr) throw new Error("WebXR no está disponible");
    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
    });
    await this.renderer.xr.setSession(session);
  }

  endXr(): Promise<void> {
    const s = this.renderer.xr.getSession();
    return s ? s.end() : Promise.resolve();
  }

  cursorWorld(): Vec3 {
    return { x: this.cursor.position.x, y: this.cursor.position.y, z: this.cursor.position.z };
  }

  targetWorld(index: number): Vec3 {
    tmpPos.copy(this.targets[index]!.position);
    this.taskRoot.localToWorld(tmpPos);
    return { x: tmpPos.x, y: tmpPos.y, z: tmpPos.z };
  }

  setMode(mode: SceneMode) {
    this.mode = mode;
    const showTargets = mode === "practice" || mode === "observe" || mode === "test" || mode === "record" || mode === "replay";
    this.setTargetsVisible(showTargets);
    this.ghost.visible = mode === "observe" || mode === "replay";
    this.ghostTrail.line.visible = this.ghost.visible;
    this.userTrail.line.visible = mode === "practice" || mode === "test" || mode === "record";
    if (mode !== "observe" && mode !== "replay") {
      this.ghostPlaying = false;
    }
  }

  setHighlight(index: number) {
    this.targets.forEach((mesh, i) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const active = i === index;
      mat.color.set(active ? 0xe8c36a : 0x6d7380);
      mat.emissive.set(active ? 0x4a3208 : 0x000000);
      mat.opacity = index < 0 ? 0.85 : active ? 1 : 0.42;
      mat.transparent = true;
    });
  }

  flash(index: number, ok: boolean) {
    const mesh = this.targets[index];
    if (!mesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.color.set(ok ? 0x3dcc73 : 0xe05a5a);
    mat.emissive.set(ok ? 0x0d5a24 : 0x5a1010);
  }

  setTargetsVisible(v: boolean) {
    this.targets.forEach((m) => {
      m.visible = v;
    });
  }

  showPlate(lines: string[], place: "top" | "center" = "top") {
    const { ctx, canvas, tex, mesh } = this.hud;
    layoutPlate(ctx, lines, {
      width: canvas.width,
      height: canvas.height,
      padding: 56,
      font: "44px system-ui, sans-serif",
      lineHeight: 60,
    });
    tex.needsUpdate = true;
    mesh.position.y = place === "center" ? 0.06 : 0.34;
    mesh.visible = true;
  }

  hidePlate() {
    this.hud.mesh.visible = false;
  }

  beginSampling() {
    this.samples = [];
    this.lastSampleT = 0;
    this.lastCursor.copy(this.cursor.position);
    this.lastTrailP.copy(this.cursor.position);
    this.userTrail.clear();
    this.userTrail.push(this.cursor.position);
  }

  sampleCursor(now: number) {
    const p = this.cursor.position;
    if (now - this.lastSampleT >= 1000 / SAMPLE_HZ) {
      this.samples.push({ t: now, x: p.x, y: p.y, z: p.z });
      this.lastSampleT = now;
    }
    if (p.distanceTo(this.lastTrailP) >= TRAIL_SAMPLE_M) {
      this.userTrail.push(p);
      this.lastTrailP.copy(p);
    }
  }

  playGhost(rec: ExpertRecording, loops: number, onDone: () => void) {
    this.expert = rec;
    this.ghostClock = 0;
    this.ghostLoopsLeft = loops;
    this.ghostPlaying = true;
    this.onGhostDone = onDone;
    this.ghost.visible = true;
    this.ghostTrail.clear();
    this.setMode(this.mode === "replay" ? "replay" : "observe");
  }

  stopGhost() {
    this.ghostPlaying = false;
    this.ghost.visible = false;
    this.ghostTrail.clear();
  }

  startRest(durationMs: number, onDone: () => void) {
    this.restUntil = performance.now() + durationMs;
    this.onRestDone = onDone;
    this.setMode("rest");
  }

  startRecording() {
    this.recording = [];
    this.recordingOn = true;
    this.recStart = performance.now();
    this.setMode("record");
    this.setHighlight(0);
  }

  stopRecording(): PoseSample[] {
    this.recordingOn = false;
    return this.recording;
  }

  private localCursor(): PoseSample {
    tmpPos.copy(this.cursor.position);
    this.taskRoot.worldToLocal(tmpPos);
    this.cursor.getWorldQuaternion(tmpQuat);
    const inv = this.taskRoot.quaternion.clone().invert();
    tmpQuat.premultiply(inv);
    return {
      t: Math.round(performance.now()),
      x: tmpPos.x,
      y: tmpPos.y,
      z: tmpPos.z,
      qx: tmpQuat.x,
      qy: tmpQuat.y,
      qz: tmpQuat.z,
      qw: tmpQuat.w,
    };
  }

  private tick(time: number) {
    const now = performance.now();
    const dt = this.lastFrameT ? now - this.lastFrameT : 16.67;
    this.lastFrameT = now;
    const inst = 1000 / Math.max(dt, 0.1);
    this.fpsEma = this.fpsEma * 0.9 + inst * 0.1;
    this.hooks.onFps(this.fpsEma);

    if (this.presenting) this.updateFromXr();
    this.rayLine.visible = this.presenting;
    this.tip.visible = this.presenting;

    if (this.mode === "practice" || this.mode === "test" || this.mode === "record") {
      this.sampleCursor(now);
    }

    if (this.recordingOn) {
      const pose = this.localCursor();
      pose.t = Math.round(now - this.recStart);
      const last = this.recording[this.recording.length - 1];
      if (!last || pose.t - last.t >= 1000 / 72 - 1) this.recording.push(pose);
    }

    if (this.ghostPlaying && this.expert) {
      this.ghostClock += dt;
      if (this.ghostClock >= this.expert.durationMs) {
        this.ghostLoopsLeft -= 1;
        this.ghostClock = 0;
        this.ghostTrail.clear();
        if (this.ghostLoopsLeft <= 0) {
          this.ghostPlaying = false;
          this.ghost.visible = false;
          this.onGhostDone?.();
        }
      }
      if (this.ghostPlaying && this.expert) {
        const pose = poseAt(this.expert, this.ghostClock);
        this.ghost.position.set(pose.x, pose.y, pose.z);
        this.ghost.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
        tmpPos.set(pose.x, pose.y, pose.z);
        this.ghostTrail.push(tmpPos);
        if (this.mode === "observe") this.setHighlight(stepAtTime(this.expert, this.ghostClock));
      }
    }

    if (this.mode === "rest" && this.onRestDone && now >= this.restUntil) {
      const done = this.onRestDone;
      this.onRestDone = null;
      done();
    }

    this.renderer.render(this.scene, this.camera);
    void time;
  }

  private updateFromXr() {
    let source = this.activeController;
    if (!source || source.position.lengthSq() === 0) {
      source = this.controllers.find((c) => c.visible) ?? this.controllers[0] ?? null;
    }
    if (!source) return;
    source.getWorldPosition(tmpPos);
    source.getWorldQuaternion(tmpQuat);
    this.cursor.position.copy(tmpPos);
    this.tip.position.copy(tmpPos);
    this.tip.quaternion.copy(tmpQuat);
    this.rayLine.position.copy(tmpPos);
    this.rayLine.quaternion.copy(tmpQuat);
    this.activeController = source;
  }

  private onMouseMove(event: MouseEvent) {
    if (this.presenting) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    mouseNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    depthPlane.setFromNormalAndCoplanarPoint(
      new THREE.Vector3(0, 0, 1).applyQuaternion(this.taskRoot.quaternion),
      this.cursor.position
    );
    raycaster.setFromCamera(mouseNdc, this.camera);
    if (raycaster.ray.intersectPlane(depthPlane, hitPoint)) {
      this.cursor.position.x = hitPoint.x;
      this.cursor.position.y = hitPoint.y;
    }
  }

  private onWheel(event: WheelEvent) {
    if (this.presenting) return;
    if (document.querySelector(".panel:not(.hidden)")) return;
    event.preventDefault();
    this.cursor.position.z = THREE.MathUtils.clamp(
      this.cursor.position.z - event.deltaY * 0.00045,
      this.taskRoot.position.z - 0.25,
      this.taskRoot.position.z + 0.35
    );
  }

  private onMouseDown(event: MouseEvent) {
    if (this.presenting || event.button !== 0) return;
    const panel = document.getElementById("panel");
    if (panel && !panel.classList.contains("hidden")) return;
    event.preventDefault();
    this.pickDesktop(event);
    this.hooks.onSelect();
  }

  private pickDesktop(event: MouseEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    mouseNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouseNdc, this.camera);
    const hits = raycaster.intersectObjects(this.targets.filter((m) => m.visible));
    if (hits[0]) this.cursor.position.copy(hits[0].point);
  }
}

function makePlate(widthM: number, heightM: number, wpx: number, hpx: number) {
  const canvas = document.createElement("canvas");
  canvas.width = wpx;
  canvas.height = hpx;
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(widthM, heightM),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  return { canvas, ctx, tex, mesh };
}
