// Golden Hour Ring Run — every tuning number, colour and course waypoint in one place.
// The world is metres: x east, z south (so north is -z), y up. The course runs north up a
// golden-hour coastline, through eight glowing rings, then turns back south to land on the
// island runway. The renderer scales a fixed 1280x720 logical frame to the window.

export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const BEST_KEY = 'golden-hour-ring-run.best';

// The sun sits low in the west, so the whole coast is lit warm from the left.
export const SUN = { x: -0.86, y: 0.30, z: -0.41 };
export const SKY = {
  top: '#274b7d',
  mid: '#c97a52',
  horizon: '#ffc37a',
  haze: '#f7c98d',
  sun: '#fff3c4',
};

export const PALETTE = {
  sea: '#2a7d99',
  seaLight: '#4a9db5',
  sand: '#e8c98f',
  field: ['#86ac58', '#a3b25e', '#b5a558', '#7aa356', '#93ad5c', '#a8a55c'],
  forest: '#3f7a3a',
  rock: '#8a6f5c',
  snow: '#f2e8dc',
  townGround: '#b9a98c',
  roof: ['#b4552d', '#8f4a3a', '#6f7d8c', '#a85a4a'],
  wall: ['#e8d8b0', '#d9a06a', '#c98f7a', '#e6cfa5'],
  runway: '#3a3f46',
  runwayLine: '#f5f2e8',
  ringNext: '#ffd23f',
  ringDone: '#7ee787',
  ringLater: '#9fd8ff',
  planeCream: '#f6ead2',
  planeAmber: '#e8963c',
  planeRed: '#c94f38',
  planeGlass: '#20344a',
  hud: '#ffe9b0',
  hudDim: '#c9b98a',
  danger: '#ff6b5e',
};

// Where the flight starts: over the sea, heading north-east up the coast.
export const START = { x: -150, y: 130, z: 620, heading: 0.12, speed: 52 };

// Eight rings, in order. The last one lines the plane up with the runway threshold.
export const RINGS = [
  { x: -120, y: 140, z: 220 },
  { x: 120, y: 150, z: -280 },
  { x: 520, y: 170, z: -780 },
  { x: 920, y: 150, z: -1280 },
  { x: 1320, y: 180, z: -1480 },
  { x: 1620, y: 160, z: -980 },
  { x: 1820, y: 120, z: -420 },
  { x: 1920, y: 55, z: 80 },
];

export const RING_RADIUS = 30;
export const RING_POINTS = 250;

// The runway: a strip on the flat island field, landed on heading south (+z).
export const RUNWAY = { x: 2000, z0: 150, z1: 850, width: 46, ground: 12 };
export const TOWN = { x: 1650, z: -320, radius: 260, ground: 18 };
export const LIGHTHOUSE = { x: 760, z: 900 };

export const PLANE = {
  maxSpeed: 88,
  minSpeed: 26,
  cruiseSpeed: 56,
  accel: 14,
  pitchRate: 0.85,
  rollRate: 1.7,
  turnRate: 0.62,
  maxPitch: 0.62,
  maxRoll: 1.15,
  stallSpeed: 30,
  fuelDrain: 0.16,
  fuelDrainThrottle: 0.22,
  startFuel: 100,
};

export const GAME = {
  timeLimit: 300,
  landingBonus: 500,
  goldenBonus: 400,
  ringBonus: 250,
  maxLandingSpeed: 66,
  maxLandingSink: 4.5,
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
