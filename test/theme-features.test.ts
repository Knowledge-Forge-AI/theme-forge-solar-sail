import { describe, expect, it, afterAll } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { tags } from "@lezer/highlight";
import { generateThemePackage } from "../src/emitter.js";
import { validateThemeSpecification } from "../src/validator.js";

const example = JSON.parse(readFileSync(resolve(import.meta.dirname, "../examples/forge-console.theme.json"), "utf8"));
const metadata = JSON.parse(readFileSync(resolve(import.meta.dirname, "../examples/package-metadata.json"), "utf8"));

// Terminal Nova's syntax colors (its Stellar Loom theme's TextMate rules).
const syntax = {
  light: { keyword: "#8d3267", string: "#126475", comment: "#625a55", function: "#9c3e0b", variable: "#524598", constant: "#756014", number: "#756014" },
  dark: { keyword: "#f1a8cd", string: "#83d9dd", comment: "#b9b4ad", function: "#ffac75", variable: "#c6b2f3", constant: "#e5cf8a", number: "#e5cf8a" },
};
const withFeatures = (features: unknown) => ({ ...structuredClone(example), features });
const codes = (input: unknown) => validateThemeSpecification(input).diagnostics.filter((d) => d.severity === "error").map((d) => `${d.code} ${d.path}`);

// Written inside the repository so `temml` resolves from its node_modules.
const dir = mkdtempSync(join(resolve(import.meta.dirname, ".."), ".features-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const writePackage = (files: Map<string, string | Uint8Array>, name: string) => {
  const root = join(dir, name);
  for (const [path, content] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
};

describe("features validation", () => {
  it("accepts math, the editor, or both, and keeps them in the clean specification", () => {
    for (const features of [{ math: true }, { editor: { syntax } }, { math: true, editor: { syntax } }]) {
      const result = validateThemeSpecification(withFeatures(features));
      expect(result.errors).toEqual([]);
      expect(result.specification!.features).toEqual(features);
    }
  });

  it("accepts partial syntax colors; missing categories use the text color", () => {
    const result = validateThemeSpecification(withFeatures({ editor: { syntax: { light: {}, dark: { keyword: "#f1a8cd" } } } }));
    expect(result.errors).toEqual([]);
  });

  it("rejects malformed features", () => {
    expect(codes(withFeatures({}))).toEqual(["EMPTY_FEATURES features"]);
    expect(codes(withFeatures([]))).toEqual(["INVALID_FEATURES features"]);
    expect(codes(withFeatures({ math: false }))).toEqual(["INVALID_FEATURES features.math"]);
    expect(codes(withFeatures({ chart: true }))).toEqual(["UNKNOWN_FIELD features.chart"]);
    expect(codes(withFeatures({ editor: true }))).toEqual(["INVALID_FEATURES features.editor"]);
    expect(codes(withFeatures({ editor: { syntax, wrap: true } }))).toEqual(["UNKNOWN_FIELD features.editor.wrap"]);
    expect(codes(withFeatures({ editor: { syntax: { ...syntax, sepia: {} } } }))).toEqual(["UNKNOWN_FIELD features.editor.syntax.sepia"]);
    expect(codes(withFeatures({ editor: { syntax: { light: { regex: "#000000" }, dark: {} } } }))).toEqual(["UNKNOWN_FIELD features.editor.syntax.light.regex"]);
    expect(codes(withFeatures({ editor: { syntax: { light: { keyword: "red" }, dark: {} } } }))).toEqual(["INVALID_FEATURE_COLOR features.editor.syntax.light.keyword"]);
  });

  it("requires hex for the palette roles a feature reads", () => {
    const theme = withFeatures({ math: true, editor: { syntax } });
    theme.palette.dark.ring = "oklch(0.8 0.1 200)";
    theme.palette.light.foreground = "rgb(38 42 51)";
    expect(codes(theme)).toEqual([
      "FEATURE_COLOR_NOT_HEX palette.light.foreground",
      "FEATURE_COLOR_NOT_HEX palette.dark.ring",
    ]);
    const noFeatures = structuredClone(example);
    noFeatures.palette.dark.ring = "oklch(0.8 0.1 200)";
    expect(validateThemeSpecification(noFeatures).errors).toEqual([]);
  });

  it("fails closed on editor contrast, naming every failure", () => {
    const result = validateThemeSpecification(withFeatures({ editor: { syntax: { light: { keyword: "#fff0e0" }, dark: {} } } }));
    expect(result.diagnostics.map((d) => d.code)).toEqual(["FEATURE_EDITOR_CONTRAST"]);
    expect(result.errors[0]).toMatch(/light/);
    expect(result.errors[0]).toMatch(/keyword/);
  });
});

describe("generated packages", () => {
  const base = generateThemePackage({ themeSpec: example, metadata });

  it("leave themes without features unchanged", () => {
    expect([...base.files.keys()].some((p) => p.startsWith("math/") || p.startsWith("editor/"))).toBe(false);
    expect(base.files.get("package.json")).not.toMatch(/temml|editor|math/);
  });

  for (const language of ["javascript", "typescript"] as const) {
    it(`add the feature files, exports and dependency (${language})`, () => {
      const result = generateThemePackage({ themeSpec: withFeatures({ math: true, editor: { syntax } }), metadata, language });
      const added = [...result.files.keys()].filter((p) => !generateThemePackage({ themeSpec: example, metadata, language }).files.has(p)).sort();
      expect(added).toEqual([
        "editor/index.d.ts", "editor/index.js", "editor/theme.css",
        "math/LICENSE-temml.txt", "math/Temml.woff2", "math/index.d.ts", "math/index.js", "math/temml-local.css", "math/theme.css",
      ]);
      const pkg = JSON.parse(result.files.get("package.json") as string);
      expect(pkg.dependencies).toEqual({ temml: "0.14.1" });
      expect(pkg.exports["./math"]).toEqual({ types: "./math/index.d.ts", import: "./math/index.js" });
      expect(pkg.exports["./editor"]).toEqual({ types: "./editor/index.d.ts", import: "./editor/index.js" });
      expect(pkg.files).toEqual(expect.arrayContaining(["math", "editor"]));
      expect(result.files.get("theme.json")).toContain('"features"');
      expect(result.provenance.files.map((f) => f.path)).toEqual(expect.arrayContaining(added));
      expect(result.files.get("README.md")).toMatch(/## Math[\s\S]*## Code editor/);
      if (language === "typescript") expect(result.files.get("src/index.ts")).toContain("features?: {");
    });
  }

  it("only adds what each feature needs", () => {
    const math = generateThemePackage({ themeSpec: withFeatures({ math: true }), metadata });
    expect([...math.files.keys()].some((p) => p.startsWith("editor/"))).toBe(false);
    const editor = generateThemePackage({ themeSpec: withFeatures({ editor: { syntax } }), metadata });
    expect([...editor.files.keys()].some((p) => p.startsWith("math/"))).toBe(false);
    expect(JSON.parse(editor.files.get("package.json") as string).dependencies).toBeUndefined();
  });

  it("scopes colors to Solar Sail's light and dark selectors", () => {
    const files = generateThemePackage({ themeSpec: withFeatures({ math: true, editor: { syntax } }), metadata }).files;
    const editorCss = files.get("editor/theme.css") as string;
    expect(editorCss).toMatch(/^:root \{[^}]*--tfos-editor-background: #fff8f0;/m);
    expect(editorCss).toMatch(/^\.dark, :root\[data-theme='dark'\] \{[^}]*--tfos-editor-background: #111318;/m);
    expect(editorCss).toContain("--tfos-editor-syntax-keyword: #8d3267;");
    const mathCss = files.get("math/theme.css") as string;
    expect(mathCss).toMatch(/^:root \{[^}]*--tfos-math-color: #262a33;/m);
    expect(mathCss).toMatch(/^\.dark, :root\[data-theme='dark'\] \{[^}]*--tfos-math-link-color: #69d3e4;/m);
  });

  it("ship a renderMath that renders MathML and throws on invalid TeX", async () => {
    const root = writePackage(generateThemePackage({ themeSpec: withFeatures({ math: true }), metadata }).files, "math-pkg");
    const { renderMath } = await import(pathToFileURL(join(root, "math/index.js")).href);
    expect(renderMath("x^2", { display: true })).toMatch(/^<math [^>]*display="block"/);
    expect(() => renderMath("\\frac{1")).toThrow();
  });

  it("ship an editorTheme that runs against real CodeMirror highlight tags", async () => {
    const root = writePackage(generateThemePackage({ themeSpec: withFeatures({ editor: { syntax } }), metadata }).files, "editor-pkg");
    const { editorTheme } = await import(pathToFileURL(join(root, "editor/index.js")).href);
    let specs: Array<{ tag: unknown[]; color: string }> = [];
    editorTheme({ EditorView: { theme: () => 0 }, HighlightStyle: { define: (s: typeof specs) => (specs = s) }, syntaxHighlighting: () => 0, tags });
    expect(specs.flatMap((s) => s.tag)).toContain(tags.keyword);
    expect(readFileSync(join(root, "editor/index.js"), "utf8")).toMatch(/^\/\/ Generated by Theme Forge Solar Sail/);
  });
});
