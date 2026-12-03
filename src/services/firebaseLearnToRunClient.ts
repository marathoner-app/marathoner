import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import type { IanaTimeZone } from "../domain/training/dates";
import { getFirebaseApp, getFirebaseAuth } from "./firebaseClient";
import { createLearnToRunClient, type LearnToRunRequest } from "./learnToRunClient";

let callable: ReturnType<typeof httpsCallable<LearnToRunRequest, unknown>> | undefined;

function getCallable() {
  if (!callable) {
    const functions = getFunctions(getFirebaseApp(), "us-central1");
    if (import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR === "true") {
      connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    }
    callable = httpsCallable<LearnToRunRequest, unknown>(functions, "internalLearnToRun");
  }
  return callable;
}

export function createFirebaseLearnToRunClient(ownerId: string, deviceTimeZone: IanaTimeZone) {
  return createLearnToRunClient(ownerId, {
    currentOwner: () => getFirebaseAuth().currentUser?.uid ?? null,
    call: async (request) => (await getCallable()(request)).data,
  }, deviceTimeZone);
}
