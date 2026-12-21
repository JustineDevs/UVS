/**
 * @universal-music-store/database
 *
 * Re-exports platform data from @universal-music-store/platform-data.
 * Supabase = UVS identity, RBAC, storefront content, projections, and derived data.
 * Webcake owns commerce.
 *
 * Runtime enforcement is in app code and CI (e.g. migration-boundary checks), not in this package alone.
 */
export {
  PLATFORM_TABLE_BINDINGS,
  WEBCAKE_COMMERCE_DOMAINS,
  WEBCAKE_EXCLUSIVE_TABLE_NAMES,
  isWebcakeExclusiveTableName,
  type AppSurface,
  type PlatformTableBinding,
  type PlatformTableKind,
} from "./data-boundaries";
export {
  createSupabaseClient,
  tryCreateSupabaseClient,
  upsertOAuthUser,
  isStaffRole,
  checkStaffRole,
  type StaffCheckSession,
  exportDataSubjectByEmail,
  deleteDataSubjectByEmail,
  purgeExpiredPrivacyData,
  anonymizeStaleOrderAddresses,
  type DataSubjectExport,
  STAFF_PERMISSION_KEYS,
  isStaffRbacStrictEnv,
  staffHasPermission,
  staffPermissionListForSession,
  staffSessionAllows,
  resolveStaffPermissionsForUserId,
  type StaffPermissionKey,
  type StaffSessionLike,
  authorizeResourceContext,
  normalizeResourceContext,
  resourceContextAllows,
  type ResourceContext,
  type ResourceContextGrant,
  reportDateKey,
  toUtcStorageTimestamp,
  utcDateRange,
  listReasonRegistry,
  upsertReasonRegistry,
  deleteReasonRegistry,
  type ReasonRegistryRow,
  type ReasonRegistryKind,
} from "@universal-music-store/platform-data";
