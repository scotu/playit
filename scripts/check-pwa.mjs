import { readFileSync, statSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import ts from 'typescript'

// Read the generated Workbox list without executing the service worker or
// relying on a particular minifier's whitespace, quote style or variable names.
const sw = ts.createSourceFile('sw.js', readFileSync('dist/sw.js', 'utf8'), ts.ScriptTarget.Latest)
const cached = new Set()
function visit(node) {
  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'precacheAndRoute'
  ) {
    const list = node.arguments[0]
    if (!list || !ts.isArrayLiteralExpression(list)) return
    for (const entry of list.elements) {
      if (!ts.isObjectLiteralExpression(entry)) continue
      const url = entry.properties.find((p) => ts.isPropertyAssignment(p) && p.name.text === 'url')
      if (url && ts.isStringLiteral(url.initializer)) cached.add(url.initializer.text)
    }
  }
  ts.forEachChild(node, visit)
}
visit(sw)

const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'))
const base = new URL(manifest.scope, 'https://app.test/')
const { document } = new JSDOM(readFileSync('dist/index.html', 'utf8'), { url: base }).window
const required = new Set(['index.html', 'manifest.webmanifest'])
for (const icon of manifest.icons) required.add(icon.src)
for (const element of document.querySelectorAll('script[src], link[href]')) {
  const url = element.src || element.href
  if (!url.startsWith(base.href)) throw new Error('dist/index.html: app asset outside manifest scope')
  required.add(url.slice(base.href.length))
}
for (const path of required) {
  if (!cached.has(path)) {
    throw new Error(`dist/sw.js: missing ${path} in precache. Check PWA paths and rerun npm run check.`)
  }
}
// A stale entry can break installation even if the shell itself is complete.
for (const path of cached) {
  if (path.split('/').includes('..') || !statSync(`dist/${path}`, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`dist/sw.js: no file for precache entry ${path}. Rebuild with npm run check.`)
  }
}
console.log(`Verified ${required.size} precached app shell files`)
