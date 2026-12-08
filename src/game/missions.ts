import { ContractType } from './types';

export interface BossSpec {
  id: 'marco' | 'elena' | 'tony';
  name: string;
  role: string;
  x: number;
  z: number;
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  beaconColor: number;
}

export interface CutsceneLine {
  speakerKind: 'boss' | 'player';
  speaker: string;
  role: string;
  text: string;
}

export interface StoryMissionSpec {
  id: string;
  bossId: BossSpec['id'];
  title: string;
  description: string;
  reward: number;
  contractType: ContractType;
  targetX: number;
  targetZ: number;
  totalCheckpoints: number;
  timeLimit: number;
  introLines: CutsceneLine[];
  outroLines: CutsceneLine[];
}

export const BOSS_SPECS: BossSpec[] = [
  {
    id: 'marco',
    name: 'Marco Vance',
    role: 'Plaza Syndicate Boss',
    x: 24,
    z: 24,
    shirtColor: 0xbe123c,
    pantsColor: 0x18181b,
    skinColor: 0xd99b66,
    hairColor: 0x18181b,
    beaconColor: 0xfacc15,
  },
  {
    id: 'elena',
    name: 'Elena Cruz',
    role: 'Ocean Strip Fixer',
    x: 138,
    z: -24,
    shirtColor: 0x9333ea,
    pantsColor: 0x0f172a,
    skinColor: 0xe5b899,
    hairColor: 0x271911,
    beaconColor: 0xfacc15,
  },
  {
    id: 'tony',
    name: 'Big Tony',
    role: 'Harbor Yard Captain',
    x: -40,
    z: 102,
    shirtColor: 0xb45309,
    pantsColor: 0x1e293b,
    skinColor: 0xc68642,
    hairColor: 0x292524,
    beaconColor: 0xfacc15,
  },
];

export const STORY_MISSIONS: StoryMissionSpec[] = [
  {
    id: 'story_1',
    bossId: 'marco',
    title: 'First Blood on Ocean Ave',
    description: 'Steal the marked gold Vortex GT in Downtown (-90, -90) and bring it to Harbor Docks.',
    reward: 2000,
    contractType: 'repo',
    targetX: -90,
    targetZ: -90,
    totalCheckpoints: 2,
    timeLimit: 110,
    introLines: [
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'Leo! Good timing. A rival crew parked a gold Vortex GT up in Downtown.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'You want me to boost it right under their nose, Marco?',
      },
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'Exactly. Grab it at (-90, -90) and drop it off at Harbor Docks before the cops box you in.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Consider it done. Keep my payout ready.',
      },
    ],
    outroLines: [
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'Clean drop, Leo! The car is already in the container.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Easy money. Elena over on Ocean Drive might have bigger work next.',
      },
    ],
  },
  {
    id: 'story_2',
    bossId: 'elena',
    title: 'Sunset Coastal Run',
    description: 'Hit all 4 coastal checkpoints along Ocean Boulevard before the timer runs out.',
    reward: 2500,
    contractType: 'courier',
    targetX: 150,
    targetZ: 90,
    totalCheckpoints: 4,
    timeLimit: 85,
    introLines: [
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'Leo! Marco told me you can drive like a maniac when the heat is on.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'I know every alley in Sunset Bay, Elena. What is the package?',
      },
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'Encrypted ledgers. Burn through four drop points along the coast fast—no detours!',
      },
    ],
    outroLines: [
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'Record time across the boardwalk! Here is your cut, Leo.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Pleasure doing business. Watch out for the patrol cars.',
      },
    ],
  },
  {
    id: 'story_3',
    bossId: 'tony',
    title: 'Harbor Ramp Showdown',
    description: 'Hit 2 big stunt ramps across the city to distract SBPD patrols.',
    reward: 3000,
    contractType: 'stunt',
    targetX: -60,
    targetZ: 129,
    totalCheckpoints: 2,
    timeLimit: 100,
    introLines: [
      {
        speakerKind: 'boss',
        speaker: 'Big Tony',
        role: 'Harbor Yard Captain',
        text: 'Leo, my smugglers are pinned down at the pier! We need a loud distraction.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Say no more, Tony. Tell me where the ramps are.',
      },
      {
        speakerKind: 'boss',
        speaker: 'Big Tony',
        role: 'Harbor Yard Captain',
        text: 'Launch off two yellow stunt ramps at full throttle so every squad car chases you instead!',
      },
    ],
    outroLines: [
      {
        speakerKind: 'boss',
        speaker: 'Big Tony',
        role: 'Harbor Yard Captain',
        text: 'Haha! Every cop in Sunset Bay saw you fly over the docks! Trucks made it out clean.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Just make sure my villa stays off their radar.',
      },
    ],
  },
  {
    id: 'story_4',
    bossId: 'marco',
    title: 'Heatwave Escape',
    description: 'Survive 3-Star SBPD pursuit and clear your wanted stars (or lay low at your Villa!).',
    reward: 3800,
    contractType: 'evade',
    targetX: 59,
    targetZ: 53,
    totalCheckpoints: 1,
    timeLimit: 120,
    introLines: [
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'Bad news, Leo. SBPD traced our last run—squad cars are swarming the plaza right now!',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Let them come. If I shake them or make it back to my Safehouse Villa, the heat drops.',
      },
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'Lose the 3-Star chase and lay low. I will wire nearly four grand the second you are clear.',
      },
    ],
    outroLines: [
      {
        speakerKind: 'boss',
        speaker: 'Marco Vance',
        role: 'Plaza Syndicate Boss',
        text: 'You shook the whole department! Elena has one final score ready on Ocean Drive.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Tell Elena I am on my way.',
      },
    ],
  },
  {
    id: 'story_5',
    bossId: 'elena',
    title: 'King of Sunset Bay',
    description: 'Hijack the gold Vortex GT in Downtown and deliver it to Harbor Docks under maximum heat.',
    reward: 5500,
    contractType: 'repo',
    targetX: -90,
    targetZ: -90,
    totalCheckpoints: 2,
    timeLimit: 120,
    introLines: [
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'This is the big one, Leo. One final armored supercar run in Downtown.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'After this score, nobody in Sunset Bay touches us.',
      },
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'Take the car to the docks and the bay belongs to you. Good luck, Leo!',
      },
    ],
    outroLines: [
      {
        speakerKind: 'boss',
        speaker: 'Elena Cruz',
        role: 'Ocean Strip Fixer',
        text: 'You pulled it off! Five and a half grand wired straight to your villa.',
      },
      {
        speakerKind: 'player',
        speaker: 'Leo Reyes',
        role: 'Protagonist',
        text: 'Sunset Bay is ours now. Time to cruise in style.',
      },
    ],
  },
];

export const PED_CHATTER_LINES = [
  'Man, Ocean Drive traffic is crazy today!',
  'Did you see that Vortex GT fly past?',
  'Careful, SBPD patrols are everywhere.',
  'Nice jacket, pal!',
  'I gotta catch the bus to the Harbor.',
  'Sunset Bay weather hits different!',
];

export const PED_PANIC_LINES = [
  'Whoa! Watch where you are going!',
  'Somebody call 911!',
  'Are you crazy?! Stay back!',
  'Help! Shots fired!',
  'Keep away from me!',
];

export const HIJACK_VICTIM_LINES = [
  'Hey! That is my car!',
  'Stop! You carjacking maniac!',
  'My ride! Call the cops!',
];

export const COP_SHOUT_LINES = [
  'SBPD! Pull over immediately!',
  'Suspect is armed and dangerous!',
  'Stop the vehicle right now!',
];

export const PLAYER_QUIPS = {
  hijack: [
    'Nothing personal, I need these wheels!',
    'Thanks for keeping the engine warm!',
    'Borrowing this ride for a bit!',
  ],
  shoot: [
    'Stay down!',
    'Eat lead!',
    'Outta my way!',
  ],
  stunt: [
    'Wooo! Pure Sunset Bay airtime!',
    'Nailed the landing!',
  ],
  wantedClear: [
    'Lost them. Too smooth.',
    'Cops could not keep up.',
  ],
  safehouse: [
    'Back at the Villa. Heat is off!',
    'Nothing beats crashing at home.',
  ],
};
