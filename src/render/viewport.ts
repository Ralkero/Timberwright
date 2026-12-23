/**
 * The 3D viewport. Imperative Three.js, driven by the store but never by React re-renders.
 *
 * Performance design:
 *  - Untouched rectangular stock (most pieces) → ONE instanced mesh of a unit cube.
 *  - Untouched round stock → ONE instanced mesh of a unit cylinder.
 *  - Machined pieces → merged into ONE mesh (their solids are cached per distinct shape).
 *  - All edges → ONE line-segment buffer.
 *  So a project of any size draws in roughly a dozen draw calls.
 *  - Nothing is drawn unless something changed (render on demand).
 *  - Picking is done on the construction model (ray vs. oriented boxes), not on GPU meshes.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { anchorPoint } from '../core/commands/commands';
import { frameToMat4, toWorld, v, type Frame, type Vec3 } from '../core/math';
import { materialById } from '../core/lumber/library';
import type { Component, ComponentKind, Verification } from '../core/model/types';
import { boxCorners, localBounds } from '../core/geometry/bounds';
import { evaluate, geometryKey, lastEvalMs, solidCacheSize, stockMesh, totalEvals, type MeshData } from '../core/geometry/solid';
import { resolveRef } from '../core/geometry/reference';
import { formatLength } from '../core/units/length';
import { run, useApp, type AppState, type DisplayMode, type GraphicsPreset, type SnapInfo } from '../state/store';
import { buildRefSnapData, componentSnaps, pickComponent, referenceSnaps, type PickEntry, type Ray, type RefSnapData, type SnapCandidate } from './snap';

export type ViewPreset = 'overall' | 'overhead' | 'front' | 'rear' | 'left' | 'right' | 'underneath' | 'isometric' | 'framing';

export interface ViewStats {
  fps: number; frameMs: number; drawCalls: number; triangles: number; visible: number; total: number; inView: number;
  regenMs: number; syncMs: number; geometries: number; solidsCached: number; solidEvals: number; jsHeapMb: number | null;
  preset: GraphicsPreset; pixelRatio: number; renderer: string; rendering: boolean;
}

const KIND_COLORS: Record<ComponentKind, string> = {
  lumber: '#c9a66b', post: '#7a5c36', beam: '#b5562b', joist: '#d39a3d', rim: '#9c6b2f', blocking: '#e0b96a', decking: '#8fae7e',
  rail: '#5d7fa3', baluster: '#2e3338', stair: '#a07cc5', footing: '#a9a9a4', generic: '#b8b8b8',
};
const VERIFY_COLORS: Record<Verification, string> = {
  'field-verified': '#3f9b54', 'owner-specified': '#3d7fc4', proposed: '#c9a66b', estimated: '#e0a12e', conflicting: '#d2452f', unknown: '#9b59b6',
};
const SELECT = new THREE.Color('#ff7a00');

export function webgl2Available(): boolean {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; }
}
export function detectRenderer(): { name: string; software: boolean; weak: boolean } {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return { name: 'none', software: false, weak: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const software = /swiftshader|llvmpipe|software|basic render/i.test(name);
    const weak = software || /intel.*(hd graphics|uhd|iris)|mali|adreno|powervr/i.test(name);
    return { name, software, weak };
  } catch { return { name: 'unknown', software: false, weak: true }; }
}

function hash01(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; }

interface Entry extends PickEntry { transparent: boolean; color: THREE.Color; slot: { batch: 'box' | 'round' | 'merged'; index: number; count?: number; transparent: boolean } | null }

export class Viewport {
  readonly dom: HTMLDivElement;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private persp = new THREE.PerspectiveCamera(40, 1, 1, 20000);
  private orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -20000, 40000);
  private camera: THREE.Camera = this.persp;
  private controls!: OrbitControls;
  private overlay: HTMLDivElement;
  private compass: SVGSVGElement;
  private snapMarker: HTMLDivElement;
  private labels = new Map<string, HTMLDivElement>();

  private entries: Entry[] = [];
  private byId = new Map<string, Entry>();
  private refData: RefSnapData[] = [];
  private total = 0;

  private matOpaque = new THREE.MeshLambertMaterial({ color: 0xffffff });
  private matTrans = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false });
  private matMerged = new THREE.MeshLambertMaterial({ vertexColors: true });
  private matMergedTrans = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthWrite: false });
  private unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
  private unitRound = new THREE.CylinderGeometry(0.5, 0.5, 1, 20).rotateZ(-Math.PI / 2).translate(0.5, 0.5, 0.5);
  private modelGroup = new THREE.Group();
  private edgeLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x3a2f24, transparent: true, opacity: 0.55 }));
  private selLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xff7a00, depthTest: false, transparent: true }));
  /** Temporary guide outline drawn by the tutorial. Never touches materials, selection or project data. */
  private guideLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x00d0ff, depthTest: false, transparent: true }));
  private guideIds: string[] = [];
  private frameListeners = new Set<() => void>();
  private camAnim = 0;
  private hoverLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x00a2c7, depthTest: false, transparent: true }));
  private refLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.9 }));
  private measureLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xc2185b, depthTest: false, transparent: true }));
  private previewGroup = new THREE.Group();
  private grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x7c8a76, transparent: true, opacity: 0.35 }));
  private ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xcfd6c4 }));
  private sun = new THREE.DirectionalLight(0xffffff, 1.9);
  private sectionPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  private edgeCache = new Map<string, Float32Array>();
  private modelBox = new THREE.Box3();

  private needsRender = true;
  private raf = 0;
  private disposed = false;
  private unsub: (() => void)[] = [];
  private frameTimes: number[] = [];
  private lastFrameAt = 0;
  private lastSyncMs = 0;
  private lastRegenMs = 0;
  private lastInfo = { calls: 0, triangles: 0 };
  private pixelRatio = 1;
  private baseRatio = 1;
  private interacting = false;
  private idleTimer = 0;
  private rendererName = '';
  private hoverId: string | null = null;
  private measurePts: Vec3[] = [];
  private tempLabel: { text: string; at: Vec3 } | null = null;
  private drag: { start: Vec3; ids: string[]; delta: Vec3; snap?: SnapCandidate } | null = null;
  private down: { x: number; y: number; button: number } | null = null;
  onStats: ((s: ViewStats) => void) | null = null;

  constructor(private container: HTMLElement) {
    this.dom = document.createElement('div');
    this.dom.className = 'vp-root';
    container.appendChild(this.dom);
    this.overlay = document.createElement('div');
    this.overlay.className = 'vp-overlay';
    this.snapMarker = document.createElement('div');
    this.snapMarker.className = 'vp-snap';
    this.snapMarker.style.display = 'none';
    this.overlay.appendChild(this.snapMarker);
    this.compass = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.compass.setAttribute('class', 'vp-compass');
    this.compass.setAttribute('viewBox', '-50 -50 100 100');
    this.compass.setAttribute('aria-label', 'Orientation indicator'); this.compass.setAttribute('data-testid', 'compass');

    this.persp.up.set(0, 0, 1); this.orthoCam.up.set(0, 0, 1);
    this.persp.position.set(-200, -300, 200);
    this.scene.background = new THREE.Color('#e9eef2');
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9a917f, 1.25));
    this.sun.position.set(-300, -500, 800);
    this.scene.add(this.sun, this.sun.target);
    this.ground.position.z = -0.03; this.ground.scale.set(6000, 6000, 1); this.ground.receiveShadow = true;
    this.guideLines.renderOrder = 11; this.guideLines.frustumCulled = false;
    for (const l of [this.selLines, this.hoverLines, this.refLines, this.measureLines]) { l.renderOrder = 10; l.frustumCulled = false; }
    this.edgeLines.frustumCulled = false;
    this.scene.add(this.ground, this.grid, this.modelGroup, this.edgeLines, this.refLines, this.previewGroup, this.hoverLines, this.selLines, this.guideLines, this.measureLines);

    const st = useApp.getState();
    this.createRenderer(st.graphics);
    this.dom.appendChild(this.overlay);
    this.dom.appendChild(this.compass);
    this.sync(st);
    this.view('overall', false);

    let prev = st;
    this.unsub.push(useApp.subscribe((s) => {
      const p = prev; prev = s;
      if (s.graphics !== p.graphics) { this.createRenderer(s.graphics); this.applySection(s); }
      if (s.ortho !== p.ortho) this.setOrtho(s.ortho);
      if (s.project.components !== p.project.components || s.project.layers !== p.project.layers || s.project.assemblies !== p.project.assemblies || s.displayMode !== p.displayMode || s.isolate !== p.isolate || s.kernelReady !== p.kernelReady) this.sync(s);
      else if (s.selection !== p.selection || s.highlight !== p.highlight) this.syncSelection(s);
      if (s.project.references !== p.project.references || s.selectedRef !== p.selectedRef || s.project.layers !== p.project.layers) this.syncRefs(s);
      if (s.project.settings !== p.project.settings || s.project.components !== p.project.components) this.syncGrid(s);
      if (s.project.pinned !== p.project.pinned || s.project.components !== p.project.components) this.syncMeasures();
      if (s.section !== p.section) this.applySection(s);
      if (s.pick !== p.pick && !s.pick) { this.snapMarker.style.display = 'none'; }
      this.invalidate();
    }));
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.unsub.push(() => ro.disconnect());
    this.syncRefs(st); this.syncGrid(st); this.syncMeasures();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ───────────────────────── renderer / camera ─────────────────────────
  private createRenderer(preset: GraphicsPreset) {
    const old = this.renderer;
    const target = this.controls ? this.controls.target.clone() : new THREE.Vector3();
    if (old) { this.controls.dispose(); old.dispose(); old.forceContextLoss(); old.domElement.remove(); }
    const r = new THREE.WebGLRenderer({ antialias: preset !== 'performance', powerPreference: 'default', alpha: false, preserveDrawingBuffer: false });
    this.rendererName = detectRenderer().name;
    const dpr = window.devicePixelRatio || 1;
    this.baseRatio = preset === 'performance' ? Math.min(dpr, 1) * 0.8 : preset === 'balanced' ? Math.min(dpr, 1.25) : Math.min(dpr, 2);
    this.pixelRatio = this.baseRatio;
    r.setPixelRatio(this.pixelRatio);
    r.shadowMap.enabled = preset === 'high';
    r.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = preset === 'high';
    if (preset === 'high') {
      this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera; c.left = -700; c.right = 700; c.top = 700; c.bottom = -700; c.near = 10; c.far = 3000; c.updateProjectionMatrix();
      this.sun.shadow.bias = -0.0008;
    }
    r.domElement.className = 'vp-canvas';
    r.domElement.tabIndex = 0;
    this.dom.insertBefore(r.domElement, this.dom.firstChild);
    this.renderer = r;
    this.controls = new OrbitControls(this.camera as THREE.PerspectiveCamera, r.domElement);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = true;
    this.controls.rotateSpeed = 0.7;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.controls.target.copy(target);
    this.controls.addEventListener('change', () => { this.noteInteraction(); this.invalidate(); });
    this.bindPointer(r.domElement);
    this.resize();
    for (const m of this.modelGroup.children) { (m as THREE.Mesh).castShadow = preset === 'high'; (m as THREE.Mesh).receiveShadow = preset === 'high'; }
    this.invalidate();
  }
  private resize() {
    const w = Math.max(50, this.container.clientWidth), h = Math.max(50, this.container.clientHeight);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, true);
    this.persp.aspect = w / h; this.persp.updateProjectionMatrix();
    this.updateOrthoFrustum();
    this.invalidate();
  }
  private updateOrthoFrustum() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    const dist = this.camera.position.distanceTo(this.controls.target);
    const half = (this.camera === this.orthoCam ? this.orthoHalf : dist * Math.tan((this.persp.fov * Math.PI) / 360));
    this.orthoHalf = half;
    this.orthoCam.top = half; this.orthoCam.bottom = -half; this.orthoCam.left = (-half * w) / h; this.orthoCam.right = (half * w) / h;
    this.orthoCam.updateProjectionMatrix();
  }
  private orthoHalf = 200;
  private setOrtho(on: boolean) {
    const from = this.camera, to = on ? this.orthoCam : this.persp;
    if (from === to) return;
    const dist = from.position.distanceTo(this.controls.target);
    if (on) { this.orthoHalf = dist * Math.tan((this.persp.fov * Math.PI) / 360); this.orthoCam.zoom = 1; }
    else {
      // keep the apparent size when going back to perspective
      const want = this.orthoHalf / this.orthoCam.zoom / Math.tan((this.persp.fov * Math.PI) / 360);
      const dir = from.position.clone().sub(this.controls.target).normalize();
      from.position.copy(this.controls.target).addScaledVector(dir, want);
    }
    to.position.copy(from.position); to.quaternion.copy(from.quaternion);
    this.camera = to;
    this.controls.object = to as THREE.PerspectiveCamera;
    this.camera = to;
    this.updateOrthoFrustum();
    this.controls.update();
    this.invalidate();
  }

  /** One-click views. In every view the model's −X (pool side of the sample) is on the left where that makes sense. */
  view(preset: ViewPreset, animate = true) {
    void animate;
    cancelAnimationFrame(this.camAnim);
    const st = useApp.getState();
    if (preset === 'framing') { if (st.displayMode !== 'framing') st.set({ displayMode: 'framing' }); preset = 'overall'; }
    const box = this.visibleBox();
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const radius = Math.max(24, size.length() / 2);
    const dirs: Record<Exclude<ViewPreset, 'framing'>, [number, number, number]> = {
      overall: [-0.42, -1, 0.62], overhead: [0, -0.0001, 1], front: [0, -1, 0.0001], rear: [0, 1, 0.0001], left: [-1, 0, 0.0001], right: [1, 0, 0.0001],
      underneath: [-0.3, -0.75, -0.6], isometric: [-1, -1, 0.82],
    };
    const d = new THREE.Vector3(...dirs[preset]).normalize();
    const fit = radius / Math.sin((this.persp.fov * Math.PI) / 360) * 0.8;
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(d, fit);
    if (this.camera === this.orthoCam) { this.orthoHalf = radius * 1.05; this.orthoCam.zoom = 1; }
    this.camera.up.set(0, 0, 1);
    this.camera.lookAt(c);
    this.updateOrthoFrustum();
    this.controls.update();
    this.invalidate();
  }
  /** Fit the whole (visible) project, or the given pieces, keeping the current viewing direction. */
  fit(ids?: string[]) {
    const box = ids && ids.length ? this.boxOf(ids) : this.visibleBox();
    if (box.isEmpty()) return;
    cancelAnimationFrame(this.camAnim);
    const c = box.getCenter(new THREE.Vector3());
    const radius = Math.max(6, box.getSize(new THREE.Vector3()).length() / 2);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(dir, (radius / Math.sin((this.persp.fov * Math.PI) / 360)) * 1.05);
    if (this.camera === this.orthoCam) { this.orthoHalf = radius * 1.1; this.orthoCam.zoom = 1; this.updateOrthoFrustum(); }
    this.controls.update();
    this.invalidate();
  }
  /** Orbit about the selected piece(s) without changing zoom. */
  orbitAround(ids: string[]) {
    const box = this.boxOf(ids); if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.controls.target.copy(c); this.camera.position.copy(c).add(offset);
    this.controls.update(); this.invalidate();
  }
  zoom(factor: number) {
    if (this.camera === this.orthoCam) { this.orthoCam.zoom = Math.max(0.02, this.orthoCam.zoom * factor); this.orthoCam.updateProjectionMatrix(); }
    else { const off = this.camera.position.clone().sub(this.controls.target).multiplyScalar(1 / factor); if (off.length() > 2) this.camera.position.copy(this.controls.target).add(off); }
    this.controls.update(); this.invalidate();
  }
  /** A PNG picture of the current view. */
  snapshot(): string { this.renderer.render(this.scene, this.camera); return this.renderer.domElement.toDataURL('image/png'); }
  cameraState() { return { position: this.camera.position.toArray() as Vec3, target: this.controls.target.toArray() as Vec3, ortho: this.camera === this.orthoCam, zoom: this.orthoCam.zoom }; }
  setCamera(position: Vec3, target: Vec3) {
    cancelAnimationFrame(this.camAnim); // a glide still in flight must not carry the camera off again
    this.controls.target.set(...target); this.camera.position.set(...position); this.camera.lookAt(this.controls.target);
    this.updateOrthoFrustum(); this.controls.update(); this.invalidate();
  }
  private boxOf(ids: string[]): THREE.Box3 {
    const box = new THREE.Box3();
    for (const id of ids) { const e = this.byId.get(id); if (!e) continue; for (const p of boxCorners(e.bounds)) box.expandByPoint(new THREE.Vector3(...toWorld(e.comp.placement, p))); }
    return box;
  }
  private visibleBox(): THREE.Box3 {
    const box = this.modelBox.clone();
    // layout lines only set the framing when nothing has been built yet (site outlines can be much larger than the work)
    if (box.isEmpty()) for (const r of this.refData) for (const p of r.points) box.expandByPoint(new THREE.Vector3(...p));
    if (box.isEmpty()) box.set(new THREE.Vector3(-96, -96, 0), new THREE.Vector3(96, 96, 48));
    return box;
  }
  modelExtent(axis: 0 | 1 | 2): [number, number] {
    const b = this.visibleBox();
    return [b.min.getComponent(axis), b.max.getComponent(axis)];
  }

  // ───────────────────────── model → display ─────────────────────────
  private colorFor(c: Component, mode: DisplayMode, out: THREE.Color): THREE.Color {
    if (mode === 'edges') return out.set('#f6f3ec');
    if (mode === 'kinds') return out.set(KIND_COLORS[c.kind]);
    if (mode === 'verification') return out.set(VERIFY_COLORS[c.verification]);
    const m = materialById(c.material);
    out.set(m.color);
    if (m.wood) { const k = (hash01(c.id) - 0.5) * 0.16; out.offsetHSL(0, 0, k * 0.5).multiplyScalar(1 + k * 0.4); }
    return out;
  }

  private localEdges(key: string, c: Component): Float32Array {
    let e = this.edgeCache.get(key);
    if (e) return e;
    const mesh = evaluate(c.stock, c.ops).mesh ?? (c.stock.shape !== 'box' && useApp.getState().kernelReady ? stockMesh(c.stock) : null);
    if (!mesh) {
      const { length: L, width: W, thickness: T } = c.stock;
      const P = (x: number, y: number, z: number) => [x * L, y * W, z * T];
      const segs = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
      e = new Float32Array(segs.flatMap((s) => [...P(s[0]!, s[1]!, s[2]!), ...P(s[3]!, s[4]!, s[5]!)]));
    } else {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
      g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      const eg = new THREE.EdgesGeometry(g, 24);
      e = new Float32Array(eg.getAttribute('position').array as Float32Array);
      g.dispose(); eg.dispose();
    }
    if (this.edgeCache.size > 6000) this.edgeCache.clear();
    this.edgeCache.set(key, e);
    return e;
  }

  /** Rebuild display batches from the construction model. */
  private sync(s: AppState) {
    const t0 = performance.now();
    const evalsBefore = totalEvals;
    const p = s.project, mode = s.displayMode;
    const layerState = new Map(p.layers.map((l) => [l.id, l.state]));
    const isoIds = s.isolate?.ids ? new Set(s.isolate.ids) : null;
    this.entries = []; this.byId.clear();
    this.total = 0;
    const tmp = new THREE.Color();
    for (const c of Object.values(p.components)) {
      this.total++;
      const ls = layerState.get(c.layer) ?? 'visible';
      if (c.hidden || ls === 'hidden') continue;
      if (s.isolate?.layer && c.layer !== s.isolate.layer) continue;
      if (isoIds && !isoIds.has(c.id)) continue;
      if (mode === 'framing' && (c.layer === 'decking' || c.layer === 'railing' || c.kind === 'decking')) continue;
      if (!(c.stock.length > 0 && c.stock.width > 0 && c.stock.thickness > 0)) continue;
      const e: Entry = { comp: c, bounds: localBounds(c), transparent: ls === 'transparent' || mode === 'xray', color: this.colorFor(c, mode, tmp).clone(), slot: null };
      this.entries.push(e); this.byId.set(c.id, e);
    }
    // dispose previous batches (shared unit geometries are kept)
    for (const child of [...this.modelGroup.children]) {
      const m = child as THREE.Mesh;
      this.modelGroup.remove(m);
      if (m.geometry !== this.unitBox && m.geometry !== this.unitRound) m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    }
    const high = s.graphics === 'high';
    const mat4 = new THREE.Matrix4();
    const selected = new Set([...s.selection, ...s.highlight]);
    const kernel = s.kernelReady;
    const buckets = { box: [[], []] as Entry[][], round: [[], []] as Entry[][], merged: [[], []] as Entry[][] };
    for (const e of this.entries) {
      const machined = evaluate(e.comp.stock, e.comp.ops).mesh !== null;
      const kind = machined || e.comp.stock.shape === 'tube' ? 'merged' : e.comp.stock.shape === 'round' ? 'round' : 'box';
      if (kind === 'merged' && !machined && !kernel) continue;
      buckets[kind][e.transparent ? 1 : 0]!.push(e);
    }
    for (const kind of ['box', 'round'] as const) for (const t of [0, 1]) {
      const list = buckets[kind][t]!;
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(kind === 'box' ? this.unitBox : this.unitRound, t ? this.matTrans : this.matOpaque, list.length);
      list.forEach((e, i) => {
        const st = e.comp.stock;
        mat4.fromArray(frameToMat4(e.comp.placement, [st.length, st.width, st.thickness]));
        im.setMatrixAt(i, mat4);
        im.setColorAt(i, selected.has(e.comp.id) ? tmp.copy(e.color).lerp(SELECT, 0.55) : e.color);
        e.slot = { batch: kind, index: i, transparent: !!t };
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); // enables frustum culling of the whole batch
      im.castShadow = high; im.receiveShadow = high;
      im.userData.kind = kind; im.userData.transparent = !!t;
      this.modelGroup.add(im);
    }
    for (const t of [0, 1]) {
      const list = buckets.merged[t]!;
      if (!list.length) continue;
      let tris = 0;
      const meshes: (MeshData | null)[] = list.map((e) => evaluate(e.comp.stock, e.comp.ops).mesh ?? this.tubeMesh(e.comp));
      for (const m of meshes) if (m) tris += m.indices.length / 3;
      const pos = new Float32Array(tris * 9), nor = new Float32Array(tris * 9), col = new Float32Array(tris * 9);
      let o = 0;
      const a = new THREE.Vector3(), b = new THREE.Vector3(), cc = new THREE.Vector3(), n = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
      list.forEach((e, li) => {
        const m = meshes[li]; if (!m) return;
        mat4.fromArray(frameToMat4(e.comp.placement));
        const color = selected.has(e.comp.id) ? tmp.copy(e.color).lerp(SELECT, 0.55) : e.color;
        const start = o;
        for (let i = 0; i < m.indices.length; i += 3) {
          a.fromArray(m.positions, m.indices[i]! * 3).applyMatrix4(mat4);
          b.fromArray(m.positions, m.indices[i + 1]! * 3).applyMatrix4(mat4);
          cc.fromArray(m.positions, m.indices[i + 2]! * 3).applyMatrix4(mat4);
          n.crossVectors(ab.subVectors(b, a), ac.subVectors(cc, a)).normalize();
          for (const vtx of [a, b, cc]) { pos[o] = vtx.x; pos[o + 1] = vtx.y; pos[o + 2] = vtx.z; nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z; col[o] = color.r; col[o + 1] = color.g; col[o + 2] = color.b; o += 3; }
        }
        e.slot = { batch: 'merged', index: start, count: o - start, transparent: !!t };
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, t ? this.matMergedTrans : this.matMerged);
      mesh.castShadow = high; mesh.receiveShadow = high;
      mesh.userData.kind = 'merged'; mesh.userData.transparent = !!t;
      this.modelGroup.add(mesh);
    }
    // edges: one buffer for everything (skipped for thin round stock such as balusters)
    let n = 0;
    const edgeSets: { e: Entry; arr: Float32Array }[] = [];
    for (const e of this.entries) {
      if (e.comp.stock.shape === 'round' && e.comp.stock.width < 3) continue;
      if (e.comp.stock.shape !== 'box' && !kernel) continue;
      const arr = this.localEdges(geometryKey(e.comp.stock, e.comp.ops), e.comp);
      edgeSets.push({ e, arr }); n += arr.length;
    }
    const epos = new Float32Array(n);
    let k = 0;
    const vtx = new THREE.Vector3();
    for (const { e, arr } of edgeSets) {
      mat4.fromArray(frameToMat4(e.comp.placement));
      for (let i = 0; i < arr.length; i += 3) { vtx.set(arr[i]!, arr[i + 1]!, arr[i + 2]!).applyMatrix4(mat4); epos[k++] = vtx.x; epos[k++] = vtx.y; epos[k++] = vtx.z; }
    }
    this.edgeLines.geometry.dispose();
    this.edgeLines.geometry = new THREE.BufferGeometry();
    this.edgeLines.geometry.setAttribute('position', new THREE.BufferAttribute(epos, 3));
    (this.edgeLines.material as THREE.LineBasicMaterial).opacity = mode === 'edges' ? 0.95 : mode === 'xray' ? 0.5 : 0.5;
    (this.edgeLines.material as THREE.LineBasicMaterial).color.set(mode === 'edges' ? '#1d1a16' : '#3a2f24');

    this.modelBox.makeEmpty();
    const pt = new THREE.Vector3();
    for (const e of this.entries) for (const c of boxCorners(e.bounds)) this.modelBox.expandByPoint(pt.set(...toWorld(e.comp.placement, c)));
    this.syncSelection(s, true);
    this.refreshGuide();
    this.lastSyncMs = performance.now() - t0;
    if (totalEvals !== evalsBefore) this.lastRegenMs = this.lastSyncMs;
    this.invalidate();
  }
  private tubeCache = new Map<string, MeshData>();
  private tubeMesh(c: Component): MeshData | null {
    const key = geometryKey(c.stock, []);
    let m = this.tubeCache.get(key);
    if (!m) { try { m = stockMesh(c.stock); } catch { return null; } if (this.tubeCache.size > 50) this.tubeCache.clear(); this.tubeCache.set(key, m); }
    return m;
  }

  private outline(ids: Iterable<string>, lines: THREE.LineSegments) {
    const parts: Float32Array[] = []; let n = 0;
    const mat4 = new THREE.Matrix4(), vtx = new THREE.Vector3();
    for (const id of ids) {
      const e = this.byId.get(id); if (!e) continue;
      if (e.comp.stock.shape !== 'box' && !useApp.getState().kernelReady) continue;
      const arr = this.localEdges(geometryKey(e.comp.stock, e.comp.ops), e.comp);
      const out = new Float32Array(arr.length);
      mat4.fromArray(frameToMat4(e.comp.placement));
      for (let i = 0; i < arr.length; i += 3) { vtx.set(arr[i]!, arr[i + 1]!, arr[i + 2]!).applyMatrix4(mat4); out[i] = vtx.x; out[i + 1] = vtx.y; out[i + 2] = vtx.z; }
      parts.push(out); n += out.length;
    }
    const all = new Float32Array(n); let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    lines.geometry.dispose();
    lines.geometry = new THREE.BufferGeometry();
    lines.geometry.setAttribute('position', new THREE.BufferAttribute(all, 3));
    lines.position.set(0, 0, 0);
  }
  private lastSelected = new Set<string>();
  private syncSelection(s: AppState, fresh = false) {
    const selected = new Set([...s.selection, ...s.highlight]);
    if (!fresh) {
      // recolour only what changed
      const changed = new Set<string>();
      for (const id of selected) if (!this.lastSelected.has(id)) changed.add(id);
      for (const id of this.lastSelected) if (!selected.has(id)) changed.add(id);
      const tmp = new THREE.Color();
      const touched = new Set<THREE.Object3D>();
      for (const id of changed) {
        const e = this.byId.get(id); if (!e?.slot) continue;
        const color = selected.has(id) ? tmp.copy(e.color).lerp(SELECT, 0.55) : e.color;
        const mesh = this.modelGroup.children.find((m) => m.userData.kind === e.slot!.batch && m.userData.transparent === e.slot!.transparent);
        if (!mesh) continue;
        if (e.slot.batch === 'merged') {
          const attr = (mesh as THREE.Mesh).geometry.getAttribute('color') as THREE.BufferAttribute;
          for (let i = e.slot.index; i < e.slot.index + (e.slot.count ?? 0); i += 3) attr.setXYZ(i / 3, color.r, color.g, color.b);
          attr.needsUpdate = true;
        } else { (mesh as THREE.InstancedMesh).setColorAt(e.slot.index, color); touched.add(mesh); }
      }
      for (const m of touched) { const im = m as THREE.InstancedMesh; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
    this.lastSelected = selected;
    this.outline(selected, this.selLines);
    this.invalidate();
  }

  private syncRefs(s: AppState) {
    const p = s.project;
    this.refData = buildRefSnapData(p);
    const layer = p.layers.find((l) => l.id === 'reference');
    const pos: number[] = [], col: number[] = [];
    const push = (a: Vec3, b: Vec3, c: THREE.Color) => { pos.push(...a, ...b); col.push(c.r, c.g, c.b, c.r, c.g, c.b); };
    const blue = new THREE.Color('#1565c0'), sel = new THREE.Color('#e91e63'), center = new THREE.Color('#d2691e');
    if (layer?.state !== 'hidden') for (const r of Object.values(p.references)) {
      if (r.hidden && s.selectedRef !== r.id) continue;
      const res = resolveRef(p, r.id);
      const c = s.selectedRef === r.id ? sel : r.type === 'line' && r.centerline ? center : blue;
      const lift = 0.06;
      const L = (q: Vec3): Vec3 => [q[0], q[1], q[2] + lift];
      if (res.kind === 'segments') for (const [a, b] of res.segments) push(L(a), L(b), c);
      else if (res.kind === 'polygon') res.points.forEach((q, i) => push(L(q), L(res.points[(i + 1) % res.points.length]!), c));
      else if (res.kind === 'circle') {
        // display tessellation only — the model keeps the true centre and radius
        const a0 = res.startDeg ?? 0, a1 = res.endDeg ?? 360, n = 128;
        for (let i = 0; i < n; i++) {
          const t0 = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180, t1 = ((a0 + ((a1 - a0) * (i + 1)) / n) * Math.PI) / 180;
          push([res.center[0] + res.radius * Math.cos(t0), res.center[1] + res.radius * Math.sin(t0), res.center[2] + lift], [res.center[0] + res.radius * Math.cos(t1), res.center[1] + res.radius * Math.sin(t1), res.center[2] + lift], c);
        }
        const k = Math.min(6, res.radius * 0.1);
        push([res.center[0] - k, res.center[1], res.center[2] + lift], [res.center[0] + k, res.center[1], res.center[2] + lift], c);
        push([res.center[0], res.center[1] - k, res.center[2] + lift], [res.center[0], res.center[1] + k, res.center[2] + lift], c);
      } else if (res.kind === 'point') { const k = 3; push([res.at[0] - k, res.at[1], res.at[2] + lift], [res.at[0] + k, res.at[1], res.at[2] + lift], c); push([res.at[0], res.at[1] - k, res.at[2] + lift], [res.at[0], res.at[1] + k, res.at[2] + lift], c); }
      else if (res.kind === 'plane') {
        // a square outline showing where the plane is
        const nrm = new THREE.Vector3(...res.normal), u = new THREE.Vector3(1, 0, 0);
        if (Math.abs(nrm.x) > 0.9) u.set(0, 1, 0);
        const a = new THREE.Vector3().crossVectors(nrm, u).normalize(), b = new THREE.Vector3().crossVectors(nrm, a).normalize();
        const box = this.modelBox.isEmpty() ? new THREE.Box3(new THREE.Vector3(-60, -60, 0), new THREE.Vector3(60, 60, 60)) : this.modelBox;
        const cen = box.getCenter(new THREE.Vector3()); const half = Math.max(24, box.getSize(new THREE.Vector3()).length() / 3);
        const o = cen.clone().addScaledVector(nrm, new THREE.Vector3(...res.point).sub(cen).dot(nrm));
        const q = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => o.clone().addScaledVector(a, x! * half).addScaledVector(b, y! * half).toArray() as Vec3);
        q.forEach((pt, i) => push(pt, q[(i + 1) % 4]!, c));
      }
    }
    this.refLines.geometry.dispose();
    this.refLines.geometry = new THREE.BufferGeometry();
    this.refLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.refLines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.invalidate();
  }
  private syncGrid(s: AppState) {
    const { gridSpacing, gridVisible } = s.project.settings;
    this.grid.visible = gridVisible;
    const b = this.visibleBox();
    let step = Math.max(0.25, gridSpacing);
    const x0 = b.min.x - 96, x1 = b.max.x + 96, y0 = b.min.y - 96, y1 = b.max.y + 96;
    while ((x1 - x0) / step > 240 || (y1 - y0) / step > 240) step *= 2;
    const pos: number[] = [];
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) pos.push(x, y0, 0.01, x, y1, 0.01);
    for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) pos.push(x0, y, 0.01, x1, y, 0.01);
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry();
    this.grid.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.gridStep = step;
    const c = b.getCenter(new THREE.Vector3());
    this.ground.position.set(c.x, c.y, -0.03);
  }
  private gridStep = 12;

  // ───────────────────────── measurements & previews ─────────────────────────
  private fmt(x: number) { const st = useApp.getState().project.settings; return formatLength(x, { precision: st.displayPrecision, style: st.lengthStyle }); }
  private label(id: string, text: string, at: Vec3, cls = '') {
    let el = this.labels.get(id);
    if (!el) { el = document.createElement('div'); this.overlay.appendChild(el); this.labels.set(id, el); }
    el.className = `vp-label ${cls}`; el.textContent = text; (el as unknown as { _at: Vec3 })._at = at;
  }
  private syncMeasures() {
    const p = useApp.getState().project;
    const pos: number[] = [];
    const keep = new Set<string>();
    for (const m of p.pinned) {
      const pts = m.anchors.map((a) => anchorPoint(p, a));
      if (m.kind === 'distance' && pts.length === 2) { pos.push(...pts[0]!, ...pts[1]!); this.label(m.id, this.fmt(v.dist(pts[0]!, pts[1]!)), v.lerp(pts[0]!, pts[1]!, 0.5), 'pinned'); keep.add(m.id); }
      if (m.kind === 'angle' && pts.length === 3) {
        pos.push(...pts[1]!, ...pts[0]!, ...pts[1]!, ...pts[2]!);
        const a = v.norm(v.sub(pts[0]!, pts[1]!)), b = v.norm(v.sub(pts[2]!, pts[1]!));
        this.label(m.id, `${((Math.acos(Math.max(-1, Math.min(1, v.dot(a, b)))) * 180) / Math.PI).toFixed(2)}°`, pts[1]!, 'pinned'); keep.add(m.id);
      }
    }
    for (let i = 0; i + 1 < this.measurePts.length; i++) pos.push(...this.measurePts[i]!, ...this.measurePts[i + 1]!);
    if (this.tempLabel) { this.label('__temp', this.tempLabel.text, this.tempLabel.at, 'temp'); keep.add('__temp'); }
    for (const [id, el] of this.labels) if (!keep.has(id)) { el.remove(); this.labels.delete(id); }
    this.measureLines.geometry.dispose();
    this.measureLines.geometry = new THREE.BufferGeometry();
    this.measureLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.invalidate();
  }
  /** Temporary measurement line(s) and label shown while a tool is working. */
  setTemp(points: Vec3[], label?: { text: string; at: Vec3 } | null) { this.measurePts = points; this.tempLabel = label ?? null; this.syncMeasures(); }

  /** Translucent preview solids (for example the red waste of a pending cut, or a ghost of a piece being placed). */
  setPreview(items: { mesh?: MeshData | null; box?: Vec3; frame: Frame; color: string; opacity: number; wire?: boolean }[] | null) {
    for (const c of [...this.previewGroup.children]) { const m = c as THREE.Mesh; this.previewGroup.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    for (const it of items ?? []) {
      let g: THREE.BufferGeometry;
      if (it.mesh) { g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(it.mesh.positions, 3)); g.setIndex(new THREE.BufferAttribute(it.mesh.indices, 1)); g = g.toNonIndexed(); g.computeVertexNormals(); }
      else if (it.box) g = new THREE.BoxGeometry(it.box[0], it.box[1], it.box[2]).translate(it.box[0] / 2, it.box[1] / 2, it.box[2] / 2);
      else continue;
      const obj = it.wire
        ? new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), new THREE.LineBasicMaterial({ color: it.color, depthTest: false, transparent: true }))
        : new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: it.color, transparent: true, opacity: it.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      if (it.wire) g.dispose();
      obj.matrixAutoUpdate = false; obj.matrix.fromArray(frameToMat4(it.frame)); obj.renderOrder = 8;
      this.previewGroup.add(obj);
    }
    this.invalidate();
  }

  private applySection(s: AppState) {
    if (!s.section.enabled) { this.renderer.clippingPlanes = []; this.invalidate(); return; }
    const n = new THREE.Vector3(); n.setComponent(s.section.axis, s.section.flip ? 1 : -1);
    this.sectionPlane.set(n, s.section.flip ? -s.section.offset : s.section.offset);
    this.renderer.clippingPlanes = [this.sectionPlane];
    this.invalidate();
  }

  // ───────────────────────── pointer: select, snap, drag ─────────────────────────
  private rayAt(ev: { clientX: number; clientY: number }): Ray {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.camera);
    return { origin: rc.ray.origin.toArray() as Vec3, dir: rc.ray.direction.toArray() as Vec3 };
  }
  private toScreen(p: Vec3): { x: number; y: number; behind: boolean } {
    const q = new THREE.Vector3(...p).project(this.camera);
    const w = this.container.clientWidth, h = this.container.clientHeight;
    return { x: (q.x * 0.5 + 0.5) * w, y: (-q.y * 0.5 + 0.5) * h, behind: q.z > 1 };
  }
  /** Best snap under the cursor. Shift (or snapping switched off) gives the raw point on the face / ground. */
  snapAt(ev: { clientX: number; clientY: number; shiftKey?: boolean }, exclude?: Set<string>, from?: Vec3): SnapCandidate {
    const s = useApp.getState();
    const ray = this.rayAt(ev);
    const hit = pickComponent(ray, this.entries, exclude);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
    let fallback: SnapCandidate;
    if (hit) fallback = { point: hit.point, kind: 'face', label: 'On face', componentId: hit.id, priority: 9 };
    else {
      const t = Math.abs(ray.dir[2]) < 1e-9 ? 0 : -ray.origin[2] / ray.dir[2];
      const g = v.add(ray.origin, v.scale(ray.dir, Math.max(0, t)));
      const step = this.gridStep;
      const useGrid = s.snapping && !ev.shiftKey && s.project.settings.gridVisible;
      fallback = useGrid ? { point: [Math.round(g[0] / step) * step, Math.round(g[1] / step) * step, 0], kind: 'grid', label: `Grid (${this.fmt(step)})`, priority: 9 } : { point: [g[0], g[1], 0], kind: 'free', label: 'Ground', priority: 10 };
    }
    if (!s.snapping || ev.shiftKey) return { ...fallback, label: `${fallback.label} — snapping off` };
    const cands: SnapCandidate[] = [];
    if (hit) cands.push(...componentSnaps(hit.comp));
    cands.push(...referenceSnaps(this.refData, ray, from));
    let best: SnapCandidate | null = null, bestScore = Infinity;
    for (const c of cands) {
      const sp = this.toScreen(c.point); if (sp.behind) continue;
      const d = Math.hypot(sp.x - mx, sp.y - my);
      const reach = c.kind === 'edge' ? 9 : 14;
      if (d > reach) continue;
      const score = c.priority * 6 + d;
      if (score < bestScore) { bestScore = score; best = c; }
    }
    return best ?? fallback;
  }
  private showSnap(c: SnapCandidate | null) {
    if (!c) { this.snapMarker.style.display = 'none'; return; }
    const sp = this.toScreen(c.point);
    this.snapMarker.style.display = 'block';
    this.snapMarker.style.transform = `translate(${sp.x}px, ${sp.y}px)`;
    this.snapMarker.dataset.kind = c.kind;
    this.snapMarker.textContent = c.label;
  }
  private bindPointer(el: HTMLCanvasElement) {
    el.addEventListener('pointerdown', (ev) => {
      this.down = { x: ev.clientX, y: ev.clientY, button: ev.button };
      const s = useApp.getState();
      if (ev.button === 0 && s.tool === 'move' && !s.pick && s.selection.length) {
        const hit = pickComponent(this.rayAt(ev), this.entries);
        if (hit && s.selection.includes(hit.id)) {
          const locked = s.selection.find((id) => s.project.components[id]?.locked);
          if (locked) { s.toast('warn', `"${s.project.components[locked]!.name}" is locked. Unlock it to move it.`); return; }
          const snap = this.snapAt(ev);
          this.drag = { start: snap.point, ids: [...s.selection], delta: [0, 0, 0] };
          this.controls.enabled = false;
          el.setPointerCapture(ev.pointerId);
        }
      }
    });
    el.addEventListener('pointermove', (ev) => {
      const s = useApp.getState();
      if (this.drag) {
        const snap = this.snapAt(ev, new Set(this.drag.ids), this.drag.start);
        let target = snap.point;
        if (snap.kind === 'grid' || snap.kind === 'free') {
          // slide level: keep the grabbed point's height
          const ray = this.rayAt(ev);
          const t = Math.abs(ray.dir[2]) < 1e-9 ? 0 : (this.drag.start[2] - ray.origin[2]) / ray.dir[2];
          const g = v.add(ray.origin, v.scale(ray.dir, t));
          const step = this.gridStep;
          target = snap.kind === 'grid' ? [this.drag.start[0] + Math.round((g[0] - this.drag.start[0]) / step) * step, this.drag.start[1] + Math.round((g[1] - this.drag.start[1]) / step) * step, this.drag.start[2]] : [g[0], g[1], this.drag.start[2]];
        }
        this.drag.delta = v.sub(target, this.drag.start); this.drag.snap = snap;
        this.selLines.position.set(...this.drag.delta);
        this.showSnap({ ...snap, point: target });
        this.setTemp([this.drag.start, target], { text: this.fmt(v.len(this.drag.delta)), at: v.lerp(this.drag.start, target, 0.5) });
        s.set({ snapLabel: snap.label });
        return;
      }
      if (ev.buttons !== 0) return;
      if (s.pick) {
        const snap = this.snapAt(ev, undefined, this.measurePts[this.measurePts.length - 1]);
        this.showSnap(snap);
        if (s.snapLabel !== snap.label) s.set({ snapLabel: snap.label });
        this.onHoverPoint?.(snap);
        this.invalidate();
        return;
      }
      const hit = pickComponent(this.rayAt(ev), this.entries);
      const id = hit?.id ?? null;
      if (id !== this.hoverId) { this.hoverId = id; this.outline(id && !s.selection.includes(id) ? [id] : [], this.hoverLines); el.style.cursor = id ? 'pointer' : ''; this.invalidate(); }
    });
    el.addEventListener('pointerup', (ev) => {
      const s = useApp.getState();
      if (this.drag) {
        const d = this.drag; this.drag = null;
        this.controls.enabled = true; this.selLines.position.set(0, 0, 0);
        this.setTemp([]); this.showSnap(null);
        if (v.len(d.delta) > 1e-6) run({ type: 'move', ids: d.ids, delta: d.delta }, 'Move');
        s.set({ snapLabel: '' });
        this.down = null;
        return;
      }
      const dn = this.down; this.down = null;
      if (!dn || dn.button !== 0 || Math.hypot(ev.clientX - dn.x, ev.clientY - dn.y) > 5) return;
      if (s.pick) { this.pickAtClient(ev.clientX, ev.clientY, ev.shiftKey); return; }
      // a labelled layout line that a form is asking for takes the click (see src/annotate)
      if (this.labelClick?.(ev)) return;
      if (this.selectAt(ev)) return;
      const ray = this.rayAt(ev);
      // layout geometry can be selected by clicking near it
      const refSnap = referenceSnaps(this.refData, ray).filter((c) => c.refId).map((c) => ({ c, sp: this.toScreen(c.point) }));
      const rect = el.getBoundingClientRect();
      const near = refSnap.filter((x) => !x.sp.behind && Math.hypot(x.sp.x - (ev.clientX - rect.left), x.sp.y - (ev.clientY - rect.top)) < 10)[0];
      if (near?.c.refId) { s.selectRef(near.c.refId); return; }
      if (!(ev.shiftKey || ev.ctrlKey || ev.metaKey)) { s.select([]); if (s.selectedRef) s.selectRef(null); }
    });
    el.addEventListener('dblclick', (ev) => { const hit = pickComponent(this.rayAt(ev), this.entries); if (hit) this.fit([hit.id]); });
    el.addEventListener('pointerleave', () => { if (this.hoverId) { this.hoverId = null; this.outline([], this.hoverLines); this.invalidate(); } });
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  /** Select the piece at this place, exactly as a click in the drawing does. False if there is none there. */
  selectAt(ev: { clientX: number; clientY: number; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean {
    const hit = pickComponent(this.rayAt(ev), this.entries); if (!hit) return false;
    useApp.getState().select([hit.id], ev.shiftKey || ev.ctrlKey || ev.metaKey);
    return true;
  }
  /** Answer the current "click a point" request with whatever snaps at this place — the one path every pick takes. */
  pickAtClient(clientX: number, clientY: number, shiftKey = false): boolean {
    const s = useApp.getState(); if (!s.pick) return false;
    const snap = this.snapAt({ clientX, clientY, shiftKey }, undefined, this.measurePts[this.measurePts.length - 1]);
    const info: SnapInfo = { point: snap.point, kind: snap.kind, label: snap.label, ...(snap.componentId ? { componentId: snap.componentId } : {}), ...(snap.refPoint ? { refPoint: snap.refPoint } : {}), ...(snap.refId ? { refId: snap.refId } : {}), ...(snap.refIndex !== undefined ? { refIndex: snap.refIndex } : {}) };
    s.pick.onPick(info);
    return true;
  }
  /** Set by the label layer: return true to take a plain click (a labelled line being chosen for a form field). */
  labelClick: ((ev: { clientX: number; clientY: number }) => boolean) | null = null;
  /** Called while a point is being picked (lets tool panels show live measurements). */
  onHoverPoint: ((s: SnapCandidate) => void) | null = null;

  // ───────────────────────── frame loop (on demand) ─────────────────────────
  invalidate() { this.needsRender = true; }
  private noteInteraction() {
    this.interacting = true;
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      this.interacting = false;
      // return to full resolution for the resting image
      if (this.pixelRatio !== this.baseRatio) { this.pixelRatio = this.baseRatio; this.resize(); }
    }, 260);
  }
  private loop(now: number) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (!this.needsRender) { if (this.wasRendering) { this.wasRendering = false; this.emitStats(false); } return; }
    this.needsRender = false;
    const t0 = performance.now();
    // clipping planes that follow the view distance, so close-up work never loses geometry
    const dist = this.camera.position.distanceTo(this.controls.target);
    const extent = this.modelBox.isEmpty() ? 500 : this.modelBox.getSize(new THREE.Vector3()).length();
    this.persp.near = Math.max(0.05, Math.min(dist * 0.02, 20)); this.persp.far = dist + extent * 3 + 8000;
    this.persp.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.lastInfo = { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
    this.updateOverlay();
    for (const fn of this.frameListeners) fn();
    const frame = performance.now() - t0;
    const gap = now - this.lastFrameAt; this.lastFrameAt = now;
    if (gap < 250) { this.frameTimes.push(gap); if (this.frameTimes.length > 30) this.frameTimes.shift(); } else this.frameTimes = [];
    this.lastFrameMs = frame;
    // adaptive resolution: drop the pixel ratio while navigating if frames are slow
    if (useApp.getState().adaptive && this.interacting && this.frameTimes.length >= 8) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      if (avg > 42 && this.pixelRatio > 0.5) { this.pixelRatio = Math.max(0.5, this.pixelRatio * 0.85); this.resize(); this.frameTimes = []; }
    }
    this.wasRendering = true;
    if (now - this.lastStatsAt > 300) { this.lastStatsAt = now; this.emitStats(true); }
  }
  private wasRendering = false;
  private lastStatsAt = 0;
  private lastFrameMs = 0;
  private emitStats(rendering: boolean) { this.onStats?.(this.stats(rendering)); }
  stats(rendering = false): ViewStats {
    const avg = this.frameTimes.length ? this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length : 0;
    // per-piece frustum test (cheap) so the panel can show how many pieces are actually in view
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    let inView = 0; const sph = new THREE.Sphere();
    for (const e of this.entries) { const st = e.comp.stock; sph.center.set(...toWorld(e.comp.placement, [st.length / 2, st.width / 2, st.thickness / 2])); sph.radius = Math.hypot(st.length, st.width, st.thickness) / 2; if (fr.intersectsSphere(sph)) inView++; }
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: avg ? 1000 / avg : 0, frameMs: this.lastFrameMs, drawCalls: this.lastInfo.calls, triangles: this.lastInfo.triangles, visible: this.entries.length, total: this.total, inView,
      regenMs: this.lastRegenMs || lastEvalMs, syncMs: this.lastSyncMs, geometries: this.renderer.info.memory.geometries, solidsCached: solidCacheSize(), solidEvals: totalEvals,
      jsHeapMb: mem ? mem.usedJSHeapSize / 1048576 : null, preset: useApp.getState().graphics, pixelRatio: this.pixelRatio, renderer: this.rendererName, rendering,
    };
  }
  private updateOverlay() {
    for (const el of this.labels.values()) {
      const at = (el as unknown as { _at: Vec3 })._at; const sp = this.toScreen(at);
      el.style.display = sp.behind ? 'none' : 'block'; el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -50%)`;
    }
    // orientation indicator
    const inv = this.camera.matrixWorldInverse;
    const axes: [string, THREE.Vector3, string][] = [['Right', new THREE.Vector3(1, 0, 0), '#c0392b'], ['Back', new THREE.Vector3(0, 1, 0), '#2e7d32'], ['Up', new THREE.Vector3(0, 0, 1), '#1565c0']];
    const parts = axes.map(([name, dir, color]) => { const d = dir.transformDirection(inv); return { name, x: d.x * 24, y: -d.y * 24, z: d.z, color }; }).sort((a, b) => a.z - b.z);
    this.compass.innerHTML = parts.map((p) => `<line x1="0" y1="0" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${p.color}" stroke-width="3" stroke-linecap="round"/><text x="${(p.x * 1.36).toFixed(1)}" y="${(p.y * 1.36 + 3).toFixed(1)}" fill="${p.color}" font-size="9" font-weight="700" text-anchor="middle">${p.name}</text>`).join('');
  }
  /** Render continuously for a fixed time while orbiting, and report frame statistics (used by the benchmark). */
  async benchmarkOrbit(ms = 2500): Promise<{ frames: number; avgMs: number; p95Ms: number; maxMs: number; stats: ViewStats }> {
    const times: number[] = [];
    const start = performance.now();
    let last = start;
    await new Promise<void>((res) => {
      const step = () => {
        const now = performance.now();
        times.push(now - last); last = now;
        const off = this.camera.position.clone().sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 0, 1), 0.02);
        this.camera.position.copy(this.controls.target).add(off);
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
        this.lastInfo = { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
        if (now - start < ms) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    times.shift();
    const sorted = [...times].sort((a, b) => a - b);
    return { frames: times.length, avgMs: times.reduce((a, b) => a + b, 0) / times.length, p95Ms: sorted[Math.floor(sorted.length * 0.95)] ?? 0, maxMs: sorted[sorted.length - 1] ?? 0, stats: this.stats() };
  }
  /** Time to resolve what is under a screen point (selection latency). */
  pickAt(clientX: number, clientY: number): string | null { return pickComponent(this.rayAt({ clientX, clientY }), this.entries)?.id ?? null; }
  screenOf(id: string): { x: number; y: number } | null {
    const e = this.byId.get(id); if (!e) return null;
    const c = toWorld(e.comp.placement, [(e.bounds.min[0] + e.bounds.max[0]) / 2, (e.bounds.min[1] + e.bounds.max[1]) / 2, (e.bounds.min[2] + e.bounds.max[2]) / 2]);
    const sp = this.toScreen(c); const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: sp.x + rect.left, y: sp.y + rect.top };
  }
  screenOfPoint(p: Vec3): { x: number; y: number } { const sp = this.toScreen(p); const rect = this.renderer.domElement.getBoundingClientRect(); return { x: sp.x + rect.left, y: sp.y + rect.top }; }
  renderNow() { this.needsRender = true; }

  // ───────────────────────── label hooks (used by src/annotate; inert otherwise) ─────────────────────────
  /** Where a world point falls in the view, in pixels from the view's top-left corner. */
  projectPoint(p: Vec3): { x: number; y: number; behind: boolean } { return this.toScreen(p); }
  get canvas(): HTMLCanvasElement { return this.renderer.domElement; }
  get host(): HTMLElement { return this.container; }
  /** Make the ordinary layout lines fainter so emphasised ones stand out. One uniform; no material is cloned. */
  setRefDim(on: boolean) {
    const m = this.refLines.material as THREE.LineBasicMaterial; const o = on ? 0.32 : 0.9;
    if (m.opacity !== o) { m.opacity = o; this.invalidate(); }
  }
  /**
   * Move the camera so these points fill the given part of the view (pixels from the view's top-left), looking
   * from `dir` (or the present direction). Used to bring labelled geometry out from under a tutorial card.
   */
  frameInto(points: Vec3[], free: { left: number; top: number; right: number; bottom: number }, dir?: Vec3, instant = false) {
    if (!points.length) return;
    const W = this.container.clientWidth || 1, H = this.container.clientHeight || 1;
    const wf = Math.max(80, free.right - free.left), hf = Math.max(80, free.bottom - free.top);
    const box = new THREE.Box3(); for (const p of points) box.expandByPoint(new THREE.Vector3(...p));
    const c = box.getCenter(new THREE.Vector3());
    const d = dir ? new THREE.Vector3(...dir).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    const f = d.clone().negate();
    let right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 0, 1));
    if (right.lengthSq() < 1e-8) right = new THREE.Vector3(1, 0, 0); right.normalize();
    const up = new THREE.Vector3().crossVectors(right, f).normalize();
    let ex = 1, ey = 1, ez = 0;
    for (const p of points) { const q = new THREE.Vector3(...p).sub(c); ex = Math.max(ex, Math.abs(q.dot(right))); ey = Math.max(ey, Math.abs(q.dot(up))); ez = Math.max(ez, q.dot(d)); }
    const tan = Math.tan((this.persp.fov * Math.PI) / 360), aspect = W / H;
    const half = Math.max(ey / (hf / H), ex / (aspect * (wf / W))) * 1.12; // half-height of the view at the target
    const ortho = this.camera === this.orthoCam;
    const dist = ortho ? Math.max(200, this.camera.position.distanceTo(this.controls.target)) : half / tan + ez;
    const wpp = (2 * (ortho ? half : dist * tan)) / H;
    const fx = (free.left + free.right) / 2, fy = (free.top + free.bottom) / 2;
    const target = c.clone().addScaledVector(right, (W / 2 - fx) * wpp).addScaledVector(up, (fy - H / 2) * wpp);
    const pos = target.clone().addScaledVector(d, dist);
    if (ortho) { this.orthoHalf = half; this.orthoCam.zoom = 1; }
    this.moveCamera(pos.toArray() as Vec3, target.toArray() as Vec3, instant || ortho);
  }

  // ───────────────────────── guide hooks (used by the tutorial; inert otherwise) ─────────────────────────
  /** Called after every drawn frame. Nothing is drawn or called while the view is idle. */
  onFrame(fn: () => void): () => void { this.frameListeners.add(fn); return () => { this.frameListeners.delete(fn); }; }
  /** Outline these pieces in the guide colour. Pass [] to clear. */
  setGuide(ids: string[]) {
    if (ids.length === this.guideIds.length && ids.every((id, i) => id === this.guideIds[i])) return;
    this.guideIds = [...ids]; this.outline(ids, this.guideLines); this.invalidate();
  }
  private refreshGuide() { if (this.guideIds.length) this.outline(this.guideIds, this.guideLines); }
  /** Screen rectangle (page coordinates) around these pieces, or null if none of them is in front of the camera. */
  screenRectOf(ids: string[]): { left: number; top: number; right: number; bottom: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const id of ids) {
      const e = this.byId.get(id); if (!e) continue;
      for (const c of boxCorners(e.bounds)) { const sp = this.toScreen(toWorld(e.comp.placement, c)); if (sp.behind) continue; l = Math.min(l, sp.x); t = Math.min(t, sp.y); r = Math.max(r, sp.x); b = Math.max(b, sp.y); }
    }
    if (!Number.isFinite(l)) return null;
    return { left: l + rect.left, top: t + rect.top, right: r + rect.left, bottom: b + rect.top };
  }
  /** Is this piece currently drawn (exists, not hidden, layer shown)? */
  isDrawn(id: string): boolean { return this.byId.has(id); }
  /** Move the camera to a new position. Glides over about 0.4 s unless `instant` (reduced motion) is set. */
  moveCamera(position: Vec3, target: Vec3, instant = false) {
    cancelAnimationFrame(this.camAnim);
    if (instant) { this.setCamera(position, target); return; }
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone();
    const p1 = new THREE.Vector3(...position), t1 = new THREE.Vector3(...target);
    const start = performance.now(), ms = 420;
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / ms), e = k * k * (3 - 2 * k);
      this.controls.target.lerpVectors(t0, t1, e); this.camera.position.lerpVectors(p0, p1, e); this.camera.lookAt(this.controls.target);
      this.updateOrthoFrustum(); this.controls.update(); this.invalidate();
      if (k < 1 && !this.disposed) this.camAnim = requestAnimationFrame(step);
    };
    this.camAnim = requestAnimationFrame(step);
  }
  /** Camera position that frames these pieces from the current direction (does not move anything). */
  framingFor(ids: string[], dir?: Vec3): { position: Vec3; target: Vec3 } | null {
    const box = this.boxOf(ids); if (box.isEmpty()) return null;
    const c = box.getCenter(new THREE.Vector3());
    const radius = Math.max(18, box.getSize(new THREE.Vector3()).length() / 2);
    const d = dir ? new THREE.Vector3(...dir).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    const pos = c.clone().addScaledVector(d, (radius / Math.sin((this.persp.fov * Math.PI) / 360)) * 1.5);
    return { position: pos.toArray() as Vec3, target: c.toArray() as Vec3 };
  }

  /** Release every GPU resource. */
  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.idleTimer);
    for (const u of this.unsub) u();
    this.setPreview(null);
    for (const child of [...this.modelGroup.children]) { const m = child as THREE.Mesh; if (m.geometry !== this.unitBox && m.geometry !== this.unitRound) m.geometry.dispose(); if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose(); }
    this.frameListeners.clear(); cancelAnimationFrame(this.camAnim);
    for (const l of [this.edgeLines, this.selLines, this.hoverLines, this.guideLines, this.refLines, this.measureLines, this.grid]) { l.geometry.dispose(); (l.material as THREE.Material).dispose(); }
    this.unitBox.dispose(); this.unitRound.dispose(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose();
    for (const m of [this.matOpaque, this.matTrans, this.matMerged, this.matMergedTrans]) m.dispose();
    this.controls.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss();
    this.dom.remove();
  }
}

/** The single live viewport (set by the React wrapper) so tool panels can talk to it directly. */
export const viewportRef: { current: Viewport | null } = { current: null };
