import { runAttackerAgent } from "./agents/attacker.js";
import { runFixerAgent } from "./agents/fixer.js";
import { runReporterAgent } from "./agents/reporter.js";
import { runReviewerAgent } from "./agents/reviewer.js";
import { runRiskAgent } from "./agents/risk.js";
import type { OrchestratorContext } from "./types/index.js";
import { formatDiffsForPrompt, getPRDiffs, getPRInfo } from "./utils/github.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function main(): Promise<void> {
  // --- Parse inputs from environment (set by GitHub Actions) ---
  const githubRepository = requireEnv("GITHUB_REPOSITORY"); // "owner/repo"
  const prNumberStr = requireEnv("PR_NUMBER");
  const prNumber = parseInt(prNumberStr, 10);

  if (isNaN(prNumber) || prNumber <= 0) {
    throw new Error(`Invalid PR_NUMBER: ${prNumberStr}`);
  }

  const [owner, repo] = githubRepository.split("/");
  if (!owner || !repo) {
    throw new Error(`Invalid GITHUB_REPOSITORY format: ${githubRepository}`);
  }

  console.log(`\n🔒 AutoSec Agents — Analyzing PR #${prNumber} in ${owner}/${repo}\n`);

  // --- Step 1: Fetch PR metadata and diffs ---
  console.log("[orchestrator] Fetching PR info and diffs...");
  const [prInfo, diffs] = await Promise.all([
    getPRInfo(owner, repo, prNumber),
    getPRDiffs(owner, repo, prNumber),
  ]);

  const diffContext = formatDiffsForPrompt(diffs);
  console.log(
    `[orchestrator] ${diffs.length} files changed, diff context: ${diffContext.length} chars`,
  );

  const ctx: OrchestratorContext = { prInfo, diffs };

  // --- Step 2: Run attacker and reviewer in parallel (both read the same diff) ---
  console.log("\n[orchestrator] Running Attacker and Reviewer agents in parallel...");
  const [attackerResult, reviewerResult] = await Promise.all([
    runAttackerAgent(prInfo, diffs, diffContext),
    runReviewerAgent(prInfo, diffs, diffContext),
  ]);

  ctx.attackerResult = attackerResult;
  ctx.reviewerResult = reviewerResult;

  console.log(
    `[orchestrator] Attacker: ${attackerResult.findings.length} findings | ` +
      `Reviewer: ${reviewerResult.findings.length} findings`,
  );

  // --- Step 3: Risk agent deduplicates and prioritizes ---
  console.log("\n[orchestrator] Running Risk agent...");
  const riskResult = await runRiskAgent(attackerResult, reviewerResult);
  ctx.riskResult = riskResult;

  console.log(
    `[orchestrator] Risk: ${riskResult.findings.length} unique findings ` +
      `(deduplicated ${riskResult.deduplicatedCount})`,
  );

  // --- Step 4: Fixer generates patches for prioritized findings ---
  console.log("\n[orchestrator] Running Fixer agent...");
  const fixerResult = await runFixerAgent(riskResult.findings);
  ctx.fixerResult = fixerResult;

  console.log(`[orchestrator] Fixer: ${fixerResult.fixes.length} fixes generated`);

  // --- Step 5: Reporter posts the structured PR comment ---
  console.log("\n[orchestrator] Running Reporter agent...");
  const reportResult = await runReporterAgent(prInfo, riskResult, fixerResult);

  console.log(`\n✅ Analysis complete! PR comment: ${reportResult.commentUrl}`);

  // Expose summary for GitHub Actions step output
  const summary = [
    `## AutoSec Agents Summary`,
    `- **PR:** #${prNumber} in ${owner}/${repo}`,
    `- **Findings:** ${riskResult.findings.length} unique (${
      riskResult.findings.filter((f) => f.severity === "critical").length
    } critical, ${
      riskResult.findings.filter((f) => f.severity === "high").length
    } high)`,
    `- **Fixes generated:** ${fixerResult.fixes.length}`,
    `- **Comment:** ${reportResult.commentUrl}`,
  ].join("\n");

  console.log(`\n${summary}`);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`\n❌ AutoSec Agents failed: ${message}`);
  if (err instanceof Error && err.stack) {
    console.error(err.stack);
  }
  process.exit(1);
});
