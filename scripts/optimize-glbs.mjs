#!/usr/bin/env node
/**
 * Batch GLB Asset Compression Pipeline (`scripts/optimize-glbs.mjs`)
 *
 * Compresses local `.glb` assets under `public/models/` using `@gltf-transform/core`,
 * `@gltf-transform/extensions`, and `@gltf-transform/functions`:
 * - Meshopt (default) or Draco geometry compression (`--codec=meshopt|draco`)
 * - Deduplicate, prune unused nodes/materials, weld vertices, quantize attributes
 * - Capped WebP textures:
 *     * 512px max for match players (`public/models/players/`)
 *     * 1024px max for arenas, stadiums, trophies & baked sets
 * - Safe non-destructive output to `public/models_optimized/` by default (never overwrites
 *   originals unless `--in-place` is explicitly supplied), printing a before/after size report.
 *
 * Usage (on Windows/local dev PC after `npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp`):
 *   node scripts/optimize-glbs.mjs
 *   node scripts/optimize-glbs.mjs --codec=meshopt --dir=public/models --out=public/models_optimized
 *   node scripts/optimize-glbs.mjs --dry-run
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const hit = args.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : fallback;
};
const hasFlag = (flag) => args.includes(flag);

const INPUT_DIR = path.resolve(process.cwd(), getArg('--dir', 'public/models'));
const IN_PLACE = hasFlag('--in-place');
const DRY_RUN = hasFlag('--dry-run');
const CODEC = getArg('--codec', 'meshopt'); // 'meshopt' | 'draco'
const OUTPUT_DIR = IN_PLACE
  ? INPUT_DIR
  : path.resolve(process.cwd(), getArg('--out', 'public/models_optimized'));

async function walkGlbFiles(dir) {
  const results = [];
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkGlbFiles(full)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
      results.push(full);
    }
  }
  return results;
}

function getTextureCapForPath(relPath) {
  const normalized = relPath.replace(/\\/g, '/').toLowerCase();
  if (normalized.includes('players/')) return 512;
  if (normalized.includes('crowd')) return 256;
  return 1024; // arenas, stadiums, trophies, baked scenes
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  const files = await walkGlbFiles(INPUT_DIR);
  if (files.length === 0) {
    console.log(`[optimize-glbs] No .glb files found under ${INPUT_DIR}`);
    return;
  }

  console.log(
    `[optimize-glbs] Found ${files.length} GLB file(s) in ${INPUT_DIR} (codec=${CODEC}, mode=${
      DRY_RUN ? 'dry-run' : IN_PLACE ? 'in-place' : `copy -> ${OUTPUT_DIR}`
    })`
  );

  if (DRY_RUN) {
    let totalBytes = 0;
    for (const file of files) {
      const stat = await fs.stat(file);
      totalBytes += stat.size;
      const rel = path.relative(INPUT_DIR, file);
      console.log(`  - ${rel} (${formatMB(stat.size)}, texCap=${getTextureCapForPath(rel)}px)`);
    }
    console.log(`[optimize-glbs] Total input size: ${formatMB(totalBytes)}`);
    return;
  }

  let core, extensions, functions, meshoptEncoder, sharpMod;
  try {
    core = await import('@gltf-transform/core');
    extensions = await import('@gltf-transform/extensions');
    functions = await import('@gltf-transform/functions');
    meshoptEncoder = await import('meshoptimizer').catch(() => null);
    sharpMod = await import('sharp').catch(() => null);
  } catch (err) {
    console.error(
      '[optimize-glbs] Missing optimization packages. Install them on your local machine first:\n' +
        '  npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp\n'
    );
    console.error(err?.message ?? err);
    process.exitCode = 1;
    return;
  }

  const io = new core.NodeIO().registerExtensions(extensions.ALL_EXTENSIONS);
  if (CODEC === 'meshopt' && meshoptEncoder?.MeshoptEncoder) {
    await meshoptEncoder.MeshoptEncoder.ready;
    io.registerDependencies({ 'meshopt.encoder': meshoptEncoder.MeshoptEncoder });
  }

  const report = [];
  let totalBefore = 0;
  let totalAfter = 0;

  for (const inputFile of files) {
    const rel = path.relative(INPUT_DIR, inputFile);
    const outFile = path.join(OUTPUT_DIR, rel);
    const maxTex = getTextureCapForPath(rel);
    const beforeBytes = (await fs.stat(inputFile)).size;
    totalBefore += beforeBytes;

    try {
      const doc = await io.read(inputFile);
      const normRel = rel.replace(/\\/g, '/').toLowerCase();
      const isPrecisionSensitive =
        normRel.includes('all_stadiums_and_arenas/') ||
        normRel.includes('stadiums/') ||
        normRel.includes('crowd') ||
        normRel.includes('players/');

      // Keep Float32 vertex precision on stadiums, arenas, crowds & rigged players:
      // 14-bit position quantization snaps millimeter-spaced pitch turf/lines onto the same Y plane
      // (causing black Z-fighting stripes) and distorts Int16 crowd/seat geometry!
      const transforms = [
        functions.dedup(),
        // Preserve TEXCOORD_0 on runtime-swapped screens (SponsorWall, HeaderLED, StageLED, Scoreboards)
        functions.prune({ keepAttributes: true }),
      ];

      if (!isPrecisionSensitive) {
        transforms.push(functions.weld({ tolerance: 0.0001 }));
      }

      if (sharpMod?.default && typeof functions.textureCompress === 'function') {
        transforms.push(
          functions.textureCompress({
            encoder: sharpMod.default,
            targetFormat: 'webp',
            resize: [maxTex, maxTex],
            quality: maxTex <= 512 ? 80 : 84,
          })
        );
      }

      // Only apply lossy geometry codecs (Meshopt/Draco) to static props (e.g., trophies, baked sets)
      if (!isPrecisionSensitive) {
        if (CODEC === 'draco' && typeof functions.draco === 'function') {
          transforms.push(functions.draco());
        } else if (meshoptEncoder?.MeshoptEncoder && typeof functions.meshopt === 'function') {
          transforms.push(
            functions.meshopt({
              encoder: meshoptEncoder.MeshoptEncoder,
              level: 'medium',
            })
          );
        }
      }

      await doc.transform(...transforms);
      await fs.mkdir(path.dirname(outFile), { recursive: true });
      await io.write(outFile, doc);

      const afterBytes = (await fs.stat(outFile)).size;
      totalAfter += afterBytes;
      const savedPct = beforeBytes > 0 ? ((1 - afterBytes / beforeBytes) * 100).toFixed(1) : '0.0';
      report.push({
        file: rel.replace(/\\/g, '/'),
        texCap: `${maxTex}px`,
        before: formatMB(beforeBytes),
        after: formatMB(afterBytes),
        saved: `${savedPct}%`,
      });
    } catch (err) {
      totalAfter += beforeBytes;
      report.push({
        file: rel.replace(/\\/g, '/'),
        texCap: `${maxTex}px`,
        before: formatMB(beforeBytes),
        after: 'SKIPPED',
        saved: String(err?.message ?? 'error').slice(0, 32),
      });
    }
  }

  console.table(report);
  const totalSavedPct = totalBefore > 0 ? ((1 - totalAfter / totalBefore) * 100).toFixed(1) : '0.0';
  console.log(
    `[optimize-glbs] Summary: ${formatMB(totalBefore)} -> ${formatMB(totalAfter)} (${totalSavedPct}% saved).`
  );
  if (!IN_PLACE) {
    console.log(
      `[optimize-glbs] Originals untouched. Review ${OUTPUT_DIR}, then copy verified files into public/models/.`
    );
  }
}

void main();
