import type { TestFlightWeekOperation } from "../domain/training/testFlightRunnerAccounts";
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable,
  type HttpsCallable,
} from "firebase/functions";
import { getFirebaseApp, getFirebaseAuth } from "./firebaseClient";
import type { WeekTransport } from "./reviewedWeekClient";

export function firebaseWeekTransport<Request>(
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

// Five-day account training has separate storage from the historical practice examples.
export function firebaseFiveDayTrainingTransport<Request extends object>(endpoint: string): WeekTransport<Request> {
  const transport = firebaseWeekTransport<Request & { trainingWeek: true }>(endpoint);
  return { currentOwner: transport.currentOwner, call: request => transport.call({ ...request, trainingWeek: true }) };
}

export function testFlightWeekTransport<Request>(operation: TestFlightWeekOperation): WeekTransport<Request> {
  const transport = firebaseWeekTransport<{ operation: TestFlightWeekOperation; request: Request }>("testFlightRunnerWeek");
  return { currentOwner: transport.currentOwner, call: request => transport.call({ operation, request }) };
}
