import { randomUUID } from "node:crypto";
import type { Page, Route } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { executeLearnToRun } from "../../functions/src/learnToRun";
import { executeFiveDayNextWeek } from "../../functions/src/fiveDayNextWeek";
import { executeFiveDayAccountWeek } from "../../functions/src/fiveDayAccountWeek";
import { executeSevenDayMaintenance } from "../../functions/src/sevenDayMaintenance";
import { executeFourToFive } from "../../functions/src/fourToFive";
import { executeFuturePlanGoal } from "../../functions/src/futurePlanGoal";
import { executeFourDayTraining } from "../../functions/src/fourDayTraining";
import { executeFiveDayMarathon } from "../../functions/src/fiveDayMarathon";
import { executeThreeDayCalendar } from "../../functions/src/threeDayCalendar";
import { preparePersonalBase, type PersonalBase } from "../fixtures/personalThreeDayBase";
import { executeReturnWeek } from "../../functions/src/returnWeek";
import { executeTwoDayFoundation } from "../../functions/src/twoDayFoundation";
import { setFoundingTrainingDate } from "./foundingTraining";
import { executeFirstBaseWeek } from "../../functions/src/firstBaseWeek";

// Saves to these local endpoints need the training clock. Reads and the ordinary app use the
// Firebase emulators. Saves invoke the same transaction handlers with the signed-in user.
export async function installTrainingClock(page: Page) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) {
    throw new Error("This walkthrough requires the local Firebase emulators.");
  }
  const app = initializeApp({ projectId: "demo-marathoner" }, "training-clock-" + randomUUID());
  const handlers = [
    ["internalLearnToRun", executeLearnToRun],
    ["internalFirstBaseWeek", executeFirstBaseWeek],
    ["internalTwoDayFoundation", executeTwoDayFoundation],
    ["internalReturnWeek", executeReturnWeek],
    ["internalFiveDayNextWeek", executeFiveDayNextWeek],
    ["internalFiveDayAccountWeek", executeFiveDayAccountWeek],
    ["internalSevenDayMaintenance", executeSevenDayMaintenance],
    ["internalFourToFive", executeFourToFive],
    ["internalFuturePlanGoal", executeFuturePlanGoal],
    ["internalFourDayTraining", executeFourDayTraining],
    ["internalFiveDayMarathon", executeFiveDayMarathon],
    ["internalThreeDayCalendar", executeThreeDayCalendar],
  ] as const;
  const origin = "http://127.0.0.1:" + (process.env.TRAINING_TEST_FUNCTIONS_PORT ?? "5001");
  let now = new Date();
  async function save(route: Route, handler: (typeof handlers)[number][1]) {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    const { data } = request.postDataJSON();
    // The marathon review also selects the due week during a read.
    if (data.action !== "save" && handler !== executeFiveDayMarathon && handler !== executeFourDayTraining && handler !== executeSevenDayMaintenance) return route.continue();
    const token = (await request.headerValue("authorization"))?.replace(/^Bearer /, "");
    if (!token) throw new Error("Expected the signed-in emulator runner.");
    const { uid } = await getAuth(app).verifyIdToken(token);
    const result = await handler({ database: getFirestore(app), ownerId: uid, enabled: true, appVerified: true, now: () => now, data });
    await route.fulfill({ json: { result } });
  }
  for (const [name, handler] of handlers) {
    await page.route(origin + "/demo-marathoner/us-central1/" + name, route => save(route, handler));
  }
  return {
    async prepareBase(email: string, source: PersonalBase) {
      const { uid } = await getAuth(app).getUserByEmail(email);
      return preparePersonalBase(getFirestore(app).doc("users/" + uid), source);
    },
    async set(date: string) {
      now = new Date(`${date}T18:00:00Z`);
      await page.clock.setFixedTime(now);
      setFoundingTrainingDate(page, now);
      await page.reload();
    },
    async close() {
      await deleteApp(app);
    },
  };
}
