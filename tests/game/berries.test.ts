import { describe, expect, it } from "vitest";
import {
  advanceBerryField,
  createBerryField,
  pickBerry,
  ripeCount,
} from "../../src/game/berries";
import {
  BERRY_REGROW_COUNT,
  BERRY_REGROW_SECONDS,
  BERRY_SPOT_COUNT,
} from "../../src/game/progression";

describe("berry field", () => {
  it("starts with ten ripe spots", () => {
    const field = createBerryField();
    expect(BERRY_SPOT_COUNT).toBe(10);
    expect(field.ripe).toHaveLength(10);
    expect(ripeCount(field)).toBe(10);
  });

  it("picks a ripe spot once and rejects empty or out-of-range spots", () => {
    const field = createBerryField();
    expect(pickBerry(field, 0)).toBe(true);
    expect(field.ripe[0]).toBe(false);
    expect(pickBerry(field, 0)).toBe(false);
    expect(pickBerry(field, -1)).toBe(false);
    expect(pickBerry(field, 10)).toBe(false);
    expect(pickBerry(field, 1.5)).toBe(false);
    expect(ripeCount(field)).toBe(9);
  });

  it("regrows the three oldest picks every 60 seconds", () => {
    const field = createBerryField();
    let clock = 0;
    for (let i = 0; i < 7; i++) {
      pickBerry(field, i);
      clock += 5;
      advanceBerryField(field, 5);
    }
    expect(ripeCount(field)).toBe(3);
    expect(BERRY_REGROW_COUNT).toBe(3);

    const first = advanceBerryField(field, BERRY_REGROW_SECONDS - 30);
    expect(first).toEqual([0, 1, 2]);
    expect(ripeCount(field)).toBe(6);

    const second = advanceBerryField(field, BERRY_REGROW_SECONDS);
    expect(second).toEqual([3, 4, 5]);
    expect(ripeCount(field)).toBe(9);

    const third = advanceBerryField(field, BERRY_REGROW_SECONDS);
    expect(third).toEqual([6]);
    expect(ripeCount(field)).toBe(10);
  });

  it("caps each batch at three even when many were picked together", () => {
    const field = createBerryField();
    for (let i = 0; i < 6; i++) pickBerry(field, i);
    expect(advanceBerryField(field, 59.9)).toEqual([]);
    expect(advanceBerryField(field, 0.1)).toEqual([0, 1, 2]);
    expect(ripeCount(field)).toBe(7);
    expect(advanceBerryField(field, 60)).toEqual([3, 4, 5]);
    expect(ripeCount(field)).toBe(10);
  });

  it("ignores non-positive time steps and catches up across long steps", () => {
    const field = createBerryField();
    for (let i = 0; i < 4; i++) pickBerry(field, i);
    expect(advanceBerryField(field, 0)).toEqual([]);
    expect(advanceBerryField(field, -3)).toEqual([]);
    expect(advanceBerryField(field, 120)).toEqual([0, 1, 2, 3]);
    expect(ripeCount(field)).toBe(10);
  });

  it("only regrows picked spots and keeps field time moving", () => {
    const field = createBerryField(4);
    pickBerry(field, 2);
    advanceBerryField(field, 30);
    expect(field.elapsed).toBe(30);
    expect(advanceBerryField(field, 30)).toEqual([2]);
    expect(field.elapsed).toBe(60);
    expect(ripeCount(field)).toBe(4);
  });
});

describe("berry field long steps", () => {
  it("regrows at most three per minute even after a very long step", () => {
    const field = createBerryField();
    for (let i = 0; i < 10; i++) pickBerry(field, i);
    const grown = advanceBerryField(field, 120);
    expect(grown).toHaveLength(6);
    expect(ripeCount(field)).toBe(6);
    expect(field.regrowClock).toBeLessThan(BERRY_REGROW_SECONDS);
  });

  it("does not spin when every spot is already ripe", () => {
    const field = createBerryField();
    expect(advanceBerryField(field, 100000)).toEqual([]);
    expect(field.regrowClock).toBeLessThan(BERRY_REGROW_SECONDS);
  });
});
