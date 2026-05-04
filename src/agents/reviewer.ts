import { callClaudeWithContext, parseJson } from "../utils/claude.js";
import type { FileDiff, PRInfo, ReviewerResult } from "../types/index.js";

const SYSTEM_PROMPT = `You are a senior application security engineer conducting a contextual code review with deep security expertise.

Your approach:
- Review code changes like a security-aware senior engineer, not an automated scanner
- Understand the business logic and data flow before flagging issues
- Focus on ROOT CAUSES, not symptoms — explain WHY code is vulnerable
- Prioritize REAL risk over theoretical worst-case scenarios
- Only report issues introduced or worsened in the diff (changed lines)

Coverage areas:
- Input validation and sanitization (missing, wrong context, or bypassable)
- Authentication and authorization logic flaws
- Cryptography misuse (weak algorithms, improper key handling, nonce reuse)
- Injection vulnerabilities (SQL, LDAP, command, template, XML)
- Sensitive data exposure in logs, errors, responses
- Insecure dependencies or dangerous API usage
- Business logic flaws (race conditions, state confusion, privilege escalation)
- Security headers and CORS misconfigurations

Return ONLY valid JSON. No markdown prose outside the JSON object.`;

interface ReviewerRawFinding {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  codeSnippet?: string;
  rootCause: string;
  impact: string;
  cwe?: string;
  owasp?: string;
}

interface ReviewerRawResult {
  findings: ReviewerRawFinding[];
  summary: string;
}

export async function runReviewerAgent(
  prInfo: PRInfo,
  diffs: FileDiff[],
  diffContext: string,
): Promise<ReviewerResult> {
  console.log("[reviewer] Performing contextual SAST...");

  const taskPrompt = `PR #${prInfo.number}: "${prInfo.title}" by @${prInfo.author}
PR description: ${prInfo.body ?? "(none)"}

Review the diff above for security issues. For each finding:
1. Explain the ROOT CAUSE (not just "missing validation" — be specific about what is missing)
2. Describe the REAL IMPACT in business terms (what can an attacker achieve?)
3. Reference the specific line numbers from the diff
4. Map to CWE and OWASP Top 10 where applicable

Respond with this exact JSON structure:
{
  "findings": [
    {
      "id": "REV-001",
      "type": "XSS|SQLi|SSRF|IDOR|RCE|CSRF|Auth|InfoLeak|PathTraversal|Other",
      "severity": "critical|high|medium|low|info",
      "title": "short descriptive title",
      "description": "human-readable explanation of the vulnerability with enough context for a developer to understand and fix it",
      "file": "path/to/file.ts",
      "lineStart": 42,
      "lineEnd": 45,
      "codeSnippet": "the problematic code from the diff",
      "rootCause": "specific explanation of WHY this code is vulnerable — what invariant is broken",
      "impact": "concrete description of what an attacker can achieve and how",
      "cwe": "CWE-89",
      "owasp": "A03:2021"
    }
  ],
  "summary": "2-3 sentence summary of the security posture of this PR"
}

If no security issues are found in the changed lines, return an empty findings array.`;

  const raw = await callClaudeWithContext(
    SYSTEM_PROMPT,
    diffContext,
    taskPrompt,
    8192,
  );

  const result = parseJson<ReviewerRawResult>(raw);

  return {
    findings: result.findings.map((f) => ({
      ...f,
      type: f.type as ReviewerResult["findings"][0]["type"],
      severity: f.severity as ReviewerResult["findings"][0]["severity"],
    })),
    summary: result.summary,
  };
}
