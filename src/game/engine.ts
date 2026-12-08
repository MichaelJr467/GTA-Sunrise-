import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  buildSunsetBayCity,
  DestructibleProp,
  getDistrictAt,
  getGroundHeightAt,
  ROAD_COORDS,
  SafehouseZone,
  SkyUniforms,
  WORLD_BOUND,
} from './city';
import {
  BOSS_SPECS,
  BossSpec,
  COP_SHOUT_LINES,
  CutsceneLine,
  HIJACK_VICTIM_LINES,
  PED_CHATTER_LINES,
  PED_PANIC_LINES,
  PLAYER_QUIPS,
  STORY_MISSIONS,
  StoryMissionSpec,
} from './missions';
import {
  CharacterRig,
  createCharacterRig,
  createPoliceChopperMesh,
  createVehicleMesh,
  OccupantRole,
  PoliceChopperRig,
  setCharacterWeaponPose,
  setVehicleOccupant,
  VEHICLE_SPECS,
  VehicleRig,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  ActiveContract,
  BuildingCollider,
  CameraMode,
  ContractType,
  CutsceneHudState,
  HudSnapshot,
  MinimapEntity,
  MinimapSnapshot,
  RadioStationId,
  RampZone,
  SavedProfile,
  SpeechBubbleHud,
  TimeOfDay,
  VehicleArchetype,
  WeaponId,
} from './types';

const STORAGE_KEY = 'sunset_bay_vice_run_v1';

// Pre-allocated math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

interface VehicleEntity {
  id: number;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  speed: number; // signed forward speed
  steerAngle: number;
  wheelSpin: number;
  health: number;
  maxHealth: number;
  isPlayer: boolean;
  isPolice: boolean;
  isRepoTarget: boolean;
  occupantRole: OccupantRole;
  occupantShirtColor: number;
  aiDir: number; // 0: +Z, 1: +X, 2: -Z, 3: -X
  aiLaneOffset: number;
  aiTurnCooldown: number;
  wrecked: boolean;
  wreckTimer: number;
  airTime: number;
  wasAirborne: boolean;
}

interface PedEntity {
  id: number;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  walkPhase: number;
  panicTimer: number;
  alive: boolean;
  respawnTimer: number;
  isCop: boolean;
  health: number;
  shootCooldown: number;
}

interface PickupEntity {
  id: number;
  kind: 'cash' | 'health' | 'armor' | 'ammo' | 'repair';
  mesh: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scaleRate: number;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer: boolean;
  damage: number;
}

interface ContractPad {
  type: ContractType;
  title: string;
  description: string;
  reward: number;
  x: number;
  z: number;
  mesh: THREE.Group;
}

const RADIO_NAMES: Record<RadioStationId, string> = {
  0: 'Radio Off',
  1: 'Wave 98.4 Synthwave',
  2: 'Bay Bass FM',
};

export class ViceRunEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private sound = new SoundEngine();

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunOrb!: THREE.Mesh;
  private skyUniforms!: SkyUniforms;
  private ferrisWheel!: THREE.Group;
  private chopper!: PoliceChopperRig;
  private chopperAngle = 0;

  private buildings: BuildingCollider[] = [];
  private ramps: RampZone[] = [];
  private props: DestructibleProp[] = [];
  private waterMesh!: THREE.Mesh;
  private fountainWater!: THREE.Mesh;
  private safehouseZone: SafehouseZone = {
    x: 59,
    z: 53,
    carX: 47,
    carZ: 48,
    blockX: 60,
    blockZ: 60,
  };
  private safehouseBeaconMesh!: THREE.Group;
  private waypointX: number | null = null;
  private waypointZ: number | null = null;
  private waypointMarkerMesh!: THREE.Group;

  private vehicles: VehicleEntity[] = [];
  private peds: PedEntity[] = [];
  private bosses: Array<{
    spec: BossSpec;
    rig: CharacterRig;
    ring: THREE.Mesh;
    diamond: THREE.Mesh;
  }> = [];
  private pickups: PickupEntity[] = [];
  private particles: Particle[] = [];
  private bullets: BulletTracer[] = [];
  private skidMarks: THREE.Mesh[] = [];
  private skidIndex = 0;
  private shockwaves: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private cameraShake = 0;
  private contractPads: ContractPad[] = [];

  private playerRig!: CharacterRig;
  private playerX = 0;
  private playerY = 1;
  private playerZ = 24;
  private playerVy = 0;
  private playerHeading = Math.PI; // facing north (-Z) or south (+Z)
  private playerWalkPhase = 0;
  private playerHealth = 100;
  private playerMaxHealth = 100;
  private playerArmor = 50;
  private playerWeapon: WeaponId = 'pistol';
  private playerAmmo: Record<WeaponId, number> = { fists: 999, pistol: 60, smg: 120 };
  private shootTimer = 0;
  private meleeAnimTimer = 0;

  private drivenVehicle: VehicleEntity | null = null;
  private nitro = 100;

  private cash = 1200;
  private lastCashDelta = 0;
  private lastCashDeltaId = 0;
  private contractsCompleted = 0;
  private stuntsCompleted = 0;
  private completedStoryIds: string[] = [];
  private totalChaosScore = 0;
  private preferredStarter: VehicleArchetype = 'sport';

  private wantedLevel = 0;
  private wantedHeat = 0; // accumulates toward stars
  private wantedCooldown = 0;
  private wantedEvading = false;

  private phase: 'title' | 'playing' | 'paused' | 'wasted' | 'cutscene' | 'map' = 'title';
  private phaseBeforeMap: 'playing' | 'paused' = 'playing';
  private wastedReason: string | null = null;
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private radioStation: RadioStationId = 1;
  private muted = false;

  private cameraYaw = 0;
  private cameraPitch = 0.28;
  private cameraDist = 11.5;
  private isDraggingCamera = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private cameraTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private cssRotatedLandscape = false;

  private keys: Record<string, boolean> = {};
  private virtualInput = {
    throttle: 0,
    steer: 0,
    moveX: 0,
    moveY: 0,
    sprint: false,
    jump: false,
    firing: false,
    brake: false,
    nitro: false,
  };

  private activeContract: ActiveContract | null = null;
  private contractMarkerMesh!: THREE.Group;
  private nearVehiclePrompt: string | null = null;
  private nearContractPrompt: string | null = null;
  private nearBossPrompt: string | null = null;
  private nearSafehousePrompt: string | null = null;

  private speechBubbles: Array<{
    id: number;
    speaker: string;
    text: string;
    x: number;
    y: number;
    z: number;
    tone: 'ped' | 'player' | 'boss' | 'police';
    ttl: number;
  }> = [];
  private pedChatCooldown = 2.0;
  private playerQuipCooldown = 0;
  private bossGreetCooldown = 0;

  private cutsceneState: {
    active: boolean;
    mission: StoryMissionSpec;
    mode: 'intro' | 'outro';
    bossRig: CharacterRig;
    bossX: number;
    bossZ: number;
    lines: CutsceneLine[];
    lineIndex: number;
    restorePos: { x: number; y: number; z: number; heading: number } | null;
  } | null = null;

  private toastMessage: string | null = null;
  private toastSubtext: string | null = null;
  private toastTimer = 0;

  private nextEntityId = 1;
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  private sharedParticleGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  private sharedBulletGeo = new THREE.BoxGeometry(0.1, 0.1, 0.75);

  private onHudUpdate: (hud: HudSnapshot) => void;
  private onMinimapUpdate: (map: MinimapSnapshot) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onMinimapUpdate: (map: MinimapSnapshot) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onMinimapUpdate = onMinimapUpdate;

    this.loadProfile();

    // Software WebGL guard per Three.js directive
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.3, 950);

    // Mandatory Studio RoomEnvironment PMREM
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.setupLighting();
    this.setupCity();
    this.setupPlayerAndStarterEntities();
    this.applyTimeOfDay(this.timeOfDay);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.emitHud();
    this.emitMinimap();
    this.startLoop();
  }

  private loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedProfile>;
        if (typeof parsed.cash === 'number') this.cash = parsed.cash;
        if (typeof parsed.contractsCompleted === 'number') this.contractsCompleted = parsed.contractsCompleted;
        if (typeof parsed.stuntsCompleted === 'number') this.stuntsCompleted = parsed.stuntsCompleted;
        if (Array.isArray(parsed.completedStoryIds)) {
          this.completedStoryIds = parsed.completedStoryIds.filter((s) => typeof s === 'string');
        }
        if (typeof parsed.totalChaosScore === 'number') this.totalChaosScore = parsed.totalChaosScore;
        if (parsed.preferredStarter) this.preferredStarter = parsed.preferredStarter;
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveProfile() {
    try {
      const data: SavedProfile = {
        cash: Math.floor(this.cash),
        contractsCompleted: this.contractsCompleted,
        stuntsCompleted: this.stuntsCompleted,
        storyMissionsCompleted: this.completedStoryIds.length,
        completedStoryIds: this.completedStoryIds,
        totalChaosScore: Math.floor(this.totalChaosScore),
        preferredStarter: this.preferredStarter,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3f2e21, 0.75);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    this.keyLight.position.set(120, 140, 80);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 360;
    const d = 110;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Sun/Moon backdrop disc in the eastern coastal sky
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(28, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfdba74, fog: false })
    );
    this.sunOrb.position.set(520, 125, -180);
    this.scene.add(this.sunOrb);
  }

  private setupCity() {
    const built = buildSunsetBayCity(this.textures);
    this.scene.add(built.cityGroup);
    this.buildings = built.buildings;
    this.ramps = built.ramps;
    this.props = built.props;
    this.waterMesh = built.waterMesh;
    this.fountainWater = built.fountainWater;
    this.safehouseZone = built.safehouseZone;
    this.skyUniforms = built.skyUniforms;
    this.ferrisWheel = built.ferrisWheel;

    // Police Helicopter (flies overhead at Wanted 3+)
    this.chopper = createPoliceChopperMesh();
    this.chopper.group.visible = false;
    this.scene.add(this.chopper.group);

    // Pooled asphalt tire skid marks
    const skidGeo = new THREE.PlaneGeometry(0.34, 1.35);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.rotation.order = 'YXZ';
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push(m);
    }

    // Custom GPS Waypoint Sky Beacon
    this.waypointMarkerMesh = new THREE.Group();
    const wpRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 3.0, 28),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
    );
    wpRing.rotation.x = -Math.PI / 2;
    wpRing.position.y = 0.22;
    const wpBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.4, 52, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    wpBeam.position.y = 26;
    this.waypointMarkerMesh.add(wpRing, wpBeam);
    this.waypointMarkerMesh.visible = false;
    this.scene.add(this.waypointMarkerMesh);

    // Safehouse Villa glowing emerald porch marker
    this.safehouseBeaconMesh = new THREE.Group();
    this.safehouseBeaconMesh.position.set(this.safehouseZone.x, 0.22, this.safehouseZone.z);
    const homeRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.3, 28),
      new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
    );
    homeRing.rotation.x = -Math.PI / 2;
    const homeIcon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      })
    );
    homeIcon.position.y = 1.9;
    this.safehouseBeaconMesh.add(homeRing, homeIcon);
    this.scene.add(this.safehouseBeaconMesh);

    // Active contract / mission target beacon ring
    this.contractMarkerMesh = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.5, 0.25, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.position.y = 0.2;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 1.8, 38, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 19;
    this.contractMarkerMesh.add(ring, beam);
    this.contractMarkerMesh.visible = false;
    this.scene.add(this.contractMarkerMesh);

    // Boss Mission Givers stationed around Sunset Bay
    for (const boss of BOSS_SPECS) {
      const rig = createCharacterRig(
        {
          shirtColor: boss.shirtColor,
          pantsColor: boss.pantsColor,
          skinColor: boss.skinColor,
          hairColor: boss.hairColor,
          isPlayer: true, // gives sharp shades + collar detail
        },
        this.textures.contactShadow
      );
      rig.group.position.set(boss.x, 0.18, boss.z);
      // Face toward the nearest main street
      rig.group.rotation.y = boss.id === 'elena' ? -Math.PI / 2 : 0;
      this.scene.add(rig.group);

      const bRing = new THREE.Mesh(
        new THREE.RingGeometry(1.7, 2.25, 24),
        new THREE.MeshBasicMaterial({ color: boss.beaconColor, side: THREE.DoubleSide })
      );
      bRing.rotation.x = -Math.PI / 2;
      bRing.position.set(boss.x, 0.22, boss.z);
      this.scene.add(bRing);

      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({
          color: boss.beaconColor,
          emissive: boss.beaconColor,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        })
      );
      diamond.position.set(boss.x, 2.65, boss.z);
      this.scene.add(diamond);

      this.bosses.push({ spec: boss, rig, ring: bRing, diamond });
    }

    // Side Street Contract starter pads (offset away from Bosses)
    const padSpecs: Array<{
      type: ContractType;
      title: string;
      description: string;
      reward: number;
      x: number;
      z: number;
      color: number;
    }> = [
      {
        type: 'courier',
        title: 'Ocean Boulevard Dash',
        description: 'Race through 4 street checkpoints before time runs out.',
        reward: 1200,
        x: 16,
        z: -24,
        color: 0x06b6d4,
      },
      {
        type: 'repo',
        title: 'Harbor Hot Repo',
        description: 'Steal the marked Vortex GT and deliver it to Harbor Docks.',
        reward: 1800,
        x: -24,
        z: 24,
        color: 0xf59e0b,
      },
      {
        type: 'stunt',
        title: 'Bay Stunt Showdown',
        description: 'Hit 2 stunt ramps for big air across Sunset Bay.',
        reward: 1500,
        x: 84,
        z: 24,
        color: 0xec4899,
      },
    ];

    for (const p of padSpecs) {
      const grp = new THREE.Group();
      grp.position.set(p.x, 0.08, p.z);
      const padRing = new THREE.Mesh(
        new THREE.RingGeometry(2.1, 2.7, 28),
        new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide })
      );
      padRing.rotation.x = -Math.PI / 2;
      const diamond = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.75, 0),
        new THREE.MeshStandardMaterial({
          color: p.color,
          emissive: p.color,
          emissiveIntensity: 1.3,
          roughness: 0.2,
        })
      );
      diamond.position.y = 2.0;
      grp.add(padRing, diamond);
      this.scene.add(grp);
      this.contractPads.push({ ...p, mesh: grp });
    }
  }

  private setupPlayerAndStarterEntities() {
    // Player Rig (Vice teal/coral jacket)
    this.playerRig = createCharacterRig(
      {
        shirtColor: 0x0891b2,
        pantsColor: 0x1e293b,
        skinColor: 0xe5b899,
        hairColor: 0x1c1917,
        isPlayer: true,
      },
      this.textures.contactShadow
    );
    this.playerX = 0;
    this.playerZ = 27;
    this.playerY = 0;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    setCharacterWeaponPose(this.playerRig, this.playerWeapon);
    this.scene.add(this.playerRig.group);

    // Spawn player's starter car right across the street AND another personal car in the Safehouse driveway
    this.spawnVehicle(this.preferredStarter, 10, 30, Math.PI / 2, false, false, 0xe11d48);
    this.spawnVehicle(
      this.preferredStarter,
      this.safehouseZone.carX,
      this.safehouseZone.carZ,
      Math.PI,
      false,
      false,
      0xf4f4f5
    );

    // Parked showcase cars near Plaza & Ocean Drive
    this.spawnVehicle('muscle', -18, -30, -Math.PI / 2, false, false, 0xf59e0b);
    this.spawnVehicle('sport', 150, -18, 0, false, false, 0x06b6d4);
    this.spawnVehicle('taxi', 30, 18, Math.PI, false, false);

    // Autonomous AI Traffic Cars (14 vehicles cruising road grid with visible drivers inside)
    const trafficTypes: VehicleArchetype[] = ['sedan', 'taxi', 'muscle', 'suv', 'sport'];
    const driverShirts = [0xf43f5e, 0x3b82f6, 0xf59e0b, 0x10b981, 0xa855f7, 0xe4e4e7];
    for (let i = 0; i < 14; i++) {
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const dir = i % 4;
      const laneOffset = 3.3;
      const along = -135 + ((i * 37) % 270);
      let x = 0;
      let z = 0;
      if (dir === 0) {
        x = road - laneOffset;
        z = along;
      } else if (dir === 2) {
        x = road + laneOffset;
        z = along;
      } else if (dir === 1) {
        z = road + laneOffset;
        x = along;
      } else {
        z = road - laneOffset;
        x = along;
      }
      const arch = trafficTypes[i % trafficTypes.length];
      const shirt = driverShirts[i % driverShirts.length];
      const v = this.spawnVehicle(arch, x, z, dir * (Math.PI / 2), false, false, undefined, 'npc', shirt);
      v.aiDir = dir;
      v.aiLaneOffset = laneOffset;
      v.speed = 11 + Math.random() * 5;
    }

    // 2 Ambient Police Patrol Cruisers with officers inside
    const p1 = this.spawnVehicle('police', -90 - 3.3, 45, 0, false, true, undefined, 'police');
    p1.aiDir = 0;
    p1.speed = 12;
    const p2 = this.spawnVehicle('police', 90 + 3.3, -45, Math.PI, false, true, undefined, 'police');
    p2.aiDir = 2;
    p2.speed = 12;

    // 18 Walking Pedestrians on sidewalks
    const shirtPalette = [0xf43f5e, 0x3b82f6, 0xf59e0b, 0x10b981, 0xa855f7, 0xf4f4f5];
    const pantsPalette = [0x1e293b, 0x3f3f46, 0x78350f, 0x334155];
    const skinPalette = [0xf1c27d, 0xd99b66, 0x8d5524, 0xc68642];
    for (let i = 0; i < 18; i++) {
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const side = i % 2 === 0 ? 8.6 : -8.6;
      const along = -140 + ((i * 43) % 280);
      const onNS = i % 3 !== 0;
      const px = onNS ? road + side : along;
      const pz = onNS ? along : road + side;

      const rig = createCharacterRig(
        {
          shirtColor: shirtPalette[i % shirtPalette.length],
          pantsColor: pantsPalette[i % pantsPalette.length],
          skinColor: skinPalette[i % skinPalette.length],
          hairColor: i % 2 === 0 ? 0x1c1917 : 0x713f12,
        },
        this.textures.contactShadow
      );
      rig.group.position.set(px, 0.18, pz);
      this.scene.add(rig.group);
      this.peds.push({
        id: this.nextEntityId++,
        rig,
        x: px,
        y: 0.18,
        z: pz,
        heading: onNS ? (i % 2 === 0 ? 0 : Math.PI) : i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
        speed: 2.2 + Math.random() * 1.1,
        walkPhase: Math.random() * Math.PI * 2,
        panicTimer: 0,
        alive: true,
        respawnTimer: 0,
        isCop: false,
        health: 40,
        shootCooldown: 0,
      });
    }

    // Scattered Pickups across Sunset Bay
    const pickupSpots: Array<{ kind: PickupEntity['kind']; x: number; z: number }> = [
      { kind: 'cash', x: 0, z: 12 },
      { kind: 'cash', x: 150, z: -30 },
      { kind: 'cash', x: -90, z: -90 },
      { kind: 'cash', x: -60, z: 112 },
      { kind: 'cash', x: 185, z: 25 },
      { kind: 'health', x: 14, z: -14 },
      { kind: 'health', x: -150, z: 30 },
      { kind: 'armor', x: -30, z: -120 },
      { kind: 'ammo', x: 30, z: -90 },
      { kind: 'ammo', x: -90, z: 90 },
      { kind: 'repair', x: -60, z: 90 },
      { kind: 'repair', x: 90, z: 30 },
    ];
    pickupSpots.forEach((p) => this.createPickup(p.kind, p.x, p.z));
  }

  private createPickup(kind: PickupEntity['kind'], x: number, z: number) {
    const grp = new THREE.Group();
    grp.position.set(x, 1.0, z);
    const colorMap: Record<PickupEntity['kind'], number> = {
      cash: 0x22c55e,
      health: 0xef4444,
      armor: 0x3b82f6,
      ammo: 0xf59e0b,
      repair: 0x06b6d4,
    };
    const col = colorMap[kind];
    const geo =
      kind === 'cash'
        ? new THREE.BoxGeometry(0.9, 0.55, 0.5)
        : kind === 'health'
          ? new THREE.BoxGeometry(0.75, 0.75, 0.45)
          : new THREE.OctahedronGeometry(0.55, 0);

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.4,
      })
    );
    mesh.castShadow = true;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.95, 20),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.85;
    grp.add(mesh, halo);
    this.scene.add(grp);

    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      mesh: grp,
      x,
      z,
      active: true,
      respawnTimer: 0,
    });
  }

  private spawnVehicle(
    archetype: VehicleArchetype,
    x: number,
    z: number,
    heading: number,
    isPlayer: boolean,
    isPolice: boolean,
    customColor?: number,
    occupantRole: OccupantRole = 'none',
    occupantShirtColor = 0x3b82f6
  ): VehicleEntity {
    const rig = createVehicleMesh(archetype, this.textures.contactShadow, customColor);
    setVehicleOccupant(rig, occupantRole, occupantShirtColor);
    rig.group.position.set(x, 0, z);
    rig.group.rotation.y = heading;
    this.scene.add(rig.group);

    const entity: VehicleEntity = {
      id: this.nextEntityId++,
      rig,
      x,
      y: 0,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      heading,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      health: archetype === 'suv' || archetype === 'police' ? 140 : 100,
      maxHealth: archetype === 'suv' || archetype === 'police' ? 140 : 100,
      isPlayer,
      isPolice,
      isRepoTarget: false,
      occupantRole,
      occupantShirtColor,
      aiDir: Math.round(heading / (Math.PI / 2)) & 3,
      aiLaneOffset: 3.3,
      aiTurnCooldown: 0,
      wrecked: false,
      wreckTimer: 0,
      airTime: 0,
      wasAirborne: false,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    dom.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    dom.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    dom.addEventListener('touchend', this.handleTouchEnd);
    dom.addEventListener('touchcancel', this.handleTouchEnd);
    dom.addEventListener('wheel', this.handleWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.phase === 'playing' || this.phase === 'cutscene') e.preventDefault();
    }
    this.keys[e.code] = true;

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (this.phase === 'cutscene') {
      if (e.code === 'Space' || e.code === 'Enter') {
        this.advanceCutscene();
      } else if (e.code === 'Escape') {
        this.skipCutscene();
      }
      return;
    }

    if (e.code === 'Tab' || e.code === 'KeyG') {
      if (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'map') {
        e.preventDefault();
        this.toggleFullMap();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'map') {
        this.toggleFullMap();
      } else {
        this.togglePause();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'KeyF' || e.code === 'Enter') {
      this.hijackOrExitVehicle();
    } else if (e.code === 'KeyR') {
      this.cycleRadio();
    } else if (e.code === 'KeyC') {
      this.cycleCameraMode();
    } else if (e.code === 'KeyT') {
      this.cycleTimeOfDay();
    } else if (e.code === 'Digit1') {
      this.setWeapon('fists');
    } else if (e.code === 'Digit2') {
      this.setWeapon('pistol');
    } else if (e.code === 'Digit3') {
      this.setWeapon('smg');
    } else if (e.code === 'KeyM') {
      this.interactWithBossOrContract();
    } else if (e.code === 'KeyH') {
      this.tryUseSafehouse();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private handleMouseDown = (e: MouseEvent) => {
    this.sound.init();
    if (this.phase !== 'playing') return;
    if (e.button === 0 && !this.drivenVehicle) {
      this.fireWeapon();
    }
    if (e.button === 2 || e.button === 0) {
      this.isDraggingCamera = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.isDraggingCamera || this.phase !== 'playing') return;
    const rawDx = e.clientX - this.lastMouseX;
    const rawDy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    const dx = this.cssRotatedLandscape ? rawDy : rawDx;
    const dy = this.cssRotatedLandscape ? -rawDx : rawDy;
    this.cameraYaw -= dx * 0.0055;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, 0.08, 0.92);
  };

  private handleMouseUp = () => {
    this.isDraggingCamera = false;
  };

  private handleWheel = (e: WheelEvent) => {
    this.cameraDist = THREE.MathUtils.clamp(this.cameraDist + e.deltaY * 0.008, 6.5, 22);
  };

  private handleTouchStart = (e: TouchEvent) => {
    this.sound.init();
    if (this.phase !== 'playing') return;
    if (this.cameraTouchId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      this.cameraTouchId = t.identifier;
      this.lastTouchX = t.clientX;
      this.lastTouchY = t.clientY;
      this.isDraggingCamera = true;
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.cameraTouchId === null || this.phase !== 'playing') return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.cameraTouchId) {
        e.preventDefault();
        const rawDx = t.clientX - this.lastTouchX;
        const rawDy = t.clientY - this.lastTouchY;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
        const dx = this.cssRotatedLandscape ? rawDy : rawDx;
        const dy = this.cssRotatedLandscape ? -rawDx : rawDy;
        this.cameraYaw -= dx * 0.007;
        this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.005, 0.08, 0.92);
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent) => {
    if (this.cameraTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.cameraTouchId) {
        this.cameraTouchId = null;
        this.isDraggingCamera = false;
        break;
      }
    }
  };

  private addCash(amount: number) {
    if (amount === 0) return;
    this.cash = Math.max(0, this.cash + amount);
    this.lastCashDelta = Math.round(amount);
    this.lastCashDeltaId += 1;
  }

  // --- Public API for React UI Controls ---

  public startGame(starter?: VehicleArchetype) {
    this.sound.init();
    if (starter && starter !== this.preferredStarter) {
      this.preferredStarter = starter;
      this.saveProfile();
      if (!this.drivenVehicle) {
        this.spawnStarterCar(starter);
      }
    }
    this.phase = 'playing';
    this.showToast('Welcome to Sunset Bay', 'Press F near any car to hijack · WASD to move');
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.sound.updateContinuous(false, 0, false, false, 0, this.elapsed);
      this.sound.setInVehicle(false);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.sound.setInVehicle(Boolean(this.drivenVehicle));
    } else if (this.phase === 'map') {
      this.phase = 'paused';
      this.sound.updateContinuous(false, 0, false, false, 0, this.elapsed);
      this.sound.setInVehicle(false);
    }
    this.emitHud();
  }

  public toggleFullMap() {
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.phaseBeforeMap = this.phase;
      this.phase = 'map';
      this.sound.updateContinuous(false, 0, false, false, 0, this.elapsed);
      this.sound.setInVehicle(false);
    } else if (this.phase === 'map') {
      this.phase = this.phaseBeforeMap;
      if (this.phase === 'playing') {
        this.sound.setInVehicle(Boolean(this.drivenVehicle));
      }
    }
    this.emitHud();
    this.emitMinimap();
  }

  public setWaypoint(x: number, z: number) {
    this.waypointX = THREE.MathUtils.clamp(x, -195, 275);
    this.waypointZ = THREE.MathUtils.clamp(z, -185, 185);
    this.waypointMarkerMesh.position.set(this.waypointX, 0, this.waypointZ);
    this.waypointMarkerMesh.visible = true;
    this.sound.playPickup();
    this.showToast('GPS Waypoint Set', `Follow cyan beacon (${Math.round(this.waypointX)}, ${Math.round(this.waypointZ)})`);
    this.emitHud();
    this.emitMinimap();
  }

  public clearWaypoint() {
    this.waypointX = null;
    this.waypointZ = null;
    this.waypointMarkerMesh.visible = false;
    this.emitHud();
    this.emitMinimap();
  }

  public respawnAfterWasted() {
    this.sound.init();
    const fee = Math.min(250, Math.floor(this.cash * 0.15));
    this.addCash(-fee);
    this.playerHealth = 100;
    this.playerArmor = 25;
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedEvading = false;
    this.drivenVehicle = null;
    this.sound.setInVehicle(false);
    this.playerX = 0;
    this.playerZ = 27;
    this.playerY = 0;
    this.playerVy = 0;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    this.phase = 'playing';
    this.wastedReason = null;
    this.showToast('Discharged from Bay Medical', fee > 0 ? `Hospital fee: -$${fee}` : 'Back on the streets');
    this.saveProfile();
    this.emitHud();
  }

  public setCssRotatedLandscape(rotated: boolean) {
    this.cssRotatedLandscape = rotated;
    requestAnimationFrame(() => this.handleResize());
  }

  public setVirtualInput(patch: Partial<typeof this.virtualInput>) {
    this.sound.init();
    Object.assign(this.virtualInput, patch);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.sound.setMuted(muted);
    this.emitHud();
  }

  public cycleRadio() {
    this.sound.init();
    this.radioStation = (((this.radioStation + 1) % 3) as RadioStationId);
    this.sound.setRadioStation(this.radioStation, Boolean(this.drivenVehicle));
    this.showToast(RADIO_NAMES[this.radioStation], this.drivenVehicle ? 'Tuned' : 'Enter a vehicle to listen');
    this.emitHud();
  }

  public cycleCameraMode() {
    const order: CameraMode[] = ['chase', 'far', 'hood'];
    this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.showToast(`Camera: ${this.cameraMode.toUpperCase()}`, null);
    this.emitHud();
  }

  public cycleTimeOfDay() {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(this.timeOfDay) + 1) % order.length];
    this.applyTimeOfDay(next);
    this.showToast(`Time: ${next.charAt(0).toUpperCase() + next.slice(1)}`, null);
    this.emitHud();
  }

  public applyTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
    if (tod === 'day') {
      this.skyUniforms.uTop.value.setHex(0x0284c7);
      this.skyUniforms.uMid.value.setHex(0x38bdf8);
      this.skyUniforms.uBot.value.setHex(0xbae6fd);
      this.scene.background = new THREE.Color(0x7dd3fc);
      this.scene.fog = new THREE.FogExp2(0x93c5fd, 0.0022);
      this.keyLight.color.setHex(0xfffbeb);
      this.keyLight.intensity = 2.4;
      this.keyLight.position.set(110, 175, 70);
      this.hemiLight.color.setHex(0xbae6fd);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 0.9;
      (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(0xfef08a);
      this.sunOrb.position.set(480, 230, -140);
    } else if (tod === 'sunset') {
      this.skyUniforms.uTop.value.setHex(0x1e1b4b);
      this.skyUniforms.uMid.value.setHex(0xe11d48);
      this.skyUniforms.uBot.value.setHex(0xfb923c);
      this.scene.background = new THREE.Color(0xd97757);
      this.scene.fog = new THREE.FogExp2(0xd97757, 0.0025);
      this.keyLight.color.setHex(0xfdba74);
      this.keyLight.intensity = 2.25;
      this.keyLight.position.set(170, 95, -60);
      this.hemiLight.color.setHex(0xfecdd3);
      this.hemiLight.groundColor.setHex(0x3f2e21);
      this.hemiLight.intensity = 0.78;
      (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(0xfb7185);
      this.sunOrb.position.set(520, 95, -160);
    } else {
      this.skyUniforms.uTop.value.setHex(0x020617);
      this.skyUniforms.uMid.value.setHex(0x0f172a);
      this.skyUniforms.uBot.value.setHex(0x312e81);
      const night = new THREE.Color(0x090d1a);
      this.scene.background = night;
      this.scene.fog = new THREE.FogExp2(0x090d1a, 0.0033);
      this.keyLight.color.setHex(0x93c5fd);
      this.keyLight.intensity = 0.95;
      this.keyLight.position.set(-80, 160, 110);
      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x09090b);
      this.hemiLight.intensity = 0.55;
      (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(0xe2e8f0);
      this.sunOrb.position.set(-420, 210, 220);
    }
  }

  public setWeapon(w: WeaponId) {
    this.playerWeapon = w;
    setCharacterWeaponPose(this.playerRig, w);
    this.emitHud();
  }

  public spawnStarterCar(archetype: VehicleArchetype) {
    this.sound.init();
    this.preferredStarter = archetype;
    const spawnX = this.playerX + Math.sin(this.playerHeading) * 4.5;
    const spawnZ = this.playerZ + Math.cos(this.playerHeading) * 4.5;
    const clampedX = THREE.MathUtils.clamp(spawnX, -WORLD_BOUND + 8, WORLD_BOUND - 8);
    const clampedZ = THREE.MathUtils.clamp(spawnZ, -WORLD_BOUND + 8, WORLD_BOUND - 8);
    const v = this.spawnVehicle(archetype, clampedX, clampedZ, this.playerHeading, false, false);
    this.showToast(`${VEHICLE_SPECS[archetype].name} Delivered`, 'Press F to hop in');
    this.saveProfile();
    void v;
  }

  public hijackOrExitVehicle() {
    this.sound.init();
    if (this.phase !== 'playing') return;

    if (this.drivenVehicle) {
      // Bail / exit out the driver's left side
      const v = this.drivenVehicle;
      const exitX = v.x + Math.cos(v.heading) * (v.rig.halfWidth + 1.1);
      const exitZ = v.z - Math.sin(v.heading) * (v.rig.halfWidth + 1.1);
      v.isPlayer = false;
      v.occupantRole = 'none';
      v.rig.nitroFlames.forEach((f) => {
        f.visible = false;
      });
      setVehicleOccupant(v.rig, 'none');
      this.drivenVehicle = null;
      this.playerX = exitX;
      this.playerZ = exitZ;
      this.playerY = v.y;
      this.playerHeading = v.heading;
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.sound.playCarDoor();
      this.sound.setInVehicle(false);
      this.emitHud();
      return;
    }

    // Find closest drivable vehicle within 4.8m
    let best: VehicleEntity | null = null;
    let bestDist = 4.8;
    for (const v of this.vehicles) {
      if (v.wrecked) continue;
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }

    if (best) {
      const prevRole = best.occupantRole;
      const wasOccupied = prevRole === 'npc' || prevRole === 'police';
      const wasMovingTraffic = Math.abs(best.speed) > 1.5 || best.isPolice;

      // Eject previous driver onto the street if occupied!
      if (wasOccupied && this.peds.length > 0) {
        const victim = this.peds[Math.floor(Math.random() * this.peds.length)];
        victim.alive = true;
        victim.health = 40;
        victim.panicTimer = 10;
        victim.rig.group.rotation.x = 0;
        victim.x = best.x + Math.cos(best.heading) * (best.rig.halfWidth + 1.4);
        victim.z = best.z - Math.sin(best.heading) * (best.rig.halfWidth + 1.4);
        victim.y = 0.18;
        victim.rig.group.position.set(victim.x, victim.y, victim.z);
        const lines = prevRole === 'police' ? COP_SHOUT_LINES : HIJACK_VICTIM_LINES;
        this.addSpeechBubble(
          prevRole === 'police' ? 'SBPD Officer' : 'Driver',
          lines[Math.floor(Math.random() * lines.length)],
          victim.x,
          victim.y + 2.25,
          victim.z,
          prevRole === 'police' ? 'police' : 'ped',
          3.2
        );
      }

      best.isPlayer = true;
      best.occupantRole = 'player';
      setVehicleOccupant(best.rig, 'player');
      this.drivenVehicle = best;
      this.playerRig.group.visible = false;
      this.cameraYaw = best.heading;
      this.sound.playCarDoor();
      this.sound.setInVehicle(true);
      this.sound.setRadioStation(this.radioStation, true);

      if (best.isPolice) {
        this.addCrimeHeat(45, 'Hijacked Police Cruiser!');
      } else if (wasMovingTraffic || wasOccupied) {
        this.addCrimeHeat(22, 'Carjacking Reported');
      }

      if (wasOccupied) {
        this.sayPlayerQuip(PLAYER_QUIPS.hijack);
      }
      this.showToast(best.rig.specs.name, RADIO_NAMES[this.radioStation]);
      this.emitHud();
    }
  }

  public fireWeapon() {
    this.sound.init();
    if (this.phase !== 'playing' || this.drivenVehicle || this.shootTimer > 0) return;

    if (this.playerWeapon === 'fists') {
      this.shootTimer = 0.36;
      this.meleeAnimTimer = 0.28;
      this.sound.playMelee();
      const reachX = this.playerX + Math.sin(this.playerHeading) * 1.9;
      const reachZ = this.playerZ + Math.cos(this.playerHeading) * 1.9;
      for (const ped of this.peds) {
        if (!ped.alive) continue;
        if (Math.hypot(ped.x - reachX, ped.z - reachZ) < 1.8) {
          this.damagePed(ped, 25);
        }
      }
      return;
    }

    if (this.playerAmmo[this.playerWeapon] <= 0) {
      this.setWeapon('fists');
      this.showToast('Out of Ammo', 'Switched to Unarmed');
      return;
    }

    this.playerAmmo[this.playerWeapon] -= 1;
    const isSmg = this.playerWeapon === 'smg';
    this.shootTimer = isSmg ? 0.11 : 0.28;
    this.meleeAnimTimer = 0.12;
    this.sound.playGunshot(isSmg);

    const dirX = Math.sin(this.playerHeading);
    const dirZ = Math.cos(this.playerHeading);
    const sideX = Math.cos(this.playerHeading);
    const sideZ = -Math.sin(this.playerHeading);
    const muzzleX = this.playerX + dirX * 1.02 + sideX * 0.38;
    const muzzleZ = this.playerZ + dirZ * 1.02 + sideZ * 0.38;
    const muzzleY = this.playerY + 1.4;

    this.spawnBullet(muzzleX, muzzleY, muzzleZ, dirX, dirZ, true, isSmg ? 22 : 34);
    this.spawnParticles(muzzleX, muzzleY, muzzleZ, 3, 0xfef08a, 4);
    this.cameraShake = Math.max(this.cameraShake, isSmg ? 0.045 : 0.075);
    this.addCrimeHeat(6);

    if (this.playerQuipCooldown <= 0 && Math.random() < 0.25) {
      this.sayPlayerQuip(PLAYER_QUIPS.shoot);
    }

    // Panic nearby pedestrians with speech
    for (const ped of this.peds) {
      if (!ped.alive) continue;
      const d = Math.hypot(ped.x - this.playerX, ped.z - this.playerZ);
      if (d < 16) {
        if (ped.panicTimer <= 0 && Math.random() < 0.4) {
          this.addSpeechBubble(
            'Citizen',
            PED_PANIC_LINES[Math.floor(Math.random() * PED_PANIC_LINES.length)],
            ped.x,
            ped.y + 2.25,
            ped.z,
            'ped',
            2.6
          );
        }
        ped.panicTimer = 8;
      }
    }
  }

  private getNextStoryMission(): StoryMissionSpec {
    const next = STORY_MISSIONS.find((m) => !this.completedStoryIds.includes(m.id));
    return next ?? STORY_MISSIONS[0];
  }

  public tryUseSafehouse(): boolean {
    if (this.phase !== 'playing') return false;
    const d = Math.hypot(this.playerX - this.safehouseZone.x, this.playerZ - this.safehouseZone.z);
    if (d > 6.5) return false;
    this.playerHealth = this.playerMaxHealth;
    this.playerArmor = 100;
    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedEvading = false;
    if (this.drivenVehicle) {
      this.drivenVehicle.health = this.drivenVehicle.maxHealth;
    }
    this.sound.playPickup();
    this.sayPlayerQuip(PLAYER_QUIPS.safehouse);
    this.showToast("Leo's Safehouse Villa", 'Health & Armor 100% · Wanted Heat Cleared');
    this.saveProfile();
    this.emitHud();
    return true;
  }

  public interactWithBossOrContract() {
    if (this.phase !== 'playing') return;
    if (this.tryUseSafehouse()) return;

    // Check if near any Boss NPC
    if (!this.activeContract) {
      for (const b of this.bosses) {
        if (Math.hypot(b.spec.x - this.playerX, b.spec.z - this.playerZ) < 6.0) {
          const next = this.getNextStoryMission();
          const bossMission =
            next.bossId === b.spec.id
              ? next
              : STORY_MISSIONS.find((m) => m.bossId === b.spec.id) ?? next;
          this.startStoryMission(bossMission);
          return;
        }
      }
    }

    this.toggleNearestOrRandomContract();
  }

  public startNextStoryMission() {
    this.sound.init();
    if (this.phase === 'paused') {
      this.phase = 'playing';
    }
    const next = this.getNextStoryMission();
    this.startStoryMission(next);
  }

  public startStoryMission(mission: StoryMissionSpec) {
    const bossObj = this.bosses.find((b) => b.spec.id === mission.bossId) ?? this.bosses[0];
    // Exit vehicle cleanly if driving so cutscene shows characters face-to-face
    if (this.drivenVehicle) {
      this.drivenVehicle.isPlayer = false;
      this.drivenVehicle.occupantRole = 'none';
      setVehicleOccupant(this.drivenVehicle.rig, 'none');
      this.drivenVehicle = null;
      this.sound.setInVehicle(false);
    }

    // Position Leo facing Boss 2.3m away on the sidewalk
    const bx = bossObj.spec.x;
    const bz = bossObj.spec.z;
    const facingAngle = bossObj.spec.id === 'elena' ? -Math.PI / 2 : 0;
    bossObj.rig.group.rotation.y = facingAngle;

    this.playerX = bx + Math.sin(facingAngle) * 2.35;
    this.playerZ = bz + Math.cos(facingAngle) * 2.35;
    this.playerY = 0.18;
    this.playerHeading = facingAngle + Math.PI;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerHeading;

    this.cutsceneState = {
      active: true,
      mission,
      mode: 'intro',
      bossRig: bossObj.rig,
      bossX: bx,
      bossZ: bz,
      lines: mission.introLines,
      lineIndex: 0,
      restorePos: null,
    };
    this.phase = 'cutscene';
    this.sound.updateContinuous(false, 0, false, false, 0, this.elapsed);
    this.emitHud();
  }

  public advanceCutscene() {
    if (!this.cutsceneState || this.phase !== 'cutscene') return;
    this.sound.init();
    this.cutsceneState.lineIndex += 1;
    if (this.cutsceneState.lineIndex >= this.cutsceneState.lines.length) {
      this.finishCutscene();
    } else {
      this.emitHud();
    }
  }

  public skipCutscene() {
    if (!this.cutsceneState || this.phase !== 'cutscene') return;
    this.finishCutscene();
  }

  private finishCutscene() {
    const cs = this.cutsceneState;
    if (!cs) return;
    this.cutsceneState = null;

    // Reset arm poses cleanly
    cs.bossRig.rightArmPivot.rotation.x = 0;
    cs.bossRig.leftArmPivot.rotation.x = 0;
    this.playerRig.rightArmPivot.rotation.x = this.playerWeapon === 'fists' ? 0 : -Math.PI * 0.48;
    this.playerRig.leftArmPivot.rotation.x = 0;

    if (cs.restorePos) {
      this.playerX = cs.restorePos.x;
      this.playerY = cs.restorePos.y;
      this.playerZ = cs.restorePos.z;
      this.playerHeading = cs.restorePos.heading;
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerHeading;
    }

    this.phase = 'playing';

    if (cs.mode === 'intro') {
      this.activateStoryContract(cs.mission);
    } else {
      this.showToast(`Mission Complete: ${cs.mission.title}`, `+$${cs.mission.reward} Wired!`);
    }
    this.emitHud();
  }

  private activateStoryContract(m: StoryMissionSpec) {
    if (m.contractType === 'repo') {
      const repoCar = this.spawnVehicle('sport', -90, -90, 0, false, false, 0xfacc15);
      repoCar.isRepoTarget = true;
    } else if (m.contractType === 'evade') {
      this.wantedLevel = Math.max(this.wantedLevel, 3);
      this.wantedHeat = 110;
      this.ensurePolicePresence();
    }

    this.activeContract = {
      id: m.id,
      type: m.contractType,
      title: m.title,
      description: m.description,
      reward: m.reward,
      timeLeft: m.timeLimit,
      maxTime: m.timeLimit,
      targetX: m.targetX,
      targetZ: m.targetZ,
      checkpointIndex: 0,
      totalCheckpoints: m.totalCheckpoints,
      progressValue: 0,
      isStoryMission: true,
      storyMissionId: m.id,
    };

    this.contractMarkerMesh.position.set(m.targetX, 0, m.targetZ);
    this.contractMarkerMesh.visible = true;
    this.showToast(`Mission Active: ${m.title}`, `Reward: $${m.reward}`);
  }

  public toggleNearestOrRandomContract() {
    if (this.activeContract) {
      this.activeContract = null;
      this.contractMarkerMesh.visible = false;
      this.showToast('Contract Cancelled', null);
      this.emitHud();
      return;
    }
    let closest = this.contractPads[0];
    let bestD = Infinity;
    for (const p of this.contractPads) {
      const d = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
      if (d < bestD) {
        bestD = d;
        closest = p;
      }
    }
    if (closest) {
      this.startContract(closest.type);
    }
  }

  public startContract(type: ContractType) {
    if (type === 'courier') {
      this.activeContract = {
        id: 'courier_' + Date.now(),
        type: 'courier',
        title: 'Ocean Boulevard Dash',
        description: 'Drive through checkpoint 1 of 4 along the coast.',
        reward: 1200,
        timeLeft: 75,
        maxTime: 75,
        targetX: 150,
        targetZ: 90,
        checkpointIndex: 0,
        totalCheckpoints: 4,
      };
    } else if (type === 'repo') {
      const repoCar = this.spawnVehicle('sport', -90, -90, 0, false, false, 0xfacc15);
      repoCar.isRepoTarget = true;
      this.activeContract = {
        id: 'repo_' + Date.now(),
        type: 'repo',
        title: 'Harbor Hot Repo',
        description: 'Steal the gold Vortex GT in Downtown (-90, -90).',
        reward: 1800,
        timeLeft: 95,
        maxTime: 95,
        targetX: -90,
        targetZ: -90,
        checkpointIndex: 0,
        totalCheckpoints: 2,
      };
    } else if (type === 'stunt') {
      this.activeContract = {
        id: 'stunt_' + Date.now(),
        type: 'stunt',
        title: 'Bay Stunt Showdown',
        description: 'Launch off 2 yellow stunt ramps at high speed.',
        reward: 1500,
        timeLeft: 90,
        maxTime: 90,
        targetX: -60,
        targetZ: 129,
        checkpointIndex: 0,
        totalCheckpoints: 2,
        progressValue: 0,
      };
    } else {
      this.activeContract = {
        id: 'evade_' + Date.now(),
        type: 'evade',
        title: 'Heatwave Escape',
        description: 'Clear your wanted level to collect the payout.',
        reward: 2200,
        timeLeft: 100,
        maxTime: 100,
        targetX: 0,
        targetZ: 0,
        checkpointIndex: 0,
        totalCheckpoints: 1,
      };
      this.wantedLevel = Math.max(this.wantedLevel, 3);
      this.wantedHeat = 100;
    }

    this.contractMarkerMesh.position.set(this.activeContract.targetX, 0, this.activeContract.targetZ);
    this.contractMarkerMesh.visible = true;
    this.showToast(`Contract: ${this.activeContract.title}`, `Reward: $${this.activeContract.reward}`);
    this.emitHud();
  }

  private addSpeechBubble(
    speaker: string,
    text: string,
    x: number,
    y: number,
    z: number,
    tone: 'ped' | 'player' | 'boss' | 'police',
    ttl = 3.0
  ) {
    this.speechBubbles.push({
      id: this.nextEntityId++,
      speaker,
      text,
      x,
      y,
      z,
      tone,
      ttl,
    });
    if (this.speechBubbles.length > 6) {
      this.speechBubbles.shift();
    }
  }

  private sayPlayerQuip(lines: string[]) {
    if (this.playerQuipCooldown > 0) return;
    this.playerQuipCooldown = 3.5;
    const text = lines[Math.floor(Math.random() * lines.length)];
    this.addSpeechBubble('Leo', text, this.playerX, this.playerY + 2.3, this.playerZ, 'player', 2.8);
  }

  private showToast(title: string, subtext: string | null) {
    this.toastMessage = title;
    this.toastSubtext = subtext;
    this.toastTimer = 3.2;
  }

  private addCrimeHeat(amount: number, label?: string) {
    this.wantedHeat += amount;
    const prevLevel = this.wantedLevel;
    if (this.wantedHeat >= 15 && this.wantedLevel < 1) this.wantedLevel = 1;
    if (this.wantedHeat >= 50 && this.wantedLevel < 2) this.wantedLevel = 2;
    if (this.wantedHeat >= 100 && this.wantedLevel < 3) this.wantedLevel = 3;
    if (this.wantedHeat >= 170 && this.wantedLevel < 4) this.wantedLevel = 4;
    if (this.wantedHeat >= 250 && this.wantedLevel < 5) this.wantedLevel = 5;

    if (this.wantedLevel > prevLevel) {
      this.wantedCooldown = 14 + this.wantedLevel * 4;
      this.ensurePolicePresence();
      if (label) this.showToast(label, `Wanted Level: ${this.wantedLevel} Star${this.wantedLevel > 1 ? 's' : ''}`);
    } else if (this.wantedLevel > 0) {
      this.wantedCooldown = Math.max(this.wantedCooldown, 12 + this.wantedLevel * 3);
    }
  }

  private ensurePolicePresence() {
    const activeCops = this.vehicles.filter((v) => v.isPolice && !v.wrecked && !v.isPlayer).length;
    const desired = Math.min(5, this.wantedLevel + 1);
    for (let i = activeCops; i < desired; i++) {
      const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
      const angle = Math.random() * Math.PI * 2;
      const sx = THREE.MathUtils.clamp(this.playerX + Math.cos(angle) * 75, -WORLD_BOUND + 12, WORLD_BOUND - 12);
      const sz = THREE.MathUtils.clamp(road, -WORLD_BOUND + 12, WORLD_BOUND - 12);
      this.spawnVehicle('police', sx, sz, Math.random() * Math.PI * 2, false, true, undefined, 'police');
    }
  }

  private spawnBullet(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    fromPlayer: boolean,
    damage: number
  ) {
    const mat = new THREE.MeshBasicMaterial({ color: fromPlayer ? 0xfef08a : 0xf87171 });
    const mesh = new THREE.Mesh(this.sharedBulletGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.atan2(dx, dz);
    this.scene.add(mesh);
    this.bullets.push({
      mesh,
      vx: dx * 72,
      vy: 0,
      vz: dz * 72,
      life: 0.9,
      fromPlayer,
      damage,
    });
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed: number,
    scale = 1
  ) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.set(x, y, z);
      m.scale.setScalar(scale * (0.6 + Math.random() * 0.7));
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed,
        vy: Math.random() * speed * 0.7 + 1.2,
        vz: (Math.random() - 0.5) * speed,
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9,
        scaleRate: -0.6,
      });
    }
  }

  // --- Main Loop & Software-WebGL Pacing ---

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (this.phase === 'playing') {
        this.elapsed += dt;
        this.stepSimulation(dt);
      } else if (this.phase === 'cutscene') {
        this.elapsed += dt;
        this.stepCutscene(dt);
      } else if (this.phase === 'title') {
        this.elapsed += dt;
        this.stepTitleShowcase(dt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepTitleShowcase(dt: number) {
    const angle = this.elapsed * 0.16;
    this.camera.position.set(Math.sin(angle) * 68, 28, Math.cos(angle) * 68);
    this.camera.lookAt(0, 6, 0);
    this.textures.water.offset.x += dt * 0.015;
    this.textures.water.offset.y += dt * 0.008;
    this.ferrisWheel.rotation.z += dt * 0.25;
  }

  private stepCutscene(dt: number) {
    const cs = this.cutsceneState;
    if (!cs) return;

    this.textures.water.offset.x += dt * 0.015;
    this.textures.water.offset.y += dt * 0.008;

    const line = cs.lines[cs.lineIndex];
    const bossSpeaking = line?.speakerKind === 'boss';

    // Animate expressive hand/arm talking gesture on the active speaker
    const talkWave = Math.sin(this.elapsed * 7.5) * 0.28 - 0.55;
    if (bossSpeaking) {
      cs.bossRig.rightArmPivot.rotation.x = talkWave;
      cs.bossRig.leftArmPivot.rotation.x = Math.cos(this.elapsed * 5.2) * 0.14 - 0.25;
      cs.bossRig.head.rotation.y = Math.sin(this.elapsed * 2.2) * 0.08;
      this.playerRig.rightArmPivot.rotation.x = -0.1;
      this.playerRig.leftArmPivot.rotation.x = 0.05;
    } else {
      this.playerRig.rightArmPivot.rotation.x = talkWave;
      this.playerRig.leftArmPivot.rotation.x = Math.cos(this.elapsed * 5.2) * 0.14 - 0.25;
      this.playerRig.head.rotation.y = Math.sin(this.elapsed * 2.2) * 0.08;
      cs.bossRig.rightArmPivot.rotation.x = -0.1;
      cs.bossRig.leftArmPivot.rotation.x = 0.05;
    }

    // Cinematic alternating over-the-shoulder camera angles
    const midX = (cs.bossX + this.playerX) * 0.5;
    const midZ = (cs.bossZ + this.playerZ) * 0.5;
    const dx = cs.bossX - this.playerX;
    const dz = cs.bossZ - this.playerZ;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    const perpX = -nz;
    const perpZ = nx;

    if (bossSpeaking) {
      // Over Leo's shoulder looking toward Boss
      _camDesired.set(
        this.playerX - nx * 1.4 + perpX * 1.35,
        1.95,
        this.playerZ - nz * 1.4 + perpZ * 1.35
      );
      _camTarget.set(cs.bossX, 1.55, cs.bossZ);
    } else {
      // Over Boss's shoulder looking toward Leo
      _camDesired.set(
        cs.bossX + nx * 1.4 - perpX * 1.35,
        1.95,
        cs.bossZ + nz * 1.4 - perpZ * 1.35
      );
      _camTarget.set(this.playerX, 1.55, this.playerZ);
    }

    // Slight dolly drift for film feel
    _camDesired.x += Math.sin(this.elapsed * 0.5) * 0.15;
    _camTarget.y = 1.52 + (midX * 0 + midZ * 0);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 7, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 7, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 7, dt);
    this.camera.lookAt(_camTarget);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepSimulation(dt: number) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.toastSubtext = null;
      }
    }

    if (this.shootTimer > 0) this.shootTimer -= dt;
    if (this.meleeAnimTimer > 0) this.meleeAnimTimer -= dt;
    if (this.pedChatCooldown > 0) this.pedChatCooldown -= dt;
    if (this.playerQuipCooldown > 0) this.playerQuipCooldown -= dt;
    if (this.bossGreetCooldown > 0) this.bossGreetCooldown -= dt;

    // Age speech bubbles & keep player bubbles anchored to player
    for (let i = this.speechBubbles.length - 1; i >= 0; i--) {
      const sb = this.speechBubbles[i];
      sb.ttl -= dt;
      if (sb.tone === 'player') {
        sb.x = this.playerX;
        sb.y = this.playerY + 2.3;
        sb.z = this.playerZ;
      }
      if (sb.ttl <= 0) {
        this.speechBubbles.splice(i, 1);
      }
    }

    // Gentle ocean wave texture scroll & Ferris Wheel rotation
    this.textures.water.offset.x += dt * 0.02;
    this.textures.water.offset.y += dt * 0.01;
    this.fountainWater.rotation.y += dt * 0.4;
    this.ferrisWheel.rotation.z += dt * 0.25;

    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.1);
    }

    // Check GPS Waypoint arrival & beacon pulse
    if (this.waypointX !== null && this.waypointZ !== null) {
      this.waypointMarkerMesh.children[1].rotation.y += dt * 2.0;
      if (Math.hypot(this.playerX - this.waypointX, this.playerZ - this.waypointZ) < 9) {
        this.clearWaypoint();
        this.sound.playPickup();
        this.showToast('GPS Waypoint Reached', null);
      }
    }

    // Police Chopper orbit overhead when Wanted Level >= 3
    if (this.wantedLevel >= 3) {
      this.chopper.group.visible = true;
      this.chopperAngle += dt * 0.65;
      const cx = this.playerX + Math.cos(this.chopperAngle) * 22;
      const cz = this.playerZ + Math.sin(this.chopperAngle) * 22;
      const cy = 26 + Math.sin(this.elapsed * 1.4) * 1.2;
      this.chopper.group.position.set(cx, cy, cz);
      this.chopper.group.rotation.y = Math.atan2(this.playerX - cx, this.playerZ - cz);
      this.chopper.group.rotation.x = 0.14;
      this.chopper.mainRotor.rotation.y += dt * 24;
      this.chopper.tailRotor.rotation.x += dt * 32;
      this.chopper.spotlightBeam.lookAt(this.playerX, 0, this.playerZ);
      this.chopper.spotlightBeam.rotateX(-Math.PI / 2);
    } else {
      this.chopper.group.visible = false;
    }

    // Update contract pads, safehouse icon & boss diamonds animation
    for (const pad of this.contractPads) {
      pad.mesh.children[1].rotation.y += dt * 1.8;
      pad.mesh.children[1].position.y = 2.0 + Math.sin(this.elapsed * 3) * 0.25;
    }
    this.safehouseBeaconMesh.children[1].rotation.y += dt * 1.6;
    this.safehouseBeaconMesh.children[1].position.y = 1.9 + Math.sin(this.elapsed * 2.8) * 0.22;

    for (const b of this.bosses) {
      b.diamond.rotation.y += dt * 2.0;
      b.diamond.position.y = 2.65 + Math.sin(this.elapsed * 3.2) * 0.16;
      const d = Math.hypot(b.spec.x - this.playerX, b.spec.z - this.playerZ);
      if (d < 11) {
        b.rig.group.rotation.y = Math.atan2(this.playerX - b.spec.x, this.playerZ - b.spec.z);
        if (d < 6.5 && this.bossGreetCooldown <= 0 && !this.activeContract) {
          this.bossGreetCooldown = 9;
          this.addSpeechBubble(
            b.spec.name,
            `Leo! Step up, I have a job for you.`,
            b.spec.x,
            2.35,
            b.spec.z,
            'boss',
            3.0
          );
        }
      }
    }

    // 1. Player or Driven Vehicle step
    if (this.drivenVehicle) {
      this.stepDrivenVehicle(this.drivenVehicle, dt);
      this.playerX = this.drivenVehicle.x;
      this.playerY = this.drivenVehicle.y;
      this.playerZ = this.drivenVehicle.z;
      this.playerHeading = this.drivenVehicle.heading;
      this.nearVehiclePrompt = null;
      this.updateNearbyPrompts();
    } else {
      this.stepPlayerOnFoot(dt);
      this.nitro = Math.min(100, this.nitro + dt * 10);
      this.updateNearbyPrompts();
    }

    // 2. AI Vehicles (Traffic & Police)
    this.stepAIVehicles(dt);

    // 3. Pedestrians & Ambient Chatter
    this.stepPeds(dt);

    // 4. Bullets & Particles
    this.stepBullets(dt);
    this.stepParticles(dt);

    // 5. Pickups & Contracts
    this.stepPickups(dt);
    this.stepContracts(dt);

    // 6. Wanted Level Cooldown & Siren Audio
    this.stepWanted(dt);

    // 7. Camera Tracking & KeyLight Shadow Follow
    this.stepCamera(dt);
    this.keyLight.target.position.set(this.playerX, 0, this.playerZ);

    // 8. Continuous Audio Update
    const speedRatio = this.drivenVehicle
      ? Math.min(1, Math.abs(this.drivenVehicle.speed) / this.drivenVehicle.rig.specs.maxSpeed)
      : 0;
    const drifting = Boolean(
      this.drivenVehicle &&
        (this.keys['Space'] || this.virtualInput.brake) &&
        Math.abs(this.drivenVehicle.speed) > 9 &&
        Math.abs(this.drivenVehicle.steerAngle) > 0.1
    );
    const nitroActive = Boolean(
      this.drivenVehicle && (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualInput.nitro) && this.nitro > 2
    );
    let nearestCopDist = Infinity;
    if (this.wantedLevel > 0) {
      for (const v of this.vehicles) {
        if (v.isPolice && !v.wrecked) {
          const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
          if (d < nearestCopDist) nearestCopDist = d;
        }
      }
    }
    const sirenIntensity =
      this.wantedLevel > 0 ? THREE.MathUtils.clamp(1 - nearestCopDist / 120, 0.15, 1) : 0;

    this.sound.updateContinuous(
      Boolean(this.drivenVehicle),
      speedRatio,
      drifting,
      nitroActive,
      sirenIntensity,
      this.elapsed
    );

    // 9. Throttled HUD & Minimap emits (~16Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.06) {
      this.hudEmitAccum = 0;
      this.emitHud();
      this.emitMinimap();
    }
  }

  private stepPlayerOnFoot(dt: number) {
    let moveF = 0;
    let moveS = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveF += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveF -= 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveS -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveS += 1;

    moveF += this.virtualInput.moveY;
    moveS += this.virtualInput.moveX;

    // Q/E also rotate camera cleanly for keyboard-only play
    if (this.keys['KeyQ']) this.cameraYaw += dt * 2.1;
    if (this.keys['KeyE']) this.cameraYaw -= dt * 2.1;

    // Continuous fire on J / Control or virtual Fire button hold
    if (this.keys['KeyJ'] || this.keys['ControlLeft'] || this.virtualInput.firing) {
      this.fireWeapon();
    }

    const sprinting = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualInput.sprint);
    const moveSpeed = sprinting ? 11.2 : 6.8;

    const len = Math.hypot(moveF, moveS);
    if (len > 0.05) {
      const mag = Math.min(1, len);
      const nf = (moveF / len) * mag;
      const ns = (moveS / len) * mag;
      // Camera-relative movement direction
      const fwdX = -Math.sin(this.cameraYaw);
      const fwdZ = -Math.cos(this.cameraYaw);
      const rightX = Math.cos(this.cameraYaw);
      const rightZ = -Math.sin(this.cameraYaw);

      const dirX = fwdX * nf + rightX * ns;
      const dirZ = fwdZ * nf + rightZ * ns;

      // Sub-step movement for solid building collision
      const steps = 2;
      for (let s = 0; s < steps; s++) {
        this.playerX += (dirX * moveSpeed * dt) / steps;
        this.playerZ += (dirZ * moveSpeed * dt) / steps;
        this.resolveBuildingCollision(0.52, true);
      }

      const targetHeading = Math.atan2(dirX, dirZ);
      let diff = targetHeading - this.playerHeading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerHeading += diff * Math.min(1, dt * 14);

      this.playerWalkPhase += dt * (sprinting ? 15 : 10) * mag;

      // Gentle camera follow when steering with A/D and not dragging
      if (!this.isDraggingCamera && Math.abs(moveS) > 0.25) {
        this.cameraYaw -= moveS * dt * 0.75;
      }
    } else {
      this.playerWalkPhase = 0;
    }

    // Jump & Gravity
    const groundY = getGroundHeightAt(this.playerX, this.playerZ, this.ramps);
    if ((this.keys['Space'] || this.virtualInput.jump) && this.playerY <= groundY + 0.05) {
      this.playerVy = 7.4;
    }
    this.playerVy -= 20 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY < groundY) {
      this.playerY = groundY;
      this.playerVy = 0;
    }

    // Building & World Bounds Collisions
    this.resolveBuildingCollision(0.52, true);
    this.playerX = THREE.MathUtils.clamp(this.playerX, -WORLD_BOUND, WORLD_BOUND + 22);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ, -WORLD_BOUND, WORLD_BOUND);

    // Animate Player Limbs with accurate gun aim orientation
    const swing = len > 0.05 ? Math.sin(this.playerWalkPhase) * 0.72 : 0;
    this.playerRig.leftLegPivot.rotation.x = swing;
    this.playerRig.rightLegPivot.rotation.x = -swing;

    if (this.playerWeapon !== 'fists') {
      this.playerRig.rightArmPivot.rotation.x =
        this.meleeAnimTimer > 0 ? -Math.PI * 0.56 : -Math.PI * 0.48;
      this.playerRig.leftArmPivot.rotation.x =
        this.meleeAnimTimer > 0 ? -Math.PI * 0.36 : -Math.PI * 0.28;
    } else if (this.meleeAnimTimer > 0) {
      this.playerRig.rightArmPivot.rotation.x = -Math.PI * 0.65;
      this.playerRig.leftArmPivot.rotation.x = -swing * 0.85;
    } else {
      this.playerRig.rightArmPivot.rotation.x = swing * 0.85;
      this.playerRig.leftArmPivot.rotation.x = -swing * 0.85;
    }

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerHeading;
  }

  private stepDrivenVehicle(v: VehicleEntity, dt: number) {
    let throttle = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) throttle += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) throttle -= 1;
    throttle += this.virtualInput.throttle;

    let steer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) steer += 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) steer -= 1;
    steer -= this.virtualInput.steer;

    const handbrake = Boolean(this.keys['Space'] || this.virtualInput.brake);
    const useNitro = Boolean(
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.virtualInput.nitro) &&
        this.nitro > 1 &&
        throttle > 0
    );

    const spec = v.rig.specs;
    let accel = spec.accel;
    let maxSpd = spec.maxSpeed;
    if (useNitro) {
      accel *= 1.65;
      maxSpd *= 1.32;
      this.nitro = Math.max(0, this.nitro - dt * 30);
      this.cameraShake = Math.max(this.cameraShake, 0.035);
      for (const flame of v.rig.nitroFlames) {
        flame.visible = true;
        flame.scale.set(
          0.85 + Math.random() * 0.4,
          0.8 + Math.random() * 0.85,
          0.85 + Math.random() * 0.4
        );
      }
      if (Math.random() > 0.4) {
        const backX = v.x - Math.sin(v.heading) * v.rig.halfLength;
        const backZ = v.z - Math.cos(v.heading) * v.rig.halfLength;
        this.spawnParticles(backX, v.y + 0.35, backZ, 1, 0x38bdf8, 3, 0.9);
      }
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 7);
      for (const flame of v.rig.nitroFlames) {
        flame.visible = false;
      }
    }

    if (throttle > 0) {
      v.speed += accel * throttle * dt;
    } else if (throttle < 0) {
      v.speed += (v.speed > 0 ? spec.accel * 1.45 : spec.accel * 0.7) * throttle * dt;
    } else {
      v.speed *= Math.pow(0.32, dt);
    }

    if (handbrake) {
      v.speed *= Math.pow(0.14, dt);
    }

    v.speed = THREE.MathUtils.clamp(v.speed, -spec.maxSpeed * 0.38, maxSpd);

    // Steering responsiveness
    const speedFactor = THREE.MathUtils.clamp(Math.abs(v.speed) / 8, 0.15, 1.0);
    const reverseSign = v.speed >= -0.2 ? 1 : -1;
    const turnRate = spec.turnSpeed * (handbrake ? 1.35 : 1.0) * speedFactor * reverseSign;
    v.heading += steer * turnRate * dt;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.42, 12, dt);

    // Velocity with drift slip
    const fwdX = Math.sin(v.heading);
    const fwdZ = Math.cos(v.heading);
    const desiredVx = fwdX * v.speed;
    const desiredVz = fwdZ * v.speed;
    const grip = handbrake ? 2.5 : spec.driftGrip * 10;
    v.vx = THREE.MathUtils.damp(v.vx, desiredVx, grip, dt);
    v.vz = THREE.MathUtils.damp(v.vz, desiredVz, grip, dt);

    // Sub-step vehicle motion so high-speed driving never tunnels through solid buildings
    const subSteps = Math.max(1, Math.ceil((Math.hypot(v.vx, v.vz) * dt) / 0.65));
    for (let s = 0; s < subSteps; s++) {
      v.x += (v.vx * dt) / subSteps;
      v.z += (v.vz * dt) / subSteps;
      this.resolveBuildingCollision(v.rig.halfWidth, false, v);
    }

    // Drift tire smoke & persistent pooled asphalt skid marks
    if (handbrake && Math.abs(v.speed) > 9 && v.y < 0.25) {
      const rightX = Math.cos(v.heading);
      const rightZ = -Math.sin(v.heading);
      const rearDist = v.rig.halfLength * 0.64;
      const trackW = v.rig.halfWidth * 0.72;
      for (const side of [-1, 1]) {
        const mark = this.skidMarks[this.skidIndex];
        this.skidIndex = (this.skidIndex + 1) % this.skidMarks.length;
        mark.position.set(
          v.x - fwdX * rearDist + rightX * trackW * side,
          0.03,
          v.z - fwdZ * rearDist + rightZ * trackW * side
        );
        mark.rotation.y = v.heading;
        mark.visible = true;
      }
      if (Math.abs(steer) > 0.15 && Math.random() > 0.4) {
        const rx = v.x - fwdX * (v.rig.halfLength * 0.7);
        const rz = v.z - fwdZ * (v.rig.halfLength * 0.7);
        this.spawnParticles(rx, v.y + 0.18, rz, 1, 0xd4d4d8, 2.5, 1.1);
      }
    }

    // Ramps & Stunt Jump Physics
    const groundY = getGroundHeightAt(v.x, v.z, this.ramps);
    if (groundY > v.y && groundY - v.y < 1.2) {
      const slopeBoost = (groundY - v.y) / Math.max(dt, 0.01);
      v.y = groundY;
      v.vy = Math.max(v.vy, slopeBoost * 0.65);
    } else if (v.y > groundY + 0.08) {
      v.vy -= 19.5 * dt;
      v.y += v.vy * dt;
      v.airTime += dt;
      v.wasAirborne = true;
      if (v.y <= groundY) {
        v.y = groundY;
        v.vy = 0;
        if (v.wasAirborne && v.airTime > 0.68) {
          const bonus = Math.round(v.airTime * 420);
          this.addCash(bonus);
          this.stuntsCompleted += 1;
          this.totalChaosScore += bonus;
          this.sound.playPickup();
          this.showToast('Stunt Jump Bonus!', `+$${bonus} · ${v.airTime.toFixed(1)}s air time`);
          this.sayPlayerQuip(PLAYER_QUIPS.stunt);
          if (this.activeContract?.type === 'stunt') {
            this.activeContract.progressValue = (this.activeContract.progressValue ?? 0) + 1;
            this.activeContract.checkpointIndex = this.activeContract.progressValue;
          }
          this.saveProfile();
        }
        v.airTime = 0;
        v.wasAirborne = false;
      }
    } else {
      v.y = groundY;
      v.vy = 0;
      v.airTime = 0;
      v.wasAirborne = false;
    }

    // Collisions with buildings, props, world bounds, other vehicles, and peds
    this.resolveVehicleCollisions(v);

    // Visual animations (wheel spin, steering, body roll/pitch, brake lights, siren)
    v.wheelSpin += v.speed * dt * 2.2;
    for (const w of v.rig.wheels) w.rotation.x = v.wheelSpin;
    for (const p of v.rig.frontWheelPivots) p.rotation.y = v.steerAngle;

    v.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
      v.rig.bodyGroup.rotation.z,
      -steer * Math.min(1, Math.abs(v.speed) / 28) * 0.085,
      10,
      dt
    );
    v.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
      v.rig.bodyGroup.rotation.x,
      -throttle * 0.03,
      10,
      dt
    );

    for (const bl of v.rig.brakeLights) {
      (bl.material as THREE.MeshStandardMaterial).emissiveIntensity =
        throttle < 0 || handbrake ? 2.4 : 0.45;
    }

    this.updatePoliceLights(v);

    // Damaged smoke
    if (v.health < 35 && Math.random() > 0.72) {
      this.spawnParticles(v.x + fwdX * 1.4, v.y + 1.0, v.z + fwdZ * 1.4, 1, 0x3f3f46, 2.2, 1.3);
    }

    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.y = v.heading;
  }

  private updatePoliceLights(v: VehicleEntity) {
    if (!v.rig.lightBarRed || !v.rig.lightBarBlue) return;
    const active = v.isPolice && !v.wrecked && (this.wantedLevel > 0 || v.isPlayer);
    const flash = Math.sin(this.elapsed * 16) > 0;
    (v.rig.lightBarRed.material as THREE.MeshStandardMaterial).emissiveIntensity = active
      ? flash
        ? 3.2
        : 0.2
      : 0.2;
    (v.rig.lightBarBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = active
      ? flash
        ? 0.2
        : 3.2
      : 0.2;
  }

  private resolveBuildingCollision(radius: number, isPlayerFoot: boolean, vehicle?: VehicleEntity) {
    if (isPlayerFoot) {
      let nx = this.playerX;
      let nz = this.playerZ;
      for (const b of this.buildings) {
        if (this.playerY >= b.height) continue;
        const minX = b.minX - radius;
        const maxX = b.maxX + radius;
        const minZ = b.minZ - radius;
        const maxZ = b.maxZ + radius;
        if (nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
          const dLeft = nx - minX;
          const dRight = maxX - nx;
          const dTop = nz - minZ;
          const dBottom = maxZ - nz;
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) nx = minX;
          else if (m === dRight) nx = maxX;
          else if (m === dTop) nz = minZ;
          else nz = maxZ;
        }
      }
      this.playerX = nx;
      this.playerZ = nz;
      return;
    }

    if (!vehicle) return;

    // 3-circle longitudinal envelope (rear bumper, center, front bumper) so NO part of the car can ever enter a building
    const fwdX = Math.sin(vehicle.heading);
    const fwdZ = Math.cos(vehicle.heading);
    const axleOffset = Math.max(0.4, vehicle.rig.halfLength - vehicle.rig.halfWidth * 0.72);
    const checkRadius = vehicle.rig.halfWidth * 1.02;
    const sampleOffsets = [0, axleOffset, -axleOffset];

    let totalPushX = 0;
    let totalPushZ = 0;
    let hit = false;
    let hitNormalX = 0;
    let hitNormalZ = 0;

    for (const off of sampleOffsets) {
      const sx = vehicle.x + totalPushX + fwdX * off;
      const sz = vehicle.z + totalPushZ + fwdZ * off;
      for (const b of this.buildings) {
        if (vehicle.y >= b.height) continue;
        const minX = b.minX - checkRadius;
        const maxX = b.maxX + checkRadius;
        const minZ = b.minZ - checkRadius;
        const maxZ = b.maxZ + checkRadius;
        if (sx > minX && sx < maxX && sz > minZ && sz < maxZ) {
          hit = true;
          const dLeft = sx - minX;
          const dRight = maxX - sx;
          const dTop = sz - minZ;
          const dBottom = maxZ - sz;
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) {
            totalPushX -= dLeft;
            hitNormalX = -1;
            hitNormalZ = 0;
          } else if (m === dRight) {
            totalPushX += dRight;
            hitNormalX = 1;
            hitNormalZ = 0;
          } else if (m === dTop) {
            totalPushZ -= dTop;
            hitNormalX = 0;
            hitNormalZ = -1;
          } else {
            totalPushZ += dBottom;
            hitNormalX = 0;
            hitNormalZ = 1;
          }
        }
      }
    }

    if (hit) {
      const impact = Math.hypot(vehicle.vx, vehicle.vz);
      vehicle.x += totalPushX;
      vehicle.z += totalPushZ;
      // Slide smoothly along the wall by zeroing inward velocity component
      const vn = vehicle.vx * hitNormalX + vehicle.vz * hitNormalZ;
      if (vn < 0) {
        vehicle.vx -= vn * 1.18 * hitNormalX;
        vehicle.vz -= vn * 1.18 * hitNormalZ;
      }
      vehicle.speed *= 0.45;
      if (impact > 11 && vehicle.isPlayer) {
        this.sound.playCrash(Math.min(1, impact / 35));
        this.damageVehicle(vehicle, impact * 0.65);
        this.spawnParticles(vehicle.x, vehicle.y + 0.8, vehicle.z, 6, 0xfbbf24, 6, 0.7);
      }
    }
  }

  private resolveVehicleCollisions(v: VehicleEntity) {
    // 1. Buildings & World Boundaries
    this.resolveBuildingCollision(v.rig.halfWidth, false, v);

    if (v.x < -WORLD_BOUND || v.x > WORLD_BOUND + 22) {
      v.x = THREE.MathUtils.clamp(v.x, -WORLD_BOUND, WORLD_BOUND + 22);
      v.speed *= -0.3;
      v.vx *= -0.3;
    }
    if (v.z < -WORLD_BOUND || v.z > WORLD_BOUND) {
      v.z = THREE.MathUtils.clamp(v.z, -WORLD_BOUND, WORLD_BOUND);
      v.speed *= -0.3;
      v.vz *= -0.3;
    }

    // 2. Destructible Street Props (Hydrants, Streetlamps)
    for (const p of this.props) {
      if (!p.intact) {
        if (p.kind === 'hydrant' && p.sprayTimer > 0) {
          p.sprayTimer -= 0.016;
          if (Math.random() > 0.35) {
            this.spawnParticles(p.x, 0.6, p.z, 1, 0x7dd3fc, 5.5, 1.1);
          }
        }
        continue;
      }
      if (Math.hypot(v.x - p.x, v.z - p.z) < v.rig.halfWidth + p.radius) {
        p.intact = false;
        p.mesh.rotation.x = Math.PI / 2.2;
        p.mesh.rotation.z = Math.random() * 0.6;
        p.mesh.position.y = 0.25;
        if (p.kind === 'hydrant') p.sprayTimer = 8;
        if (v.isPlayer) {
          this.sound.playCrash(0.5);
          this.addCash(35);
          this.totalChaosScore += 50;
          this.addCrimeHeat(8);
        }
      }
    }

    // 3. Solid 3-Circle Longitudinal Vehicle-vs-Vehicle Collisions (cars lock bumpers & pin against chassis!)
    const vFwdX = Math.sin(v.heading);
    const vFwdZ = Math.cos(v.heading);
    const vAxle = Math.max(0.35, v.rig.halfLength - v.rig.halfWidth * 0.72);
    const vR = v.rig.halfWidth * 0.98;
    const vOffs = [0, vAxle, -vAxle];

    for (const other of this.vehicles) {
      if (other.id === v.id) continue;
      // Broadphase reject
      if (Math.hypot(v.x - other.x, v.z - other.z) > v.rig.halfLength + other.rig.halfLength + 1.2) {
        continue;
      }

      const oFwdX = Math.sin(other.heading);
      const oFwdZ = Math.cos(other.heading);
      const oAxle = Math.max(0.35, other.rig.halfLength - other.rig.halfWidth * 0.72);
      const oR = other.rig.halfWidth * 0.98;
      const oOffs = [0, oAxle, -oAxle];

      let bestOverlap = 0;
      let bestNx = 0;
      let bestNz = 0;
      let contactX = (v.x + other.x) * 0.5;
      let contactZ = (v.z + other.z) * 0.5;

      for (const vo of vOffs) {
        const vxP = v.x + vFwdX * vo;
        const vzP = v.z + vFwdZ * vo;
        for (const oo of oOffs) {
          const oxP = other.x + oFwdX * oo;
          const ozP = other.z + oFwdZ * oo;
          const dx = vxP - oxP;
          const dz = vzP - ozP;
          const dist = Math.hypot(dx, dz);
          const minD = vR + oR;
          if (dist < minD && dist > 0.001) {
            const overlap = minD - dist;
            if (overlap > bestOverlap) {
              bestOverlap = overlap;
              bestNx = dx / dist;
              bestNz = dz / dist;
              contactX = (vxP + oxP) * 0.5;
              contactZ = (vzP + ozP) * 0.5;
            }
          }
        }
      }

      if (bestOverlap > 0) {
        const massV = v.rig.specs.mass;
        const massO = other.rig.specs.mass;
        const invTotal = 1 / (massV + massO);
        const ratioV = massO * invTotal;
        const ratioO = massV * invTotal;

        v.x += bestNx * bestOverlap * ratioV;
        v.z += bestNz * bestOverlap * ratioV;
        other.x -= bestNx * bestOverlap * ratioO;
        other.z -= bestNz * bestOverlap * ratioO;

        // Solid momentum exchange along collision normal (locks chasing cruisers against player's car)
        const rvx = v.vx - other.vx;
        const rvz = v.vz - other.vz;
        const velAlongNormal = rvx * bestNx + rvz * bestNz;
        const relSpeed = Math.hypot(rvx, rvz);

        if (velAlongNormal < 0) {
          const restitution = 0.22;
          const j = -(1 + restitution) * velAlongNormal;
          v.vx += j * ratioV * bestNx;
          v.vz += j * ratioV * bestNz;
          other.vx -= j * ratioO * bestNx;
          other.vz -= j * ratioO * bestNz;
        }

        // Friction/pinning drag when locked together
        v.speed *= 0.82;
        other.speed *= 0.78;

        if (relSpeed > 8.5 && (v.isPlayer || other.isPlayer)) {
          this.sound.playCrash(Math.min(1, relSpeed / 30));
          this.cameraShake = Math.max(this.cameraShake, Math.min(0.65, relSpeed * 0.022));
          this.spawnParticles(contactX, 0.85, contactZ, 8, 0xfbbf24, 6.5, 0.85);
          this.damageVehicle(other, relSpeed * 0.78);
          this.damageVehicle(v, relSpeed * 0.34);
          if (other.isPolice || v.isPolice) {
            this.addCrimeHeat(26, 'Police Cruiser Impact!');
          } else {
            this.addCrimeHeat(10);
          }
        } else if ((v.isPlayer || other.isPlayer) && (v.isPolice || other.isPolice) && Math.random() > 0.75) {
          // Continuous metal-on-metal grinding sparks when cops pin your car!
          this.spawnParticles(contactX, 0.65, contactZ, 2, 0xfde047, 4, 0.55);
        }
      }
    }

    // 4. Vehicle hitting Pedestrians
    const spd = Math.hypot(v.vx, v.vz);
    if (spd > 6.5) {
      for (const ped of this.peds) {
        if (!ped.alive) continue;
        if (Math.hypot(v.x - ped.x, v.z - ped.z) < v.rig.halfWidth + 0.7) {
          this.damagePed(ped, 100);
          if (v.isPlayer) {
            this.sound.playCrash(0.4);
            this.addCrimeHeat(ped.isCop ? 40 : 25, ped.isCop ? 'Officer Down!' : 'Hit & Run!');
          }
        }
      }
    }
  }

  private damageVehicle(v: VehicleEntity, amount: number) {
    if (v.wrecked) return;
    v.health -= amount;
    if (v.health <= 0) {
      v.health = 0;
      v.wrecked = true;
      v.wreckTimer = 10;
      v.speed = 0;
      v.rig.nitroFlames.forEach((f) => {
        f.visible = false;
      });
      this.sound.playExplosion();
      this.cameraShake = Math.max(this.cameraShake, 0.85);
      this.spawnParticles(v.x, v.y + 1.2, v.z, 26, 0xf97316, 15, 2.2);
      this.spawnParticles(v.x, v.y + 1.4, v.z, 18, 0xfef08a, 12, 1.5);

      // Expanding fiery shockwave ring on vehicle explosion
      const ringMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.9, 1.6, 28),
        new THREE.MeshBasicMaterial({
          color: 0xfb923c,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        })
      );
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(v.x, v.y + 0.25, v.z);
      this.scene.add(ringMesh);
      this.shockwaves.push({ mesh: ringMesh, life: 0.55, maxLife: 0.55 });

      this.totalChaosScore += 300;
      this.addCrimeHeat(45, 'Vehicle Destroyed!');

      // Darken wrecked car materials
      v.rig.bodyGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (m && m.color) {
            m.color.setHex(0x18181b);
          }
        }
      });

      if (v.isPlayer) {
        this.triggerWasted('Your vehicle exploded!');
      }
    }
  }

  private damagePed(ped: PedEntity, amount: number) {
    ped.health -= amount;
    ped.panicTimer = 8;
    if (ped.health <= 0 && ped.alive) {
      ped.alive = false;
      ped.respawnTimer = 16;
      ped.rig.group.rotation.x = Math.PI / 2;
      ped.rig.group.position.y = 0.22;
      this.addCash(50 + Math.floor(Math.random() * 80));
      this.totalChaosScore += 80;
      this.sound.playPickup();
      this.addCrimeHeat(ped.isCop ? 45 : 25);
    }
  }

  private triggerWasted(reason: string) {
    this.phase = 'wasted';
    this.wastedReason = reason;
    this.sound.updateContinuous(false, 0, false, false, 0, this.elapsed);
    this.sound.setInVehicle(false);
    this.emitHud();
  }

  private stepAIVehicles(dt: number) {
    for (const v of this.vehicles) {
      if (v.isPlayer) continue;

      if (v.wrecked) {
        v.wreckTimer -= dt;
        if (v.wreckTimer <= 0 && !v.isRepoTarget) {
          // Respawn traffic car at perimeter
          v.wrecked = false;
          v.health = v.maxHealth;
          v.x = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
          v.z = -165;
          v.heading = 0;
          v.aiDir = 0;
          v.speed = 12;
          v.rig.group.position.set(v.x, 0, v.z);
        }
        continue;
      }

      if (v.isPolice && this.wantedLevel > 0) {
        // Active Police Pursuit & Box-In / Pinning AI
        const pVx = this.drivenVehicle ? this.drivenVehicle.vx : 0;
        const pVz = this.drivenVehicle ? this.drivenVehicle.vz : 0;
        const distNow = Math.hypot(this.playerX - v.x, this.playerZ - v.z);
        // Intercept slightly ahead when approaching, then lock directly onto the player's chassis when close
        const leadFactor = distNow > 12 ? 0.45 : 0.12;
        const aimX = this.playerX + pVx * leadFactor;
        const aimZ = this.playerZ + pVz * leadFactor;
        const dx = aimX - v.x;
        const dz = aimZ - v.z;
        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - v.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        const maxTurn = 2.65 * dt;
        v.heading += THREE.MathUtils.clamp(diff, -maxTurn, maxTurn);
        const playerSpd = this.drivenVehicle ? Math.abs(this.drivenVehicle.speed) : 0;
        const targetSpd =
          distNow > 14
            ? Math.max(27 + this.wantedLevel * 3.8, playerSpd + 6)
            : Math.max(15, playerSpd + 3);
        v.speed = THREE.MathUtils.damp(v.speed, targetSpd, 5, dt);
        v.vx = Math.sin(v.heading) * v.speed;
        v.vz = Math.cos(v.heading) * v.speed;

        const subSteps = Math.max(1, Math.ceil((Math.hypot(v.vx, v.vz) * dt) / 0.7));
        for (let s = 0; s < subSteps; s++) {
          v.x += (v.vx * dt) / subSteps;
          v.z += (v.vz * dt) / subSteps;
          this.resolveVehicleCollisions(v);
        }

        // Cop shooting if close and player on foot
        v.aiTurnCooldown -= dt;
        if (!this.drivenVehicle && distNow < 24 && v.aiTurnCooldown <= 0) {
          v.aiTurnCooldown = 1.4;
          const dirX = (this.playerX - v.x) / Math.max(1, distNow);
          const dirZ = (this.playerZ - v.z) / Math.max(1, distNow);
          this.spawnBullet(v.x, 1.2, v.z, dirX, dirZ, false, 8);
          this.sound.playGunshot(false);
        }
      } else {
        // Peaceful Road-Grid Cruising Traffic
        if (v.aiTurnCooldown > 0) v.aiTurnCooldown -= dt;

        const targetSpd = 12.5;
        // Slow down if player or another car is right in front
        let blocked = false;
        const lookX = v.x + Math.sin(v.heading) * 9;
        const lookZ = v.z + Math.cos(v.heading) * 9;
        if (Math.hypot(lookX - this.playerX, lookZ - this.playerZ) < 6.5) {
          blocked = true;
        }
        v.speed = THREE.MathUtils.damp(v.speed, blocked ? 0 : targetSpd, 5, dt);

        v.vx = Math.sin(v.heading) * v.speed;
        v.vz = Math.cos(v.heading) * v.speed;
        v.x += v.vx * dt;
        v.z += v.vz * dt;

        // Intersection turning logic
        if (v.aiTurnCooldown <= 0) {
          const onRoadX = ROAD_COORDS.find((r) => Math.abs(v.x - r) < 4.5);
          const onRoadZ = ROAD_COORDS.find((r) => Math.abs(v.z - r) < 4.5);
          if (onRoadX !== undefined && onRoadZ !== undefined && Math.random() < 0.35) {
            v.aiDir = (v.aiDir + (Math.random() > 0.5 ? 1 : 3)) & 3;
            v.heading = v.aiDir * (Math.PI / 2);
            v.aiTurnCooldown = 3.2;
          }
        }

        // Wrap around world edges cleanly
        if (v.x > WORLD_BOUND) v.x = -WORLD_BOUND + 5;
        if (v.x < -WORLD_BOUND) v.x = WORLD_BOUND - 5;
        if (v.z > WORLD_BOUND) v.z = -WORLD_BOUND + 5;
        if (v.z < -WORLD_BOUND) v.z = WORLD_BOUND - 5;

        this.resolveBuildingCollision(v.rig.halfWidth, false, v);
      }

      v.wheelSpin += v.speed * dt * 2.1;
      for (const w of v.rig.wheels) w.rotation.x = v.wheelSpin;
      this.updatePoliceLights(v);
      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.y = v.heading;
    }
  }

  private stepPeds(dt: number) {
    for (const p of this.peds) {
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.alive = true;
          p.health = 40;
          p.panicTimer = 0;
          p.rig.group.rotation.x = 0;
          p.rig.group.position.y = 0.18;
        }
        continue;
      }

      if (p.panicTimer > 0) p.panicTimer -= dt;

      const spd = p.panicTimer > 0 ? p.speed * 2.1 : p.speed;
      if (p.panicTimer > 0) {
        p.heading = Math.atan2(p.x - this.playerX, p.z - this.playerZ);
      }

      const nextX = p.x + Math.sin(p.heading) * spd * dt;
      const nextZ = p.z + Math.cos(p.heading) * spd * dt;

      let blocked =
        Math.abs(nextX) > WORLD_BOUND - 4 || Math.abs(nextZ) > WORLD_BOUND - 4;
      if (!blocked) {
        for (const b of this.buildings) {
          if (nextX > b.minX - 0.6 && nextX < b.maxX + 0.6 && nextZ > b.minZ - 0.6 && nextZ < b.maxZ + 0.6) {
            blocked = true;
            break;
          }
        }
      }

      if (blocked) {
        p.heading += Math.PI * (0.5 + Math.random() * 0.5);
      } else {
        p.x = nextX;
        p.z = nextZ;
      }

      p.walkPhase += dt * spd * 3.1;
      const swing = Math.sin(p.walkPhase) * 0.55;
      p.rig.leftLegPivot.rotation.x = swing;
      p.rig.rightLegPivot.rotation.x = -swing;
      p.rig.leftArmPivot.rotation.x = -swing * 0.7;
      p.rig.rightArmPivot.rotation.x = swing * 0.7;
      p.rig.group.position.set(p.x, p.y, p.z);
      p.rig.group.rotation.y = p.heading;

      // Ambient pedestrian speech chatter near player
      if (this.pedChatCooldown <= 0 && Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 11) {
        this.pedChatCooldown = 5.5 + Math.random() * 3.0;
        const text =
          p.panicTimer > 0
            ? PED_PANIC_LINES[Math.floor(Math.random() * PED_PANIC_LINES.length)]
            : PED_CHATTER_LINES[Math.floor(Math.random() * PED_CHATTER_LINES.length)];
        this.addSpeechBubble('Local', text, p.x, p.y + 2.25, p.z, 'ped', 2.8);
      }
    }
  }

  private stepBullets(dt: number) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;
      const bx = b.mesh.position.x;
      const bz = b.mesh.position.z;

      let remove = b.life <= 0;

      // Building hit
      if (!remove) {
        for (const bld of this.buildings) {
          if (bx >= bld.minX && bx <= bld.maxX && bz >= bld.minZ && bz <= bld.maxZ) {
            this.spawnParticles(bx, b.mesh.position.y, bz, 3, 0xfef08a, 4, 0.5);
            remove = true;
            break;
          }
        }
      }

      if (!remove && b.fromPlayer) {
        for (const ped of this.peds) {
          if (!ped.alive) continue;
          if (Math.hypot(bx - ped.x, bz - ped.z) < 0.85) {
            this.damagePed(ped, b.damage);
            this.spawnParticles(bx, 1.2, bz, 4, 0xef4444, 4, 0.6);
            remove = true;
            break;
          }
        }
        if (!remove) {
          for (const v of this.vehicles) {
            if (v.isPlayer || v.wrecked) continue;
            if (Math.hypot(bx - v.x, bz - v.z) < v.rig.halfWidth + 0.5) {
              this.damageVehicle(v, b.damage * 0.6);
              this.spawnParticles(bx, 1.0, bz, 4, 0xfbbf24, 5, 0.6);
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && !b.fromPlayer) {
        if (Math.hypot(bx - this.playerX, bz - this.playerZ) < 1.1) {
          this.damagePlayer(b.damage, 'Eliminated by SBPD');
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number, reason: string) {
    if (this.playerArmor > 0) {
      const absorbed = Math.min(this.playerArmor, amount);
      this.playerArmor -= absorbed;
      amount -= absorbed;
    }
    this.playerHealth -= amount;
    if (this.playerHealth <= 0) {
      this.playerHealth = 0;
      this.triggerWasted(reason);
    }
  }

  private stepParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 9 * dt;
      const s = Math.max(0.05, p.mesh.scale.x + p.scaleRate * dt);
      p.mesh.scale.setScalar(s);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const prog = 1 - Math.max(0, sw.life) / sw.maxLife;
      const scale = 1 + prog * 11;
      sw.mesh.scale.setScalar(scale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog) * 0.9);
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private stepPickups(dt: number) {
    for (const p of this.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.mesh.visible = true;
        }
        continue;
      }

      p.mesh.children[0].rotation.y += dt * 2.2;
      p.mesh.children[0].position.y = Math.sin(this.elapsed * 3.5 + p.id) * 0.18;

      if (Math.hypot(this.playerX - p.x, this.playerZ - p.z) < (this.drivenVehicle ? 3.2 : 1.9)) {
        p.active = false;
        p.mesh.visible = false;
        p.respawnTimer = 25;
        this.sound.playPickup();

        if (p.kind === 'cash') {
          this.addCash(250);
          this.showToast('Stash Collected', '+$250');
        } else if (p.kind === 'health') {
          this.playerHealth = Math.min(this.playerMaxHealth, this.playerHealth + 45);
          this.showToast('Medkit Used', '+45 Health');
        } else if (p.kind === 'armor') {
          this.playerArmor = Math.min(100, this.playerArmor + 50);
          this.showToast('Body Armor', '+50 Armor');
        } else if (p.kind === 'ammo') {
          this.playerAmmo.pistol += 24;
          this.playerAmmo.smg += 60;
          this.showToast('Ammo Crate', '+24 Pistol · +60 SMG');
        } else if (p.kind === 'repair' && this.drivenVehicle) {
          this.drivenVehicle.health = this.drivenVehicle.maxHealth;
          this.showToast('Vehicle Repaired', '100% Integrity');
        } else if (p.kind === 'repair') {
          this.addCash(150);
          this.showToast('Tool Kit Salvaged', '+$150');
        }
        this.saveProfile();
      }
    }
  }

  private stepContracts(dt: number) {
    if (!this.activeContract) return;
    const c = this.activeContract;
    c.timeLeft -= dt;
    if (c.timeLeft <= 0) {
      this.activeContract = null;
      this.contractMarkerMesh.visible = false;
      this.showToast('Contract Expired', 'Try another street contract');
      return;
    }

    if (c.type === 'courier') {
      const checkpoints: Array<[number, number]> = [
        [150, 90],
        [150, -90],
        [-30, -150],
        [0, 30],
      ];
      if (Math.hypot(this.playerX - c.targetX, this.playerZ - c.targetZ) < 7.5) {
        c.checkpointIndex += 1;
        this.sound.playPickup();
        if (c.checkpointIndex >= c.totalCheckpoints) {
          this.completeContract(c);
        } else {
          const [nx, nz] = checkpoints[c.checkpointIndex];
          c.targetX = nx;
          c.targetZ = nz;
          c.description = `Drive through checkpoint ${c.checkpointIndex + 1} of ${c.totalCheckpoints}.`;
          this.contractMarkerMesh.position.set(nx, 0, nz);
        }
      }
    } else if (c.type === 'repo') {
      if (c.checkpointIndex === 0) {
        if (this.drivenVehicle?.isRepoTarget) {
          c.checkpointIndex = 1;
          c.targetX = -90;
          c.targetZ = 150;
          c.description = 'Deliver the gold Vortex GT to Harbor Docks (-90, 150).';
          this.contractMarkerMesh.position.set(c.targetX, 0, c.targetZ);
          this.addCrimeHeat(35, 'Hot Pursuit Initiated!');
          this.sound.playPickup();
        }
      } else if (
        this.drivenVehicle?.isRepoTarget &&
        Math.hypot(this.playerX - c.targetX, this.playerZ - c.targetZ) < 8.5
      ) {
        this.drivenVehicle.isRepoTarget = false;
        this.completeContract(c);
      }
    } else if (c.type === 'stunt') {
      if ((c.progressValue ?? 0) >= c.totalCheckpoints) {
        this.completeContract(c);
      }
    } else if (c.type === 'evade') {
      if (this.wantedLevel === 0) {
        this.completeContract(c);
      }
    }
  }

  private completeContract(c: ActiveContract) {
    this.addCash(c.reward);
    this.contractsCompleted += 1;
    this.totalChaosScore += c.reward;
    this.activeContract = null;
    this.contractMarkerMesh.visible = false;
    this.sound.playPickup();

    if (c.isStoryMission && c.storyMissionId) {
      if (!this.completedStoryIds.includes(c.storyMissionId)) {
        this.completedStoryIds.push(c.storyMissionId);
      }
      this.saveProfile();
      const mission = STORY_MISSIONS.find((m) => m.id === c.storyMissionId);
      if (mission) {
        const bossObj = this.bosses.find((b) => b.spec.id === mission.bossId) ?? this.bosses[0];
        const restorePos = {
          x: this.playerX,
          y: this.playerY,
          z: this.playerZ,
          heading: this.playerHeading,
        };
        if (this.drivenVehicle) {
          this.drivenVehicle.isPlayer = false;
          this.drivenVehicle.occupantRole = 'none';
          setVehicleOccupant(this.drivenVehicle.rig, 'none');
          this.drivenVehicle = null;
          this.sound.setInVehicle(false);
        }
        const facingAngle = bossObj.spec.id === 'elena' ? -Math.PI / 2 : 0;
        bossObj.rig.group.rotation.y = facingAngle;
        this.playerX = bossObj.spec.x + Math.sin(facingAngle) * 2.35;
        this.playerZ = bossObj.spec.z + Math.cos(facingAngle) * 2.35;
        this.playerY = 0.18;
        this.playerHeading = facingAngle + Math.PI;
        this.playerRig.group.visible = true;
        this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
        this.playerRig.group.rotation.y = this.playerHeading;

        this.cutsceneState = {
          active: true,
          mission,
          mode: 'outro',
          bossRig: bossObj.rig,
          bossX: bossObj.spec.x,
          bossZ: bossObj.spec.z,
          lines: mission.outroLines,
          lineIndex: 0,
          restorePos,
        };
        this.phase = 'cutscene';
        this.emitHud();
        return;
      }
    }

    this.showToast(`Contract Complete: ${c.title}`, `Payout: +$${c.reward}`);
    this.saveProfile();
  }

  private stepWanted(dt: number) {
    if (this.wantedLevel <= 0) {
      this.wantedEvading = false;
      this.wantedCooldown = 0;
      return;
    }

    let nearestCop = Infinity;
    let nearestCopVehicle: VehicleEntity | null = null;
    for (const v of this.vehicles) {
      if (v.isPolice && !v.wrecked) {
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < nearestCop) {
          nearestCop = d;
          nearestCopVehicle = v;
        }
      }
    }

    if (nearestCop < 20 && nearestCopVehicle && this.pedChatCooldown <= 0) {
      this.pedChatCooldown = 5.5;
      this.addSpeechBubble(
        'SBPD Patrol',
        COP_SHOUT_LINES[Math.floor(Math.random() * COP_SHOUT_LINES.length)],
        nearestCopVehicle.x,
        nearestCopVehicle.y + 2.1,
        nearestCopVehicle.z,
        'police',
        2.6
      );
    }

    if (nearestCop > 46) {
      this.wantedEvading = true;
      this.wantedCooldown -= dt;
      if (this.wantedCooldown <= 0) {
        this.wantedLevel = 0;
        this.wantedHeat = 0;
        this.wantedEvading = false;
        this.showToast('Wanted Level Cleared', 'Police lost your trail');
        this.sayPlayerQuip(PLAYER_QUIPS.wantedClear);
      }
    } else {
      this.wantedEvading = false;
      this.wantedCooldown = Math.max(this.wantedCooldown, 12 + this.wantedLevel * 3);
    }
  }

  private updateNearbyPrompts() {
    if (!this.drivenVehicle) {
      let nearCar: VehicleEntity | null = null;
      let bestCarDist = 4.8;
      for (const v of this.vehicles) {
        if (v.wrecked) continue;
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < bestCarDist) {
          bestCarDist = d;
          nearCar = v;
        }
      }
      this.nearVehiclePrompt = nearCar ? `Press F to drive ${nearCar.rig.specs.name}` : null;
    } else {
      this.nearVehiclePrompt = null;
    }

    let nearPad: ContractPad | null = null;
    for (const p of this.contractPads) {
      if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 4.5) {
        nearPad = p;
        break;
      }
    }
    this.nearContractPrompt =
      nearPad && !this.activeContract
        ? `Press M for ${nearPad.title} ($${nearPad.reward})`
        : null;

    // Check near Boss NPC
    let nearBoss: string | null = null;
    if (!this.activeContract) {
      for (const b of this.bosses) {
        if (Math.hypot(b.spec.x - this.playerX, b.spec.z - this.playerZ) < 5.8) {
          const next = this.getNextStoryMission();
          const m = next.bossId === b.spec.id ? next : STORY_MISSIONS.find((s) => s.bossId === b.spec.id) ?? next;
          nearBoss = `Press M: Talk to ${b.spec.name} — "${m.title}"`;
          break;
        }
      }
    }
    this.nearBossPrompt = nearBoss;

    // Check near Leo's Safehouse Villa porch
    const safeDist = Math.hypot(this.playerX - this.safehouseZone.x, this.playerZ - this.safehouseZone.z);
    this.nearSafehousePrompt =
      safeDist < 6.2 ? "Press H: Rest at Leo's Villa (Heal & Clear Wanted)" : null;
  }

  private clipCameraToBuildings(origin: THREE.Vector3, desired: THREE.Vector3) {
    const dx = desired.x - origin.x;
    const dy = desired.y - origin.y;
    const dz = desired.z - origin.z;
    let bestT = 1.0;

    for (const b of this.buildings) {
      const minX = b.minX - 0.55;
      const maxX = b.maxX + 0.55;
      const minZ = b.minZ - 0.55;
      const maxZ = b.maxZ + 0.55;
      const minY = -0.5;
      const maxY = b.height + 1.2;

      let tMin = 0;
      let tMax = bestT;

      const axes: Array<[number, number, number, number]> = [
        [origin.x, dx, minX, maxX],
        [origin.y, dy, minY, maxY],
        [origin.z, dz, minZ, maxZ],
      ];

      let miss = false;
      for (const [o, d, bMin, bMax] of axes) {
        if (Math.abs(d) < 1e-6) {
          if (o < bMin || o > bMax) {
            miss = true;
            break;
          }
        } else {
          let t1 = (bMin - o) / d;
          let t2 = (bMax - o) / d;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) {
            miss = true;
            break;
          }
        }
      }

      if (!miss && tMin > 0.05 && tMin < bestT) {
        bestT = tMin;
      }
    }

    if (bestT < 1.0) {
      const clampedT = Math.max(0.22, bestT - 0.06);
      desired.set(
        origin.x + dx * clampedT,
        origin.y + dy * clampedT,
        origin.z + dz * clampedT
      );
    }
  }

  private stepCamera(dt: number) {
    if (this.drivenVehicle) {
      const v = this.drivenVehicle;
      if (this.cameraMode === 'hood') {
        const hx = v.x + Math.sin(v.heading) * 0.8;
        const hz = v.z + Math.cos(v.heading) * 0.8;
        this.camera.position.set(hx, v.y + 1.48, hz);
        this.camera.lookAt(hx + Math.sin(v.heading) * 18, v.y + 1.25, hz + Math.cos(v.heading) * 18);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + Math.abs(v.speed) * 0.28, 6, dt);
        this.camera.updateProjectionMatrix();
        return;
      }

      if (!this.isDraggingCamera) {
        // Smooth chase alignment behind vehicle heading
        let diff = v.heading - this.cameraYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.cameraYaw += diff * Math.min(1, dt * 4.5);
      }

      const dist = this.cameraMode === 'far' ? 14.5 : this.cameraDist;
      const height = this.cameraMode === 'far' ? 5.6 : 4.2;
      _camDesired.set(
        v.x - Math.sin(this.cameraYaw) * dist,
        v.y + height + Math.sin(this.cameraPitch) * 2.5,
        v.z - Math.cos(this.cameraYaw) * dist
      );
      _camTarget.set(v.x, v.y + 1.3, v.z);
      this.clipCameraToBuildings(_camTarget, _camDesired);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 8, dt);
      this.camera.lookAt(_camTarget);

      // Speed FOV widening
      const targetFov = 60 + Math.min(18, Math.abs(v.speed) * 0.34);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
    } else {
      // On-foot 3rd-person camera
      const dist = 6.2;
      _camDesired.set(
        this.playerX + Math.sin(this.cameraYaw) * dist,
        this.playerY + 2.4 + this.cameraPitch * 3.8,
        this.playerZ + Math.cos(this.cameraYaw) * dist
      );
      _camTarget.set(this.playerX, this.playerY + 1.45, this.playerZ);
      this.clipCameraToBuildings(_camTarget, _camDesired);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 10, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 10, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 10, dt);
      this.camera.lookAt(_camTarget);

      if (Math.abs(this.camera.fov - 62) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62, 8, dt);
        this.camera.updateProjectionMatrix();
      }
    }

    if (this.cameraShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.camera.position.z += (Math.random() - 0.5) * this.cameraShake;
    }
    void _v1;
    void _v2;
    void _v3;
  }

  private projectSpeechBubbles(): SpeechBubbleHud[] {
    if (this.phase !== 'playing') return [];
    const projected: SpeechBubbleHud[] = [];
    for (const sb of this.speechBubbles) {
      _v1.set(sb.x, sb.y, sb.z);
      _v1.project(this.camera);
      if (_v1.z > 1 || _v1.z < -1) continue;
      const sx = (_v1.x * 0.5 + 0.5) * 100;
      const sy = (-_v1.y * 0.5 + 0.5) * 100;
      if (sx < 4 || sx > 96 || sy < 8 || sy > 88) continue;
      projected.push({
        id: sb.id,
        speaker: sb.speaker,
        text: sb.text,
        screenX: sx,
        screenY: sy,
        tone: sb.tone,
      });
      if (projected.length >= 4) break;
    }
    return projected;
  }

  private emitHud() {
    const v = this.drivenVehicle;
    const maxCooldown = 14 + this.wantedLevel * 4;
    const nextStory = this.getNextStoryMission();

    let cutsceneHud: CutsceneHudState | null = null;
    if (this.phase === 'cutscene' && this.cutsceneState) {
      const cs = this.cutsceneState;
      const line = cs.lines[cs.lineIndex] ?? cs.lines[0];
      cutsceneHud = {
        active: true,
        missionTitle: cs.mission.title,
        speaker: line.speaker,
        role: line.role,
        line: line.text,
        lineIndex: cs.lineIndex,
        totalLines: cs.lines.length,
        speakerKind: line.speakerKind,
      };
    }

    this.onHudUpdate({
      phase: this.phase,
      health: Math.ceil(this.playerHealth),
      maxHealth: this.playerMaxHealth,
      armor: Math.ceil(this.playerArmor),
      cash: Math.floor(this.cash),
      lastCashDelta: this.lastCashDelta,
      lastCashDeltaId: this.lastCashDeltaId,
      wantedLevel: this.wantedLevel,
      wantedCooldownProgress:
        this.wantedLevel > 0 ? THREE.MathUtils.clamp(this.wantedCooldown / maxCooldown, 0, 1) : 0,
      wantedEvading: this.wantedEvading,
      district: getDistrictAt(this.playerX, this.playerZ),
      inVehicle: Boolean(v),
      vehicleName: v ? v.rig.specs.name : '',
      vehicleHealth: v ? Math.max(0, Math.round((v.health / v.maxHealth) * 100)) : 100,
      speedKmh: v ? Math.round(Math.abs(v.speed) * 3.6) : 0,
      nitro: Math.round(this.nitro),
      nearVehiclePrompt: this.nearVehiclePrompt,
      nearContractPrompt: this.nearContractPrompt,
      nearBossPrompt: this.nearBossPrompt,
      nearSafehousePrompt: this.nearSafehousePrompt,
      weapon: this.playerWeapon,
      ammo: { ...this.playerAmmo },
      radioStation: this.radioStation,
      radioStationName: RADIO_NAMES[this.radioStation],
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      muted: this.muted,
      activeContract: this.activeContract ? { ...this.activeContract } : null,
      contractsCompleted: this.contractsCompleted,
      stuntsCompleted: this.stuntsCompleted,
      storyMissionsCompleted: this.completedStoryIds.length,
      totalStoryMissions: STORY_MISSIONS.length,
      nextStoryTitle: nextStory ? nextStory.title : null,
      totalChaosScore: Math.floor(this.totalChaosScore),
      toastMessage: this.toastMessage,
      toastSubtext: this.toastSubtext,
      wastedReason: this.wastedReason,
      speechBubbles: this.projectSpeechBubbles(),
      cutscene: cutsceneHud,
      waypointX: this.waypointX,
      waypointZ: this.waypointZ,
    });
  }

  private emitMinimap() {
    const entities: MinimapEntity[] = [];
    for (const v of this.vehicles) {
      if (v.isPlayer || v.wrecked) continue;
      entities.push({
        x: v.x,
        z: v.z,
        kind: v.isPolice ? 'police' : 'traffic',
        heading: v.heading,
      });
    }
    for (const p of this.pickups) {
      if (!p.active) continue;
      entities.push({ x: p.x, z: p.z, kind: 'pickup' });
    }
    for (const pad of this.contractPads) {
      entities.push({ x: pad.x, z: pad.z, kind: 'mission' });
    }
    for (const b of this.bosses) {
      entities.push({ x: b.spec.x, z: b.spec.z, kind: 'boss' });
    }
    entities.push({ x: this.safehouseZone.x, z: this.safehouseZone.z, kind: 'home' });

    this.onMinimapUpdate({
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerHeading: this.playerHeading,
      inVehicle: Boolean(this.drivenVehicle),
      wantedLevel: this.wantedLevel,
      entities,
      targetX: this.activeContract ? this.activeContract.targetX : null,
      targetZ: this.activeContract ? this.activeContract.targetZ : null,
      waypointX: this.waypointX,
      waypointZ: this.waypointZ,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.handleMouseDown);
    dom.removeEventListener('touchstart', this.handleTouchStart);
    dom.removeEventListener('touchmove', this.handleTouchMove);
    dom.removeEventListener('touchend', this.handleTouchEnd);
    dom.removeEventListener('touchcancel', this.handleTouchEnd);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.sound.dispose();
    this.textures.disposeAll();
    this.sharedParticleGeo.dispose();
    this.sharedBulletGeo.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
