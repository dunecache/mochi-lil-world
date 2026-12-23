import { describe, expect, it } from "vitest";
import {
  CAMERA_DISTANCE,
  CAMERA_PITCH,
  CAMERA_RECENTER,
  GRAVITY,
  JUMP_APEX,
  JUMP_BUFFER,
  JUMP_SPEED,
  RUN_SPEED,
  TOUCH_PACE,
  WALK_SPEED,
  createHop,
  stepHop,
} from "../../src/game/movement";

const DT = 1 / 240;

describe("movement tuning", () => {
  it("matches the spec speeds and camera", () => {
    expect(WALK_SPEED).toBe(3);
    expect(RUN_SPEED).toBe(5.5);
    expect(CAMERA_DISTANCE).toBe(10);
    expect(CAMERA_PITCH).toBeCloseTo((25 * Math.PI) / 180, 6);
    expect(CAMERA_RECENTER).toBe(3);
    expect(TOUCH_PACE).toBeCloseTo(0.744, 5);
  });

  it("reaches the 1.1 m jump apex", () => {
    const hop = createHop();
    stepHop(hop, { pressed: true, grounded: true, dt: DT });
    let apex = 0;
    for (let i = 0; i < 1000 && hop.height > 0; i++) {
      apex = Math.max(apex, hop.height);
      stepHop(hop, { pressed: false, grounded: false, dt: DT });
    }
    expect(apex).toBeGreaterThan(JUMP_APEX - 0.02);
    expect(apex).toBeLessThan(JUMP_APEX + 0.01);
    expect(JUMP_SPEED).toBeCloseTo(Math.sqrt(2 * GRAVITY * JUMP_APEX), 6);
  });

  it("buffers a hop pressed just before landing", () => {
    const hop = createHop();
    stepHop(hop, { pressed: true, grounded: true, dt: DT });
    while (hop.height > 0.02) stepHop(hop, { pressed: false, grounded: false, dt: DT });
    // Press late in the fall; the hop restarts as soon as the feet land.
    stepHop(hop, { pressed: true, grounded: false, dt: DT });
    while (hop.height > 0) stepHop(hop, { pressed: false, grounded: false, dt: DT });
    stepHop(hop, { pressed: false, grounded: true, dt: DT });
    expect(hop.vy).toBeGreaterThan(0);
    expect(hop.height).toBeGreaterThan(0);
  });

  it("drops a hop buffered longer than the buffer window ago", () => {
    const hop = createHop();
    stepHop(hop, { pressed: true, grounded: true, dt: DT });
    while (hop.height > 0) stepHop(hop, { pressed: false, grounded: false, dt: DT });
    stepHop(hop, { pressed: true, grounded: true, dt: DT });
    while (hop.height > 0) stepHop(hop, { pressed: false, grounded: false, dt: DT });
    for (let t = 0; t < JUMP_BUFFER + 0.03; t += DT) stepHop(hop, { pressed: false, grounded: true, dt: DT });
    expect(hop.height).toBe(0);
    expect(hop.vy).toBe(0);
  });

  it("allows a hop during the 120 ms coyote window only", () => {
    const within = createHop();
    for (let t = 0; t < 0.08; t += DT) stepHop(within, { pressed: false, grounded: false, dt: DT });
    stepHop(within, { pressed: true, grounded: false, dt: DT });
    expect(within.vy).toBeGreaterThan(0);

    const late = createHop();
    for (let t = 0; t < 0.2; t += DT) stepHop(late, { pressed: false, grounded: false, dt: DT });
    stepHop(late, { pressed: true, grounded: false, dt: DT });
    expect(late.vy).toBe(0);
    expect(late.height).toBe(0);
  });
});
