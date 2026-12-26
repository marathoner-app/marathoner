import type { IanaTimeZone } from "../domain/training/dates";
import { foundingBeta } from "../training/runnerBuild";
import { firebaseWeekTransport } from "./firebaseWeekTransport";
import { createFirstBaseWeekClient, type FirstBaseWeekRequest } from "./firstBaseWeekClient";

const transport = firebaseWeekTransport<FirstBaseWeekRequest>("base");

export function createFirebaseFirstBaseWeekClient(ownerId: string, deviceTimeZone: IanaTimeZone, trainingWeek = false) {
  return createFirstBaseWeekClient(ownerId, {
    currentOwner: transport.currentOwner,
    call: request => {
      if (!foundingBeta) return transport.call(request);
      const { trainingWeek: personal, ...envelope } = request;
      if (!personal) throw new Error("Reopen your personal base week.");
      return transport.call(envelope);
    },
  }, deviceTimeZone, trainingWeek);
}
