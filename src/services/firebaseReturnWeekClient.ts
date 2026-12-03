import type { IanaTimeZone } from "../domain/training/dates";
import {
  createReturnWeekClient,
  type ReturnWeekRequest,
} from "./returnWeekClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport =
  firebaseWeekTransport<ReturnWeekRequest>("internalReturnWeek");

export function createFirebaseReturnWeekClient(
  ownerId: string,
  deviceTimeZone: IanaTimeZone,
) {
  return createReturnWeekClient(ownerId, transport, deviceTimeZone);
}
