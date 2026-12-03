import type { IanaTimeZone } from "../domain/training/dates";
import {
  createLearnToRunClient,
  type LearnToRunRequest,
} from "./learnToRunClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport =
  firebaseWeekTransport<LearnToRunRequest>("internalLearnToRun");

export function createFirebaseLearnToRunClient(
  ownerId: string,
  deviceTimeZone: IanaTimeZone,
) {
  return createLearnToRunClient(ownerId, transport, deviceTimeZone);
}
