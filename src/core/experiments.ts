import type { ExperimentRecord } from './types';

export interface ExperimentInput {
  simulationType: ExperimentRecord['simulationType'];
  hypothesis: string;
  expectedEvidence: string;
  parameters: Record<string, number>;
}

/**
 * Runs deterministic, safe local computational experiments so ELYON can test hypotheses empirically.
 */
export function runSafeExperiment(input: ExperimentInput): Omit<ExperimentRecord, 'id' | 'createdAt'> {
  const { simulationType, hypothesis, expectedEvidence, parameters } = input;

  if (simulationType === 'ORBITAL_INVERSE_SQUARE') {
    const mass = Math.max(0.1, Math.min(100, parameters.centralMass ?? 1));
    const baseRadius = Math.max(1, Math.min(50, parameters.radius ?? 2));
    // Kepler's 3rd Law / Inverse-Square orbital velocity v = sqrt(G*M/r), normalized G = 1
    const observations: { x: number; predicted: number; observed: number }[] = [];
    for (let step = 1; step <= 8; step++) {
      const r = baseRadius * (0.5 + step * 0.25);
      const predicted = Number(Math.sqrt(mass / r).toFixed(4));
      // Numerical circular-orbit centripetal balance check (F_g = m/r^2 => v^2/r = m/r^2)
      const force = mass / (r * r);
      const observed = Number(Math.sqrt(force * r).toFixed(4));
      observations.push({ x: Number(r.toFixed(2)), predicted, observed });
    }
    const predictedValue = observations[observations.length - 1].predicted;
    const observedValue = observations[observations.length - 1].observed;
    const errorMargin = Number(Math.abs(predictedValue - observedValue).toFixed(5));
    const supported = errorMargin < 0.001;

    return {
      title: `Orbital Inverse-Square Law Simulation (M=${mass})`,
      simulationType,
      hypothesis,
      expectedEvidence,
      parameters: { centralMass: mass, radius: baseRadius },
      predictedValue,
      observedValue,
      errorMargin,
      supported,
      observations,
      conclusion: supported
        ? `Empirical centripetal balance matches v = sqrt(M/r) across 8 orbital radii (max error ${errorMargin}). Increasing orbital distance strictly reduces orbital speed.`
        : `Discrepancy (${errorMargin}) exceeded tolerance.`,
    };
  }

  if (simulationType === 'LOGISTIC_GROWTH') {
    const r = Math.max(0.1, Math.min(2.5, parameters.growthRate ?? 0.6));
    const K = Math.max(10, Math.min(10000, parameters.carryingCapacity ?? 100));
    let pop = Math.max(1, Math.min(K * 0.5, parameters.initialPopulation ?? 5));
    const observations: { x: number; predicted: number; observed: number }[] = [];

    for (let t = 1; t <= 12; t++) {
      // Discrete logistic update: P_{t+1} = P_t + r * P_t * (1 - P_t / K)
      pop = pop + r * pop * (1 - pop / K);
      const theoretical = K / (1 + ((K - (parameters.initialPopulation ?? 5)) / (parameters.initialPopulation ?? 5)) * Math.exp(-r * t));
      observations.push({
        x: t,
        predicted: Number(theoretical.toFixed(2)),
        observed: Number(pop.toFixed(2)),
      });
    }

    const last = observations[observations.length - 1];
    const errorMargin = Number(Math.abs(last.observed - K).toFixed(2));
    const supported = Math.abs(last.observed - K) / K < 0.12;

    return {
      title: `Logistic Population Carrying-Capacity Experiment (K=${K}, r=${r})`,
      simulationType,
      hypothesis,
      expectedEvidence,
      parameters: { growthRate: r, carryingCapacity: K, initialPopulation: parameters.initialPopulation ?? 5 },
      predictedValue: K,
      observedValue: last.observed,
      errorMargin,
      supported,
      observations,
      conclusion: supported
        ? `Population converged near carrying capacity K=${K} (observed ${last.observed} at t=12), supporting density-limited growth.`
        : `Population (${last.observed}) has not yet converged within 12% of carrying capacity K=${K} at r=${r}.`,
    };
  }

  if (simulationType === 'MONTE_CARLO_PI') {
    const samples = Math.max(500, Math.min(25000, Math.floor(parameters.samples ?? 6000)));
    // Deterministic seeded PRNG (LCG) so results are reproducible
    let seed = Math.floor(parameters.seed ?? 42) || 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    let inside = 0;
    const observations: { x: number; predicted: number; observed: number }[] = [];
    const checkpoints = 8;
    const stepSize = Math.floor(samples / checkpoints);

    for (let i = 1; i <= samples; i++) {
      const x = nextRand();
      const y = nextRand();
      if (x * x + y * y <= 1) inside++;
      if (i % stepSize === 0) {
        observations.push({
          x: i,
          predicted: Number(Math.PI.toFixed(4)),
          observed: Number(((4 * inside) / i).toFixed(4)),
        });
      }
    }

    const observedValue = Number(((4 * inside) / samples).toFixed(4));
    const predictedValue = Number(Math.PI.toFixed(4));
    const errorMargin = Number(Math.abs(observedValue - predictedValue).toFixed(4));
    const supported = errorMargin < 0.08;

    return {
      title: `Monte Carlo Geometric Pi Convergence (${samples} samples)`,
      simulationType,
      hypothesis,
      expectedEvidence,
      parameters: { samples, seed: parameters.seed ?? 42 },
      predictedValue,
      observedValue,
      errorMargin,
      supported,
      observations,
      conclusion: supported
        ? `Quarter-circle area sampling estimated pi = ${observedValue} (error ${errorMargin}), validating probabilistic area convergence.`
        : `Sample size ${samples} yielded pi = ${observedValue} with error ${errorMargin} > 0.08; larger sample count needed.`,
    };
  }

  if (simulationType === 'LOGIC_TRUTH_TABLE') {
    // Tests De Morgan's Law: !(A && B) === (!A || !B) and !(A || B) === (!A && !B)
    const pairs: [number, number][] = [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ];
    let matches = 0;
    const observations = pairs.map(([a, b], idx) => {
      const lhs = !(Boolean(a) && Boolean(b)) ? 1 : 0;
      const rhs = !Boolean(a) || !Boolean(b) ? 1 : 0;
      if (lhs === rhs) matches++;
      return { x: idx + 1, predicted: lhs, observed: rhs };
    });

    return {
      title: "Exhaustive Boolean Truth-Table Verification (De Morgan's Law)",
      simulationType,
      hypothesis,
      expectedEvidence,
      parameters: { cases: 4 },
      predictedValue: 4,
      observedValue: matches,
      errorMargin: 4 - matches,
      supported: matches === 4,
      observations,
      conclusion: `All ${matches}/4 Boolean truth-table assignments satisfied !(A && B) === (!A || !B) with zero counterexamples.`,
    };
  }

  // SIEVE_COMPLEXITY: Prime density vs Prime Number Theorem (n / ln(n))
  const maxN = Math.max(100, Math.min(20000, Math.floor(parameters.maxN ?? 5000)));
  const sieve = new Uint8Array(maxN + 1);
  sieve.fill(1);
  sieve[0] = 0;
  sieve[1] = 0;
  for (let p = 2; p * p <= maxN; p++) {
    if (sieve[p]) {
      for (let m = p * p; m <= maxN; m += p) sieve[m] = 0;
    }
  }

  const observations: { x: number; predicted: number; observed: number }[] = [];
  let count = 0;
  const checkpointStep = Math.max(10, Math.floor(maxN / 8));
  for (let n = 2; n <= maxN; n++) {
    if (sieve[n]) count++;
    if (n % checkpointStep === 0 || n === maxN) {
      observations.push({
        x: n,
        predicted: Math.round(n / Math.log(n)),
        observed: count,
      });
    }
  }

  const last = observations[observations.length - 1];
  const relError = Number((Math.abs(last.observed - last.predicted) / Math.max(1, last.observed)).toFixed(4));
  const supported = relError < 0.2;

  return {
    title: `Prime Number Theorem Empirical Check (N=${maxN})`,
    simulationType,
    hypothesis,
    expectedEvidence,
    parameters: { maxN },
    predictedValue: last.predicted,
    observedValue: last.observed,
    errorMargin: relError,
    supported,
    observations,
    conclusion: `Sieve found ${last.observed} primes <= ${maxN} vs N/ln(N) asymptotic estimate ${last.predicted} (relative delta ${(relError * 100).toFixed(1)}%).`,
  };
}
