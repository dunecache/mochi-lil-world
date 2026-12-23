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

export type MochiActivity =
  | "none"
  | "wake"
  | "camera"
  | "sniff"
  | "butterflies"
  | "sit";

export type MochiTrigger =
  | "pet"
  | "jump"
  | "eat"
  | "busy"
  | "excited"
  | "distracted"
  | "lookAtCamera"
  | "sleep"
  | "wake"
  | "tumble"
  | "land"
  | "startle"
  | "sniff"
  | "sit"
  | "butterflies";

export interface MochiSnapshot {
  state: MochiState;
  timeInState: number;
  elapsed: number;
  idleTime: number;
  nextBusyRollAt: number;
  activity: MochiActivity;
  activityTime: number;
}

export interface MochiInput {
  dt: number;
  speed?: number;
  runSpeed?: number;
  grounded?: boolean;
  vy?: number;
  trigger?: MochiTrigger;
  activity?: MochiActivity;
  random?: () => number;
  calm?: boolean;
}

export const MOCHI_TIMERS = {
  land: 0.24,
  eat: 1,
  busyEating: 2.6,
  excited: 1.6,
  distracted: 3,
  lookCamera: 2.4,
  tumble: 0.95,
} as const;

export const MOCHI_ACTIVITY_SECONDS: Record<MochiActivity, number> = {
  none: 0,
  wake: 1.2,
  camera: 2.4,
  sniff: 1.8,
  butterflies: 3.2,
  sit: 6,
};

export const IDLE_SLEEP_SECONDS = 180;
export const BUSY_EATING_WINDOW = 60;
export const BUSY_EATING_CHANCE = 0.15;
export const RUN_SPEED = 6;
export const WALK_SPEED_MIN = 0.2;

export function createInitialMochiSnapshot(
  overrides: Partial<MochiSnapshot> = {},
): MochiSnapshot {
  return {
    state: "idle",
    timeInState: 0,
    elapsed: 0,
    idleTime: 0,
    nextBusyRollAt: BUSY_EATING_WINDOW,
    activity: "none",
    activityTime: 0,
    ...overrides,
  };
}

const isAirborneState = (state: MochiState) =>
  state === "jump" || state === "fall";

const isIdleActingState = (state: MochiState) =>
  state === "idle" || state === "look_camera" || state === "distracted";

export function stepMochi(
  prev: MochiSnapshot,
  input: MochiInput,
): MochiSnapshot {
  const dt = Math.max(0, input.dt);
  const speed = Math.max(0, input.speed ?? 0);
  const runSpeed = input.runSpeed ?? RUN_SPEED;
  const grounded = input.grounded ?? true;
  const vy = input.vy ?? 0;
  const random = input.random ?? Math.random;
  const calm = input.calm ?? false;
  const moving = speed > WALK_SPEED_MIN;
  const walkState: MochiState = speed >= runSpeed ? "run" : "walk";

  const snap: MochiSnapshot = {
    ...prev,
    elapsed: prev.elapsed + dt,
    timeInState: prev.timeInState + dt,
    activityTime: prev.activityTime + dt,
  };

  const enter = (state: MochiState, activity: MochiActivity = "none") => {
    snap.state = state;
    snap.timeInState = 0;
    snap.activity = activity;
    snap.activityTime = 0;
    if (state === "sleep") snap.idleTime = 0;
  };

  const trigger = input.trigger;
  if (trigger) {
    switch (trigger) {
      case "jump":
        enter("jump");
        break;
      case "pet":
      case "excited":
        enter("excited");
        break;
      case "eat":
        enter("eat");
        break;
      case "busy":
        enter("busy_eating");
        break;
      case "distracted":
        enter(
          "distracted",
          input.activity && input.activity !== "none"
            ? input.activity
            : "butterflies",
        );
        break;
      case "lookAtCamera":
      case "startle":
        enter("look_camera", "camera");
        break;
      case "sleep":
        enter("sleep");
        break;
      case "wake":
        enter("idle", "wake");
        break;
      case "tumble":
        enter("tumble");
        break;
      case "land":
        if (grounded) enter("land");
        break;
      case "sniff":
        if (isIdleActingState(snap.state)) enter("idle", "sniff");
        break;
      case "sit":
        if (isIdleActingState(snap.state)) enter("idle", "sit");
        break;
      case "butterflies":
        if (isIdleActingState(snap.state)) {
          enter("distracted", "butterflies");
        }
        break;
    }
  }

  if (!grounded && !isAirborneState(snap.state) && snap.state !== "tumble") {
    enter(vy >= 0 ? "jump" : "fall");
  }
  if (snap.state === "jump") {
    if (snap.timeInState > 1.4) enter("fall");
    else if (snap.timeInState > 0.05 && vy < 0) enter("fall");
    else if (snap.timeInState > 0.08 && grounded) enter("land");
  } else if (snap.state === "fall") {
    if (snap.timeInState > 0 && grounded) enter("land");
  }

  if (moving) {
    if (
      snap.state !== "jump" &&
      snap.state !== "fall" &&
      snap.state !== "tumble" &&
      snap.state !== "land"
    ) {
      if (snap.state !== walkState) enter(walkState);
      else if (snap.activity !== "none") {
        snap.activity = "none";
        snap.activityTime = 0;
      }
    }
  } else if (snap.state === "walk" || snap.state === "run") {
    enter("idle");
  }

  switch (snap.state) {
    case "land":
      if (snap.timeInState >= MOCHI_TIMERS.land) {
        enter(moving ? walkState : "idle");
      }
      break;
    case "eat":
      if (snap.timeInState >= MOCHI_TIMERS.eat) enter("idle");
      break;
    case "busy_eating":
      if (snap.timeInState >= MOCHI_TIMERS.busyEating) enter("idle");
      break;
    case "excited":
      if (snap.timeInState >= MOCHI_TIMERS.excited) enter("idle");
      break;
    case "distracted":
      if (snap.timeInState >= MOCHI_TIMERS.distracted) enter("idle");
      break;
    case "look_camera":
      if (snap.timeInState >= MOCHI_TIMERS.lookCamera) enter("idle");
      break;
    case "tumble":
      if (snap.timeInState >= MOCHI_TIMERS.tumble && grounded) enter("idle");
      break;
    case "sleep":
    case "jump":
    case "fall":
    case "idle":
    case "walk":
    case "run":
      break;
  }

  if (snap.state === "idle" && !moving) {
    snap.idleTime = prev.state === "idle" ? prev.idleTime + dt : 0;
    if (snap.activity !== "none") {
      const duration = MOCHI_ACTIVITY_SECONDS[snap.activity];
      if (snap.activityTime >= duration) {
        snap.activity = "none";
        snap.activityTime = 0;
      }
    }
    if (!calm && snap.idleTime >= IDLE_SLEEP_SECONDS) {
      enter("sleep");
    } else if (!calm && grounded && snap.elapsed >= snap.nextBusyRollAt) {
      snap.nextBusyRollAt = snap.elapsed + BUSY_EATING_WINDOW;
      if (random() < BUSY_EATING_CHANCE) enter("busy_eating");
    }
  } else {
    snap.idleTime = 0;
  }

  return snap;
}
