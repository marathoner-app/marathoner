// Retain the restricted build option for reproducing earlier paired TestFlight tests.
export const pairedTestFlight = import.meta.env.MODE === "ios-beta" &&
  import.meta.env.VITE_PAIRED_RUNNER_TESTFLIGHT === "true";
export const foundingBeta = import.meta.env.MODE === "closed-beta" ||
  (import.meta.env.MODE === "ios-beta" && !pairedTestFlight);
