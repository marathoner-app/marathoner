import type { IanaTimeZone } from "../domain/training/dates";
import {
  createReturnWeekClient,
  type ReturnWeekRequest,
} from "./returnWeekClient";
import { firebaseTrainingWeekTransport, firebaseWeekTransport } from "./firebaseWeekTransport";

const transport =
  firebaseWeekTransport<ReturnWeekRequest>("return");

const trainingTransport = firebaseTrainingWeekTransport<ReturnWeekRequest>("return");

export function createFirebaseReturnWeekClient(
  ownerId: string,
  deviceTimeZone: IanaTimeZone,
  personal = false,
) {
  return createReturnWeekClient(ownerId, personal ? trainingTransport : transport, deviceTimeZone);
}
