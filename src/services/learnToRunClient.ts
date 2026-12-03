import type { IanaTimeZone } from "../domain/training/dates";
import {
  decodeSavedLearnToRun,
  LEARN_TO_RUN_VERSION,
  type LearnToRunAction,
  type SavedLearnToRun,
} from "../domain/training/learnToRun";
import {
  createReviewedWeekClient,
  type ReviewedWeekClient,
  type ReviewedWeekRequest,
  type WeekTransport,
} from "./reviewedWeekClient";

export type { SavedLearnToRun, LearnToRunAction };
export type LearnToRunClient = ReviewedWeekClient<
  LearnToRunAction,
  SavedLearnToRun
>;
export type LearnToRunRequest = ReviewedWeekRequest<
  LearnToRunAction,
  typeof LEARN_TO_RUN_VERSION
>;

export function createLearnToRunClient(
  ownerId: string,
  transport: WeekTransport<LearnToRunRequest>,
  deviceTimeZone: IanaTimeZone,
): LearnToRunClient {
  return createReviewedWeekClient(ownerId, transport, deviceTimeZone, {
    name: "learn-to-run",
    version: LEARN_TO_RUN_VERSION,
    decode: decodeSavedLearnToRun,
  });
}
