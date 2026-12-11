import FiveDayEmulatorTrack from "./FiveDayEmulatorTrack";
import { createRoot } from "react-dom/client";
import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import InternalFiveDayAccountWeek from "../../src/components/InternalFiveDayAccountWeek";
import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "../../src/services/fiveDayAccountWeekClient";
import { createFiveDayWeekEvidenceClient, type FiveDayWeekEvidenceRequest } from "../../src/services/fiveDayWeekEvidenceClient";
import { createFiveDayNextWeekClient, type FiveDayNextWeekRequest } from "../../src/services/fiveDayNextWeekClient";
import "../../src/index.css";

// This fixture never uses the app's Firebase configuration or a real runner's sign-in.
async function showWeek() {
  const mount = document.getElementById("root");
  if (!mount) return;
  const root = createRoot(mount);
  const url = new URL(location.href);
  const runner = url.searchParams.get("runner") ?? "";
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || !/^[a-f0-9-]{36}$/.test(runner)) {
    root.render(<p>Open the local emulator preview link for a prepared practice runner.</p>);
    return;
  }
  root.render(<p>Opening the local practice account…</p>);
  try {
    const app = initializeApp({ projectId: "demo-marathoner", apiKey: "demo-api-key" }, "five-day-browser-" + runner);
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    const functions = getFunctions(app, "us-central1");
    connectFunctionsEmulator(functions, "127.0.0.1", 5001);
    const call = httpsCallable<FiveDayAccountWeekRequest, unknown>(functions, "internalFiveDayAccountWeek");
    const { user } = await signInWithEmailAndPassword(auth, `five-day-${runner}@example.test`, "local-five-day-practice");
    const client = createFiveDayAccountWeekClient(user.uid, {
      currentOwner: () => auth.currentUser?.uid ?? null,
      call: async request => (await call(request)).data,
    });
    const evidenceCall = httpsCallable<FiveDayWeekEvidenceRequest, unknown>(functions, "internalFiveDayWeekEvidence");
    const evidenceClient = createFiveDayWeekEvidenceClient(user.uid, {
      currentOwner: () => auth.currentUser?.uid ?? null,
      call: async request => (await evidenceCall(request)).data,
    });
    const nextCall = httpsCallable<FiveDayNextWeekRequest, unknown>(functions, "internalFiveDayNextWeek");
    const nextWeekClient = createFiveDayNextWeekClient(user.uid, {
      currentOwner: () => auth.currentUser?.uid ?? null,
      call: async request => (await nextCall(request)).data,
    });
    const surface = url.searchParams.get("screen") === "plan" ? "plan" : "home";
    root.render(<main style={{ maxWidth: "52rem", padding: "1rem", margin: "auto" }}>
      <p>Local Firebase emulator · Fictional runner</p>
      <nav aria-label="Practice screens">
        <a href={`?runner=${runner}&screen=home`} aria-current={surface === "home" ? "page" : undefined}>Home</a>
        {" · "}<a href={`?runner=${runner}&screen=plan`} aria-current={surface === "plan" ? "page" : undefined}>Plan</a>
      </nav>
      <InternalFiveDayAccountWeek ownerId={user.uid} client={client} evidenceClient={evidenceClient} nextWeekClient={nextWeekClient} surface={surface} />
      <FiveDayEmulatorTrack client={client} functions={functions} />
    </main>);
  } catch {
    root.render(<p>Could not open this local practice account. Check that the Auth and Functions emulators are running and that the runner has been prepared.</p>);
  }
}
void showWeek();
