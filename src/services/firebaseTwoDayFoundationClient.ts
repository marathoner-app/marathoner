import type { IanaTimeZone } from "../domain/training/dates";
import {
  createTwoDayFoundationClient,
  type TwoDayFoundationRequest,
} from "./twoDayFoundationClient";
import { firebaseWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<TwoDayFoundationRequest>(
  "internalTwoDayFoundation",
);

export function createFirebaseTwoDayFoundationClient(
  ownerId: string,
  deviceTimeZone: IanaTimeZone,
) {
  return createTwoDayFoundationClient(ownerId, transport, deviceTimeZone);
}
