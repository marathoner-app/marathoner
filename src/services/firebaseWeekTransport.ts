import { foundingBeta } from "../training/runnerBuild";
import { foundingTrainingVersion, type TrainingOperation } from "../domain/training/foundingTraining";
import type { TestFlightWeekOperation } from "../domain/training/testFlightRunnerAccounts";
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable,
  type HttpsCallable,
} from "firebase/functions";
import { getFirebaseApp, getFirebaseAuth } from "./firebaseClient";
import type { WeekTransport } from "./reviewedWeekClient";

function callableTransport<Request>(
  endpoint: string,
): WeekTransport<Request> {
  let callable: HttpsCallable<Request, unknown> | undefined;
  return {
    currentOwner: () => getFirebaseAuth().currentUser?.uid ?? null,
    async call(request) {
      if (!callable) {
        const functions = getFunctions(getFirebaseApp(), "us-central1");
        if (import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR === "true") {
          connectFunctionsEmulator(functions, "127.0.0.1", 5001);
        }
        callable = httpsCallable<Request, unknown>(functions, endpoint);
      }
      return (await callable(request)).data;
    },
  };
}

const developmentEndpoints: Record<TrainingOperation, string> | null = foundingBeta ? null : {
  firstRuns: "internalLearnToRun",
  base: "internalFirstBaseWeek",
  twoDay: "internalTwoDayFoundation",
  return: "internalReturnWeek",
  threeDay: "internalThreeDayCalendar",
  fourDay: "internalFourDayTraining",
  fourToFive: "internalFourToFive",
  fiveDay: "internalFiveDayAccountWeek",
  weeklyCheck: "internalFiveDayWeekEvidence",
  nextWeek: "internalFiveDayNextWeek",
  fiveMarathon: "internalFiveDayMarathon",
  sevenDay: "internalSevenDayMaintenance",
  futureGoal: "internalFuturePlanGoal",
};

export function firebaseWeekTransport<Request>(operation: TrainingOperation): WeekTransport<Request> {
  if (developmentEndpoints) return callableTransport<Request>(developmentEndpoints[operation]);
  const transport = callableTransport<{ version: string; operation: TrainingOperation; request: Request }>("foundingTraining");
  return {
    currentOwner: transport.currentOwner,
    call: request => transport.call({ version: foundingTrainingVersion, operation, request }),
  };
}

// Only the development endpoints use a caller-selected practice/personal namespace.
export function firebaseTrainingWeekTransport<Request extends object>(operation: TrainingOperation): WeekTransport<Request> {
  if (foundingBeta) return firebaseWeekTransport<Request>(operation);
  const transport = firebaseWeekTransport<Request & { trainingWeek: true }>(operation);
  return { currentOwner: transport.currentOwner, call: request => transport.call({ ...request, trainingWeek: true }) };
}

export function testFlightWeekTransport<Request>(operation: TestFlightWeekOperation): WeekTransport<Request> {
  const transport = callableTransport<{ operation: TestFlightWeekOperation; request: Request }>("testFlightRunnerWeek");
  return { currentOwner: transport.currentOwner, call: request => transport.call({ operation, request }) };
}
