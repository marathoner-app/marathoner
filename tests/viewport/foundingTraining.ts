import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { executeFoundingTraining, betaWebRegistration, foundingTrainingControlPath } from "../../functions/src/foundingTraining";
import { betaIosRegistration } from "../../functions/src/testFlightRunnerWeek";
import { foundingTrainingVersion } from "../../src/domain/training/foundingTraining";
import { getClosedBetaMethodologyConsent, acceptClosedBetaMethodologyConsent } from "../../functions/src/closedBetaMethodologyConsentHandler";
import { FirestoreClosedBetaMethodologyConsentStore } from "../../functions/src/firestoreClosedBetaMethodologyConsentStore";
import { FirestoreClosedBetaMethodologyEligibilityStore } from "../../functions/src/firestoreClosedBetaMethodologyEligibilityStore";
import { FirestoreClosedBetaGuidanceStore } from "../../functions/src/firestoreClosedBetaGuidanceStore";
import { getClosedBetaGuidance } from "../../functions/src/closedBetaGuidanceHandler";
import { loadPinnedClosedBetaSafetyArtifact } from "../../functions/src/pinnedClosedBetaSafetyArtifact";
import { loadPinnedClosedBetaMethodologyManifest } from "../../functions/src/pinnedClosedBetaMethodologyManifest";
import { CLOSED_BETA_METHODOLOGY_CONTROL_PATH, CLOSED_BETA_METHODOLOGY_CONTROL_SCHEMA_VERSION } from "../../functions/src/closedBetaMethodologyEligibility";

const mode = process.env.TRAINING_TEST_BUILD;
const clocks = new WeakMap<Page, Date>();
export function setFoundingTrainingDate(page: Page, now: Date) { clocks.set(page, now); }

export const testingBeta = mode === "closed-beta" || mode === "ios-beta";

// Only the trusted platform context is simulated. The beta client submits normal
// envelopes and the actual handlers check consent, membership and the calendar.
export async function installFoundingTraining(page: Page) {
  if (!testingBeta || process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
    throw new Error("Beta walkthroughs require local Firebase emulators.");
  }
  const app = initializeApp({ projectId: "demo-marathoner" }, "beta-runner-" + randomUUID());
  const database = getFirestore(app);
  const projectId = "marathonerapp-beta";
  const manifest = loadPinnedClosedBetaMethodologyManifest();
  const consent = { projectId, manifest, store: new FirestoreClosedBetaMethodologyConsentStore(database) };
  const guidance = {
    projectId, guidanceArtifactVersion: manifest.artifacts.find(a => a.kind === "guidance")!.version,
    safetyArtifact: loadPinnedClosedBetaSafetyArtifact(), now: () => new Date(),
    store: new FirestoreClosedBetaGuidanceStore(database),
    eligibility: new FirestoreClosedBetaMethodologyEligibilityStore(database, manifest),
  };
  await database.doc(CLOSED_BETA_METHODOLOGY_CONTROL_PATH).set({
    schemaVersion: CLOSED_BETA_METHODOLOGY_CONTROL_SCHEMA_VERSION, enabled: true, revision: 1,
    manifestVersion: manifest.manifestVersion, updatedAt: new Date().toISOString(),
    artifactVersions: Object.fromEntries(manifest.artifacts.map(a => [a.kind, a.version])),
  });
  await database.doc(foundingTrainingControlPath).set({ version: foundingTrainingVersion,
    enabledOperations: ["firstRuns", "twoDay", "return", "base", "threeDay", "fourDay", "fourToFive", "fiveDay",
      "weeklyCheck", "nextWeek", "fiveMarathon", "sevenDay", "futureGoal"] });
  const origin = "http://127.0.0.1:" + (process.env.TRAINING_TEST_FUNCTIONS_PORT ?? "5001");

  let loseSaveReply = false;
  await page.route(origin + "/demo-marathoner/us-central1/{foundingTraining,getClosedBetaMethodologyConsent,acceptClosedBetaMethodologyConsent,getClosedBetaGuidance}", async route => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const token = (await request.headerValue("authorization"))?.replace(/^Bearer /, "");
    if (!token) throw new Error("The app did not supply its emulator identity.");
    const { uid, email_verified } = await getAuth(app).verifyIdToken(token);
    const caller = { ownerId: uid, appCheckVerified: true };
    const { data } = request.postDataJSON();
    const operation = request.url().split("/").at(-1);
    const result = operation === "getClosedBetaMethodologyConsent" ? await getClosedBetaMethodologyConsent(caller, consent)
      : operation === "acceptClosedBetaMethodologyConsent" ? await acceptClosedBetaMethodologyConsent(caller, data, consent)
      : operation === "getClosedBetaGuidance" ? await getClosedBetaGuidance(caller, data, guidance)
      : await executeFoundingTraining({
        ownerId: uid, database, projectId, data, manifest, verifiedEmail: email_verified === true,
        appId: mode === "ios-beta" ? betaIosRegistration : betaWebRegistration,
        now: () => clocks.get(page) ?? new Date(),
      });
    // route.fetch() would bypass this local beta handler. Drop only the
    // acknowledgement, after the real emulator transaction has finished.
    if (loseSaveReply && operation === "foundingTraining" && data.request?.action === "save") {
      loseSaveReply = false;
      await route.abort("connectionreset");
      return;
    }
    await route.fulfill({ json: { result } });
  });
  return { close: () => deleteApp(app), dropNextSaveReply: () => { loseSaveReply = true; } };
}
