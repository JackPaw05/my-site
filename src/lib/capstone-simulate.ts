import { RUNS, draw, seededRandom, type CapstoneProbe } from "@/lib/capstone-helpers";

/**
 * Challenge 5: the simulation behind your decision service and your report.
 * Step 4 of the build guide ("Build Your Capstone", end of Lane 5 in the
 * course book) explains every line. simulateRun() runs one bakery week.
 */

/**
 * One possible week for the bakery.
 *
 * Draw the average daily demand once, then each day's demand around that
 * average. Both bake quantities see the same days. A day's profit is the
 * loaves that sell at salePrice, plus leftovers at salvageValue, minus the
 * cost of baking that quantity. The week's profit is the sum of the days.
 */
export function simulateRun(probe: CapstoneProbe, rand: () => number): Record<string, number> | null {
  const days = Number(probe.scenario.params.periodLength);
  const salePrice = Number(probe.scenario.params.salePrice);
  const unitCost = Number(probe.scenario.params.unitCost);
  const salvage = Number(probe.scenario.params.salvageValue);

  const avgDemand = draw(probe, rand, "avg-demand");
  const demands: number[] = [];
  for (let day = 0; day < days; day++) {
    demands.push(draw(probe, rand, "demand", avgDemand));
  }

  const results: Record<string, number> = {};
  for (const candidate of probe.candidates) {
    const qty = Number(candidate.id.slice("qty-".length));
    let profit = 0;
    for (const demand of demands) {
      const sold = Math.min(demand, qty);
      const leftover = Math.max(qty - demand, 0);
      profit += salePrice * sold + salvage * leftover - unitCost * qty;
    }
    results[candidate.id] = profit;
  }
  return results;
}

/**
 * Runs the recipe RUNS times and returns every option's list of results.
 * Seeded with the probe id, so the same problem always gives the same lists
 * (your report and your decide route see identical numbers).
 * Returns null until simulateRun() is written.
 */
export function simulateAll(probe: CapstoneProbe): Record<string, number[]> | null {
  const rand = seededRandom(probe.probeId);
  const results: Record<string, number[]> = {};
  for (const c of probe.candidates) results[c.id] = [];
  for (let i = 0; i < RUNS; i++) {
    const run = simulateRun(probe, rand);
    if (run === null) return null;
    for (const c of probe.candidates) {
      const v = run[c.id];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        throw new Error(`simulateRun() gave no number for ${c.id} (Step 4b of the build guide)`);
      }
      results[c.id].push(v);
    }
  }
  return results;
}