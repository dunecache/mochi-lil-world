export type SoundName =
  | "footstep"
  | "boing"
  | "munch"
  | "pickup"
  | "splash"
  | "dive"
  | "bubble"
  | "star"
  | "chirp"
  | "thump"
  | "mwah"
  | "revive"
  | "gift";

export interface AudioEngine {
  unlock(): void;
  play(name: SoundName): void;
  startMusic(): void;
  stopMusic(): void;
  setVolumes(music: number, effects: number): void;
}

export const noopAudio: AudioEngine = {
  unlock() {},
  play() {},
  startMusic() {},
  stopMusic() {},
  setVolumes() {},
};
