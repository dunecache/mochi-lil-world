import { describe, expect, it } from "vitest";
import {
  HINT_IDLE_SECONDS,
  STAR_BOOK_ENTRIES,
  STAR_BY_ID,
  STAR_DEFS,
  STAR_ORDER,
  advanceStarStand,
  createStarRun,
  idleHintDue,
  nextStarDef,
  performStarAction,
  resetStarDeed,
  sanitizeStars,
  starCount,
  warmthFor,
  type StarId,
} from "../../src/game/stars";
import { STAR_COUNT } from "../../src/game/progression";
import { defaultSave, migrateSave, SAVE_VERSION } from "../../src/game/save";
import { useGameStore } from "../../src/store";

function earn(run: ReturnType<typeof createStarRun>, id: StarId) {
  const def = STAR_BY_ID[id];
  let state = run;
  let earned: StarId | null = null;
  if (def.deed.kind === "stand") {
    for (let i = 0; i < 40 && !earned; i++) {
      const res = advanceStarStand(state, id, 0.25);
      state = res.state;
      earned = res.earned;
    }
  } else {
    for (let i = 0; i < def.deed.need && !earned; i++) {
      const res = performStarAction(state, id);
      state = res.state;
      earned = res.earned;
    }
  }
  return { state, earned };
}

describe("keepsake star logic", () => {
  it("defines six keepsake moments in order with neutral copy", () => {
    expect(STAR_DEFS).toHaveLength(STAR_COUNT);
    expect(STAR_ORDER).toHaveLength(STAR_COUNT);
    expect(new Set(STAR_ORDER).size).toBe(STAR_COUNT);
    expect(STAR_BOOK_ENTRIES.map((d) => d.id)).toEqual([...STAR_ORDER]);
    for (const def of STAR_DEFS) {
      expect(def.title.length).toBeGreaterThan(2);
      expect(def.place.length).toBeGreaterThan(2);
      expect(def.caption.length).toBeGreaterThan(10);
      expect(def.hint.length).toBeGreaterThan(5);
      expect(def.signHint.length).toBeGreaterThan(3);
      expect(def.deed.action.length).toBeGreaterThan(1);
      expect(def.deed.note).not.toMatch(/press|tap|key|E near|E on|E beside/i);
      expect(def.caption).not.toMatch(/TODO|\[|\]/);
    }
  });

  it("each deed needs its own progress and can be earned from a fresh run", () => {
    let run = createStarRun([]);
    expect(run.stars).toEqual([]);
    for (const id of STAR_ORDER) {
      const before = starCount(run.stars);
      const res = earn(run, id);
      expect(res.earned, id).toBe(id);
      run = res.state;
      expect(run.stars).toContain(id);
      expect(starCount(run.stars)).toBe(before + 1);
    }
    expect(starCount(run.stars)).toBe(6);
    const again = performStarAction(run, "grove");
    expect(again.earned).toBeNull();
    expect(again.progressed).toBe(false);
  });

  it("standing deeds only advance while still and reset on leaving", () => {
    let run = createStarRun([]);
    expect(performStarAction(run, "meadow").progress).toBe(0);
    let res = advanceStarStand(run, "meadow", 1.2);
    expect(res.progress).toBeCloseTo(1.2);
    expect(res.earned).toBeNull();
    run = resetStarDeed(res.state, "meadow");
    expect(run.progress.meadow).toBeUndefined();
    res = advanceStarStand(run, "meadow", 3);
    expect(res.earned).toBe("meadow");
    expect(res.state.stars).toEqual(["meadow"]);
    expect(performStarAction(run, "garden").progressed).toBe(true);
  });

  it("sanitizes saved stars and keeps only known unique ids", () => {
    expect(sanitizeStars(["garden", "garden", "nope", 4, "beach"])).toEqual(["garden", "beach"]);
    expect(sanitizeStars("garden")).toEqual([]);
    expect(sanitizeStars(null)).toEqual([]);
    expect(createStarRun(["pond"]).progress.pond).toBe(STAR_BY_ID.pond.deed.need);
  });

  it("warms the world through golden hour to dusk and opens the door at 6/6", () => {
    expect(warmthFor([]).count).toBe(0);
    expect(warmthFor([]).fireflies).toBe(false);
    expect(warmthFor([]).doorUnlocked).toBe(false);
    const three = warmthFor(STAR_ORDER.slice(0, 3));
    expect(three.count).toBe(3);
    expect(three.lantern).toBeGreaterThan(warmthFor([]).lantern);
    expect(three.blooms).toBeCloseTo(0.5);
    expect(three.fireflies).toBe(false);
    const all = warmthFor(STAR_ORDER);
    expect(all.count).toBe(6);
    expect(all.fireflies).toBe(true);
    expect(all.doorUnlocked).toBe(true);
    expect(all.lantern).toBeCloseTo(1);
  });

  it("offers a gentle hint only after 90 seconds and points to the next star", () => {
    expect(HINT_IDLE_SECONDS).toBe(90);
    expect(idleHintDue(89.9)).toBe(false);
    expect(idleHintDue(90)).toBe(true);
    expect(nextStarDef([])?.id).toBe("garden");
    expect(nextStarDef(["garden", "meadow"])?.id).toBe("grove");
    expect(nextStarDef(STAR_ORDER)).toBeNull();
  });

  it("persists stars through a fresh-save run and save round trip", () => {
    const state = () => useGameStore.getState();
    state().reset();
    let run = createStarRun(state().stars);
    for (const id of STAR_ORDER) {
      const res = earn(run, id);
      expect(res.earned).toBe(id);
      run = res.state;
      expect(state().collectStar(id)).toBe(true);
      expect(state().collectStar(id)).toBe(false);
    }
    expect(state().collectStar("nope" as StarId)).toBe(false);
    expect(state().stars).toEqual([...STAR_ORDER]);
    const s = state();
    const before = {
      ...defaultSave(),
      stars: s.stars,
      collectedIds: s.collectedIds,
      inventory: s.inventory,
      lifetimeBerries: s.lifetimeBerries,
      fedCount: s.fedCount,
      unlocked: s.unlocked,
      equipped: s.equipped,
      pets: s.pets,
      settings: s.settings,
      endingSeen: s.endingSeen,
    };
    const saved = migrateSave(JSON.parse(JSON.stringify(before)), SAVE_VERSION);
    expect(saved.stars).toEqual([...STAR_ORDER]);
    expect(saved).toEqual(before);
    expect(starCount(saved.stars)).toBe(6);
  });
});
