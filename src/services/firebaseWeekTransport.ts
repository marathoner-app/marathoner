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
