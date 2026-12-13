# Frontend Auth, MFA & Live Authorization (`sentriq_ui_prod`)

- **Authentication & Identity (`lib/portal/identity.ts`, `lib/portal/mfa.ts`)**:
  - Signs in via Supabase Auth, exchanges/checks bearer JWT, checks active membership via `v_memberships` (PR #30 `fix/own-membership-visible` fixes false "No members visible" when caller is the only company member), and inspects TOTP MFA factors / AAL level without enabling enforced platform AAL2 prematurely (blocked by Owner B1).
- **Live Permission Gates (`lib/portal/actions-gate.ts`, fixed in PR #31 for `F-UI-01`)**:
  - Previously `mayCreateAction(role)` & `mayCloseAction(role)` hardcoded `role === "superadmin"`, hiding actions from delegated Sub-owners/employees and falsely showing buttons to explicitly denied Superadmins.
  - Current design queries live `/v1/authorize`:
    - `resolveActionCreateAccess(authorize, token, tenantId, siteIds)` checks `("hse.actions.manage", "write", siteId)` per site, failing closed (`false`) on error.
    - `resolveActionCloseAccess(authorize, token, tenantId, siteId)` checks `("hse.actions.close_review", "write", siteId)` with fallback to `("hse.actions.manage", "write", siteId)`, matching DB `private.guard_action_update()`.
    - Both Close and Return buttons in `components/portal/actions-real.tsx` use live `mayClose`; assignee buttons use `mayWorkActionByOwner(ownerMembershipId, membershipId, ownerId, userId)`.
- **Access Editor Coverage (`components/portal/members.tsx`, fixed in PR #31 for `F-UI-02`)**:
  - Includes `hse.findings` (`hse.findings.read`, `hse.findings.manage`) and all four `hse.actions` keys (`read`, `manage`, `update_assigned`, `close_review`), with matched EN & AR copy in `lib/portal/copy.ts`.
- **Content Security Headers**: `lib/security/headers.test.ts` verifies strict `connect-src` derivation from configured Supabase & Backend URLs when set.
