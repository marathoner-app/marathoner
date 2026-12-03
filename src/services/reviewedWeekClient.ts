import type { DateOnly, IanaTimeZone } from "../domain/training/dates";

export interface ReviewedWeekClient<Action, Plan> {
  load(): Promise<Plan | null>;
  save(
    expectedRevision: number,
    action: Action,
    reviewDate: DateOnly,
    requestId: string,
  ): Promise<Plan>;
}

export type ReviewedWeekRequest<Action, Version extends string> =
  | { action: "load"; expectedOwnerId: string }
  | {
      action: "save";
      expectedOwnerId: string;
      expectedRevision: number;
      requestId: string;
      mutation: {
        version: Version;
        action: Action;
        reviewDate: DateOnly;
        deviceTimeZone: IanaTimeZone;
      };
    };

export interface WeekTransport<Request> {
  currentOwner(): string | null;
  call(request: Request): Promise<unknown>;
}

export function createReviewedWeekClient<
  Action,
  Version extends string,
  Plan extends { revision: number },
>(
  ownerId: string,
  transport: WeekTransport<ReviewedWeekRequest<Action, Version>>,
  deviceTimeZone: IanaTimeZone,
  rules: { name: string; version: Version; decode(value: unknown): Plan },
): ReviewedWeekClient<Action, Plan> {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) {
      throw new Error(
        `Your signed-in account changed. Reopen the ${rules.name} week for this account.`,
      );
    }
  }
  async function request(envelope: ReviewedWeekRequest<Action, Version>) {
    checkOwner();
    const response = await transport.call(envelope);
    checkOwner();
    if (!response || typeof response !== "object" || !("plan" in response)) {
      throw new Error(
        `The ${rules.name} service returned an unreadable response.`,
      );
    }
    return response.plan === null ? null : rules.decode(response.plan);
  }

  return {
    load: () => request({ action: "load", expectedOwnerId: ownerId }),
    async save(expectedRevision, action, reviewDate, requestId) {
      const saved = await request({
        action: "save",
        expectedOwnerId: ownerId,
        expectedRevision,
        requestId,
        mutation: {
          version: rules.version,
          deviceTimeZone,
          reviewDate,
          action,
        },
      });
      if (!saved || saved.revision !== expectedRevision + 1) {
        throw new Error(
          `The ${rules.name} save could not be confirmed. Reopen your saved week.`,
        );
      }
      return saved;
    },
  };
}
