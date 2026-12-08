import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { BuildingCollider, RampZone } from './types';

export const ROAD_COORDS = [-150, -90, -30, 30, 90, 150];
export const ROAD_WIDTH = 14;
export const SIDEWALK_WIDTH = 3;
export const WORLD_BOUND = 178;

export interface DestructibleProp {
  id: number;
  kind: 'hydrant' | 'lamp' | 'cone' | 'crate';
  mesh: THREE.Object3D;
  x: number;
  z: number;
  radius: number;
  intact: boolean;
  sprayTimer: number;
}

export interface SafehouseZone {
  x: number;
  z: number;
  carX: number;
  carZ: number;
  blockX: number;
  blockZ: number;
}

export interface SkyUniforms {
  uTop: { value: THREE.Color };
  uMid: { value: THREE.Color };
  uBot: { value: THREE.Color };
}

export interface CityBuildResult {
  cityGroup: THREE.Group;
  buildings: BuildingCollider[];
  ramps: RampZone[];
  props: DestructibleProp[];
  waterMesh: THREE.Mesh;
  fountainWater: THREE.Mesh;
  palmCount: number;
  safehouseZone: SafehouseZone;
  skyUniforms: SkyUniforms;
  ferrisWheel: THREE.Group;
}

export function getDistrictAt(x: number, z: number): string {
  if (x > 165) return 'Ocean Beach & Boardwalk';
  if (Math.abs(x) < 28 && Math.abs(z) < 28) return 'Sunset Plaza Park';
  if (z < -60 && x < 60) return 'Downtown Financial Core';
  if (z > 60 && x < 0) return 'Harbor Docks & Yards';
  if (x > 60) return 'Ocean Drive Strip';
  return 'Midtown Sunset Bay';
}

export function getGroundHeightAt(x: number, z: number, ramps: RampZone[]): number {
  for (const r of ramps) {
    const dx = x - r.x;
    const dz = z - r.z;
    const cos = Math.cos(-r.angleY);
    const sin = Math.sin(-r.angleY);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) <= r.width / 2 && Math.abs(lz) <= r.length / 2) {
      const t = (lz + r.length / 2) / r.length;
      return Math.max(0, t * r.height);
    }
  }
  return 0;
}

export function buildSunsetBayCity(textures: ProceduralTextureSet): CityBuildResult {
  const cityGroup = new THREE.Group();
  const buildings: BuildingCollider[] = [];
  const ramps: RampZone[] = [];
  const props: DestructibleProp[] = [];
  let propId = 1;

  // 1. Base Ground & Perimeter Horizon (extends to 1100m so there's never a void)
  const cityAsphaltBase = new THREE.Mesh(
    new THREE.PlaneGeometry(360, 360),
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  cityAsphaltBase.rotation.x = -Math.PI / 2;
  cityAsphaltBase.position.y = 0;
  cityAsphaltBase.receiveShadow = true;
  textures.asphalt.repeat.set(28, 28);
  cityGroup.add(cityAsphaltBase);

  // Western/Northern/Southern coastal hills & plains out to horizon
  const outerGroundMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.95,
    metalness: 0.0,
  });
  const westPlains = new THREE.Mesh(new THREE.PlaneGeometry(900, 1800), outerGroundMat);
  westPlains.rotation.x = -Math.PI / 2;
  westPlains.position.set(-630, -0.05, 0);
  westPlains.receiveShadow = true;
  cityGroup.add(westPlains);

  const northPlains = new THREE.Mesh(new THREE.PlaneGeometry(400, 720), outerGroundMat);
  northPlains.rotation.x = -Math.PI / 2;
  northPlains.position.set(0, -0.05, -540);
  cityGroup.add(northPlains);

  const southPlains = new THREE.Mesh(new THREE.PlaneGeometry(400, 720), outerGroundMat);
  southPlains.rotation.x = -Math.PI / 2;
  southPlains.position.set(0, -0.05, 540);
  cityGroup.add(southPlains);

  // Golden Beach strip on East (+X)
  const beachMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 1200),
    new THREE.MeshStandardMaterial({
      map: textures.sand,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  beachMesh.rotation.x = -Math.PI / 2;
  beachMesh.position.set(205, 0.015, 0);
  beachMesh.receiveShadow = true;
  cityGroup.add(beachMesh);

  // Vast Ocean on East (+X)
  const waterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 1800),
    new THREE.MeshPhysicalMaterial({
      map: textures.water,
      color: 0x0ea5e9,
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(680, -0.18, 0);
  cityGroup.add(waterMesh);

  // Procedural Gradient Sky Dome (Sunset / Day / Night multi-stop sky)
  const skyUniforms: SkyUniforms = {
    uTop: { value: new THREE.Color(0x1e1b4b) },
    uMid: { value: new THREE.Color(0xe11d48) },
    uBot: { value: new THREE.Color(0xfb923c) },
  };
  const skyGeo = new THREE.SphereGeometry(720, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms as unknown as Record<string, THREE.IUniform>,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBot;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = h < 0.25
          ? mix(uBot, uMid, h / 0.25)
          : mix(uMid, uTop, pow((h - 0.25) / 0.75, 0.85));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  cityGroup.add(skyDome);

  // Ocean Boardwalk Pier + Neon Ferris Wheel Landmark
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.85 });
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.45, 10), pierMat);
  pierDeck.position.set(235, 0.55, -30);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  cityGroup.add(pierDeck);
  for (let px = 210; px <= 260; px += 10) {
    for (const pz of [-34.2, -25.8]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.2, 8), pierMat);
      piling.position.set(px, -0.3, pz);
      cityGroup.add(piling);
    }
  }

  // Animated Neon Ferris Wheel on Pier end
  const ferrisPivot = new THREE.Group();
  ferrisPivot.position.set(256, 15, -30);
  const supportMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.7, roughness: 0.3 });
  for (const sideZ of [-3.2, 3.2]) {
    const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 15.5, 8), supportMat);
    legA.position.set(253.5, 7.6, -30 + sideZ);
    legA.rotation.z = -0.22;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 15.5, 8), supportMat);
    legB.position.set(258.5, 7.6, -30 + sideZ);
    legB.rotation.z = 0.22;
    cityGroup.add(legA, legB);
  }
  const ferrisWheel = new THREE.Group();
  const rimNeonMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.7,
    roughness: 0.2,
  });
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.35, 8, 32), rimNeonMat);
  const innerRim = new THREE.Mesh(
    new THREE.TorusGeometry(7.2, 0.22, 6, 24),
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.6,
    })
  );
  ferrisWheel.add(rimMesh, innerRim);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.2, 23, 0.2), supportMat);
    spoke.rotation.z = ang;
    ferrisWheel.add(spoke);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.5, 2.1),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xfacc15 : 0x38bdf8,
        emissive: i % 2 === 0 ? 0xfacc15 : 0x38bdf8,
        emissiveIntensity: 0.65,
      })
    );
    cabin.position.set(Math.cos(ang) * 11.5, Math.sin(ang) * 11.5, 0);
    ferrisWheel.add(cabin);
  }
  ferrisPivot.add(ferrisWheel);
  cityGroup.add(ferrisPivot);

  // 2. Road Markings (Instanced dashed center lines & crosswalks)
  const dashGeo = new THREE.PlaneGeometry(0.35, 3.6);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashPositions: Array<[number, number, number]> = [];
  for (const r of ROAD_COORDS) {
    for (let t = -165; t <= 165; t += 8) {
      // Skip intersections
      const nearCross = ROAD_COORDS.some((c) => Math.abs(t - c) < 9);
      if (nearCross) continue;
      dashPositions.push([r, t, 0]);
      dashPositions.push([t, r, Math.PI / 2]);
    }
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashPositions.length);
  const dummy = new THREE.Object3D();
  dashPositions.forEach(([x, z, rot], i) => {
    dummy.position.set(x, 0.025, z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(i, dummy.matrix);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  cityGroup.add(dashInst);

  // 3. City Blocks (5x5 grid between ROAD_COORDS)
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    roughness: 0.85,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlass,
    roughness: 0.25,
    metalness: 0.65,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.buildingConcrete,
    roughness: 0.78,
    metalness: 0.1,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.buildingBrick,
    roughness: 0.84,
    metalness: 0.05,
  });
  const modernMat = new THREE.MeshStandardMaterial({
    map: textures.buildingModern,
    roughness: 0.55,
    metalness: 0.2,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.9,
    metalness: 0.1,
  });

  const blockCenters = [-120, -60, 0, 60, 120];
  let fountainWater = new THREE.Mesh();

  const palmPositions: Array<{ x: number; z: number; scale: number }> = [];

  for (let row = 0; row < blockCenters.length; row++) {
    for (let col = 0; col < blockCenters.length; col++) {
      const bx = blockCenters[col];
      const bz = blockCenters[row];

      // Sidewalk curb slab (46 x 46)
      const blockSlab = new THREE.Mesh(new THREE.BoxGeometry(46, 0.18, 46), sidewalkMat);
      blockSlab.position.set(bx, 0.09, bz);
      blockSlab.receiveShadow = true;
      cityGroup.add(blockSlab);

      // Corner Palm Trees
      for (const [ox, oz] of [
        [-20.5, -20.5],
        [20.5, 20.5],
      ]) {
        palmPositions.push({
          x: bx + ox,
          z: bz + oz,
          scale: 0.9 + Math.random() * 0.32,
        });
      }

      // Center Park Block (0, 0)
      if (bx === 0 && bz === 0) {
        const parkLawn = new THREE.Mesh(
          new THREE.BoxGeometry(40, 0.22, 40),
          new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.92 })
        );
        parkLawn.position.set(0, 0.11, 0);
        parkLawn.receiveShadow = true;
        cityGroup.add(parkLawn);

        // Central Fountain
        const basin = new THREE.Mesh(
          new THREE.CylinderGeometry(6.5, 7, 0.85, 24),
          new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.65 })
        );
        basin.position.set(0, 0.55, 0);
        basin.castShadow = true;
        basin.receiveShadow = true;
        cityGroup.add(basin);

        fountainWater = new THREE.Mesh(
          new THREE.CylinderGeometry(5.8, 5.8, 0.2, 24),
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            roughness: 0.1,
            clearcoat: 1.0,
          })
        );
        fountainWater.position.set(0, 0.92, 0);
        cityGroup.add(fountainWater);

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 1.1, 3.2, 16),
          new THREE.MeshStandardMaterial({ color: 0xe4e4e7, roughness: 0.5 })
        );
        spire.position.set(0, 2.1, 0);
        cityGroup.add(spire);

        buildings.push({
          minX: -6.5,
          maxX: 6.5,
          minZ: -6.5,
          maxZ: 6.5,
          height: 3.5,
          name: 'Plaza Fountain',
          district: 'Sunset Plaza Park',
          color: '#38bdf8',
        });

        for (const [px, pz] of [
          [-14, -14],
          [14, -14],
          [-14, 14],
          [14, 14],
        ]) {
          palmPositions.push({ x: px, z: pz, scale: 1.1 });
        }
        continue;
      }

      // Main Character's Safehouse Villa at (60, 60)
      if (bx === 60 && bz === 60) {
        // Coastal villa lawn
        const villaLawn = new THREE.Mesh(
          new THREE.BoxGeometry(42, 0.2, 42),
          new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
        );
        villaLawn.position.set(60, 0.1, 60);
        villaLawn.receiveShadow = true;
        cityGroup.add(villaLawn);

        // Concrete driveway leading in from north road (z=30)
        const driveway = new THREE.Mesh(
          new THREE.BoxGeometry(14, 0.22, 26),
          new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.85 })
        );
        driveway.position.set(47, 0.11, 50);
        driveway.receiveShadow = true;
        cityGroup.add(driveway);

        // Patio deck & backyard/side pool
        const poolDeck = new THREE.Mesh(
          new THREE.BoxGeometry(16, 0.22, 12),
          new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.75 })
        );
        poolDeck.position.set(70, 0.11, 46);
        poolDeck.receiveShadow = true;
        cityGroup.add(poolDeck);

        const poolWater = new THREE.Mesh(
          new THREE.BoxGeometry(11, 0.24, 7),
          new THREE.MeshPhysicalMaterial({ color: 0x06b6d4, roughness: 0.1, clearcoat: 1.0 })
        );
        poolWater.position.set(70, 0.13, 46);
        cityGroup.add(poolWater);

        // Two-story Modern Safehouse Villa
        const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.65 });
        const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.25 });
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });

        const groundFloor = new THREE.Mesh(new THREE.BoxGeometry(22, 5.0, 20), stuccoMat);
        groundFloor.position.set(67, 0.2 + 2.5, 67);
        groundFloor.castShadow = true;
        groundFloor.receiveShadow = true;
        cityGroup.add(groundFloor);

        const upperFloor = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 14), modernMat);
        upperFloor.position.set(68, 0.2 + 5.0 + 2.1, 69);
        upperFloor.castShadow = true;
        upperFloor.receiveShadow = true;
        cityGroup.add(upperFloor);

        const villaRoof = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.45, 15.2), trimMat);
        villaRoof.position.set(68, 0.2 + 9.4, 69);
        cityGroup.add(villaRoof);

        // Garage wing attached on west side
        const garageWing = new THREE.Mesh(new THREE.BoxGeometry(13, 4.0, 12), stuccoMat);
        garageWing.position.set(49, 0.2 + 2.0, 70);
        garageWing.castShadow = true;
        garageWing.receiveShadow = true;
        cityGroup.add(garageWing);

        const garageDoor = new THREE.Mesh(new THREE.BoxGeometry(9.5, 3.0, 0.3), trimMat);
        garageDoor.position.set(49, 0.2 + 1.5, 63.9);
        cityGroup.add(garageDoor);

        // Front Entrance Door & Neon Villa Trim
        const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.1, 0.3), woodMat);
        frontDoor.position.set(59, 0.2 + 1.55, 56.9);
        cityGroup.add(frontDoor);

        const porchCanopy = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 3.2), trimMat);
        porchCanopy.position.set(59, 3.7, 55.6);
        cityGroup.add(porchCanopy);

        const villaNeon = new THREE.Mesh(
          new THREE.BoxGeometry(14, 0.45, 0.4),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 1.8,
            roughness: 0.2,
          })
        );
        villaNeon.position.set(67, 5.2, 56.9);
        cityGroup.add(villaNeon);

        buildings.push(
          {
            minX: 56,
            maxX: 78,
            minZ: 57,
            maxZ: 77,
            height: 9.6,
            name: "Leo's Villa",
            district: 'Midtown Sunset Bay',
            color: '#10b981',
          },
          {
            minX: 42.5,
            maxX: 55.5,
            minZ: 64,
            maxZ: 76,
            height: 4.2,
            name: 'Villa Garage',
            district: 'Midtown Sunset Bay',
            color: '#e5e5e5',
          }
        );

        palmPositions.push({ x: 41, z: 42, scale: 1.05 }, { x: 78, z: 42, scale: 1.1 });
        continue;
      }

      // Harbor Yard Block (-60, 120) or (-120, 120) -> Industrial Containers + Stunt Ramps!
      if (bz === 120 && bx <= -60) {
        const yardPad = new THREE.Mesh(
          new THREE.BoxGeometry(40, 0.2, 40),
          new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.9 })
        );
        yardPad.position.set(bx, 0.1, bz);
        yardPad.receiveShadow = true;
        cityGroup.add(yardPad);

        const containerColors = [0xdc2626, 0x2563eb, 0xd97706, 0x059669];
        for (let c = 0; c < 3; c++) {
          const cw = 3.2;
          const cl = 10.5;
          const ch = 3.2;
          const cx = bx - 12 + c * 6;
          const cz = bz - 9;
          const cont = new THREE.Mesh(
            new THREE.BoxGeometry(cw, ch, cl),
            new THREE.MeshStandardMaterial({
              color: containerColors[(c + row + col) % containerColors.length],
              roughness: 0.65,
              metalness: 0.35,
            })
          );
          cont.position.set(cx, 0.2 + ch / 2, cz);
          cont.castShadow = true;
          cont.receiveShadow = true;
          cityGroup.add(cont);

          buildings.push({
            minX: cx - cw / 2,
            maxX: cx + cw / 2,
            minZ: cz - cl / 2,
            maxZ: cz + cl / 2,
            height: ch,
            name: 'Cargo Container',
            district: 'Harbor Docks & Yards',
            color: '#52525b',
          });
        }
        continue;
      }

      // Standard Urban City Block: 2 or 3 composite buildings per block
      const isDowntown = bz <= -60 && bx <= 60;
      const isOceanStrip = bx === 120;

      const subLayouts =
        isDowntown || Math.random() > 0.45
          ? [
              { ox: -9.5, oz: -9.5, w: 17, d: 17 },
              { ox: 9.5, oz: -9.5, w: 17, d: 17 },
              { ox: 0, oz: 10, w: 36, d: 16 },
            ]
          : [
              { ox: -9.5, oz: 0, w: 17, d: 35 },
              { ox: 9.5, oz: 0, w: 17, d: 35 },
            ];

      for (const sub of subLayouts) {
        const sx = bx + sub.ox;
        const sz = bz + sub.oz;
        const baseH = isDowntown
          ? 28 + Math.random() * 34
          : isOceanStrip
            ? 14 + Math.random() * 16
            : 12 + Math.random() * 18;

        const matChoice = isDowntown
          ? glassMat
          : isOceanStrip
            ? modernMat
            : Math.random() > 0.5
              ? brickMat
              : concreteMat;

        const tower = new THREE.Mesh(new THREE.BoxGeometry(sub.w, baseH, sub.d), matChoice);
        tower.position.set(sx, 0.18 + baseH / 2, sz);
        tower.castShadow = true;
        tower.receiveShadow = true;
        cityGroup.add(tower);

        // Rooftop parapet / setback crown (3-part composite building!)
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w * 0.72, baseH * 0.16 + 1.5, sub.d * 0.72),
          matChoice
        );
        crown.position.set(sx, 0.18 + baseH + (baseH * 0.16 + 1.5) / 2, sz);
        crown.castShadow = true;
        cityGroup.add(crown);

        const roofCap = new THREE.Mesh(
          new THREE.BoxGeometry(sub.w * 0.74, 0.35, sub.d * 0.74),
          roofMat
        );
        roofCap.position.set(sx, 0.18 + baseH + baseH * 0.16 + 1.5, sz);
        cityGroup.add(roofCap);

        // Neon accent trim on Ocean Strip & Downtown
        if (isOceanStrip || (isDowntown && Math.random() > 0.4)) {
          const neonColors = [0xf43f5e, 0x06b6d4, 0xf59e0b, 0xa855f7];
          const nc = neonColors[Math.floor(Math.random() * neonColors.length)];
          const sign = new THREE.Mesh(
            new THREE.BoxGeometry(sub.w * 0.6, 0.7, sub.d + 0.35),
            new THREE.MeshStandardMaterial({
              color: nc,
              emissive: nc,
              emissiveIntensity: 1.5,
              roughness: 0.2,
            })
          );
          sign.position.set(sx, 4.8, sz);
          cityGroup.add(sign);
        }

        buildings.push({
          minX: sx - sub.w / 2,
          maxX: sx + sub.w / 2,
          minZ: sz - sub.d / 2,
          maxZ: sz + sub.d / 2,
          height: baseH,
          name: isDowntown ? 'Tower' : 'Building',
          district: getDistrictAt(sx, sz),
          color: isDowntown ? '#334155' : isOceanStrip ? '#cbd5e1' : '#78716c',
        });
      }
    }
  }

  // 4. Stunt Ramps placed at wide intersections & Harbor & Beach
  const rampSpecs: RampZone[] = [
    { x: -60, z: 129, width: 7, length: 13, height: 3.4, angleY: 0 },
    { x: 150, z: 10, width: 6.5, length: 12, height: 3.2, angleY: Math.PI / 2 },
    { x: -30, z: -72, width: 6.5, length: 12, height: 3.0, angleY: Math.PI },
    { x: 185, z: -30, width: 7, length: 12, height: 3.1, angleY: Math.PI / 2 },
  ];

  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.55,
    metalness: 0.25,
  });
  const rampSideMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.75,
  });

  for (const r of rampSpecs) {
    ramps.push(r);
    const shape = new THREE.Shape();
    shape.moveTo(-r.length / 2, 0);
    shape.lineTo(r.length / 2, 0);
    shape.lineTo(r.length / 2, r.height);
    shape.closePath();

    const rampGeo = new THREE.ExtrudeGeometry(shape, {
      depth: r.width,
      bevelEnabled: false,
    });
    // Rotate so width is along X, length along Z
    rampGeo.rotateY(-Math.PI / 2);
    rampGeo.translate(r.width / 2, 0, 0);

    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.position.set(r.x, 0, r.z);
    rampMesh.rotation.y = r.angleY;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    cityGroup.add(rampMesh);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(r.width * 0.9, 0.12, 0.8),
      rampSideMat
    );
    stripe.position.set(
      r.x + Math.sin(r.angleY) * (r.length * 0.42),
      r.height * 0.86,
      r.z + Math.cos(r.angleY) * (r.length * 0.42)
    );
    stripe.rotation.y = r.angleY;
    cityGroup.add(stripe);
  }

  // 5. Instanced Palm Trees (Trunks + Frond Crowns)
  for (let z = -155; z <= 155; z += 30) {
    palmPositions.push({ x: 164, z, scale: 1.05 + Math.random() * 0.25 });
    palmPositions.push({ x: 180, z: z + 10, scale: 0.95 + Math.random() * 0.25 });
  }

  const palmCount = palmPositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 7.2, 8);
  trunkGeo.translate(0, 3.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c583a, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmCount);
  trunkInst.castShadow = true;

  const frondGeo = new THREE.ConeGeometry(2.8, 1.9, 7);
  frondGeo.scale(1, 0.5, 1);
  frondGeo.translate(0, 7.3, 0);
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x2f8540, roughness: 0.8 });
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, palmCount);
  frondInst.castShadow = true;

  const pColor = new THREE.Color();
  palmPositions.forEach((p, i) => {
    dummy.position.set(p.x, 0.15, p.z);
    dummy.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    frondInst.setMatrixAt(i, dummy.matrix);
    pColor.setHSL(0.34 + ((i % 5) - 2) * 0.015, 0.55, 0.34 + (i % 3) * 0.03);
    frondInst.setColorAt(i, pColor);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  cityGroup.add(trunkInst, frondInst);

  // 6. Destructible Street Props (Fire Hydrants & Streetlamps)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });

  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Streetlamp at NE corner of block
      const lx = bx + 22;
      const lz = bz - 22;
      const lampGroup = new THREE.Group();
      lampGroup.position.set(lx, 0.18, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), poleMat);
      arm.position.set(0.7, 6.1, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), bulbMat);
      bulb.position.set(1.3, 5.98, 0);
      lampGroup.add(pole, arm, bulb);
      cityGroup.add(lampGroup);

      props.push({
        id: propId++,
        kind: 'lamp',
        mesh: lampGroup,
        x: lx,
        z: lz,
        radius: 0.65,
        intact: true,
        sprayTimer: 0,
      });

      // Fire hydrant at SW corner of alternating blocks
      if ((bx + bz) % 120 === 0) {
        const hx = bx - 22;
        const hz = bz + 22;
        const hyGroup = new THREE.Group();
        hyGroup.position.set(hx, 0.18, hz);
        const hBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 10), hydrantMat);
        hBody.position.y = 0.47;
        hBody.castShadow = true;
        const hCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.22, 10), hydrantMat);
        hCap.position.y = 1.05;
        const hNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.56, 8), poleMat);
        hNozzle.rotation.z = Math.PI / 2;
        hNozzle.position.y = 0.72;
        hyGroup.add(hBody, hCap, hNozzle);
        cityGroup.add(hyGroup);

        props.push({
          id: propId++,
          kind: 'hydrant',
          mesh: hyGroup,
          x: hx,
          z: hz,
          radius: 0.65,
          intact: true,
          sprayTimer: 0,
        });
      }
    }
  }

  return {
    cityGroup,
    buildings,
    ramps,
    props,
    waterMesh,
    fountainWater,
    palmCount,
    safehouseZone: {
      x: 59,
      z: 53,
      carX: 47,
      carZ: 48,
      blockX: 60,
      blockZ: 60,
    },
    skyUniforms,
    ferrisWheel,
  };
}
