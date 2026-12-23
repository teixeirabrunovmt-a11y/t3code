// Counts how often each skill was used in this machine's agent conversations, for the Skills panel.
//   node skill-usage.mjs [--skip <word>]...   leaves out conversations of folders with that word
// Reads Claude Code, Codex, OpenCode and Pi. Writes only skill names, dates and counts.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeReadline from "node:readline";

const args = process.argv.slice(2);
const option = (name) => args.flatMap((arg, index) => (args[index - 1] === name ? [arg] : []));
const skipped = option("--skip").map((word) => word.toLowerCase());
const isSkipped = (path) =>
  skipped.some((word) =>
    String(path ?? "")
      .toLowerCase()
      .includes(word),
  );
const home = option("--home")[0] ?? NodeOS.homedir();
const out = option("--out")[0] ?? NodePath.join(home, ".t3", "scratch");
const countsFile = NodePath.join(out, "skill-usage.json");
// Agents delete old conversations, so what was seen once is kept here.
const seenFile = NodePath.join(out, "skill-usage.seen.json");

const seen = NodeFS.existsSync(seenFile)
  ? JSON.parse(NodeFS.readFileSync(seenFile, "utf8"))
  : { files: {}, uses: {} };
/** `key` names one use, so a conversation that was copied or read twice counts once. */
const record = (key, skill, how, at) => {
  const name = String(skill ?? "").replace(/^\//, "");
  const time = new Date(at ?? Number.NaN);
  if (!/^[\w:.-]{1,100}$/.test(name) || Number.isNaN(time.getTime())) return;
  seen.uses[key] ??= [name, how, time.toISOString()];
};

const textOf = (content) =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part) => part?.text ?? "").join("\n")
      : "";
const READS = /get-content|\bcat\b|\bsed\b|\bhead\b|\btype\b|\bgc\b|"path"|"file_path"/i;
/** Agents without a skill tool open the skill's file. */
const openedSkills = (call) =>
  READS.test(call)
    ? new Set(
        [...call.matchAll(/skills[\\/]+(?:[^\\/"'\s]+[\\/]+)*?([\w.-]+)[\\/]+SKILL\.md/gi)].map(
          (m) => m[1],
        ),
      )
    : [];

const readers = {
  claude: {
    root: NodePath.join(home, ".claude", "projects"),
    wants: (line) => line.includes('"Skill"') || line.includes("<command-name>"),
    read(entry) {
      if (isSkipped(entry.cwd)) return;
      const content = entry.message?.content;
      for (const part of Array.isArray(content) ? content : []) {
        if (part?.type === "tool_use" && part.name === "Skill") {
          record(`claude:${part.id}`, part.input?.skill, "agent", entry.timestamp);
        }
      }
      if (entry.type !== "user") return;
      const typed =
        /^\s*(?:<command-message>[\s\S]*?<\/command-message>\s*)?<command-name>([^<]+)<\/command-name>/;
      const name = typed.exec(textOf(content))?.[1];
      if (name) record(`claude:${entry.uuid}`, name, "user", entry.timestamp);
    },
  },
  codex: {
    root: NodePath.join(home, ".codex", "sessions"),
    wants: (line) => line.includes("SKILL.md") || line.includes("<skill>"),
    read(entry, session) {
      const item = entry.payload ?? {};
      if (entry.type !== "response_item") return;
      if (item.type === "message" && item.role === "user") {
        for (const part of item.content ?? []) {
          const name = /^\s*<skill>\s*<name>([^<]+)<\/name>/.exec(part?.text ?? "")?.[1];
          if (name) record(`codex:${entry.timestamp}:${name}`, name, "user", entry.timestamp);
        }
      } else if (item.type === "function_call" || item.type === "custom_tool_call") {
        for (const name of openedSkills(String(item.arguments ?? item.input ?? ""))) {
          record(`codex:${session}:${name}`, name, "agent", entry.timestamp);
        }
      }
    },
  },
  pi: {
    root: NodePath.join(home, ".pi", "agent", "sessions"),
    wants: (line) => line.includes("SKILL.md") || line.includes("<skill"),
    read(entry, session) {
      const { role, content } = entry.message ?? {};
      if (role === "user") {
        for (const [, name] of textOf(content).matchAll(/<skill name="([^"]+)"/g)) {
          record(`pi:${session}:${entry.id}:${name}`, name, "user", entry.timestamp);
        }
      } else if (role === "assistant" && Array.isArray(content)) {
        for (const call of content.filter((part) => part?.type === "toolCall")) {
          for (const name of openedSkills(JSON.stringify(call.arguments ?? {}))) {
            record(`pi:${session}:${name}`, name, "agent", entry.timestamp);
          }
        }
      }
    },
  },
};

const errors = [];
for (const [agent, reader] of Object.entries(readers)) {
  if (!NodeFS.existsSync(reader.root)) continue;
  for (const relative of NodeFS.readdirSync(reader.root, { recursive: true })) {
    if (!relative.endsWith(".jsonl") || isSkipped(relative)) continue;
    const file = NodePath.join(reader.root, relative);
    try {
      const { size, mtimeMs } = NodeFS.statSync(file);
      const version = `${size}:${Math.trunc(mtimeMs)}`;
      if (seen.files[file] === version) continue;
      const session = relative.split(/[\\/]/).at(-1);
      let first = true;
      for await (const line of NodeReadline.createInterface({
        input: NodeFS.createReadStream(file, "utf8"),
        crlfDelay: Infinity,
      })) {
        // Codex and Pi name the folder on the first line.
        if (first && agent !== "claude" && skipped.length > 0) {
          let head;
          try {
            head = JSON.parse(line);
          } catch {
            head = {};
          }
          if (isSkipped(head.payload?.cwd ?? head.cwd)) break;
        }
        first = false;
        if (!reader.wants(line)) continue;
        let entry;
        // A conversation in progress can end in half a line; the next scan reads it whole.
        try {
          entry = JSON.parse(line);
        } catch {
          continue;
        }
        reader.read(entry, session);
      }
      seen.files[file] = version;
    } catch (error) {
      errors.push(`${agent}: ${error.code ?? error.message}`);
    }
  }
}

const database = NodePath.join(home, ".local", "share", "opencode", "opencode.db");
if (NodeFS.existsSync(database)) {
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(database, { readOnly: true });
    const rows = db
      .prepare(
        `select part.id, part.time_created as at, session.directory,
           json_extract(part.data, '$.state.input.name') as name
         from part join session on session.id = part.session_id
         where json_extract(part.data, '$.type') = 'tool' and json_extract(part.data, '$.tool') = 'skill'`,
      )
      .all();
    for (const row of rows) {
      if (!isSkipped(row.directory)) record(`opencode:${row.id}`, row.name, "agent", row.at);
    }
    db.close();
  } catch (error) {
    errors.push(`opencode: ${error.message}`);
  }
}

// A request handed to several agents repeats its skills in each of them within seconds.
const BURST_MS = 60_000;
const skills = {};
const lastSeen = new Map();
let since = null;
let total = 0;
for (const [name, how, at] of Object.values(seen.uses).toSorted((a, b) => (a[2] < b[2] ? -1 : 1))) {
  const time = Date.parse(at);
  const repeats = time - (lastSeen.get(name) ?? Number.NEGATIVE_INFINITY) < BURST_MS;
  lastSeen.set(name, time);
  if (repeats) continue;
  total += 1;
  const skill = (skills[name] ??= { byUser: 0, byAgent: 0, lastUsedAt: at });
  skill[how === "user" ? "byUser" : "byAgent"] += 1;
  if (at > skill.lastUsedAt) skill.lastUsedAt = at;
  if (since === null || at < since) since = at;
}
NodeFS.mkdirSync(out, { recursive: true });
const save = (file, value) => {
  NodeFS.writeFileSync(`${file}.tmp`, JSON.stringify(value));
  NodeFS.renameSync(`${file}.tmp`, file);
};
save(seenFile, seen);
save(countsFile, { version: 1, scannedAt: new Date().toISOString(), since, skills });
console.log(`${total} uses of ${Object.keys(skills).length} skills. Saved to ${countsFile}`);
if (errors.length > 0) {
  console.error(`Could not read ${errors.length}: ${[...new Set(errors)].join("; ")}`);
  process.exitCode = 1;
}
