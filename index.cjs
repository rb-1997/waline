// ESM-compat shim for @waline/vercel@1.43.x on Vercel serverless.
//
// Vercel's Node runtime disables require(esm) (--no-experimental-require-module),
// but @waline/vercel@1.43.x and its dependency tree synchronously require()
// ESM-only modules (@mdit/plugin-emoji, @exodus/bytes/*, parse5, nodemailer,
// @waline/core, ...), crashing every cold start with ERR_REQUIRE_ESM.
//
// Strategy: preload every statically-known ESM require with dynamic import()
// BEFORE any CJS module loads (Phase 1), then boot with a single clean require
// pass (Phase 2). Preloading must come first because interleaving ESM evaluation
// with partially-loaded CJS modules corrupts jsdom's circular requires
// ("interfaces.getInterfaceWrapper is not a function"). A require() hook serves
// the preloaded ESM namespaces to synchronous require() calls, which is
// behaviourally identical to native require(esm).
const Module = require('module');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const WALINE_PKG = require.resolve('@waline/vercel/package.json');
// walk up from the package dir to the actual node_modules root
// (scoped packages like @waline/vercel need more than one '..')
let NM = path.dirname(WALINE_PKG);
while (path.basename(NM) !== 'node_modules' && path.dirname(NM) !== NM) {
  NM = path.dirname(NM);
}

// [request, parentFile-relative-to-node_modules] pairs found by statically
// scanning the @waline/vercel@1.43.4 dependency tree for CJS require() calls
// targeting ESM-only packages.
const PAIRS = [["@asamuzakjp/css-color", "jsdom/lib/jsdom/living/css/helpers/css-values.js"], ["@asamuzakjp/dom-selector", "jsdom/lib/jsdom/living/nodes/Document-impl.js"], ["@bramus/specificity", "jsdom/lib/jsdom/living/css/helpers/computed-style.js"], ["@exodus/bytes/base64.js", "jsdom/lib/jsdom/browser/resources/jsdom-dispatcher.js"], ["@exodus/bytes/base64.js", "jsdom/lib/jsdom/living/file-api/FileReader-impl.js"], ["@exodus/bytes/encoding-lite.js", "html-encoding-sniffer/lib/html-encoding-sniffer.js"], ["@exodus/bytes/encoding.js", "data-urls/node_modules/whatwg-url/lib/url-state-machine.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/api.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/css/helpers/stylesheets.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/encoding/TextDecoder-impl.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/encoding/TextEncoder-impl.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/file-api/FileReader-impl.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/nodes/HTMLFrameElement-impl.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/nodes/HTMLScriptElement-impl.js"], ["@exodus/bytes/encoding.js", "jsdom/lib/jsdom/living/xhr/XMLHttpRequest-impl.js"], ["@exodus/bytes/encoding.js", "whatwg-url/lib/url-state-machine.js"], ["@exodus/bytes/whatwg.js", "data-urls/node_modules/whatwg-url/lib/url-state-machine.js"], ["@exodus/bytes/whatwg.js", "whatwg-url/lib/url-state-machine.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/PUA.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/accents-b-i.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/accents.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/arabic.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/arrows.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/braille-d.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/braille.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/calligraphic.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/cherokee.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/cyrillic-ss.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/cyrillic.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/devanagari.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/double-struck.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/fraktur.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/greek-ss.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/greek.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/hebrew.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/latin-b.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/latin-bi.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/latin-i.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/latin.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/marrows.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/math.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/monospace-ex.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/monospace-l.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/monospace.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/mshapes.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/phonetics-ss.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/phonetics.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif-b.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif-bi.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif-ex.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif-i.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif-r.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/sans-serif.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/script.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/shapes.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/symbols-b-i.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/symbols.js"], ["@mathjax/src/cjs/output/chtml/DynamicFonts.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/variants.js"], ["@mathjax/src/cjs/output/chtml/FontData.js", "@mathjax/mathjax-newcm-font/cjs/chtml.js"], ["@mathjax/src/cjs/output/chtml/FontData.js", "@mathjax/mathjax-tex-font/cjs/chtml.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/chtml/delimiters.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/accents.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/arrows.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/chtml/dynamic/symbols.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/svg/delimiters.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/svg/dynamic/accents.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/svg/dynamic/arrows.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-newcm-font/cjs/svg/dynamic/symbols.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-tex-font/cjs/chtml/delimiters.js"], ["@mathjax/src/cjs/output/common/Direction.js", "@mathjax/mathjax-tex-font/cjs/svg/delimiters.js"], ["@mathjax/src/cjs/output/common/FontData.js", "@mathjax/mathjax-newcm-font/cjs/common.js"], ["@mathjax/src/cjs/output/common/FontData.js", "@mathjax/mathjax-tex-font/cjs/common.js"], ["@mathjax/src/cjs/output/svg/FontData.js", "@mathjax/mathjax-newcm-font/cjs/svg.js"], ["@mathjax/src/cjs/output/svg/FontData.js", "@mathjax/mathjax-tex-font/cjs/svg.js"], ["@mdit/plugin-emoji", "@waline/vercel/src/service/markdown/index.js"], ["@waline/core", "@waline/vercel/src/controller/rest.js"], ["@waline/core", "@waline/vercel/src/service/core.js"], ["balanced-match", "brace-expansion/index.js"], ["balanced-match", "rimraf/node_modules/brace-expansion/dist/commonjs/index.js"], ["bcryptjs", "phpass/lib/passwordhash.js"], ["brace-expansion", "minimatch/minimatch.js"], ["brace-expansion", "rimraf/node_modules/minimatch/dist/commonjs/index.js"], ["commander", "katex/cli.js"], ["css-tree", "jsdom/lib/jsdom/living/css/helpers/patched-csstree.js"], ["flatted", "log4js/lib/LoggingEvent.js"], ["glob", "ajv/scripts/compile-dots.js"], ["glob", "protobufjs/cli/pbjs.js"], ["glob", "rimraf/dist/commonjs/index.js"], ["long", "bytebuffer/dist/bytebuffer-dataview.js"], ["long", "bytebuffer/dist/bytebuffer-dataview.min.js"], ["long", "bytebuffer/dist/bytebuffer-node.js"], ["long", "bytebuffer/dist/bytebuffer.js"], ["long", "bytebuffer/dist/bytebuffer.min.js"], ["long", "bytebuffer/src/wrap-node.js"], ["long", "bytebuffer/src/wrap.js"], ["long", "leancloud-storage/dist/av-live-query-core.js"], ["long", "leancloud-storage/dist/av-live-query-weapp.js"], ["long", "leancloud-storage/dist/av-live-query.js"], ["long", "long/externs/long.js"], ["long", "think-model-mysql2/node_modules/mysql/lib/packets/packet.js"], ["lru-cache", "jsdom/lib/jsdom/living/css/helpers/css-values.js"], ["lru-cache", "path-scurry/dist/commonjs/index.js"], ["minimatch", "glob/common.js"], ["minimatch", "glob/glob.js"], ["minimatch", "glob/sync.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/glob.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/has-magic.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/ignore.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/index.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/pattern.js"], ["minimatch", "rimraf/node_modules/glob/dist/commonjs/processor.js"], ["minipass", "path-scurry/dist/commonjs/index.js"], ["minipass", "rimraf/node_modules/glob/dist/commonjs/walker.js"], ["nodemailer", "@waline/vercel/src/service/notify.js"], ["parse5", "jsdom/lib/jsdom/browser/parser/html.js"], ["parse5", "jsdom/lib/jsdom/living/domparsing/serialization.js"], ["parse5", "parse5/dist/index.js"], ["parse5", "parse5/dist/serializer/index.js"], ["path-scurry", "rimraf/node_modules/glob/dist/commonjs/glob.js"], ["psl", "request/node_modules/tough-cookie/lib/pubsuffix-psl.js"], ["rimraf", "tar-fs/test/index.js"], ["tough-cookie", "jsdom/lib/api.js"], ["tough-cookie", "jsdom/lib/jsdom/living/nodes/Document-impl.js"], ["tough-cookie", "jsdom/lib/jsdom/living/xhr/XMLHttpRequest-impl.js"], ["tough-cookie", "request/lib/cookies.js"]];

const esmCache = new Map(); // key: request + '\n' + parentFile -> ESM namespace
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const pf = parent && parent.filename;
  const key = request + '\n' + (pf || '');
  if (esmCache.has(key)) return esmCache.get(key);
  try {
    return origLoad.call(this, request, parent, isMain);
  } catch (e) {
    // tag only the innermost failure: the same error object propagates up
    // through every parent require(), which must NOT overwrite the tag
    if (e && e.code === 'ERR_REQUIRE_ESM' && !e.__esmRequest) {
      e.__esmRequest = request;
      e.__esmParentFile = pf;
    }
    throw e;
  }
};

function isEsmFile(resolved) {
  if (resolved.endsWith('.mjs')) return true;
  if (resolved.endsWith('.cjs')) return false;
  let dir = path.dirname(resolved);
  for (let i = 0; i < 10; i++) {
    const pj = path.join(dir, 'package.json');
    if (fs.existsSync(pj)) {
      try {
        const t = JSON.parse(fs.readFileSync(pj, 'utf8')).type;
        if (t) return t === 'module';
      } catch (e) { /* ignore */ }
    }
    const nd = path.dirname(dir);
    if (nd === dir) break;
    dir = nd;
  }
  return false;
}

async function preloadEsm(request, parentFile) {
  const resolved = Module.createRequire(parentFile).resolve(request);
  if (!isEsmFile(resolved)) return null; // CJS copy: native require() handles it
  const mod = await import(pathToFileURL(resolved).href);
  esmCache.set(request + '\n' + parentFile, mod);
  return mod;
}

const phase1Stats = { total: 0, cached: 0, failed: [] };
let phase1Promise = null;
function phase1() {
  if (!phase1Promise) {
    phase1Promise = (async () => {
      // Phase 1: preload all known ESM modules before any CJS loading.
      // Repeat rounds until no progress: a preload can fail while one of its
      // own transitive ESM deps is not preloaded yet.
      // resolved file -> ESM namespace (dedups the dynamic import(); the
      // ESM loader itself also caches by URL). Every (request, parentFile)
      // pair still gets its own hook cache entry below.
      const modByResolved = new Map();
      phase1Stats.total = PAIRS.length;
      let pending = PAIRS.slice();
      for (let round = 0; round < 10 && pending.length; round++) {
        const failed = [];
        for (const [request, parentRel] of pending) {
          const parentFile = path.join(NM, parentRel);
          let resolved = null;
          try {
            resolved = Module.createRequire(parentFile).resolve(request);
          } catch (e) { continue; } // unresolvable here: leave to on-demand
          try {
            if (!modByResolved.has(resolved)) {
              modByResolved.set(resolved, await preloadEsm(request, parentFile));
            }
            const mod = modByResolved.get(resolved);
            // null means it's actually CJS: native require() handles it
            if (mod) {
              esmCache.set(request + '\n' + parentFile, mod);
              phase1Stats.cached++;
            }
          } catch (e) {
            failed.push([request, parentRel]);
          }
        }
        pending = failed;
        if (!pending.length) break;
      }
      if (pending.length) {
        phase1Stats.failed = pending.map(([r, p]) => r + ' <- ' + p);
        console.error('[esm-shim] could not preload: ' + phase1Stats.failed.join(', '));
      }
      return phase1Stats;
    })();
  }
  return phase1Promise;
}
let bootPromise = null;
function boot() {
  if (!bootPromise) {
    bootPromise = (async () => {
      await phase1();
      // Phase 2: single clean boot; on-demand fallback for anything missed.
      let lastErr = null;
      for (let i = 0; i < 10; i++) {
        try {
          const Application = require('@waline/vercel');
          return Application({
            plugins: [],
            async postSave(comment) {
              // do what ever you want after comment saved
            },
          });
        } catch (e) {
          if (e && e.code === 'ERR_REQUIRE_ESM' && e.__esmRequest) {
            console.error('[esm-shim] on-demand preload:', e.__esmRequest);
            await preloadEsm(e.__esmRequest, e.__esmParentFile);
            lastErr = e;
            continue;
          }
          throw e;
        }
      }
      throw lastErr || new Error('[esm-shim] boot loop exhausted');
    })();
  }
  return bootPromise;
}

module.exports = (req, res) => {
  boot().then(
    (handler) => {
      try {
        const r = handler(req, res);
        if (r && typeof r.catch === 'function') {
          r.catch((e) => {
            console.error('[waline] async handler error:', e);
            if (!res.headersSent) { res.statusCode = 500; res.end('Internal Server Error'); }
          });
        }
      } catch (e) {
        console.error('[waline] sync handler error:', e);
        if (!res.headersSent) { res.statusCode = 500; res.end('Internal Server Error'); }
      }
    },
    (e) => {
      console.error('[waline] boot failed:', e);
      res.statusCode = 500;
      res.setHeader('content-type', 'text/plain');
      res.end('Waline failed to start:\n' + ((e && e.stack) || String(e)));
    }
  );
};
