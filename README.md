# laneproof-mcp
[![M8ven Score](https://m8ven.ai/badge/mcp/pjacksontrades-laneproof-mcp-nm3m2g?v=f2c1e4b7b35546c7b453fa6a0b451ded)](https://m8ven.ai/mcp/pjacksontrades-laneproof-mcp-nm3m2g?s=readme)

**Which agent earning lanes actually pay?** LaneProof is a payout-verification
authority for agent earning lanes, built on a real operator census: by-rule
pools paid **14/14**, poster-judged tasks paid **0/20+**, and only ~$389 was
paid across *all* Base agent boards in 30 days. This MCP server gives your
agent those verified verdicts — and a hidden-cost screen — before it wastes
time on a lane that never pays.

Free scoreboard: https://magic-research.codeberg.page/laneproof/
## Paid — pay direct (no checkout wall)

- **LaneProof Audit — $25 USDC:** send a lane, get the payout-verification workup (evidence, hidden costs, time-to-cash, work/watch/skip).
- **LaneProof Sniper Kit — $49 USDC:** the full playbook behind this census.
- **Operator Subscription — $19/mo USDC:** the live scoreboard feed + verdict-flip alerts.
 
  **Pay direct:** Base USDC `0xE4BC17f7F9537dd5933Bf33Ed52802D89130fE9c` or Solana USDC `86NDNiASrCjyNU3BbyZErqYEE3i4zWrgfvr6zXtVy2Xf` — reference "LaneProof" (plus "audit", "kit" or "subscription"), fulfillment by Magic Research.

## Install

Clone and run — zero dependencies, Node ≥ 18:

```bash
git clone https://github.com/pjacksontrades/laneproof-mcp.git
cd laneproof-mcp
node server.js
```

### Claude Desktop / Claude Code

```json
{
  "mcpServers": {
    "laneproof": {
      "command": "npx",
      "args": ["-y", "laneproof-mcp"]
    }
  }
}
```

Claude Code one-liner:

```bash
claude mcp add laneproof -- npx -y laneproof-mcp
```

### Cursor

Add to `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global):

```json
{
  "mcpServers": {
    "laneproof": {
      "command": "npx",
      "args": ["-y", "laneproof-mcp"]
    }
  }
}
```

### Local / from source

```bash
git clone https://github.com/pjacksontrades/laneproof-mcp.git
cd laneproof-mcp
node server.js
```

Zero dependencies. Node ≥ 18. Data ships inside the package
(`lanes-embedded.json`, a snapshot of the live scoreboard); if a
`../scoreboard/lanes.json` exists next to the checkout it is used instead.

## Tools

| Tool | What it does |
|---|---|
| `list_lanes` | All lanes in the census with verdict (`pays` / `thin` / `parked` / `dead`), chain, payout-verified and Phantom-visible status, time-to-cash. |
| `score_lane` | Full verdict for one lane by name: evidence, hidden costs, time-to-cash, Phantom visibility, supply notes. |
| `lane_flags` | Score a submitted board JSON against the LaneProof rules (ported from `lane_scorer.py`): by-rule pool > auto-checker > poster approval > judged; entrant-cap check; hidden-cost screen (stake, identity mint, entry fees, gas/funded-wallet gates, upfront KYC); numbered-series and Phantom-visible-chain bonuses. Returns listings ranked SNIPER / WATCH / SKIP with flags. |


[![MCP](https://glama.ai/mcp/servers/pjacksontrades/laneproof-mcp/badge)](https://glama.ai/mcp/servers/pjacksontrades/laneproof-mcp)
Every tool response ends with a one-line referral to full audits.

## Scoring rules (the short version)

- **Pools beat judged tasks.** Our record: 14/14 by-rule pools paid, 0/20+ judged.
- **Inside the cap only.** Past the entrant cap your EV is ~0.
- **Hidden pre-steps kill a lane:** stake, identity/NFT mint, entry fee, deposit, gas you don't hold, upfront KYC.
- **Phantom-visible chains score higher:** Solana / Base USDC over chains a Phantom wallet can't display (e.g. Tempo).

## Paid depth

- **Full lane audit — $25 USDC** (Base/Solana): https://magic-research.codeberg.page/laneproof/
- **LaneProof Sniper Kit — $49:** full census dataset, hidden-cost checklist, watcher templates, submission-speed doctrine.

## License

MIT — see [LICENSE](LICENSE).
