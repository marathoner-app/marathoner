import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, disableNetwork, enableNetwork, getFirestore } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";

declare const __TRAINING_TEST_FIRESTORE_PORT__: number;
declare const __TRAINING_TEST_FUNCTIONS_PORT__: number;
const app = initializeApp({ projectId: "demo-marathoner", apiKey: "demo-api-key" });
const auth = getAuth(app);
const firestore = getFirestore(app);
connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
connectFirestoreEmulator(firestore, "127.0.0.1", __TRAINING_TEST_FIRESTORE_PORT__);
connectFunctionsEmulator(getFunctions(app, "us-central1"), "127.0.0.1", __TRAINING_TEST_FUNCTIONS_PORT__);

export const initializeFirebaseClient = async () => ({ app, auth, firestore });
export const getFirebaseApp = () => app;
export const getFirebaseAuth = () => auth;
export const getFirebaseFirestore = () => firestore;

// Pause only Firestore delivery. The approval callable still reaches the Functions emulator.
export async function setCalendarDelivery(enabled: boolean) {
  await (enabled ? enableNetwork(firestore) : disableNetwork(firestore));
}
