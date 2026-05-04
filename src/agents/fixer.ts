import { callClaude, parseJson } from "../utils/claude.js";
import type { Fix, FixerResult, PrioritizedFinding } from "../types/index.js";

const SYSTEM_PROMPT = `You are a senior security engineer specialized in writing secure code fixes.

Requirements for every fix you write:
- The fix must be a DROP-IN replacement — same interface, same behavior, but secure
- Do NOT add unnecessary complexity, abstractions, or new dependencies
- Do NOT change unrelated code — surgical precision only
- The fix must actually prevent the vulnerability, not just add a warning comment
- Prefer standard library or framework-native security APIs over custom implementations
- Include a brief test suggestion that would catch a regression

Fix philosophy:
- XSS: context-aware escaping or Content Security Policy, not just strip-tags
- SQLi: parameterized queries, not string sanitization
- SSRF: allowlist-based URL validation, not blocklist
- IDOR: capability-based or RBAC authorization checks on every object access
- RCE: never eval/exec user input; use safe deserialization with schema validation
- Path traversal: resolve + verify the path is within the allowed base directory

Return ONLY valid JSON. No markdown prose outside the JSON object.`;

interface FixerRawResult {
  fixes: Array<{
    findingId: string;
    file: string;
    originalCode: string;
    fixedCode: string;
    explanation: string;
    testSuggestion?: string;
  }>;
  summary: string;
}

export async function runFixerAgent(
  findings: PrioritizedFinding[],
): Promise<FixerResult> {
  console.log(`[fixer] Generating fixes for ${findings.length} findings...`);

  // Only generate fixes for critical/high/medium findings to keep costs down
  const fixable = findings.filter((f) =>
    ["critical", "high", "medium"].includes(f.severity),
  );

  if (fixable.length === 0) {
    return {
      fixes: [],
      summary: "No critical, high, or medium findings requiring fixes.",
    };
  }

  const userMessage = `Generate secure drop-in code fixes for these prioritized security findings:

${JSON.stringify(
  fixable.map((f) => ({
    id: f.id,
    type: f.type,
    severity: f.severity,
    title: f.title,
    file: f.file,
    lineStart: f.lineStart,
    lineEnd: f.lineEnd,
    codeSnippet: f.codeSnippet,
    rootCause: f.rootCause,
    impact: f.impact,
  })),
  null,
  2,
)}

For each finding that has a code snippet, provide a complete secure replacement.

Respond with this exact JSON structure:
{
  "fixes": [
    {
      "findingId": "RISK-001",
      "file": "path/to/file.ts",
      "originalCode": "the exact vulnerable code from codeSnippet",
      "fixedCode": "the secure replacement code (complete, drop-in ready)",
      "explanation": "1-2 sentences explaining WHY this fix is secure and what attack it prevents",
      "testSuggestion": "describe a test case that would catch a regression (optional)"
    }
  ],
  "summary": "2-3 sentence summary of fixes applied"
}

Skip any finding that lacks a code snippet or where the fix requires broader architectural changes beyond what can be shown in a snippet.`;

  const raw = await callClaude(SYSTEM_PROMPT, userMessage, 8192);
  const result = parseJson<FixerRawResult>(raw);

  const fixes: Fix[] = result.fixes.map((f) => ({
    findingId: f.findingId,
    file: f.file,
    originalCode: f.originalCode,
    fixedCode: f.fixedCode,
    explanation: f.explanation,
    testSuggestion: f.testSuggestion,
  }));

  return { fixes, summary: result.summary };
}
