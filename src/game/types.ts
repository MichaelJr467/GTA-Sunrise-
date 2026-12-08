export type VehicleArchetype = 'sport' | 'muscle' | 'sedan' | 'taxi' | 'suv' | 'police';

export type WeaponId = 'fists' | 'pistol' | 'smg';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type CameraMode = 'chase' | 'far' | 'hood';

export type RadioStationId = 0 | 1 | 2; // 0: Off, 1: Wave 98.4, 2: Bay Bass FM

export type ContractType = 'courier' | 'repo' | 'evade' | 'stunt';

export interface ActiveContract {
  id: string;
  type: ContractType;
  title: string;
  description: string;
  reward: number;
  timeLeft: number;
  maxTime: number;
  targetX: number;
  targetZ: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  progressValue?: number;
  isStoryMission?: boolean;
  storyMissionId?: string;
}

export interface SpeechBubbleHud {
  id: number;
  speaker: string;
  text: string;
  screenX: number; // 0..100 percentage
  screenY: number; // 0..100 percentage
  tone: 'ped' | 'player' | 'boss' | 'police';
}

export interface CutsceneHudState {
  active: boolean;
  missionTitle: string;
  speaker: string;
  role: string;
  line: string;
  lineIndex: number;
  totalLines: number;
  speakerKind: 'boss' | 'player';
}

export interface MinimapEntity {
  x: number;
  z: number;
  kind: 'traffic' | 'police' | 'pickup' | 'mission' | 'ped' | 'home' | 'boss';
  heading?: number;
}

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  inVehicle: boolean;
  wantedLevel: number;
  entities: MinimapEntity[];
  targetX: number | null;
  targetZ: number | null;
  waypointX: number | null;
  waypointZ: number | null;
}

export interface HudSnapshot {
  phase: 'title' | 'playing' | 'paused' | 'wasted' | 'cutscene' | 'map';
  health: number;
  maxHealth: number;
  armor: number;
  cash: number;
  lastCashDelta: number;
  lastCashDeltaId: number;
  wantedLevel: number;
  wantedCooldownProgress: number; // 0..1
  wantedEvading: boolean;
  district: string;
  inVehicle: boolean;
  vehicleName: string;
  vehicleHealth: number;
  speedKmh: number;
  nitro: number;
  nearVehiclePrompt: string | null;
  nearContractPrompt: string | null;
  nearBossPrompt: string | null;
  nearSafehousePrompt: string | null;
  weapon: WeaponId;
  ammo: Record<WeaponId, number>;
  radioStation: RadioStationId;
  radioStationName: string;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  muted: boolean;
  activeContract: ActiveContract | null;
  contractsCompleted: number;
  stuntsCompleted: number;
  storyMissionsCompleted: number;
  totalStoryMissions: number;
  nextStoryTitle: string | null;
  totalChaosScore: number;
  toastMessage: string | null;
  toastSubtext: string | null;
  wastedReason: string | null;
  speechBubbles: SpeechBubbleHud[];
  cutscene: CutsceneHudState | null;
  waypointX: number | null;
  waypointZ: number | null;
}

export interface SavedProfile {
  cash: number;
  contractsCompleted: number;
  stuntsCompleted: number;
  storyMissionsCompleted?: number;
  completedStoryIds?: string[];
  totalChaosScore: number;
  preferredStarter: VehicleArchetype;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  name: string;
  district: string;
  color: string;
}

export interface RampZone {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  angleY: number; // direction ramp ascends toward
}
