import * as THREE from 'three';
import { VehicleArchetype, WeaponId } from './types';

export type OccupantRole = 'none' | 'npc' | 'player' | 'police';

export interface VehicleRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  brakeLights: THREE.Mesh[];
  headlights: THREE.Mesh[];
  lightBarRed?: THREE.Mesh;
  lightBarBlue?: THREE.Mesh;
  driverGroup: THREE.Group;
  driverTorsoMat: THREE.MeshStandardMaterial;
  driverSkinMat: THREE.MeshStandardMaterial;
  driverCap: THREE.Mesh;
  driverShades: THREE.Mesh;
  nitroFlames: THREE.Mesh[];
  underGlow?: THREE.Mesh;
  halfWidth: number;
  halfLength: number;
  specs: VehicleSpec;
}

export interface VehicleSpec {
  name: string;
  archetype: VehicleArchetype;
  maxSpeed: number; // m/s
  accel: number;
  turnSpeed: number;
  driftGrip: number;
  mass: number;
  width: number;
  length: number;
  height: number;
  colors: number[];
}

export const VEHICLE_SPECS: Record<VehicleArchetype, VehicleSpec> = {
  sport: {
    name: 'Vortex GT',
    archetype: 'sport',
    maxSpeed: 54,
    accel: 32,
    turnSpeed: 2.7,
    driftGrip: 0.91,
    mass: 1.2,
    width: 2.05,
    length: 4.5,
    height: 1.25,
    colors: [0xe11d48, 0xf59e0b, 0x06b6d4, 0xf4f4f5, 0x2563eb],
  },
  muscle: {
    name: 'Stallion V8',
    archetype: 'muscle',
    maxSpeed: 48,
    accel: 30,
    turnSpeed: 2.45,
    driftGrip: 0.86,
    mass: 1.45,
    width: 2.1,
    length: 4.7,
    height: 1.35,
    colors: [0xd97706, 0x991b1b, 0x18181b, 0x15803d, 0x1d4ed8],
  },
  sedan: {
    name: 'Meridian LX',
    archetype: 'sedan',
    maxSpeed: 39,
    accel: 22,
    turnSpeed: 2.3,
    driftGrip: 0.93,
    mass: 1.35,
    width: 1.95,
    length: 4.4,
    height: 1.45,
    colors: [0x64748b, 0x334155, 0x0f766e, 0x7c2d12, 0xd4d4d8],
  },
  taxi: {
    name: 'Sunset Cab',
    archetype: 'taxi',
    maxSpeed: 40,
    accel: 24,
    turnSpeed: 2.4,
    driftGrip: 0.92,
    mass: 1.35,
    width: 1.95,
    length: 4.4,
    height: 1.45,
    colors: [0xfacc15],
  },
  suv: {
    name: 'Bison 4x4',
    archetype: 'suv',
    maxSpeed: 38,
    accel: 21,
    turnSpeed: 2.1,
    driftGrip: 0.94,
    mass: 1.9,
    width: 2.2,
    length: 4.75,
    height: 1.75,
    colors: [0x27272a, 0x3f6212, 0x475569, 0x78350f, 0xe4e4e7],
  },
  police: {
    name: 'SBPD Interceptor',
    archetype: 'police',
    maxSpeed: 50,
    accel: 31,
    turnSpeed: 2.55,
    driftGrip: 0.91,
    mass: 1.5,
    width: 2.02,
    length: 4.6,
    height: 1.46,
    colors: [0x111827],
  },
};

const sharedTireMat = new THREE.MeshStandardMaterial({
  color: 0x141519,
  roughness: 0.92,
  metalness: 0.05,
});

const sharedRimMat = new THREE.MeshStandardMaterial({
  color: 0xd4d4d8,
  roughness: 0.18,
  metalness: 0.9,
});

const sharedGlassMat = new THREE.MeshPhysicalMaterial({
  color: 0x1e293b,
  roughness: 0.08,
  metalness: 0.12,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
});

const sharedTrimMat = new THREE.MeshStandardMaterial({
  color: 0x18181b,
  roughness: 0.72,
  metalness: 0.25,
});

const sharedChromeMat = new THREE.MeshStandardMaterial({
  color: 0xe4e4e7,
  roughness: 0.14,
  metalness: 0.95,
});

const sharedHeadlightMat = new THREE.MeshStandardMaterial({
  color: 0xfef9c3,
  emissive: 0xfef08a,
  emissiveIntensity: 1.8,
  roughness: 0.2,
});

function createWheel(radius: number, width: number): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, sharedTireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, sharedRimMat);
  wheelGroup.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width + 0.04, 8);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, sharedTrimMat);
  wheelGroup.add(hub);

  return wheelGroup;
}

export function createVehicleMesh(
  archetype: VehicleArchetype,
  contactShadowTex: THREE.Texture,
  customColor?: number
): VehicleRig {
  const spec = VEHICLE_SPECS[archetype];
  const colorChoices = spec.colors;
  const paintColor =
    customColor ?? colorChoices[Math.floor(Math.random() * colorChoices.length)];

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.28,
    metalness: 0.55,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  });

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const w = spec.width;
  const l = spec.length;
  const wheelRadius = archetype === 'suv' ? 0.42 : 0.35;
  const wheelWidth = archetype === 'sport' ? 0.28 : 0.24;
  const chassisBottom = wheelRadius * 0.62;

  // Contact shadow grounded at y = 0.03
  const shadowGeo = new THREE.PlaneGeometry(w * 1.45, l * 1.24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  // 1. Primary Chassis Hull (Extruded profile or layered bevel hull)
  const hullHeight = archetype === 'suv' ? 0.68 : archetype === 'sport' ? 0.46 : 0.54;
  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(w, hullHeight, l), paintMat);
  lowerChassis.position.y = chassisBottom + hullHeight / 2;
  lowerChassis.castShadow = true;
  lowerChassis.receiveShadow = true;
  bodyGroup.add(lowerChassis);

  // 2. Front & Rear Bumpers + Grille
  const frontBumper = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.04, 0.22, 0.22),
    sharedTrimMat
  );
  frontBumper.position.set(0, chassisBottom + 0.12, l / 2 + 0.04);
  bodyGroup.add(frontBumper);

  const rearBumper = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.04, 0.22, 0.22),
    sharedTrimMat
  );
  rearBumper.position.set(0, chassisBottom + 0.12, -l / 2 - 0.04);
  bodyGroup.add(rearBumper);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.56, 0.2, 0.06),
    sharedChromeMat
  );
  grille.position.set(0, chassisBottom + hullHeight * 0.52, l / 2 + 0.02);
  bodyGroup.add(grille);

  // 3. Cabin & Greenhouse with Open Interior + Pillars + Transparent Glass + Driver
  const cabinWidth = w * 0.84;
  const cabinLength = archetype === 'suv' ? l * 0.66 : archetype === 'sport' ? l * 0.46 : l * 0.52;
  const cabinHeight = archetype === 'suv' ? 0.62 : archetype === 'sport' ? 0.42 : 0.48;
  const cabinOffsetZ = archetype === 'suv' ? -0.35 : -0.18;
  const cabinBaseY = chassisBottom + hullHeight;

  const cabinPaintMat =
    archetype === 'police'
      ? new THREE.MeshPhysicalMaterial({
          color: 0xf4f4f5,
          roughness: 0.26,
          metalness: 0.3,
          clearcoat: 0.9,
        })
      : paintMat;

  // Dark cabin floor & rear/front seat backs
  const seatBack = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth * 0.88, cabinHeight * 0.46, 0.14),
    sharedTrimMat
  );
  seatBack.position.set(0, cabinBaseY + cabinHeight * 0.24, cabinOffsetZ - cabinLength * 0.18);
  bodyGroup.add(seatBack);

  const dashBoard = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth * 0.88, 0.14, 0.28),
    sharedTrimMat
  );
  dashBoard.position.set(0, cabinBaseY + 0.07, cabinOffsetZ + cabinLength * 0.34);
  bodyGroup.add(dashBoard);

  // Steering wheel on driver's left seat (+X when facing +Z)
  const driverSeatX = cabinWidth * 0.24;
  const steeringWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.025, 6, 12),
    sharedTrimMat
  );
  steeringWheel.position.set(driverSeatX, cabinBaseY + 0.18, cabinOffsetZ + cabinLength * 0.24);
  steeringWheel.rotation.x = Math.PI * 0.28;
  bodyGroup.add(steeringWheel);

  // Seated Driver Rig inside cabin
  const driverGroup = new THREE.Group();
  driverGroup.position.set(driverSeatX, cabinBaseY, cabinOffsetZ - 0.02);

  const driverTorsoMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.75 });
  const driverSkinMat = new THREE.MeshStandardMaterial({ color: 0xe5b899, roughness: 0.65 });

  const dTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.22), driverTorsoMat);
  dTorso.position.set(0, 0.14, 0);
  driverGroup.add(dTorso);

  const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), driverSkinMat);
  dHead.position.set(0, 0.41, 0.02);
  driverGroup.add(dHead);

  const dHair = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.09, 0.26),
    new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 })
  );
  dHair.position.set(0, 0.52, 0.02);
  driverGroup.add(dHair);

  const driverShades = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.07, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.2, metalness: 0.6 })
  );
  driverShades.position.set(0, 0.43, 0.13);
  driverGroup.add(driverShades);

  const driverCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.06, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 })
  );
  driverCap.position.set(0, 0.55, 0.08);
  driverCap.visible = false;
  driverGroup.add(driverCap);

  // Arms reaching forward to steering wheel
  for (const armSide of [-0.21, 0.21]) {
    const dArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.28), driverTorsoMat);
    dArm.position.set(armSide, 0.18, 0.16);
    driverGroup.add(dArm);
  }
  driverGroup.visible = false;
  bodyGroup.add(driverGroup);

  // Roof cap & 4 structural corner pillars
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth, 0.08, cabinLength * 0.88),
    cabinPaintMat
  );
  roofCap.position.set(0, cabinBaseY + cabinHeight - 0.04, cabinOffsetZ);
  roofCap.castShadow = true;
  bodyGroup.add(roofCap);

  for (const px of [-cabinWidth / 2 + 0.05, cabinWidth / 2 - 0.05]) {
    for (const pz of [cabinOffsetZ - cabinLength * 0.42, cabinOffsetZ + cabinLength * 0.42]) {
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, cabinHeight, 0.11),
        cabinPaintMat
      );
      pillar.position.set(px, cabinBaseY + cabinHeight / 2 - 0.02, pz);
      pillar.castShadow = true;
      bodyGroup.add(pillar);
    }
  }

  // Semi-transparent Windshield & Side/Rear Glass
  const glassWrap = new THREE.Mesh(
    new THREE.BoxGeometry(cabinWidth - 0.02, cabinHeight - 0.08, cabinLength - 0.02),
    sharedGlassMat
  );
  glassWrap.position.set(0, cabinBaseY + cabinHeight * 0.46, cabinOffsetZ);
  bodyGroup.add(glassWrap);

  // 4. Archetype-specific details (Police doors/lightbar, Taxi sign, Sport spoiler, Muscle blower)
  let lightBarRed: THREE.Mesh | undefined;
  let lightBarBlue: THREE.Mesh | undefined;

  if (archetype === 'police') {
    const whiteDoors = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.02, hullHeight * 0.85, l * 0.42),
      new THREE.MeshPhysicalMaterial({
        color: 0xfafafa,
        roughness: 0.25,
        clearcoat: 0.9,
      })
    );
    whiteDoors.position.set(0, chassisBottom + hullHeight / 2, -0.1);
    bodyGroup.add(whiteDoors);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.26), sharedTrimMat);
    barBase.position.set(0, chassisBottom + hullHeight + cabinHeight + 0.03, cabinOffsetZ + 0.15);
    bodyGroup.add(barBase);

    lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.11, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.4,
        roughness: 0.2,
      })
    );
    lightBarRed.position.set(-0.3, chassisBottom + hullHeight + cabinHeight + 0.09, cabinOffsetZ + 0.15);
    bodyGroup.add(lightBarRed);

    lightBarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.11, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.4,
        roughness: 0.2,
      })
    );
    lightBarBlue.position.set(0.3, chassisBottom + hullHeight + cabinHeight + 0.09, cabinOffsetZ + 0.15);
    bodyGroup.add(lightBarBlue);
  } else if (archetype === 'taxi') {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.18, 0.25),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 1.2,
        roughness: 0.3,
      })
    );
    taxiSign.position.set(0, chassisBottom + hullHeight + cabinHeight + 0.07, cabinOffsetZ + 0.2);
    bodyGroup.add(taxiSign);
  } else if (archetype === 'sport') {
    const spoilerWing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.07, 0.32), sharedTrimMat);
    spoilerWing.position.set(0, chassisBottom + hullHeight + 0.24, -l / 2 + 0.22);
    bodyGroup.add(spoilerWing);

    for (const sx of [-0.55, 0.55]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.18), sharedTrimMat);
      strut.position.set(sx, chassisBottom + hullHeight + 0.11, -l / 2 + 0.22);
      bodyGroup.add(strut);
    }
  } else if (archetype === 'muscle') {
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.15, 0.72), sharedChromeMat);
    scoop.position.set(0, chassisBottom + hullHeight + 0.06, l * 0.23);
    bodyGroup.add(scoop);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.02, l * 0.98),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.35 })
    );
    stripe.position.set(0, chassisBottom + hullHeight + 0.01, 0);
    bodyGroup.add(stripe);
  }

  // 5. Side Mirrors, Dual Exhausts, Nitro Flame Cones & Sport/Muscle Underglow
  const nitroFlames: THREE.Mesh[] = [];
  const nitroMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.14), sharedTrimMat);
    mirror.position.set(side * (w / 2 + 0.06), chassisBottom + hullHeight + 0.08, cabinOffsetZ + cabinLength * 0.35);
    bodyGroup.add(mirror);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), sharedChromeMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * (w * 0.3), chassisBottom + 0.08, -l / 2 - 0.05);
    bodyGroup.add(exhaust);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 8), nitroMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * (w * 0.3), chassisBottom + 0.08, -l / 2 - 0.45);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  let underGlow: THREE.Mesh | undefined;
  if (archetype === 'sport' || archetype === 'muscle') {
    const glowCol = archetype === 'sport' ? 0x06b6d4 : 0xf43f5e;
    underGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.88, l * 0.86),
      new THREE.MeshBasicMaterial({
        color: glowCol,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.set(0, 0.05, 0);
    group.add(underGlow);
  }

  // 6. Headlights & Brake Lights
  const headlights: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), sharedHeadlightMat);
    hl.position.set(side * (w * 0.34), chassisBottom + hullHeight * 0.62, l / 2 + 0.02);
    bodyGroup.add(hl);
    headlights.push(hl);

    const blMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.06), blMat);
    bl.position.set(side * (w * 0.34), chassisBottom + hullHeight * 0.64, -l / 2 - 0.02);
    bodyGroup.add(bl);
    brakeLights.push(bl);
  }

  // 7. 4 Wheels (Front have steering pivots)
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const axleX = w / 2 - 0.06;
  const frontZ = l * 0.31;
  const rearZ = -l * 0.31;

  for (const [isFront, zPos] of [
    [true, frontZ],
    [false, rearZ],
  ] as [boolean, number][]) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * axleX, wheelRadius, zPos);
      const wheel = createWheel(wheelRadius, wheelWidth);
      pivot.add(wheel);
      group.add(pivot);
      wheels.push(wheel);
      if (isFront) {
        frontWheelPivots.push(pivot);
      }
    }
  }

  return {
    group,
    bodyGroup,
    wheels,
    frontWheelPivots,
    brakeLights,
    headlights,
    lightBarRed,
    lightBarBlue,
    driverGroup,
    driverTorsoMat,
    driverSkinMat,
    driverCap,
    driverShades,
    nitroFlames,
    underGlow,
    halfWidth: w / 2,
    halfLength: l / 2,
    specs: spec,
  };
}

export interface PoliceChopperRig {
  group: THREE.Group;
  mainRotor: THREE.Group;
  tailRotor: THREE.Mesh;
  spotlightBeam: THREE.Mesh;
}

export function createPoliceChopperMesh(): PoliceChopperRig {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.25,
    metalness: 0.55,
    clearcoat: 0.9,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.35 });

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 4.2), hullMat);
  group.add(cabin);

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.95, 1.5),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
  );
  canopy.position.set(0, 0.1, 1.75);
  group.add(canopy);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.35, 3.6), whiteMat);
  stripe.position.set(0, -0.15, -0.1);
  group.add(stripe);

  const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 4.4), hullMat);
  tailBoom.position.set(0, 0.2, -3.9);
  group.add(tailBoom);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.2, 0.7), whiteMat);
  tailFin.position.set(0, 0.65, -5.8);
  group.add(tailFin);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 1.05, 0);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.08, 0.32), sharedTrimMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 9.2), sharedTrimMat);
  mainRotor.add(blade1, blade2);
  group.add(mainRotor);

  const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.2), sharedTrimMat);
  tailRotor.position.set(0.28, 0.65, -5.85);
  group.add(tailRotor);

  for (const sx of [-1.05, 1.05]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.8), sharedChromeMat);
    skid.position.set(sx, -1.1, 0.2);
    group.add(skid);
  }

  const spotlightBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 5.5, 28, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  spotlightBeam.position.set(0, -14.2, 2.2);
  spotlightBeam.rotation.x = 0.22;
  group.add(spotlightBeam);

  return { group, mainRotor, tailRotor, spotlightBeam };
}

export function setVehicleOccupant(rig: VehicleRig, role: OccupantRole, shirtColor?: number) {
  if (role === 'none') {
    rig.driverGroup.visible = false;
    return;
  }
  rig.driverGroup.visible = true;
  if (role === 'player') {
    rig.driverTorsoMat.color.setHex(0x0891b2);
    rig.driverSkinMat.color.setHex(0xe5b899);
    rig.driverCap.visible = false;
    rig.driverShades.visible = true;
  } else if (role === 'police') {
    rig.driverTorsoMat.color.setHex(0x1e3a8a);
    rig.driverSkinMat.color.setHex(0xd99b66);
    rig.driverCap.visible = true;
    rig.driverShades.visible = true;
  } else {
    rig.driverTorsoMat.color.setHex(shirtColor ?? 0xf43f5e);
    rig.driverSkinMat.color.setHex(0xf1c27d);
    rig.driverCap.visible = false;
    rig.driverShades.visible = false;
  }
}

export interface CharacterRig {
  group: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  pistolMesh: THREE.Group;
  smgMesh: THREE.Group;
}

export function createCharacterRig(
  options: {
    shirtColor: number;
    pantsColor: number;
    skinColor: number;
    hairColor: number;
    isCop?: boolean;
    isPlayer?: boolean;
  },
  contactShadowTex: THREE.Texture
): CharacterRig {
  const group = new THREE.Group();

  const shadowGeo = new THREE.PlaneGeometry(1.1, 1.1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shadow.position.y = 0.025;
  group.add(shadow);

  const shirtMat = new THREE.MeshStandardMaterial({
    color: options.shirtColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: options.pantsColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: options.skinColor,
    roughness: 0.65,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.9,
  });

  // Legs (hip at y = 0.82)
  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.82, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.24), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.32), shoeMat);
    shoe.position.set(0, -0.76, 0.04);
    pivot.add(shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.14);
  const rightLegPivot = makeLeg(0.14);

  // Torso (0.82 to 1.46)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.66, 0.3), shirtMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  group.add(torso);

  if (options.isPlayer) {
    // Open Vice jacket collar / stripe detail
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.64, 0.315),
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.6 })
    );
    stripe.position.y = 1.15;
    group.add(stripe);
  } else if (options.isCop) {
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    badge.position.set(-0.14, 1.28, 0.16);
    group.add(badge);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, 1.65, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), skinMat);
  skull.castShadow = true;
  head.add(skull);

  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.36),
    new THREE.MeshStandardMaterial({ color: options.hairColor, roughness: 0.85 })
  );
  hair.position.y = 0.16;
  head.add(hair);

  if (options.isPlayer || options.isCop) {
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.15, metalness: 0.6 })
    );
    shades.position.set(0, 0.04, 0.17);
    head.add(shades);
  }

  if (options.isCop) {
    const capBrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.05, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 })
    );
    capBrim.position.set(0, 0.17, 0.14);
    head.add(capBrim);
  }

  group.add(head);

  // Arms
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.42, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.2), shirtMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.18), skinMat);
    forearm.position.y = -0.46;
    pivot.add(forearm);
    group.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.38);
  const rightArmPivot = makeArm(0.38);

  // Weapons attached to right hand:
  // When rightArmPivot.rotation.x = -Math.PI * 0.48, arm-local -Y points forward (+Z) and +Z points up (+Y).
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    metalness: 0.82,
    roughness: 0.26,
  });

  const pistolMesh = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.30, 0.10), gunMat);
  pBody.position.set(0, -0.68, 0.03);
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.13), sharedTrimMat);
  pGrip.position.set(0, -0.57, -0.05);
  const pMuzzle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.045), sharedChromeMat);
  pMuzzle.position.set(0, -0.84, 0.04);
  pistolMesh.add(pBody, pGrip, pMuzzle);
  pistolMesh.visible = false;
  rightArmPivot.add(pistolMesh);

  const smgMesh = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.46, 0.12), gunMat);
  sBody.position.set(0, -0.71, 0.03);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.13), sharedTrimMat);
  sGrip.position.set(0, -0.57, -0.05);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.22), sharedTrimMat);
  sMag.position.set(0, -0.76, -0.11);
  const sBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.05), sharedChromeMat);
  sBarrel.position.set(0, -0.99, 0.04);
  smgMesh.add(sBody, sGrip, sMag, sBarrel);
  smgMesh.visible = false;
  rightArmPivot.add(smgMesh);

  return {
    group,
    torso,
    head,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    pistolMesh,
    smgMesh,
  };
}

export function setCharacterWeaponPose(rig: CharacterRig, weapon: WeaponId) {
  rig.pistolMesh.visible = weapon === 'pistol';
  rig.smgMesh.visible = weapon === 'smg';
}
