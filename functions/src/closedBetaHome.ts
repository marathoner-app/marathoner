import { getClosedBetaMethodologyConsent } from './closedBetaMethodologyConsentHandler.js'
import { getClosedBetaGuidance } from './closedBetaGuidanceHandler.js'

// Keep the original guidance request wire format for installed clients.
// Both calls still validate the caller independently. Only the instance is reused.
export function getClosedBetaHome(
  caller: Parameters<typeof getClosedBetaGuidance>[0],
  data: unknown,
  consent: Parameters<typeof getClosedBetaMethodologyConsent>[1],
  guidance: Parameters<typeof getClosedBetaGuidance>[2],
) {
  if (
    typeof data === 'object' && data !== null &&
    Object.keys(data).length === 1 && 'operation' in data && data.operation === 'consent'
  ) return getClosedBetaMethodologyConsent(caller, consent)
  return getClosedBetaGuidance(caller, data, guidance)
}
