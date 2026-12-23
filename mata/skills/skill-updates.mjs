// Tells the Skills panel who made each skill and if there is a newer version. Changes no skill.
//   node skill-updates.mjs [--offline]
// Reads authors from the `npx skills` lock file and from skill-sources.json (see LEIA-ME.md).
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeUtil from "node:util";

const args = process.argv.slice(2);
const option = (name) => args[args.indexOf(name) + 1 || args.length];
const offline = args.includes("--offline");
const home = option("--home") ?? NodeOS.homedir();
const out = option("--out") ?? NodePath.join(home, ".t3", "scratch");
const cache = option("--cache") ?? NodePath.join(home, ".cache", "t3code-mata", "skill-sources");
const remote = option("--remote") ?? "https://github.com";

const run = NodeUtil.promisify(NodeChildProcess.execFile);
const git = async (...params) =>
  (
    await run("git", params, {
      maxBuffer: 256 * 1024 * 1024,
      timeout: 120_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    })
  ).stdout;
const readJson = (file) =>
  NodeFS.existsSync(file) ? JSON.parse(NodeFS.readFileSync(file, "utf8")) : {};

const blobHash = (bytes) =>
  NodeCrypto.createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
const MANUAL = /^disable-model-invocation:[^\n]*\n/m;
const IMPLICIT = /^( *allow_implicit_invocation: *)(true|false)/m;
/** Every hash the author's file could have: line ends, its name and who may call it are the user's. */
function possibleHashes(path, bytes, theirName) {
  const hashes = new Set([blobHash(bytes)]);
  if (bytes.includes(0)) return hashes;
  const text = bytes.toString("utf8").replaceAll("\r\n", "\n");
  const add = (value) => hashes.add(blobHash(Buffer.from(value)));
  add(text);
  add(text.replaceAll("\n", "\r\n"));
  if (path === "SKILL.md" && text.startsWith("---\n")) {
    const end = text.indexOf("\n---", 3) + 1;
    const [head, body] = [text.slice(0, end), text.slice(end)];
    for (const named of [head, head.replace(/^name:.*$/m, `name: ${theirName}`)]) {
      for (const value of [true, false]) {
        add(named.replace(/^(disable-model-invocation: *).*$/m, `$1${value}`) + body);
      }
      add(named.replace(MANUAL, "") + body);
    }
  }
  if (path === "agents/openai.yaml") {
    for (const value of [true, false]) add(text.replace(IMPLICIT, `$1${value}`));
  }
  return hashes;
}

function readSkill(folder, theirName) {
  const files = new Map();
  const walk = (directory, prefix) => {
    for (const entry of NodeFS.readdirSync(directory, { withFileTypes: true })) {
      const path = `${prefix}${entry.name}`;
      const full = NodePath.join(directory, entry.name);
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      if (entry.isDirectory()) walk(full, `${path}/`);
      else if (entry.isFile())
        files.set(path, possibleHashes(path, NodeFS.readFileSync(full), theirName));
    }
  };
  walk(folder, "");
  const text = NodeFS.readFileSync(NodePath.join(folder, "SKILL.md"), "utf8").replaceAll(
    "\r\n",
    "\n",
  );
  const head = text.startsWith("---\n") ? text.slice(4, text.indexOf("\n---", 3)) : "";
  const yaml = NodePath.join(folder, "agents", "openai.yaml");
  const codex = NodeFS.existsSync(yaml) ? NodeFS.readFileSync(yaml, "utf8") : "";
  return {
    files,
    name: /^name: *["']?([^"'\n]+?)["']? *$/m.exec(head)?.[1],
    // An agent that ignores one of the two still calls the skill, so both count.
    manual:
      /^disable-model-invocation: *["']?(true|yes|on)\b/im.test(head) ||
      IMPLICIT.exec(codex)?.[2] === "false",
  };
}

// No agent reads these, and an installer can leave them out.
const OPTIONAL =
  /(^|\/)(\.git[^/]*(\/.*)?|(README|LICENSE|CHANGELOG|TEST)(\.\w+)?|metadata\.json)$/i;
/** Whether a folder with these files, as path to hash, is what the machine has. */
function isSame(local, theirs) {
  let shared = 0;
  for (const [path, hash] of theirs) {
    if (OPTIONAL.test(path)) continue;
    if (!local.get(path)?.has(hash)) return false;
    shared += 1;
  }
  return shared > 0;
}

/** Walks the author's versions from the newest, and stops at the one installed here. */
async function compare(repo, name, local) {
  const tree = await git("-C", repo, "ls-tree", "-r", "HEAD");
  const whole = /\tSKILL\.md$/m.test(tree) && !tree.includes(`/${name}/SKILL.md\n`);
  const inside = (path) => {
    // Some repositories are one skill.
    if (whole) return ["", path];
    const parts = path.split("/");
    const at = parts.lastIndexOf(name, parts.length - 2);
    return at === -1 ? null : [parts.slice(0, at + 1).join("/"), parts.slice(at + 1).join("/")];
  };
  const folders = new Map();
  const put = (path, hash) => {
    const place = inside(path);
    if (place === null) return;
    const files = folders.get(place[0]) ?? folders.set(place[0], new Map()).get(place[0]);
    if (hash === null) files.delete(place[1]);
    else files.set(place[1], hash);
  };
  for (const line of tree.split("\n")) {
    const match = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(line);
    if (match) put(match[2], match[1]);
  }
  const matches = () =>
    [...folders].find(([, files]) => files.has("SKILL.md") && isSame(local, files))?.[0];
  if (![...folders.values()].some((files) => files.has("SKILL.md"))) return { state: "gone" };
  if (matches() !== undefined) return { state: "current" };
  const log = await git(
    "-C",
    repo,
    "log",
    "--first-parent",
    "-m",
    "--raw",
    "--no-abbrev",
    "--no-renames",
    "--format=commit %H %cI",
    "--",
    whole ? "." : `:(glob)**/${name}/**`,
  );
  let newest;
  for (const commit of log.split(/^commit /m).slice(1)) {
    const [title, ...changes] = commit.split("\n");
    newest ??= title.split(" ")[1];
    for (const line of changes) {
      const match = /^:\d+ \d+ ([0-9a-f]+) [0-9a-f]+ \w\t(.+)$/.exec(line);
      if (match) put(match[2], /^0+$/.test(match[1]) ? null : match[1]);
    }
    if (matches() !== undefined) return { state: "behind", updatedAt: newest };
  }
  // Not one of the author's versions, so something was edited here.
  return { state: "edited", updatedAt: newest };
}

const lock = readJson(NodePath.join(home, ".agents", ".skill-lock.json")).skills ?? {};
const own = readJson(NodePath.join(out, "skill-sources.json"));
const locked = new Map(
  Object.entries(lock)
    .filter(([, entry]) => entry.sourceType === "github" && /^[\w.-]+\/[\w.-]+$/.test(entry.source))
    .map(([name, entry]) => [
      name.replaceAll("::", "-"),
      {
        source: entry.source,
        name: NodePath.posix.basename(
          NodePath.posix.dirname(entry.skillPath ?? `${name}/SKILL.md`),
        ),
      },
    ]),
);
const sourceOf = (folder) => {
  const chosen = own.skills?.[folder];
  if (chosen === undefined) return locked.get(folder);
  return { name: folder, ...chosen };
};

const installed = new Map();
for (const root of [
  NodePath.join(home, ".agents", "skills"),
  NodePath.join(home, ".claude", "skills"),
]) {
  if (!NodeFS.existsSync(root)) continue;
  for (const folder of NodeFS.readdirSync(root)) {
    const path = NodePath.join(root, folder);
    if (installed.has(folder) || !NodeFS.existsSync(NodePath.join(path, "SKILL.md"))) continue;
    installed.set(folder, readSkill(path, sourceOf(folder)?.name ?? folder));
  }
}

const updated = new Set(own.unmanaged ?? []);
const repos = new Map();
for (const folder of installed.keys()) {
  const source = sourceOf(folder)?.source;
  if (source && !updated.has(folder)) repos.set(source, { failed: false });
}
const inBatches = async (items, size, work) => {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
};
NodeFS.mkdirSync(cache, { recursive: true });
const repoFolder = (source) =>
  NodePath.join(cache, `${source.toLowerCase().replace("/", "_")}.git`);
await inBatches(repos, 6, async ([source, repo]) => {
  const folder = repoFolder(source);
  try {
    if (!NodeFS.existsSync(folder)) {
      await git(
        "clone",
        "-q",
        "--bare",
        "--filter=blob:none",
        "--single-branch",
        `${remote}/${source}.git`,
        folder,
      );
    } else if (!offline) {
      // A bare clone has no refspec of its own, and an author may rewrite the branch.
      const branch = (await git("-C", folder, "symbolic-ref", "HEAD")).trim();
      await git(
        "-C",
        folder,
        "fetch",
        "-q",
        "--filter=blob:none",
        "origin",
        `+${branch}:${branch}`,
      );
    }
  } catch (error) {
    repo.failed = true;
    console.error(
      `${source}: ${String(error.stderr || error.message)
        .trim()
        .split("\n")
        .at(-1)}`,
    );
  }
});

const skills = {};
await inBatches(installed, 6, async ([folder, skill]) => {
  const source = sourceOf(folder);
  const entry = { folder, manual: skill.manual };
  if (source?.source) entry.source = source.source;
  const author = source?.author ?? source?.source?.split("/")[0];
  if (author) entry.author = author;
  if (source?.source && !updated.has(folder) && NodeFS.existsSync(repoFolder(source.source))) {
    Object.assign(entry, await compare(repoFolder(source.source), source.name, skill.files));
  }
  // Agents disagree on whether the folder or the file names a skill.
  for (const name of new Set([folder, skill.name ?? folder])) skills[name.toLowerCase()] = entry;
});
// The skills that come with Codex and its plugins.
const codex = NodePath.join(home, ".codex");
const listed = (path) =>
  NodeFS.existsSync(path)
    ? NodeFS.readdirSync(path).filter((name) =>
        NodeFS.statSync(NodePath.join(path, name)).isDirectory(),
      )
    : [];
for (const name of listed(NodePath.join(codex, "skills", ".system"))) {
  skills[name.toLowerCase()] ??= { folder: name, author: "openai" };
}
const plugins = NodePath.join(codex, "plugins", "cache");
for (const market of listed(plugins).filter((name) => name.startsWith("openai"))) {
  for (const plugin of listed(NodePath.join(plugins, market))) {
    for (const version of listed(NodePath.join(plugins, market, plugin))) {
      for (const name of listed(NodePath.join(plugins, market, plugin, version, "skills"))) {
        skills[`${plugin}:${name}`.toLowerCase()] ??= { folder: name, author: "openai" };
      }
    }
  }
}

const file = NodePath.join(out, "skill-updates.json");
const failed = [...repos].filter(([, repo]) => repo.failed).map(([source]) => source);
const sorted = Object.fromEntries(
  Object.entries(skills).toSorted(([a], [b]) => a.localeCompare(b)),
);
NodeFS.writeFileSync(
  `${file}.tmp`,
  `${JSON.stringify({ version: 1, checkedAt: new Date().toISOString(), checker: process.argv[1], failed, skills: sorted }, null, 1)}\n`,
);
NodeFS.renameSync(`${file}.tmp`, file);
const count = (state) =>
  new Set(Object.values(skills).filter((skill) => skill.state === state)).size;
console.log(
  `${installed.size} skills, ${count("behind")} com versão nova, ${count("edited")} mudadas aqui, ${count("gone")} que o autor removeu, ${count("current")} em dia` +
    (failed.length > 0 ? `. Sem resposta: ${failed.join(", ")}` : ""),
);
const without = [...new Set(Object.values(skills))].filter((skill) => skill.author === undefined);
if (without.length > 0)
  console.log(`Sem autor: ${without.map((skill) => skill.folder).join(", ")}`);
