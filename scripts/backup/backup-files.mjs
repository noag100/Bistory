// Weekly backup of the uploaded FILES → Google Drive, encrypted.
//
// The daily backup.mjs (skill backup-and-keep-alive) saves the TABLES only. The files
// themselves live in Supabase Storage buckets and/or a Cloudflare R2 bucket, which that
// backup never touches: if a bucket is emptied, the files are simply gone. This script
// downloads every object, zips them, ENCRYPTS the zip and uploads ONE file:
//
//   <prefix>-files_<date>.zip.enc
//     (decrypted:) ├── manifest.json          – provider/bucket/path/size/mime per object
//                  ├── supabase/<bucket>/…    – Supabase Storage, original keys verbatim
//                  └── r2/<bucket>/…          – Cloudflare R2, original keys verbatim
//
// ⚠ Encryption is MANDATORY, exactly like the daily backup: same BACKUP_ENCRYPTION_KEY,
// same openssl parameters, so the same verify-backup.sh / openssl one-liner opens it.
// No unencrypted fallback.
//
// ⚠ A SEPARATE Drive folder, never GDRIVE_FOLDER_ID: the daily backup's cleanup deletes
// EVERYTHING older than 14 days in its folder, whatever the name. The archives go to
// "גיבוי קבצים - <prefix>" in the root of the Drive (found or created here), or to
// GDRIVE_FILES_FOLDER_ID when set. Guard: not the daily folder, and not inside it.
//
// ⚠ WEEKLY AND NOT DAILY: every run re-downloads all the Supabase files, and that counts
// against the Supabase egress quota (5GB a month on the Free plan). STORAGE_MAX_MB stops
// the run loudly before it eats the quota. R2 egress is free.
//
// Listing uses the Storage REST API with the service_role key (no DB password, like the
// daily backup): GET /storage/v1/bucket, then POST /storage/v1/object/list/<bucket>,
// folder by folder. R2 is listed and read with AWS Signature V4, signed here with
// node:crypto (the same math as supabase/functions/_shared/r2.ts — checked by
// verify-r2-signature.mjs). No npm install: Node built-ins, `zip` and `openssl` only.
//
// Required env:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN
//   GDRIVE_FOLDER_ID          – the DAILY backup folder, only for the "not the same folder" guard
//   BACKUP_ENCRYPTION_KEY     – the same key as the daily backup
// Optional env:
//   BACKUP_PREFIX             – default "project-backup" (same value as backup.yml)
//   GDRIVE_FILES_FOLDER_ID    – a folder of its own for the archives
//   FILES_RETENTION_DAYS      – default 60
//   STORAGE_MAX_MB            – stop above this Supabase total, default 500
//   R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET (+ R2_JURISDICTION,
//   R2_PUBLIC_BUCKET, R2_PUBLIC_JURISDICTION) – back up R2 too (a READ-ONLY token is enough)
//   R2_BACKUP_MAX_MB          – skip the R2 part above this R2 total (run ends red), default 1024

import { spawnSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rm, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";

const env = process.env;
const BACKUP_PREFIX = env.BACKUP_PREFIX || "project-backup";
const RETENTION_DAYS = env.FILES_RETENTION_DAYS || "60";
const STORAGE_MAX_MB = env.STORAGE_MAX_MB || "500";
const R2_BACKUP_MAX_MB = env.R2_BACKUP_MAX_MB || "1024";
const R2_WARN_BYTES = 8 * 1024 ** 3; // 8GB: warn well before the 10GB free tier
const DOWNLOAD_CONCURRENCY = 6;

export const log = (...a) => console.log(new Date().toISOString(), ...a);

// Trimmed on purpose (see backup.mjs): `-pass env:` takes the value verbatim, the manual
// decrypt prompt strips the newline. Trimming makes both paths agree.
const encryptionKey = () => (env.BACKUP_ENCRYPTION_KEY ?? "").trim();

function requireEnv() {
  const missing = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REFRESH_TOKEN",
    "GDRIVE_FOLDER_ID",
    "BACKUP_ENCRYPTION_KEY",
  ].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`Missing required env vars: ${missing.join(", ")}`);
    process.exit(1);
  }
  if (!encryptionKey()) {
    console.error("BACKUP_ENCRYPTION_KEY is empty after trimming whitespace");
    process.exit(1);
  }
}

// Object keys are app-generated, but this archive is extracted on someone's machine
// later — never let a key escape the staging directory.
export function isSafeKey(key) {
  if (!key || key.startsWith("/") || key.startsWith("\\")) return false;
  if (/^[a-zA-Z]:/.test(key)) return false;
  return !key.split(/[/\\]/).includes("..");
}

// ---- Supabase Storage (REST, service_role) ---------------------------------

const supabaseUrl = () => (env.SUPABASE_URL ?? "").replace(/\/+$/, "");
const storageHeaders = () => ({
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
});

async function listBuckets() {
  const res = await fetch(`${supabaseUrl()}/storage/v1/bucket`, { headers: storageHeaders() });
  if (!res.ok) throw new Error(`List buckets failed: ${res.status} ${await res.text()}`);
  return (await res.json()).map((b) => b.id);
}

// One folder level per call; entries with id === null are folders.
async function listFolder(bucket, prefix) {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const res = await fetch(
      `${supabaseUrl()}/storage/v1/object/list/${encodeURIComponent(bucket)}`,
      {
        method: "POST",
        headers: { ...storageHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix,
          limit: 100,
          offset,
          sortBy: { column: "name", order: "asc" },
        }),
      },
    );
    if (!res.ok) throw new Error(`List ${bucket}/${prefix} failed: ${res.status} ${await res.text()}`);
    const page = await res.json();
    out.push(...page);
    if (page.length < 100) return out;
  }
}

async function listSupabaseObjects() {
  const objects = [];
  for (const bucket of await listBuckets()) {
    const queue = [""];
    while (queue.length) {
      const prefix = queue.shift();
      for (const entry of await listFolder(bucket, prefix)) {
        const name = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null || entry.id === undefined) {
          queue.push(name);
          continue;
        }
        // Supabase keeps a placeholder in "empty" folders made in the dashboard.
        if (entry.name === ".emptyFolderPlaceholder") continue;
        objects.push({
          bucket,
          name,
          size: Number(entry.metadata?.size ?? 0),
          mimetype: entry.metadata?.mimetype ?? null,
          created_at: entry.created_at ?? null,
        });
      }
    }
  }
  return objects;
}

async function downloadSupabaseObject(obj, stageDir) {
  const url =
    `${supabaseUrl()}/storage/v1/object/` +
    `${encodeURIComponent(obj.bucket)}/` +
    obj.name.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(url, { headers: storageHeaders() });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${res.statusText}`);
  const dest = path.join(stageDir, "supabase", obj.bucket, obj.name);
  await mkdir(path.dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

// ---- Cloudflare R2 (S3 API, AWS Signature V4 with node:crypto) --------------
// The same math as supabase/functions/_shared/r2.ts (Web Crypto there). Exported for
// verify-r2-signature.mjs, which checks both give the same signature.

const REGION = "auto";
const SERVICE = "s3";
const sha256Hex = (b) => createHash("sha256").update(b).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

export function r2Host(cfg) {
  const j = cfg.jurisdiction ? `.${cfg.jurisdiction}` : "";
  return `${cfg.accountId}${j}.r2.cloudflarestorage.com`;
}

function uriEncode(value) {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function canonicalUriFor(bucket, key) {
  return key === ""
    ? `/${uriEncode(bucket)}`
    : `/${uriEncode(bucket)}/${key.split("/").map(uriEncode).join("/")}`;
}

/** Headers for a signed request without a body (GET / HEAD / LIST). */
export function r2SignedHeaders(cfg, method, key, query = {}, now = new Date()) {
  const full = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const short = full.slice(0, 8);
  const host = r2Host(cfg);
  const canonicalUri = canonicalUriFor(cfg.bucket, key);
  const scope = `${short}/${REGION}/${SERVICE}/aws4_request`;
  const payloadHash = sha256Hex("");
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(query[k])}`)
    .join("&");

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${full}\n`,
    "host;x-amz-content-sha256;x-amz-date",
    payloadHash,
  ].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", full, scope, sha256Hex(canonicalRequest)].join("\n");

  let k = hmac(`AWS4${cfg.secretAccessKey}`, short);
  for (const part of [REGION, SERVICE, "aws4_request"]) k = hmac(k, part);
  const signature = hmac(k, stringToSign).toString("hex");

  return {
    url: `https://${host}${canonicalUri}${canonicalQuery ? `?${canonicalQuery}` : ""}`,
    canonicalRequest,
    signature,
    headers: {
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": full,
      Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
  };
}

async function r2Fetch(cfg, method, key, query) {
  const s = r2SignedHeaders(cfg, method, key, query);
  return fetch(s.url, { method, headers: s.headers });
}

function xmlUnescape(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, ent) => {
    const e = ent.toLowerCase();
    if (e === "amp") return "&";
    if (e === "lt") return "<";
    if (e === "gt") return ">";
    if (e === "quot") return '"';
    if (e === "apos") return "'";
    const code = e.startsWith("#x") ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : m;
  });
}

const tagText = (block, tag) => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(block)?.[1] ?? null;

/** One ListObjectsV2 page → { objects: [{ key, size, lastModified }], truncated, nextToken }. */
export function parseListObjectsV2(xml) {
  const objects = [];
  for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = tagText(m[1], "Key");
    if (key === null) continue;
    const size = Number(tagText(m[1], "Size"));
    objects.push({
      key: xmlUnescape(key),
      size: Number.isFinite(size) && size >= 0 ? size : 0,
      lastModified: tagText(m[1], "LastModified"),
    });
  }
  const token = tagText(xml, "NextContinuationToken");
  return {
    objects,
    truncated: /<IsTruncated>\s*true\s*<\/IsTruncated>/i.test(xml),
    nextToken: token === null ? null : xmlUnescape(token),
  };
}

/** R2 buckets to back up, or null when R2 is not configured at all. */
function r2Configs() {
  const names = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"];
  const read = (n) => String(env[n] ?? "").trim();
  const anyBucket = read("R2_BUCKET") || read("R2_PUBLIC_BUCKET");
  const missing = names.filter((n) => !read(n));
  if (missing.length === names.length && !anyBucket) return null;
  if (!anyBucket) missing.push("R2_BUCKET or R2_PUBLIC_BUCKET");
  if (missing.length) throw new Error(`R2 is only partly configured (missing: ${missing.join(", ")})`);
  const jurisdiction = (n) => {
    const j = read(n).toLowerCase();
    return j === "" || j === "default" ? null : j;
  };
  const base = {
    accountId: read("R2_ACCOUNT_ID").toLowerCase(),
    accessKeyId: read("R2_ACCESS_KEY_ID"),
    secretAccessKey: read("R2_SECRET_ACCESS_KEY"),
  };
  return [
    { ...base, bucket: read("R2_BUCKET"), jurisdiction: jurisdiction("R2_JURISDICTION") },
    { ...base, bucket: read("R2_PUBLIC_BUCKET"), jurisdiction: jurisdiction("R2_PUBLIC_JURISDICTION") },
  ].filter((c) => c.bucket);
}

async function listR2Bucket(cfg) {
  const objects = [];
  let token = null;
  for (;;) {
    const query = { "list-type": "2", "max-keys": "1000" };
    if (token) query["continuation-token"] = token;
    const res = await r2Fetch(cfg, "GET", "", query);
    if (!res.ok) throw new Error(`R2 LIST ${cfg.bucket}: ${res.status} ${await res.text()}`);
    const page = parseListObjectsV2(await res.text());
    objects.push(...page.objects.map((o) => ({ ...o, bucket: cfg.bucket, cfg })));
    if (!page.truncated || !page.nextToken) return objects;
    token = page.nextToken;
  }
}

async function downloadR2Object(obj, stageDir) {
  const res = await r2Fetch(obj.cfg, "GET", obj.key);
  if (!res.ok || !res.body) throw new Error(`${res.status}`);
  const dest = path.join(stageDir, "r2", obj.bucket, obj.key);
  await mkdir(path.dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

// Bounded pool: serial is slow for hundreds of files, unbounded hits the APIs too hard.
async function downloadAll(objects, download, label) {
  const failures = [];
  let done = 0;
  let next = 0;
  async function worker() {
    for (;;) {
      const i = next++;
      if (i >= objects.length) return;
      try {
        await download(objects[i]);
      } catch (err) {
        const l = label(objects[i]);
        failures.push({ ...l, error: String(err.message ?? err) });
        log(`  WARN download failed: ${l.bucket}/${l.name} — ${err.message ?? err}`);
      }
      done++;
      if (done % 50 === 0) log(`  …${done}/${objects.length}`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, objects.length) }, worker));
  return failures;
}

// ---- zip + encrypt -----------------------------------------------------------

function zipDirectory(stageDir, outPath) {
  // The system `zip` (ubuntu-latest ships it) — no npm dependency.
  const probe = spawnSync("zip", ["-v"], { stdio: "ignore" });
  if (probe.error) throw new Error("`zip` is not available on PATH — run this in GitHub Actions.");
  // -1: the files are mostly already-compressed images/PDF. The win is one file, not ratio.
  const res = spawnSync("zip", ["-r", "-q", "-1", outPath, "."], { cwd: stageDir });
  if (res.status !== 0) {
    throw new Error(`zip failed (exit ${res.status}): ${res.stderr ? res.stderr.toString() : ""}`);
  }
}

// Same parameters as backup.mjs, so the same key and the same command open both.
async function encryptFile(inPath) {
  const outPath = `${inPath}.enc`;
  const res = spawnSync(
    "openssl",
    ["enc", "-aes-256-cbc", "-pbkdf2", "-iter", "600000", "-salt",
     "-in", inPath, "-out", outPath, "-pass", "env:BACKUP_ENCRYPTION_KEY"],
    { env: { ...env, BACKUP_ENCRYPTION_KEY: encryptionKey() } },
  );
  if (res.status !== 0) {
    throw new Error(`openssl enc failed (exit ${res.status}): ${res.stderr ? res.stderr.toString() : ""}`);
  }
  await unlink(inPath); // the plaintext goes the moment the ciphertext exists
  log(`Encrypted → ${path.basename(outPath)} (${((await stat(outPath)).size / 1048576).toFixed(1)}MB)`);
  return outPath;
}

// ---- Google Drive (REST, drive.file scope) ------------------------------------

async function getAccessToken() {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`Token refresh failed: ${res.status} ${await res.text()}`);
  return (await res.json()).access_token;
}

async function driveJson(token, url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  if (!res.ok) throw new Error(`Drive ${res.status}: ${await res.text()}`);
  return res.json();
}

async function assertNotDailyFolder(token, folderId) {
  if (folderId === env.GDRIVE_FOLDER_ID) {
    throw new Error(
      "The files folder is the daily backup folder. Its 14-day cleanup would delete the " +
        "file archives. Point GDRIVE_FILES_FOLDER_ID at a separate folder.",
    );
  }
  const meta = await driveJson(
    token,
    `https://www.googleapis.com/drive/v3/files/${folderId}?fields=id,name,parents,trashed`,
  );
  if (meta.trashed) throw new Error(`The files folder (${folderId}) is in the Drive trash.`);
  if ((meta.parents ?? []).includes(env.GDRIVE_FOLDER_ID)) {
    throw new Error(
      `The files folder (${meta.name}) sits inside the daily backup folder, whose cleanup ` +
        "deletes everything in it. Move it out.",
    );
  }
  return folderId;
}

async function resolveFilesFolder(token) {
  if (env.GDRIVE_FILES_FOLDER_ID) return assertNotDailyFolder(token, env.GDRIVE_FILES_FOLDER_ID);

  const name = `גיבוי קבצים - ${BACKUP_PREFIX}`;
  const q = [
    `name = '${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`,
    "mimeType = 'application/vnd.google-apps.folder'",
    "'root' in parents",
    "trashed = false",
  ].join(" and ");
  // drive.file scope: only folders THIS app created are listed.
  const { files = [] } = await driveJson(
    token,
    "https://www.googleapis.com/drive/v3/files?" +
      new URLSearchParams({ q, fields: "files(id,name)", pageSize: "10" }),
  );
  // Two folders with the same name: picking one at random splits the backup in two.
  if (files.length > 1) {
    throw new Error(`Found ${files.length} folders named "${name}". Keep one, or set GDRIVE_FILES_FOLDER_ID.`);
  }
  if (files.length === 1) {
    log(`Files folder: ${files[0].name} (${files[0].id})`);
    return assertNotDailyFolder(token, files[0].id);
  }
  const created = await driveJson(token, "https://www.googleapis.com/drive/v3/files?fields=id,name", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: ["root"] }),
  });
  log(`Files folder created: ${created.name} (${created.id})`);
  return assertNotDailyFolder(token, created.id);
}

// Above this, a single multipart POST buffers the whole file and one blip restarts it.
const RESUMABLE_THRESHOLD = 32 * 1024 * 1024;
const RESUMABLE_CHUNK = 8 * 1024 * 1024; // a multiple of 256KB

async function uploadFile(token, filePath, folderId) {
  const size = (await stat(filePath)).size;
  const name = path.basename(filePath);
  const mimeType = "application/octet-stream";

  if (size < RESUMABLE_THRESHOLD) {
    const data = await readFile(filePath);
    const boundary = "===============boundary" + Date.now();
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
          JSON.stringify({ name, parents: [folderId] }) +
          `\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      ),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const res = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
        body,
      },
    );
    if (!res.ok) throw new Error(`Upload failed for ${name}: ${res.status} ${await res.text()}`);
    const json = await res.json();
    log(`Uploaded ${json.name} (id ${json.id})`);
    return;
  }

  const init = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": mimeType,
        "X-Upload-Content-Length": String(size),
      },
      body: JSON.stringify({ name, parents: [folderId] }),
    },
  );
  if (!init.ok) throw new Error(`Resumable init failed for ${name}: ${init.status} ${await init.text()}`);
  const sessionUrl = init.headers.get("location");
  if (!sessionUrl) throw new Error(`Resumable init returned no session URL for ${name}`);

  log(`Uploading ${name} (${(size / 1048576).toFixed(1)}MB) in chunks…`);
  let offset = 0;
  for await (const chunk of createReadStream(filePath, { highWaterMark: RESUMABLE_CHUNK })) {
    const end = offset + chunk.length - 1;
    const res = await fetch(sessionUrl, {
      method: "PUT",
      headers: { "Content-Length": String(chunk.length), "Content-Range": `bytes ${offset}-${end}/${size}` },
      body: chunk,
    });
    if (res.status === 308) {
      offset = end + 1;
      continue;
    }
    if (res.ok) {
      const json = await res.json();
      log(`Uploaded ${json.name} (id ${json.id})`);
      return;
    }
    throw new Error(`Chunk upload failed at ${offset}: ${res.status} ${await res.text()}`);
  }
  throw new Error(`Upload of ${name} ended without a final response`);
}

/** Delete archives older than the retention — ONLY files whose name starts with namePrefix. */
async function deleteOldArchives(token, folderId, namePrefix) {
  const n = parseInt(RETENTION_DAYS, 10);
  if (!Number.isFinite(n) || n <= 0) {
    log("FILES_RETENTION_DAYS not positive — skipping cleanup");
    return;
  }
  const cutoff = new Date(Date.now() - n * 86400_000).toISOString();
  const q = [`'${folderId}' in parents`, `createdTime < '${cutoff}'`, "trashed = false"].join(" and ");
  const { files = [] } = await driveJson(
    token,
    "https://www.googleapis.com/drive/v3/files?" +
      new URLSearchParams({ q, fields: "files(id,name,createdTime)", pageSize: "1000" }),
  );
  // Matched locally with startsWith: Drive's `name contains` is token-based, not a prefix match.
  const mine = files.filter((f) => typeof f.name === "string" && f.name.startsWith(namePrefix));
  log(`Cleanup (${namePrefix}*): ${mine.length} file(s) older than ${n} days`);
  for (const f of mine) {
    const del = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (del.ok || del.status === 204) log(`  deleted ${f.name} (${f.createdTime})`);
    else log(`  WARN failed to delete ${f.name}: ${del.status}`);
  }
}

// ---- main ----------------------------------------------------------------------

async function main() {
  requireEnv();
  const stamp = new Date().toISOString().slice(0, 10);
  const namePrefix = `${BACKUP_PREFIX}-files_`;
  const zipPath = path.join(tmpdir(), `${namePrefix}${stamp}.zip`);
  const stageDir = path.join(tmpdir(), `files-backup-${stamp}`);

  log(`Listing Supabase Storage at ${supabaseUrl()}…`);
  let objects = await listSupabaseObjects();
  const unsafe = objects.filter((o) => !isSafeKey(o.name));
  if (unsafe.length) {
    log(`WARN skipping ${unsafe.length} object(s) with unsafe keys`);
    objects = objects.filter((o) => isSafeKey(o.name));
  }

  // R2 is OPTIONAL. When it fails (bad token, missing R2_JURISDICTION, the cap) the
  // Supabase files are still archived, the failure goes into manifest.json, and the run
  // ends with exit code 1 so the workflow shows red.
  let r2Objects = [];
  let r2Status = { status: "not_configured" };
  const failR2 = (stage, err) => {
    r2Status = { status: "failed", stage, error: String(err?.message ?? err) };
    log(`ERROR R2 part skipped (${stage}): ${r2Status.error} — backing up Supabase only`);
    process.exitCode = 1;
    r2Objects = [];
  };
  try {
    const configs = r2Configs();
    if (configs) {
      for (const cfg of configs) r2Objects.push(...(await listR2Bucket(cfg)));
      r2Status = { status: "ok", buckets: configs.map((c) => c.bucket) };
    }
  } catch (err) {
    failR2("list", err);
  }
  const r2Unsafe = r2Objects.filter((o) => !isSafeKey(o.key));
  if (r2Unsafe.length) {
    log(`WARN skipping ${r2Unsafe.length} R2 object(s) with unsafe keys`);
    r2Objects = r2Objects.filter((o) => isSafeKey(o.key));
  }
  let r2Bytes = r2Objects.reduce((s, o) => s + o.size, 0);
  if (r2Bytes > R2_WARN_BYTES) {
    console.log(
      `::warning title=R2 is almost full::R2 holds ${(r2Bytes / 1024 ** 3).toFixed(1)}GB. ` +
        "Above 10GB Cloudflare charges the card, and it does not stop by itself.",
    );
  }
  const r2CapMb = parseFloat(R2_BACKUP_MAX_MB);
  if (r2Objects.length && Number.isFinite(r2CapMb) && r2CapMb > 0 && r2Bytes / 1048576 > r2CapMb) {
    failR2(
      "cap",
      `R2 total ${(r2Bytes / 1048576).toFixed(0)}MB exceeds R2_BACKUP_MAX_MB (${r2CapMb}MB). ` +
        "Check the Drive space (60 days of weekly archives) before raising it.",
    );
    r2Bytes = 0;
  }

  if (objects.length === 0 && r2Objects.length === 0) {
    log("No files in storage — nothing to archive. Done.");
    return;
  }

  const totalBytes = objects.reduce((s, o) => s + o.size, 0);
  const byBucket = new Map();
  for (const o of objects) {
    const cur = byBucket.get(o.bucket) ?? { count: 0, bytes: 0 };
    cur.count++;
    cur.bytes += o.size;
    byBucket.set(o.bucket, cur);
  }
  log(`Supabase: ${objects.length} file(s), ${(totalBytes / 1048576).toFixed(1)}MB`);
  for (const [bucket, s] of byBucket) log(`  • ${bucket}: ${s.count} file(s), ${(s.bytes / 1048576).toFixed(1)}MB`);
  if (r2Status.status === "ok") log(`R2: ${r2Objects.length} file(s), ${(r2Bytes / 1048576).toFixed(1)}MB`);

  // Egress guard: this download is billed against the Supabase egress quota.
  const capMb = parseFloat(STORAGE_MAX_MB);
  if (Number.isFinite(capMb) && capMb > 0 && totalBytes / 1048576 > capMb) {
    throw new Error(
      `Supabase Storage total ${(totalBytes / 1048576).toFixed(0)}MB exceeds STORAGE_MAX_MB (${capMb}MB). ` +
        "Raise it deliberately after checking the egress budget.",
    );
  }

  await rm(stageDir, { recursive: true, force: true });
  await mkdir(stageDir, { recursive: true });
  let encPath = null;
  try {
    log("Downloading…");
    const failures = await downloadAll(
      objects,
      (o) => downloadSupabaseObject(o, stageDir),
      (o) => ({ bucket: `supabase:${o.bucket}`, name: o.name }),
    );
    failures.push(
      ...(await downloadAll(
        r2Objects,
        (o) => downloadR2Object(o, stageDir),
        (o) => ({ bucket: `r2:${o.bucket}`, name: o.key }),
      )),
    );
    if (failures.length === objects.length + r2Objects.length) {
      throw new Error("Every download failed — check SUPABASE_SERVICE_ROLE_KEY / SUPABASE_URL (and the R2 secrets).");
    }

    await writeFile(
      path.join(stageDir, "manifest.json"),
      JSON.stringify(
        {
          generated_at: new Date().toISOString(),
          supabase_url: supabaseUrl(),
          object_count: objects.length + r2Objects.length,
          total_bytes: totalBytes + r2Bytes,
          failed: failures,
          r2: r2Status,
          objects: [
            ...objects.map((o) => ({
              provider: "supabase",
              bucket: o.bucket,
              path: o.name,
              size: o.size,
              mimetype: o.mimetype,
              created_at: o.created_at,
            })),
            ...r2Objects.map((o) => ({
              provider: "r2",
              bucket: o.bucket,
              path: o.key,
              size: o.size,
              mimetype: null,
              created_at: o.lastModified,
            })),
          ],
        },
        null,
        2,
      ),
    );

    log("Zipping…");
    zipDirectory(stageDir, zipPath);
    await rm(stageDir, { recursive: true, force: true });
    encPath = await encryptFile(zipPath);

    const token = await getAccessToken();
    const folderId = await resolveFilesFolder(token);
    await uploadFile(token, encPath, folderId);
    await deleteOldArchives(token, folderId, namePrefix);

    if (r2Status.status === "failed") {
      log(`Files backup uploaded WITHOUT the R2 part (${r2Status.stage}: ${r2Status.error}) — see manifest.json`);
    } else if (failures.length) {
      log(`Files backup complete with ${failures.length} failed download(s) — see manifest.json`);
      process.exitCode = 1;
    } else {
      log("Files backup complete ✓");
    }
  } finally {
    await Promise.allSettled([
      rm(stageDir, { recursive: true, force: true }),
      rm(zipPath, { force: true }),
      encPath ? rm(encPath, { force: true }) : Promise.resolve(),
    ]);
  }
}

// Run only when executed directly — importing the helpers (verify-r2-signature.mjs)
// must not start a backup.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Files backup FAILED:", err);
    process.exit(1);
  });
}
