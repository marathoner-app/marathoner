import type { IanaTimeZone } from "../domain/training/dates";
import {
  createTwoDayFoundationClient,
  type TwoDayFoundationRequest,
} from "./twoDayFoundationClient";
import { firebaseWeekTransport, firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseWeekTransport<TwoDayFoundationRequest>(
  "internalTwoDayFoundation",
);

const trainingTransport = firebaseTrainingWeekTransport<TwoDayFoundationRequest>("internalTwoDayFoundation");

export function createFirebaseTwoDayFoundationClient(
  ownerId: string,
  deviceTimeZone: IanaTimeZone,
  trainingWeek: boolean,
) {
  return createTwoDayFoundationClient(ownerId, trainingWeek ? trainingTransport : transport, deviceTimeZone);
}
