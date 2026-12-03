import type { IanaTimeZone } from "../domain/training/dates";
import {
  decodeSavedTwoDayFoundation,
  TWO_DAY_FOUNDATION_VERSION,
  type TwoDayFoundationAction,
  type SavedTwoDayFoundation,
} from "../domain/training/twoDayFoundation";
import {
  createReviewedWeekClient,
  type ReviewedWeekClient,
  type ReviewedWeekRequest,
  type WeekTransport,
} from "./reviewedWeekClient";

export type { SavedTwoDayFoundation, TwoDayFoundationAction };
export type TwoDayFoundationClient = ReviewedWeekClient<
  TwoDayFoundationAction,
  SavedTwoDayFoundation
>;
export type TwoDayFoundationRequest = ReviewedWeekRequest<
  TwoDayFoundationAction,
  typeof TWO_DAY_FOUNDATION_VERSION
>;

export function createTwoDayFoundationClient(
  ownerId: string,
  transport: WeekTransport<TwoDayFoundationRequest>,
  deviceTimeZone: IanaTimeZone,
): TwoDayFoundationClient {
  return createReviewedWeekClient(ownerId, transport, deviceTimeZone, {
    name: "two-day foundation",
    version: TWO_DAY_FOUNDATION_VERSION,
    decode: decodeSavedTwoDayFoundation,
  });
}
