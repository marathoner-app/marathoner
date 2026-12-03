import type { IanaTimeZone } from "../domain/training/dates";
import {
  decodeSavedReturnWeek,
  RETURN_WEEK_VERSION,
  type ReturnWeekAction,
  type SavedReturnWeek,
} from "../domain/training/returnWeek";
import {
  createReviewedWeekClient,
  type ReviewedWeekClient,
  type ReviewedWeekRequest,
  type WeekTransport,
} from "./reviewedWeekClient";

export type { SavedReturnWeek, ReturnWeekAction };
export type ReturnWeekClient = ReviewedWeekClient<
  ReturnWeekAction,
  SavedReturnWeek
>;
export type ReturnWeekRequest = ReviewedWeekRequest<
  ReturnWeekAction,
  typeof RETURN_WEEK_VERSION
>;

export function createReturnWeekClient(
  ownerId: string,
  transport: WeekTransport<ReturnWeekRequest>,
  deviceTimeZone: IanaTimeZone,
): ReturnWeekClient {
  return createReviewedWeekClient(ownerId, transport, deviceTimeZone, {
    name: "return",
    version: RETURN_WEEK_VERSION,
    decode: decodeSavedReturnWeek,
  });
}
