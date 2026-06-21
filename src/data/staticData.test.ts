import { describe, it, expect } from "vitest";
import { calculateFootprint, DEFAULT_ASSESSMENT, evaluateBadges, DEFAULT_BADGES } from "./staticData";

describe("calculateFootprint", () => {
  it("should return zero for all categories if assessment is not completed", () => {
    const result = calculateFootprint({
      ...DEFAULT_ASSESSMENT,
      hasCompleted: false,
    });
    expect(result).toEqual({
      total: 0,
      transportation: 0,
      food: 0,
      energy: 0,
      spending: 0,
    });
  });

  it("should calculate correct footprint for a meat-heavy, high-commuting diet", () => {
    const result = calculateFootprint({
      hasCompleted: true,
      commuteMiles: 150,
      vehicleType: "gas",
      flightsCount: 4,
      publicTransitHours: 0,
      dietType: "meat-heavy",
      foodWasteScore: "high",
      buyLocalScore: "rarely",
      energySource: "grid-standard",
      thermostatSetting: "comfort-high",
      heatingFuel: "heating-oil",
      shoppingFrequency: "frequent",
      recyclingGrade: "minimal",
    });

    expect(result.total).toBeGreaterThan(0);
    expect(result.transportation).toBeGreaterThan(0);
    expect(result.food).toBeGreaterThan(0);
    expect(result.energy).toBeGreaterThan(0);
    expect(result.spending).toBeGreaterThan(0);
  });

  it("should give discounts / lower totals for low-impact green profiles", () => {
    const greenResult = calculateFootprint({
      hasCompleted: true,
      commuteMiles: 0,
      vehicleType: "none",
      flightsCount: 0,
      publicTransitHours: 15,
      dietType: "vegan",
      foodWasteScore: "never",
      buyLocalScore: "mostly",
      energySource: "home-solar",
      thermostatSetting: "eco",
      heatingFuel: "heat-pump",
      shoppingFrequency: "frugal",
      recyclingGrade: "full-separation",
    });

    const modernResult = calculateFootprint({
      hasCompleted: true,
      commuteMiles: 200,
      vehicleType: "gas",
      flightsCount: 5,
      publicTransitHours: 0,
      dietType: "meat-heavy",
      foodWasteScore: "high",
      buyLocalScore: "rarely",
      energySource: "grid-standard",
      thermostatSetting: "comfort-high",
      heatingFuel: "heating-oil",
      shoppingFrequency: "frequent",
      recyclingGrade: "minimal",
    });

    expect(greenResult.total).toBeLessThan(modernResult.total);
    expect(greenResult.transportation).toBeLessThan(modernResult.transportation);
    expect(greenResult.food).toBeLessThan(modernResult.food);
    expect(greenResult.energy).toBeLessThan(modernResult.energy);
    expect(greenResult.spending).toBeLessThan(modernResult.spending);
  });

  it("should handle extreme boundary vehicle miles of 0 miles", () => {
    const result = calculateFootprint({
      ...DEFAULT_ASSESSMENT,
      hasCompleted: true,
      commuteMiles: 0,
    });
    expect(result.transportation).toBeGreaterThanOrEqual(0);
  });
});

describe("evaluateBadges", () => {
  it("should not unlock first_steps if assessment is not completed", () => {
    const badges = evaluateBadges(DEFAULT_BADGES, { ...DEFAULT_ASSESSMENT, hasCompleted: false }, [], []);
    const firstSteps = badges.find(b => b.id === "first_steps");
    expect(firstSteps?.unlocked).toBe(false);
  });

  it("should unlock first_steps if assessment is completed", () => {
    const badges = evaluateBadges(DEFAULT_BADGES, { ...DEFAULT_ASSESSMENT, hasCompleted: true }, [], []);
    const firstSteps = badges.find(b => b.id === "first_steps");
    expect(firstSteps?.unlocked).toBe(true);
    expect(firstSteps?.unlockedAt).toBeDefined();
  });

  it("should unlock logger_pro if logs count is 5 or more", () => {
    const mockLogs = Array(5).fill({ co2Saved: 2.0 });
    const badges = evaluateBadges(DEFAULT_BADGES, { ...DEFAULT_ASSESSMENT, hasCompleted: false }, mockLogs, []);
    const loggerPro = badges.find(b => b.id === "logger_pro");
    expect(loggerPro?.unlocked).toBe(true);
  });

  it("should unlock heavy_offsetter if total co2 saved is 50kg or more", () => {
    const mockLogs = [{ id: "1", date: "2026-06-21", actionId: "custom", title: "Test", category: "food", co2Saved: 50.0 }];
    const badges = evaluateBadges(DEFAULT_BADGES, { ...DEFAULT_ASSESSMENT, hasCompleted: false }, mockLogs, []);
    const heavy = badges.find(b => b.id === "heavy_offsetter");
    expect(heavy?.unlocked).toBe(true);
  });

  it("should unlock challenge_conqueror if any challenge is completed", () => {
    const mockChallenges = [{ id: "c1", isCompleted: true }];
    const badges = evaluateBadges(DEFAULT_BADGES, { ...DEFAULT_ASSESSMENT, hasCompleted: false }, [], mockChallenges as any);
    const conqueror = badges.find(b => b.id === "challenge_conqueror");
    expect(conqueror?.unlocked).toBe(true);
  });

  it("should preserve already unlocked badges and not overwrite unlockedAt", () => {
    const preUnlockedBadges = DEFAULT_BADGES.map(b => b.id === "first_steps" ? { ...b, unlocked: true, unlockedAt: "May 10" } : b);
    const badges = evaluateBadges(preUnlockedBadges, { ...DEFAULT_ASSESSMENT, hasCompleted: true }, [], []);
    const firstSteps = badges.find(b => b.id === "first_steps");
    expect(firstSteps?.unlocked).toBe(true);
    expect(firstSteps?.unlockedAt).toBe("May 10");
  });
});
