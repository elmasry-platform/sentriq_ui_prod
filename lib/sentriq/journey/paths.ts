/**
 * The journey's write paths, in one place because four of them are addressed by
 * something that is not a row id.
 *
 * The platform screens have no internal id for what they act on: an operator is a
 * person, an invitation may be addressed by the address it was sent to, and an
 * entitlement is the module an operator recognises. So the backend accepts, per
 * route, either the id or a natural key:
 *
 * - entitlements: an entitlement id, or the module key;
 * - operators:    an operator id, or the operator's email;
 * - invitations:  an invitation id, or the recipient's email plus `companyId` in
 *                 the body, because an address is unique only inside a tenant;
 * - exceptions:   never a segment - the beneficiary is a body field.
 *
 * Every segment is encoded once, here, so an email's `@` and `+` cannot break the
 * path and no call site can forget it.
 */

export const encodeSegment = (value: string): string => encodeURIComponent(value.trim())

export const companyStatusPath = (companyId: string): string =>
  `/v1/platform/companies/${encodeSegment(companyId)}/status`

export const companyEntitlementPath = (companyId: string, entitlementRef: string): string =>
  `/v1/platform/companies/${encodeSegment(companyId)}/entitlements/${encodeSegment(entitlementRef)}`

export const companyExceptionsPath = (companyId: string): string =>
  `/v1/platform/companies/${encodeSegment(companyId)}/exceptions`

export const operatorStatusPath = (operatorRef: string): string =>
  `/v1/platform/operators/${encodeSegment(operatorRef)}/status`

export const invitationStatusPath = (invitationRef: string): string =>
  `/v1/platform/invitations/${encodeSegment(invitationRef)}`
