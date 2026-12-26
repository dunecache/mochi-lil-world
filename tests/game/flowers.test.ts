import { describe, expect, it } from "vitest";
import {
  advanceFlowerField,
  createFlowerField,
  pickFlower,
  ripeFlowerCount,
} from "../../src/game/flowers";
import {
  FLOWER_REGROW_COUNT,
  FLOWER_REGROW_SECONDS,
  FLOWER_SPOT_COUNT,
} from "../../src/game/progression";

describe("flower field", () => {
  it("starts with twelve ripe spots", () => {
    const field = createFlowerField();
    expect(FLOWER_SPOT_COUNT).toBe(12);
    expect(field.ripe).toHaveLength(12);
    expect(ripeFlowerCount(field)).toBe(12);
  });

  it("picks a ripe spot once and rejects empty or out-of-range spots", () => {
    const field = createFlowerField();
    expect(pickFlower(field, 0)).toBe(true);
    expect(field.ripe[0]).toBe(false);
    expect(pickFlower(field, 0)).toBe(false);
    expect(pickFlower(field, -1)).toBe(false);
    expect(pickFlower(field, 12)).toBe(false);
    expect(pickFlower(field, 1.5)).toBe(false);
    expect(ripeFlowerCount(field)).toBe(11);
  });

  it("regrows the two oldest picks every 30 seconds", () => {
    const field = createFlowerField();
    let clock = 0;
    for (let i = 0; i < 5; i++) {
      pickFlower(field, i);
      clock += 5;
      advanceFlowerField(field, 5);
    }
    expect(ripeFlowerCount(field)).toBe(7);
    expect(FLOWER_REGROW_COUNT).toBe(2);

    const first = advanceFlowerField(field, FLOWER_REGROW_SECONDS - 25);
    expect(first).toEqual([0, 1]);
    expect(ripeFlowerCount(field)).toBe(9);

    const second = advanceFlowerField(field, FLOWER_REGROW_SECONDS);
    expect(second).toEqual([2, 3]);
    expect(ripeFlowerCount(field)).toBe(11);

    const third = advanceFlowerField(field, FLOWER_REGROW_SECONDS);
    expect(third).toEqual([4]);
    expect(ripeFlowerCount(field)).toBe(12);
  });

  it("ignores non-positive steps and catches up across long steps", () => {
    const field = createFlowerField();
    for (let i = 0; i < 6; i++) pickFlower(field, i);
    expect(advanceFlowerField(field, 0)).toEqual([]);
    expect(advanceFlowerField(field, -3)).toEqual([]);
    expect(advanceFlowerField(field, 90)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(ripeFlowerCount(field)).toBe(12);
  });

  it("does not spin when every spot is already ripe", () => {
    const field = createFlowerField();
    expect(advanceFlowerField(field, 100000)).toEqual([]);
    expect(field.regrowClock).toBeLessThan(FLOWER_REGROW_SECONDS);
  });
});
