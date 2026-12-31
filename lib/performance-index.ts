// Performance Index — Version 1
//
// This is a coaching analytics tool, NOT an objective measure of player
// value. It is a simple, transparent, weighted composite of rate stats,
// scaled 0-100. Weights live in one place below so future versions can
// re-tune (or expose per-team configuration) without touching call sites.

import { RawStatLine, points, savePct } from "./stats";

export const SKATER_WEIGHTS = {
  pointsPerGame: 0.45,
  shotAttemptsPerGame: 0.33,
  blocksPerGame: 0.22,
} as const;

export const GOALIE_WEIGHTS = {
  savePct: 1,
} as const;

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

/** Scales a per-game rate onto a 0-100 axis using a reference rate that would itself score 100. Simple linear cap — deliberately not a curve. */
function scaleRate(perGame: number, referenceForFullScore: number): number {
  if (referenceForFullScore <= 0) return 0;
  return clamp((perGame / referenceForFullScore) * 100);
}

export interface PerformanceIndexBreakdown {
  score: number;
  components: { label: string; weight: number; scaledValue: number; contribution: number }[];
}

export function calculateSkaterPerformanceIndex(
  totals: RawStatLine,
  gamesPlayed: number
): PerformanceIndexBreakdown {
  const games = Math.max(gamesPlayed, 1);

  const ptsPerGame = points(totals) / games;
  const shotAttemptsPerGame = totals.shotAttempts / games;
  const blocksPerGame = totals.blocks / games;

  const components = [
    {
      label: "Points / Game",
      weight: SKATER_WEIGHTS.pointsPerGame,
      scaledValue: scaleRate(ptsPerGame, 2), // 2 pts/game -> full score
    },
    {
      label: "Shot Attempts / Game",
      weight: SKATER_WEIGHTS.shotAttemptsPerGame,
      // Shot attempts (on goal + missed + blocked) run higher than the old
      // Scoring Chances metric did, so the reference rate is raised from 5
      // to 10/game accordingly — a judgment call, not a measured baseline.
      scaledValue: scaleRate(shotAttemptsPerGame, 10),
    },
    {
      label: "Blocks / Game",
      weight: SKATER_WEIGHTS.blocksPerGame,
      scaledValue: scaleRate(blocksPerGame, 2), // 2 blocks/game -> full score
    },
  ].map((c) => ({ ...c, contribution: c.weight * c.scaledValue }));

  const score = clamp(components.reduce((sum, c) => sum + c.contribution, 0));

  return { score, components };
}

export function calculateGoaliePerformanceIndex(totals: RawStatLine): PerformanceIndexBreakdown {
  const save = savePct(totals) ?? 0;
  const components = [
    { label: "Save %", weight: GOALIE_WEIGHTS.savePct, scaledValue: clamp(save) },
  ].map((c) => ({ ...c, contribution: c.weight * c.scaledValue }));

  return { score: clamp(components.reduce((sum, c) => sum + c.contribution, 0)), components };
}

export function calculatePerformanceIndex(
  position: "FORWARD" | "DEFENSE" | "GOALIE",
  totals: RawStatLine,
  gamesPlayed: number
): PerformanceIndexBreakdown {
  return position === "GOALIE"
    ? calculateGoaliePerformanceIndex(totals)
    : calculateSkaterPerformanceIndex(totals, gamesPlayed);
}
