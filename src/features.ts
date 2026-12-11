/**
 * Optional math and code editor features for generated application themes.
 *
 * A theme turns them on with `features`:
 *
 *   "features": {
 *     "math": true,
 *     "editor": { "syntax": { "light": { "keyword": "#…" }, "dark": { … } } }
 *   }
 *
 * The colors come from Theme Forge Odysseus's math and editor themes, filled
 * from the theme's palette, plus the syntax colors the theme gives
 * explicitly: a shadcn palette has no text colors for syntax categories
 * (`accent` is a hover background). A theme without `features` generates
 * exactly what it did before.
 */
import type { ColorTokens } from "./vendor/odysseus/application-colors.js";
import {
  deriveEditorTheme,
  EditorThemeError,
  editorThemeCss,
  type EditorModeInput,
  type SyntaxCategory,
} from "./vendor/odysseus/editor-theme.js";
import { EDITOR_MODULE_TYPES, editorModuleSource } from "./vendor/odysseus/editor-module.js";
import { deriveMathTheme, mathThemeCss } from "./vendor/odysseus/math-theme.js";
import { MATH_RENDER_MODULE_TYPES, mathRenderModuleSource } from "./vendor/odysseus/math-render.js";
import { SYNTAX_CATEGORIES } from "./vendor/odysseus/syntax-palette.js";
import {
  TEMML_LICENSE_TEXT,
  TEMML_LOCAL_CSS,
  TEMML_VERSION,
  TEMML_WOFF2_BASE64,
} from "./vendor/odysseus/temml-assets.js";

export type SyntaxColors = Partial<Record<SyntaxCategory, string>>;

export interface EditorFeature {
  syntax: { light: SyntaxColors; dark: SyntaxColors };
}

export interface ThemeFeatures {
  math?: true;
  editor?: EditorFeature;
}

export interface FeatureIssue {
  code: string;
  message: string;
  path: string;
}

const PRODUCER = "Theme Forge Solar Sail";
const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** The selectors Solar Sail's own stylesheet uses for each mode. */
export const SOLAR_SAIL_MODE_SELECTORS = Object.freeze({
  light: ":root",
  dark: ".dark, :root[data-theme='dark']",
});

/** Palette roles each feature reads; they must be hex for the contrast checks. */
const MATH_ROLES = ["foreground", "mutedForeground", "primary"] as const;
const EDITOR_ROLES = ["background", "foreground", "mutedForeground", "border", "ring", "primary", "popover"] as const;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

function mathInput(palette: ColorTokens) {
  return { text: palette.foreground, muted: palette.mutedForeground, accent: palette.primary };
}

function editorInput(palette: ColorTokens, syntax: SyntaxColors): EditorModeInput {
  return {
    background: palette.background,
    foreground: palette.foreground,
    mutedForeground: palette.mutedForeground,
    border: palette.border,
    focus: palette.ring,
    accent: palette.primary,
    panelBackground: palette.popover,
    syntax: { ...syntax },
  };
}

function validateSyntax(raw: unknown, path: string, issues: FeatureIssue[]): SyntaxColors | undefined {
  if (!isPlainObject(raw)) {
    issues.push({ code: "INVALID_FEATURES", message: `Field '${path}' must be an object of syntax category colors`, path });
    return undefined;
  }
  const colors: SyntaxColors = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!(SYNTAX_CATEGORIES as readonly string[]).includes(key)) {
      issues.push({ code: "UNKNOWN_FIELD", message: `Unknown syntax category '${path}.${key}'`, path: `${path}.${key}` });
    } else if (typeof value !== "string" || !HEX.test(value)) {
      issues.push({ code: "INVALID_FEATURE_COLOR", message: `Field '${path}.${key}' must be a #rgb or #rrggbb color`, path: `${path}.${key}` });
    } else {
      colors[key as SyntaxCategory] = value;
    }
  }
  return colors;
}

function requireHexRoles(roles: readonly (keyof ColorTokens)[], palette: { light: ColorTokens; dark: ColorTokens }, feature: string, issues: FeatureIssue[]): boolean {
  let ok = true;
  for (const mode of ["light", "dark"] as const) {
    for (const role of roles) {
      const value = palette[mode][role];
      if (typeof value !== "string" || !HEX.test(value)) {
        ok = false;
        const path = `palette.${mode}.${role}`;
        if (!issues.some((issue) => issue.path === path && issue.code === "FEATURE_COLOR_NOT_HEX")) {
          issues.push({ code: "FEATURE_COLOR_NOT_HEX", message: `The ${feature} feature needs '${path}' as a #rgb or #rrggbb color for its contrast checks`, path });
        }
      }
    }
  }
  return ok;
}

/**
 * Validates the closed `features` object against an already-valid palette.
 * Returns the clean features, or issues; the editor's contrast checks run
 * here, so a theme that would fail generation fails validation instead.
 */
export function validateThemeFeatures(raw: unknown, palette: { light: ColorTokens; dark: ColorTokens }): { features?: ThemeFeatures; issues: FeatureIssue[] } {
  const issues: FeatureIssue[] = [];
  if (!isPlainObject(raw)) {
    return { issues: [{ code: "INVALID_FEATURES", message: "Optional field 'features' must be an object", path: "features" }] };
  }
  if (Object.keys(raw).length === 0) {
    return { issues: [{ code: "EMPTY_FEATURES", message: "Field 'features' must turn on at least one feature; omit it to turn them all off", path: "features" }] };
  }
  const features: ThemeFeatures = {};
  for (const key of Object.keys(raw)) {
    if (key !== "math" && key !== "editor") {
      issues.push({ code: "UNKNOWN_FIELD", message: `Unknown feature 'features.${key}'`, path: `features.${key}` });
    }
  }

  if (raw.math !== undefined) {
    if (raw.math !== true) {
      issues.push({ code: "INVALID_FEATURES", message: "Field 'features.math' must be true; omit it to turn math off", path: "features.math" });
    } else if (requireHexRoles(MATH_ROLES, palette, "math", issues)) {
      features.math = true;
    }
  }

  if (raw.editor !== undefined) {
    const editor = raw.editor;
    if (!isPlainObject(editor) || !isPlainObject(editor.syntax)) {
      issues.push({ code: "INVALID_FEATURES", message: "Field 'features.editor' must be { syntax: { light, dark } }", path: "features.editor" });
    } else {
      for (const key of Object.keys(editor)) {
        if (key !== "syntax") issues.push({ code: "UNKNOWN_FIELD", message: `Unknown field 'features.editor.${key}'`, path: `features.editor.${key}` });
      }
      const syntax = editor.syntax;
      for (const key of Object.keys(syntax)) {
        if (key !== "light" && key !== "dark") issues.push({ code: "UNKNOWN_FIELD", message: `Unknown field 'features.editor.syntax.${key}'`, path: `features.editor.syntax.${key}` });
      }
      const light = validateSyntax(syntax.light, "features.editor.syntax.light", issues);
      const dark = validateSyntax(syntax.dark, "features.editor.syntax.dark", issues);
      const hexRoles = requireHexRoles(EDITOR_ROLES, palette, "editor", issues);
      if (light && dark && hexRoles && !issues.some((issue) => issue.path.startsWith("features.editor"))) {
        try {
          deriveEditorTheme({ light: editorInput(palette.light, light), dark: editorInput(palette.dark, dark) });
          features.editor = { syntax: { light, dark } };
        } catch (error) {
          if (!(error instanceof EditorThemeError)) throw error;
          issues.push({ code: "FEATURE_EDITOR_CONTRAST", message: error.message, path: "features.editor" });
        }
      }
    }
  }

  return issues.length ? { issues } : { features, issues };
}

/** The files the features add to a generated package. */
export function featureFiles(features: ThemeFeatures, palette: { light: ColorTokens; dark: ColorTokens }): Array<[string, string | Uint8Array]> {
  const files: Array<[string, string | Uint8Array]> = [];
  if (features.math) {
    const tokens = deriveMathTheme({ light: mathInput(palette.light), dark: mathInput(palette.dark) });
    files.push(
      ["math/LICENSE-temml.txt", TEMML_LICENSE_TEXT],
      ["math/Temml.woff2", new Uint8Array(Buffer.from(TEMML_WOFF2_BASE64, "base64"))],
      ["math/index.d.ts", MATH_RENDER_MODULE_TYPES],
      ["math/index.js", mathRenderModuleSource(PRODUCER)],
      ["math/temml-local.css", TEMML_LOCAL_CSS],
      ["math/theme.css", `/* Generated by ${PRODUCER}: math colors for Temml's MathML. */\n${mathThemeCss(tokens, SOLAR_SAIL_MODE_SELECTORS)}`],
    );
  }
  if (features.editor) {
    const { light, dark } = features.editor.syntax;
    const tokens = deriveEditorTheme({ light: editorInput(palette.light, light), dark: editorInput(palette.dark, dark) });
    files.push(
      ["editor/index.d.ts", EDITOR_MODULE_TYPES],
      ["editor/index.js", editorModuleSource({ producer: PRODUCER, stylesheet: "editor/theme.css" })],
      ["editor/theme.css", `/* Generated by ${PRODUCER}: CodeMirror 6 editor colors. */\n${editorThemeCss(tokens, SOLAR_SAIL_MODE_SELECTORS)}`],
    );
  }
  return files;
}

/** Package exports and `files` entries the features add. */
export function featureExports(features: ThemeFeatures): Record<string, unknown> {
  return {
    ...(features.editor
      ? { "./editor": { types: "./editor/index.d.ts", import: "./editor/index.js" }, "./editor/*": "./editor/*" }
      : {}),
    ...(features.math
      ? { "./math": { types: "./math/index.d.ts", import: "./math/index.js" }, "./math/*": "./math/*" }
      : {}),
  };
}

export function featureFileList(features: ThemeFeatures): string[] {
  return [...(features.editor ? ["editor"] : []), ...(features.math ? ["math"] : [])];
}

/** Runtime dependencies: `renderMath` imports temml. */
export function featureDependencies(features: ThemeFeatures): Record<string, string> | undefined {
  return features.math ? { temml: TEMML_VERSION } : undefined;
}

/** The `features` member of the TypeScript `ThemeSpecification` interface. */
export const FEATURES_TYPE_MEMBER = `  features?: {
    math?: true;
    editor?: { syntax: { light: Record<string, string>; dark: Record<string, string> } };
  };
`;

/** README sections for the features, given a sanitized import specifier. */
export function featureReadme(features: ThemeFeatures, specifier: string): string {
  const sections: string[] = [];
  if (features.math) {
    sections.push(`## Math

Import Temml's stylesheet and this theme's math colors after the theme stylesheet:

\`\`\`css
@import "${specifier}/math/temml-local.css";
@import "${specifier}/math/theme.css";
\`\`\`

Render TeX to MathML with \`renderMath\`. Invalid TeX throws instead of rendering error text:

\`\`\`js
import { renderMath } from "${specifier}/math";

const html = renderMath("e^{i\\\\pi} + 1 = 0", { display: true });
\`\`\`

Temml ${TEMML_VERSION} is MIT-licensed; its license is in \`math/LICENSE-temml.txt\`.
`);
  }
  if (features.editor) {
    sections.push(`## Code editor

Import the editor colors, then pass your own CodeMirror 6 modules to \`editorTheme\`:

\`\`\`css
@import "${specifier}/editor/theme.css";
\`\`\`

\`\`\`js
import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { editorTheme } from "${specifier}/editor";

const extensions = editorTheme({ EditorView, HighlightStyle, syntaxHighlighting, tags });
\`\`\`

The colors are CSS custom properties, so the editor follows the light and dark modes without being rebuilt.
`);
  }
  return sections.map((section) => `\n${section}`).join("");
}
