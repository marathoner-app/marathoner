import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import { getFirebaseApp, getFirebaseAuth } from "./firebaseClient";
import {
  createFourDayAccountPlanClient,
  type FourDayAccountPlanRequest,
} from "./fourDayAccountPlanClient";

let callable: ReturnType<typeof httpsCallable<FourDayAccountPlanRequest, unknown>> | undefined;

function getCallable() {
  if (!callable) {
    const functions = getFunctions(getFirebaseApp(), "us-central1");
    if (import.meta.env.VITE_FIREBASE_FUNCTIONS_EMULATOR === "true") {
      connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    }
    callable = httpsCallable<FourDayAccountPlanRequest, unknown>(
      functions,
      "internalFourDayAccountPlan",
    );
  }
  return callable;
}

export function createFirebaseFourDayAccountPlanClient(ownerId: string) {
  return createFourDayAccountPlanClient(ownerId, {
    currentOwner: () => getFirebaseAuth().currentUser?.uid ?? null,
    call: async (request) => (await getCallable()(request)).data,
  });
}
