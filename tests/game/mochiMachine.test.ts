import { describe, expect, it } from "vitest";
import {
  BUSY_EATING_WINDOW,
  IDLE_SLEEP_SECONDS,
  MOCHI_ACTIVITY_SECONDS,
  MOCHI_TIMERS,
  RUN_SPEED,
  createInitialMochiSnapshot,
  stepMochi,
  type MochiInput,
  type MochiSnapshot,
} from "../../src/game/mochiMachine";

const DT = 1 / 60;

const step = (snap: MochiSnapshot, input: Partial<MochiInput> = {}) =>
  stepMochi(snap, { dt: DT, ...input });

function advance(snap: MochiSnapshot, seconds: number, input: Partial<MochiInput> = {}) {
  let s = snap;
  let left = seconds;
  while (left > 1e-9) {
    const dt = Math.min(DT, left);
    s = stepMochi(s, { ...input, dt });
    left -= dt;
  }
  return s;
}

describe("mochiMachine", () => {
  it("starts idle and schedules the first busy roll one minute in", () => {
    const snap = createInitialMochiSnapshot();
    expect(snap).toMatchObject({
      state: "idle",
      timeInState: 0,
      elapsed: 0,
      idleTime: 0,
      nextBusyRollAt: BUSY_EATING_WINDOW,
      activity: "none",
    });
  });

  it("walks, runs and settles when speed drops", () => {
    let s = step(createInitialMochiSnapshot(), { speed: 1 });
    expect(s.state).toBe("walk");
    s = step(s, { speed: RUN_SPEED });
    expect(s.state).toBe("run");
    s = step(s, { speed: 0 });
    expect(s.state).toBe("idle");
  });

  it("honours a custom run threshold", () => {
    let s = step(createInitialMochiSnapshot(), { speed: 5, runSpeed: 5.5 });
    expect(s.state).toBe("walk");
    s = step(s, { speed: 5.5, runSpeed: 5.5 });
    expect(s.state).toBe("run");
  });

  it("movement overrides resting states and clears idle activities", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "sniff" });
    expect(s.activity).toBe("sniff");
    s = step(s, { speed: 1 });
    expect(s.state).toBe("walk");
    expect(s.activity).toBe("none");

    s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "excited" });
    expect(s.state).toBe("excited");
    s = step(s, { speed: 1 });
    expect(s.state).toBe("walk");
  });

  it("handles jump, fall and landing automatically from physics input", () => {
    let s = step(createInitialMochiSnapshot(), { grounded: false, vy: 3 });
    expect(s.state).toBe("jump");
    s = step(s, { grounded: false, vy: -1, dt: 0.1 });
    expect(s.state).toBe("fall");
    s = step(s, { grounded: true });
    expect(s.state).toBe("land");
    s = advance(s, MOCHI_TIMERS.land - 0.02, { grounded: true });
    expect(s.state).toBe("land");
    s = advance(s, 0.05, { grounded: true });
    expect(s.state).toBe("idle");
  });

  it("returns from landing to the matching walk or run when still moving", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "land", grounded: true });
    expect(s.state).toBe("land");
    s = advance(s, 0.3, { speed: 1 });
    expect(s.state).toBe("walk");
    s = step(s, { dt: 0, trigger: "land", grounded: true });
    s = advance(s, 0.3, { speed: RUN_SPEED });
    expect(s.state).toBe("run");
  });

  it("ignores a landing trigger while airborne", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "land", grounded: false, vy: 2 });
    expect(s.state).toBe("jump");
  });

  it("keeps jump through movement and lands back into walk", () => {
    let s = step(createInitialMochiSnapshot(), { speed: 1 });
    s = step(s, { dt: 0, trigger: "jump", speed: 1, grounded: false, vy: 4 });
    expect(s.state).toBe("jump");
    s = advance(s, 0.1, { speed: 1, grounded: false, vy: -2 });
    expect(s.state).toBe("fall");
    s = step(s, { speed: 1, grounded: true });
    expect(s.state).toBe("land");
    s = advance(s, MOCHI_TIMERS.land + 0.05, { speed: 1, grounded: true });
    expect(s.state).toBe("walk");
  });

  it("runs every timed state out to idle", () => {
    const cases: [MochiInput["trigger"], string, number][] = [
      ["pet", "excited", MOCHI_TIMERS.excited],
      ["eat", "eat", MOCHI_TIMERS.eat],
      ["busy", "busy_eating", MOCHI_TIMERS.busyEating],
      ["distracted", "distracted", MOCHI_TIMERS.distracted],
      ["lookAtCamera", "look_camera", MOCHI_TIMERS.lookCamera],
      ["tumble", "tumble", MOCHI_TIMERS.tumble],
    ];
    for (const [trigger, state, seconds] of cases) {
      let s = step(createInitialMochiSnapshot(), { dt: 0, trigger });
      expect(s.state, trigger).toBe(state);
      s = advance(s, seconds - 0.05);
      expect(s.state, `${trigger} before timer`).toBe(state);
      s = advance(s, 0.1);
      expect(s.state, `${trigger} after timer`).toBe("idle");
    }
  });

  it("jump cancels distracted, sleep and busy_eating", () => {
    for (const trigger of ["distracted", "sleep", "busy"] as const) {
      let s = step(createInitialMochiSnapshot(), { dt: 0, trigger });
      expect(s.state).not.toBe("idle");
      s = step(s, { dt: 0.01, trigger: "jump" });
      expect(s.state, trigger).toBe("jump");
      expect(s.activity).toBe("none");
    }
  });

  it("startle looks at the camera and sniff/sit act only from resting states", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "startle" });
    expect(s.state).toBe("look_camera");
    expect(s.activity).toBe("camera");

    s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "sleep" });
    s = step(s, { dt: 0.01, trigger: "sniff" });
    expect(s.state).toBe("sleep");

    s = step(createInitialMochiSnapshot(), { speed: 1 });
    s = step(s, { dt: 0.01, trigger: "sit", speed: 1 });
    expect(s.state).toBe("walk");

    s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "lookAtCamera" });
    s = step(s, { dt: 0.01, trigger: "sniff" });
    expect(s.state).toBe("idle");
    expect(s.activity).toBe("sniff");
  });

  it("plays and clears idle activity beats", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "sniff" });
    expect(s.state).toBe("idle");
    expect(s.activity).toBe("sniff");
    s = advance(s, MOCHI_ACTIVITY_SECONDS.sniff - 0.05);
    expect(s.activity).toBe("sniff");
    s = advance(s, 0.1);
    expect(s.activity).toBe("none");

    s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "sit" });
    s = advance(s, MOCHI_ACTIVITY_SECONDS.sit - 0.05);
    expect(s.activity).toBe("sit");
    s = advance(s, 0.1);
    expect(s.activity).toBe("none");

    s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "butterflies" });
    expect(s.state).toBe("distracted");
    expect(s.activity).toBe("butterflies");
    s = advance(s, MOCHI_TIMERS.distracted + 0.05);
    expect(s.state).toBe("idle");
  });

  it("wake stirs briefly before settling", () => {
    let s = step(createInitialMochiSnapshot(), { dt: 0, trigger: "wake" });
    expect(s.state).toBe("idle");
    expect(s.activity).toBe("wake");
    s = advance(s, MOCHI_ACTIVITY_SECONDS.wake + 0.05);
    expect(s.state).toBe("idle");
    expect(s.activity).toBe("none");
  });

  it("rolls busy_eating with 15% chance at most once per minute", () => {
    let s = stepMochi(createInitialMochiSnapshot(), { dt: BUSY_EATING_WINDOW, random: () => 0.15 });
    expect(s.state).toBe("idle");
    expect(s.nextBusyRollAt).toBe(BUSY_EATING_WINDOW * 2);

    s = stepMochi(s, { dt: BUSY_EATING_WINDOW - 0.1, random: () => 0 });
    expect(s.state).toBe("idle");
    s = stepMochi(s, { dt: 0.1, random: () => 0.1499 });
    expect(s.state).toBe("busy_eating");
    expect(s.nextBusyRollAt).toBe(BUSY_EATING_WINDOW * 3);

    s = stepMochi(s, { dt: MOCHI_TIMERS.busyEating, random: () => 0 });
    expect(s.state).toBe("idle");
    const remaining = s.nextBusyRollAt - s.elapsed;
    s = stepMochi(s, { dt: remaining - 0.1, random: () => 0 });
    expect(s.state).toBe("idle");
    s = stepMochi(s, { dt: 0.1, random: () => 0 });
    expect(s.state).toBe("busy_eating");
  });

  it("a low roll still waits a full minute after being declined", () => {
    let s = stepMochi(createInitialMochiSnapshot(), { dt: BUSY_EATING_WINDOW + 0.01, random: () => 0.9 });
    expect(s.state).toBe("idle");
    expect(s.nextBusyRollAt).toBeCloseTo(2 * BUSY_EATING_WINDOW + 0.01, 6);
    s = stepMochi(s, { dt: BUSY_EATING_WINDOW - 0.02, random: () => 0 });
    expect(s.state).toBe("idle");
    s = stepMochi(s, { dt: 0.02, random: () => 0 });
    expect(s.state).toBe("busy_eating");
  });

  it("falls asleep after a long idle and calm mode suppresses it", () => {
    let s = advance(createInitialMochiSnapshot(), IDLE_SLEEP_SECONDS - 0.1, {
      random: () => 0.9,
      dt: 0.5,
    });
    expect(s.state).toBe("idle");
    s = advance(s, 0.5, { random: () => 0.9 });
    expect(s.state).toBe("sleep");

    const still = advance(s, 30, { random: () => 0.9 });
    expect(still.state).toBe("sleep");

    let calm = createInitialMochiSnapshot();
    calm = advance(calm, 400, { random: () => 0, calm: true, dt: 0.5 });
    expect(calm.state).toBe("idle");
  });

  it("does not sleep or munch while moving", () => {
    let s = advance(createInitialMochiSnapshot(), 200, {
      speed: 1,
      random: () => 0,
      dt: 0.5,
    });
    expect(s.state).toBe("walk");
  });
});
