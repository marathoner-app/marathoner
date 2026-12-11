import type { IanaTimeZone } from "../domain/training/dates";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { getFirebaseApp, getFirebaseAuth } from "./firebaseClient";
import {
  createFirstBaseWeekClient,
  type FirstBaseWeekRequest,
} from "./firstBaseWeekClient";

let callable: ReturnType<typeof httpsCallable<FirstBaseWeekRequest, unknown>> | undefined;

function getCallable() {
  if (!callable) {
    const functions = getFunctions(getFirebaseApp(), "us-central1");
    if (import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR === "true") {
      connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    }
    callable = httpsCallable<FirstBaseWeekRequest, unknown>(
      functions,
      "internalFirstBaseWeek",
    );
  }
  return callable;
}

export function createFirebaseFirstBaseWeekClient(ownerId: string, deviceTimeZone: IanaTimeZone, trainingWeek = false) {
  return createFirstBaseWeekClient(ownerId, {
    currentOwner: () => getFirebaseAuth().currentUser?.uid ?? null,
    call: async (request) => (await getCallable()(request)).data,
  }, deviceTimeZone, trainingWeek);
}
