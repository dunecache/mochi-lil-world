export type ZoneId =
  | "welcome"
  | "meadow"
  | "grove"
  | "farm"
  | "cottage"
  | "pond"
  | "beach"
  | "floating";

export interface XZ {
  x: number;
  z: number;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  position: XZ;
  attraction: string;
}

export const ZONES: ZoneDef[] = [
  { id: "welcome", name: "Welcome Garden", position: { x: 0, z: 0 }, attraction: "Mochi's starting location" },
  { id: "meadow", name: "Flower Meadow", position: { x: -7, z: 2 }, attraction: "Golden butterfly" },
  { id: "grove", name: "Mushroom Grove", position: { x: -8, z: -7 }, attraction: "Hidden memory star" },
  { id: "farm", name: "Strawberry Farm", position: { x: 7, z: 1 }, attraction: "Feeding and collection" },
  { id: "cottage", name: "Cottage Hill", position: { x: 0, z: -7 }, attraction: "Final letter" },
  { id: "pond", name: "Pond", position: { x: 1, z: 7 }, attraction: "Splash interaction" },
  { id: "beach", name: "Beach", position: { x: 9, z: -7 }, attraction: "Hamster-ball course entrance" },
  { id: "floating", name: "Starry Floating Island", position: { x: -12, z: -10 }, attraction: "Secret location" },
];

export const LANDMARKS = {
  spawn: { x: 0, z: 0 },
  cottage: { x: 0, z: -7 },
  meadow: { x: -7, z: 2 },
  grove: { x: -8, z: -7 },
  farm: { x: 7, z: 1 },
  pond: { x: 1, z: 7 },
  beach: { x: 9, z: -7 },
  lighthouse: { x: 12, z: -9 },
  floatingIsland: { x: -12, z: -10 },
} satisfies Record<string, XZ>;

export const ISLAND_RADIUS = 13;

export const STRAWBERRY_SPOTS: XZ[] = [
  [2, 2],
  [6, 0],
  [9, 2],
  [7, 3],
  [-5, 4],
  [-9, -5],
  [3, 6],
  [5, -4],
  [-3, -8],
  [10, -5],
].map(([x, z]) => ({ x, z }));

export function isInsideIsland(x: number, z: number): boolean {
  return Math.hypot(x, z) <= ISLAND_RADIUS;
}
