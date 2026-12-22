export type MochiState =
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "fall"
  | "land"
  | "eat"
  | "busy_eating"
  | "excited"
  | "distracted"
  | "look_camera"
  | "sleep"
  | "tumble";

export interface MochiSnapshot {
  state: MochiState;
  timeInState: number;
  elapsed: number;
}

export function createInitialMochiSnapshot(): MochiSnapshot {
  return { state: "idle", timeInState: 0, elapsed: 0 };
}
