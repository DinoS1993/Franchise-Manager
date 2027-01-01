import { describe, expect, it } from 'vitest';
import { isWonderkidProdigy, resolveAthleteCardTheme } from '../athleteCardThemes';

describe('6-tier OVR + Prodigy collectible athlete card themes', () => {
  it('resolves distinct visual tiers across all 6 OVR brackets', () => {
    const bronze = resolveAthleteCardTheme({ overall: 56, potential: 64, age: 24 });
    const silver = resolveAthleteCardTheme({ overall: 65, potential: 71, age: 24 });
    const gold = resolveAthleteCardTheme({ overall: 74, potential: 78, age: 24 });
    const elite = resolveAthleteCardTheme({ overall: 83, potential: 85, age: 25 });
    const worldClass = resolveAthleteCardTheme({ overall: 90, potential: 92, age: 26 });
    const legend = resolveAthleteCardTheme({ overall: 95, potential: 95, age: 28 });

    expect(bronze.tier).toBe('bronze');
    expect(bronze.foilGradient).toBeNull();

    expect(silver.tier).toBe('silver');
    expect(silver.foilGradient).toBeNull();

    expect(gold.tier).toBe('gold');
    expect(gold.foilGradient).toBeTruthy();

    expect(elite.tier).toBe('elite');
    expect(elite.foilGradient).toBeTruthy();

    expect(worldClass.tier).toBe('world_class');
    expect(worldClass.fastFoil).toBe(true);
    expect(worldClass.showSparkles).toBe(true);

    expect(legend.tier).toBe('legend');
    expect(legend.showCrown).toBe(true);
    expect(legend.showSparkles).toBe(true);
    expect(legend.fastFoil).toBe(true);
  });

  it('activates the Wonderkid Prodigy shimmer for U20 high-potential prospects even at Silver/Bronze OVR', () => {
    expect(isWonderkidProdigy({ overall: 62, potential: 88, age: 18 })).toBe(true);
    expect(isWonderkidProdigy({ overall: 62, potential: 88, age: 21 })).toBe(false);
    expect(isWonderkidProdigy({ overall: 62, potential: 82, age: 18 })).toBe(false);

    const silverProdigy = resolveAthleteCardTheme({ overall: 63, potential: 89, age: 19 });
    expect(silverProdigy.tier).toBe('silver');
    expect(silverProdigy.isProdigy).toBe(true);
    expect(silverProdigy.foilGradient).toBeTruthy();
    expect(silverProdigy.showSparkles).toBe(true);
  });
});
