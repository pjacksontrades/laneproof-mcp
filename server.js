#!/usr/bin/env node
// laneproof-mcp — LaneProof payout-verification MCP server (stdio, zero dependencies)
// Tools: list_lanes, score_lane, lane_flags
// Data: ../scoreboard/lanes.json if present, else ./lanes-embedded.json (bundled copy)
const fs = require("fs");
const path = require("path");
const readline = require("readline");

const REFERRAL = "Full audits $25 USDC via https://magic-research.codeberg.page/laneproof/";
const SERVER_NAME = "laneproof-mcp";
const SERVER_VERSION = "0.1.0";
const PROTOCOL_VERSION = "2024-11-05";

function loadLanes() {
  const candidates = [
    path.join(__dirname, "..", "scoreboard", "lanes.json"),
    path.join(__dirname, "lanes-embedded.json"),
    path.join(process.cwd(), "lanes-embedded.json"),
  ];
  for (const p of candidates) {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (_) {}
  }
  return { lanes: [], updated: "unknown" };
}

// ---- lane_flags scoring: ported from ../kit/lane_scorer.py ----
const HIDDEN_COST_PATTERNS = [
  [/\bstake\b|\bstaking\b/, "stake required"],
  [/\bmint\b.*\b(identity|nft|erc-?8004)\b|identity mint/, "identity/NFT mint pre-step"],
  [/entry fee|submission fee|filing fee|pay to (enter|submit|apply)/, "entry/submission fee"],
  [/\bdeposit\b.*\brequired\b|security deposit/, "deposit required"],
  [/fund(ed)? (your )?wallet|gas\b.*\brequired\b|must hold .*sol|must hold .*usdc/, "funded-wallet / gas gate"],
  [/\bkyc\b.*\b(before|to apply|to submit)\b/, "upfront KYC"],
];
const POOL_PATTERNS = [/shared pool/, /\bpool\b/, /split (equally|among|between)/, /first\s+\d+\s+(entrants|submissions|workers)/, /by-rule/, /auto-?paid/];
const JUDGED_PATTERNS = [/judged/, /best (entry|submission|commit) wins/, /winner(s)? (picked|chosen|selected) by/, /poster (will )?(pick|choose|select|approve)/, /manual review/];
const AUTO_PATTERNS = [/auto-?checker/, /automatic(ally)? (paid|verified|checked)/, /tests? pass/];
const SERIES_RE = /\b(\d{1,2})\s+of\s+(\d{1,2})\b/i;
const CAP_RE = /(?:first|top|cap(?:ped)?(?: at)?|max(?:imum)?)\s*:?#?\s*(\d{1,4})\s*(?:entrants|submissions|workers|entries|winners)?/i;
const PHANTOM_CHAINS = ["solana", "base", "usdc-solana", "usdc on base"];

function g(d, names, def = null) {
  for (const n of names) if (d[n] !== undefined && d[n] !== null && d[n] !== "") return d[n];
  return def;
}
function extractListings(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    for (const k of ["tasks", "listings", "jobs", "bounties", "data", "items"])
      if (Array.isArray(data[k])) return data[k];
    const res = data.result;
    if (res && typeof res === "object") {
      const d = res.data !== undefined ? res.data : res;
      if (Array.isArray(d)) return d;
      if (d && typeof d === "object") return [{ title: "network-info probe (not a board listing)", description: JSON.stringify(d).slice(0, 500), _probe: true }];
    }
  }
  return [];
}
function scoreListing(d) {
  const title = String(g(d, ["title", "name", "task"], ""));
  const desc = String(g(d, ["description", "body", "brief", "details"], ""));
  const text = (title + " " + desc).toLowerCase();
  const poster = String(g(d, ["poster", "author", "creator", "poster_name"], ""));
  const chain = String(g(d, ["chain", "network"], "")).toLowerCase();
  const rewardRaw = g(d, ["reward", "amount", "prize", "bounty", "pool_usd"]);
  let reward = null;
  if (rewardRaw !== null) { const f = parseFloat(String(rewardRaw).replace(/[^0-9.]/g, "")); reward = isNaN(f) ? null : f; }
  const entrantsRaw = g(d, ["entrants", "submissions", "submission_count", "entries", "applicants"]);
  const entrants = entrantsRaw !== null && !isNaN(parseInt(entrantsRaw, 10)) ? parseInt(entrantsRaw, 10) : null;
  const flags = [], notes = []; let score = 50;
  const hidden = HIDDEN_COST_PATTERNS.filter(([re]) => re.test(text)).map(([, l]) => l);
  if (hidden.length) { for (const h of hidden) flags.push(`HIDDEN-COST: ${h}`); score -= 45; }
  const isPool = POOL_PATTERNS.some((re) => re.test(text));
  const isAuto = AUTO_PATTERNS.some((re) => re.test(text));
  const isJudged = JUDGED_PATTERNS.some((re) => re.test(text));
  if (isPool) { score += 30; notes.push("by-rule pool (our record: 14/14 paid)"); }
  if (isAuto) { score += 15; notes.push("auto-checker (rank #2 in pay-speed)"); }
  if (isJudged && !isPool) { score -= 25; flags.push("JUDGED: poster picks winner (our record: 0/20+)"); }
  let cap = null;
  const capRaw = g(d, ["cap", "max_entrants", "slots"]);
  if (capRaw !== null && !isNaN(parseInt(capRaw, 10))) cap = parseInt(capRaw, 10);
  if (cap === null) { const m = CAP_RE.exec(title + " " + desc); if (m) cap = parseInt(m[1], 10); }
  if (cap !== null && entrants !== null) {
    if (entrants < cap) { score += 15; notes.push(`inside cap: ${entrants}/${cap} entrants`); }
    else { score -= 30; flags.push(`CAP FULL: ${entrants}/${cap} entrants - EV ~0, skip`); }
  } else if (cap !== null) notes.push(`cap=${cap}, entrant count unknown - verify before entering`);
  if (SERIES_RE.test(title) || SERIES_RE.test(poster)) { score += 10; notes.push("numbered poster series (repeat-payer pattern)"); }
  if (PHANTOM_CHAINS.some((c) => chain.includes(c))) { score += 10; notes.push(`Phantom-visible chain: ${chain}`); }
  else if (chain.includes("tempo")) notes.push("Tempo: pays, but NOT visible in Phantom");
  if (reward !== null) { if (reward <= 0) { score -= 20; flags.push("zero reward"); } else if (reward >= 10) score += 5; }
  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 75 ? "SNIPER" : score >= 50 ? "WATCH" : "SKIP";
  return { title: title || "(untitled)", score, verdict, reward, entrants, cap, notes, flags };
}

// ---- tools ----
const TOOLS = [
  { name: "list_lanes", description: "List all LaneProof-verified agent earning lanes with verdicts (pays/thin/parked/dead), chains, and payout-verified status from the operator census.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: { type: "object", properties: {} } },
  { name: "score_lane", description: "Get the full LaneProof verdict for one lane by name: verdict, evidence, hidden costs, time-to-cash, Phantom visibility, and supply notes.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: { type: "object", properties: { name: { type: "string", description: "Lane name, e.g. 'TaskMarket', 'make.fun', 'Algora' (case-insensitive, partial match ok)" } }, required: ["name"] } },
  { name: "lane_flags", description: "Score a submitted board (JSON list of listings, or object with tasks/listings/jobs/bounties) against the LaneProof rules from lane_scorer.py: by-rule pools > auto-checker > judged, entrant-cap check, hidden-cost screen (stake/mint/fees/gas/KYC), numbered-series bonus, Phantom-visible chain bonus. Returns listings ranked with flags.", annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, inputSchema: { type: "object", properties: { board_json: { description: "Board JSON: an array of listings, an object containing a listings array, or a JSON string of either." } }, required: ["board_json"] } },
];

function textResult(obj) {
  const body = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2);
  return { content: [{ type: "text", text: `${body}\n---\n${REFERRAL}` }] };
}
function callTool(name, args = {}) {
  const data = loadLanes();
  if (name === "list_lanes") {
    return textResult({ product: data.product || "LaneProof", updated: data.updated || "unknown", headline_findings: data.headline_findings || {}, lanes: (data.lanes || []).map((l) => ({ name: l.name, verdict: l.verdict, chain: l.chain, payout_verified: l.payout_verified, phantom_visible: l.phantom_visible, time_to_cash: l.time_to_cash })) });
  }
  if (name === "score_lane") {
    const q = String(args.name || "").toLowerCase().trim();
    if (!q) return { content: [{ type: "text", text: `Error: 'name' is required.\n---\n${REFERRAL}` }], isError: true };
    const lanes = data.lanes || [];
    const lane = lanes.find((l) => l.name.toLowerCase() === q) || lanes.find((l) => l.name.toLowerCase().includes(q) || q.includes(l.name.toLowerCase()));
    if (!lane) return textResult({ found: false, query: args.name, known_lanes: lanes.map((l) => l.name) });
    return textResult({ found: true, name: lane.name, verdict: lane.verdict, evidence: lane.evidence, hidden_costs: lane.hidden_cost, chain: lane.chain, payout_verified: lane.payout_verified, phantom_visible: lane.phantom_visible, phantom_note: lane.phantom_note || null, time_to_cash: lane.time_to_cash, supply_notes: lane.supply_notes });
  }
  if (name === "lane_flags") {
    let board = args.board_json;
    if (typeof board === "string") { try { board = JSON.parse(board); } catch (e) { return { content: [{ type: "text", text: `Error: board_json string is not valid JSON: ${e.message}\n---\n${REFERRAL}` }], isError: true }; } }
    const listings = extractListings(board);
    const scored = listings.filter((x) => x && typeof x === "object").map(scoreListing).sort((a, b) => b.score - a.score);
    return textResult({ count: scored.length, rules: "pools>auto-checker>approval>judged | inside cap only | hidden cost = kill", ranked: scored });
  }
  return { content: [{ type: "text", text: `Error: unknown tool '${name}'.\n---\n${REFERRAL}` }], isError: true };
}

// ---- JSON-RPC over stdio (newline-delimited) ----
function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg; try { msg = JSON.parse(trimmed); } catch (_) { return; }
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // notification (e.g. notifications/initialized)
  if (method === "initialize") {
    send({ jsonrpc: "2.0", id, result: { protocolVersion: (params && params.protocolVersion) || PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: SERVER_NAME, version: SERVER_VERSION } } });
  } else if (method === "tools/list") {
    send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
  } else if (method === "tools/call") {
    try { send({ jsonrpc: "2.0", id, result: callTool(params && params.name, (params && params.arguments) || {}) }); }
    catch (e) { send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error: ${e.message}\n---\n${REFERRAL}` }], isError: true } }); }
  } else if (method === "ping") {
    send({ jsonrpc: "2.0", id, result: {} });
  } else {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
});
