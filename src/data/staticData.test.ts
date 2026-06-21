import { describe, it, expect } from "vitest";
import { calculateFootprint, DEFAULT_ASSESSMENT } from "./staticData";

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
});
