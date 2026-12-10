// Import a TypeScript module from plain Node (tests and scripts), by
// transpiling it and the relative modules it imports into a temp folder.
// Type-only imports vanish in the output; package imports must be real
// runtime dependencies of the module.

import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import ts from "typescript"

const RELATIVE = /(from\s+|import\s*\(\s*)"(\.{1,2}\/[^"]+)"/g

export async function importTs(entry) {
  const out = mkdtempSync(join(tmpdir(), "import-ts-"))
  const names = new Map()
  const nameOf = file => `${basename(file).replace(/\.tsx?$/, "")}-${createHash("md5").update(file).digest("hex").slice(0, 8)}.mjs`
  const visit = file => {
    if (names.has(file)) return names.get(file)
    const name = nameOf(file)
    names.set(file, name)
    const code = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: file,
    }).outputText.replace(RELATIVE, (_, lead, spec) => {
      const target = ["", ".ts", ".tsx", "/index.ts"].map(ext => resolve(dirname(file), spec + ext)).find(f => existsSync(f) && statSync(f).isFile())
      if (!target) throw new Error(`can't resolve ${spec} from ${file}`)
      return `${lead}"./${visit(target)}"`
    })
    writeFileSync(join(out, name), code)
    return name
  }
  return import(pathToFileURL(join(out, visit(resolve(entry)))).href)
}
