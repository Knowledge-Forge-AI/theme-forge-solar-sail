/**
 * TFSB71B2 Paired Profile v2 Schema Types
 *
 * Strict neutral ten-group v2 schema:
 * 1. color: light/dark (19 required neutral roles, 4 optional interaction roles)
 * 2. typography: body/heading/ui/code (family, size, lineHeight)
 * 3. radius: control/surface/overlay
 * 4. spacing: base, density ("compact" | "comfortable" | "spacious")
 * 5. elevation: emphasis ("flat" | "raised"), borderWidth, borderStyle ("solid" | "dashed" | "dotted")
 * 6. material: light/dark panelAlpha, borderAlpha, blur, saturation, reducedTransparency
 * 7. focus: color (light/dark), width, offset
 * 8. code: syntax (light/dark 11 categories), frame ("editor" | "terminal" | "plain"), copy ("standard" | "minimal")
 * 9. reading: measure
 * 10. navigation: prominence ("quiet" | "balanced" | "strong"), density ("compact" | "comfortable" | "spacious")
 *
 * targetOverrides: version: "v2", solarSail, loom, syntax.
 *
 * The schema types themselves live in the vendored Theme Forge Odysseus
 * library. This file keeps the mapping report, migration, recipe and
 * bound-profile types that belong to Solar Sail's projections.
 * No family-specific universal fields (no background, card, chart1, fontSans, etc. at root).
 */

import type { ThemeSpecification } from "../types.js";
import type { ProfileSyntaxModel } from "../profile.js";
export { PAIRED_PROFILE_V2_SCHEMA_VERSION } from "../vendor/odysseus/paired-v2/types.js";
export type {
  ColorModeTokensV2,
  ColorSurfacesInteractionsV2,
  TypographyRoleV2,
  TypographyV2,
  RadiusV2,
  SpacingDensityV2,
  SpacingV2,
  ElevationV2,
  ReducedTransparencyV2,
  MaterialModeV2,
  MaterialV2,
  FocusV2,
  SyntaxCategoryName,
  PartialSyntaxCategories,
  CodeV2,
  ReadingV2,
  NavigationV2,
  SolarSailTargetOverrideV2,
  StellarLoomTargetOverrideV2,
  TargetOverridesV2,
  PairedProfileV2,
  MigrationLossType,
  MigrationLoss,
} from "../vendor/odysseus/paired-v2/types.js";
import type { PairedProfileV2, MigrationLoss } from "../vendor/odysseus/paired-v2/types.js";

export const MAPPING_REPORT_V2_SCHEMA_VERSION = "tf-paired-mapping-report-v2" as const;
export const PAIRED_V2_ADAPTER_NAME = "@knowledge-forge-ai/theme-forge-solar-sail/paired-v2" as const;
export const PAIRED_V2_ADAPTER_VERSION = "0.2.0" as const;

// ============================================================================
// Mapping Report v2
// ============================================================================

export type MappingClassificationV2 =
  | "consumed"
  | "normalized"
  | "overridden"
  | "target-specific"
  | "unsupported";

export interface MappingReportEntryV2 {
  classification: MappingClassificationV2;
  sourcePath: string;
  targetPath?: string | undefined;
  sourceValue?: unknown;
  targetValue?: unknown;
  reason: string;
}

export interface MappingReportGeneratedDefaultV2 {
  targetPath: string;
  targetValue: unknown;
  reason: string;
}

export interface MappingReportSummaryV2 {
  totalSemanticLeaves: number;
  consumed: number;
  normalized: number;
  overridden: number;
  targetSpecific: number;
  unsupported: number;
  generatedDefaultsCount: number;
}

export interface MappingReportV2 {
  schema: "tf-paired-mapping-report-v2";
  target: "solar-sail" | "stellar-loom";
  profileName: string;
  profileVersion: string;
  sourceSha256: string;
  sourceVerification: "source-bytes" | "serialized-profile" | "transformed";
  compiler: { name: string; version: string };
  groups: Array<{group: string; applicable: boolean; reason: string}>;
  digest: string;
  canonicalDigest: string;
  adapter: {
    name: string;
    version: string;
  };
  options: Record<string, unknown>;
  entries: MappingReportEntryV2[];
  defaults: MappingReportGeneratedDefaultV2[];
  summary: MappingReportSummaryV2;
}

// ============================================================================
// Migration Types
// ============================================================================

export interface MigrationOptions {
  allowLossy?: boolean | undefined;
}

export interface MigrationResult<T = unknown> {
  adapter: {
    name: string;
    version: string;
  };
  fromVersion: string;
  toVersion: string;
  sourceSha256: string;
  resultSha256: string;
  sourceBytes: Uint8Array;
  resultBytes: Uint8Array;
  resultJson: string;
  profile: T;
  losses: MigrationLoss[];
  isLossless: boolean;
  conversionReportDigest: string;
}

// ============================================================================
// Recipe Types
// ============================================================================

export type RecipeDensityName = "compact" | "comfortable" | "spacious";
export type RecipeRadiusName = "sharp" | "compact" | "default" | "relaxed" | "pill";
export type RecipeTypographyName = "editorial" | "modern" | "technical" | "system";

export interface RecipeDeltaItem {
  path: string;
  before: unknown;
  after: unknown;
}

export interface RecipeResult {
  recipe: { schema: "tf-paired-recipe-v1"; type: "density"|"radius"|"typography"; variant: string };
  digest: string;
  resultJson: string;
  recipeName: string;
  recipeType: "density" | "radius" | "typography";
  recipeVersion: "1.0.0";
  implementation: { name: string; version: string };
  sourceSha256: string;
  resultSha256: string;
  canonicalDigest: string;
  deltas: RecipeDeltaItem[];
  profile: PairedProfileV2;
}

// ============================================================================
// Bound Profile & Provenance Types
// ============================================================================

export type ProvenanceVerificationStatusV2 =
  | "verified"
  | "unverified-assertion"
  | "transformed";

export interface ProfileProvenanceV2 {
  rawSourceSha256: string;
  canonicalDigest: string;
  verificationStatus: ProvenanceVerificationStatusV2;
  isTransformed: boolean;
  byteLength: number;
  parentSourceSha256?: string | undefined;
}

export interface SolarSailMappingOptionsV2 {
  sourceProfileSha256?: string | undefined;
}

export interface StellarLoomMappingOptionsV2 {
  catalog?: Record<string, any> | undefined;
  tokenSetKey?: string | undefined;
  primaryFamily?: string | undefined;
  secondaryFamily?: string | undefined;
  defaultAccent?: string | undefined;
  familyBindings?: Record<string, string> | undefined;
}

export interface BoundPairedProfileV2 {
  readonly profile: PairedProfileV2;
  readonly provenance: ProfileProvenanceV2;

  mapToSolarSail(options?: SolarSailMappingOptionsV2): {
    specification: ThemeSpecification;
    report: MappingReportV2;
    sourceProfileSha256: string;
    canonicalDigest: string;
  };

  mapToStellarLoom(options?: StellarLoomMappingOptionsV2): {
    catalog: Record<string, any>;
    syntax: ProfileSyntaxModel;
    report: MappingReportV2;
    sourceProfileSha256: string;
    canonicalDigest: string;
  };

  transform(
    mutator: (draft: PairedProfileV2) => PairedProfileV2 | void
  ): BoundPairedProfileV2;
}
