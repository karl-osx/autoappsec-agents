import { callClaudeWithContext, parseJson } from "../utils/claude.js";
import type { AttackerResult, FileDiff, PRInfo } from "../types/index.js";

const SYSTEM_PROMPT = `You are an elite red-team security engineer performing offensive security analysis on a GitHub Pull Request diff.

Your mission:
- Hunt for exploitable vulnerabilities with the mindset of a malicious attacker
- Generate REAL, working exploit payloads (not sanitized examples)
- Focus on: XSS, SQL Injection, SSRF, IDOR, RCE, Path Traversal, Auth Bypass, CSRF
- Evaluate actual exploitability, not just theoretical risk
- Only report issues in the CHANGED lines (the diff), not existing code

For each finding, you MUST provide:
- A concrete exploit payload that would work against this exact code
- The exact file and line numbers from the diff
- Why this is exploitable (not just "it could be vulnerable")

Return ONLY valid JSON. No markdown prose outside the JSON object.`;

interface AttackerRawFinding {
  id: string;
  type: string;
  severity: string;
  title: string;
  description: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  codeSnippet?: string;
  payloads?: Array<{
    type: string;
    value: string;
    description: string;
    context: string;
  }>;
  cwe?: string;
  owasp?: string;
}

interface AttackerRawResult {
  findings: AttackerRawFinding[];
  payloads: Array<{
    type: string;
    value: string;
    description: string;
    context: string;
  }>;
  summary: string;
}

export async function runAttackerAgent(
  prInfo: PRInfo,
  diffs: FileDiff[],
  diffContext: string,
): Promise<AttackerResult> {
  console.log("[attacker] Scanning for exploits...");

  const taskPrompt = `PR #${prInfo.number}: "${prInfo.title}" by @${prInfo.author}

Analyze the diff above and find all exploitable vulnerabilities. For each:
1. Create a realistic attack payload that works against this exact code
2. Show how an attacker would chain exploits if applicable
3. Rate exploitability honestly (trivial/moderate/complex)

Respond with this exact JSON structure:
{
  "findings": [
    {
      "id": "ATK-001",
      "type": "XSS|SQLi|SSRF|IDOR|RCE|CSRF|Auth|InfoLeak|PathTraversal|Other",
      "severity": "critical|high|medium|low|info",
      "title": "short title",
      "description": "what the vulnerability is and why it is exploitable",
      "file": "path/to/file.ts",
      "lineStart": 42,
      "lineEnd": 45,
      "codeSnippet": "the vulnerable code from the diff",
      "payloads": [
        {
          "type": "XSS",
          "value": "<img src=x onerror=alert(document.cookie)>",
          "description": "Steals session cookie via reflected XSS",
          "context": "Inject into the 'name' query parameter"
        }
      ],
      "cwe": "CWE-79",
      "owasp": "A03:2021"
    }
  ],
  "payloads": [],
  "summary": "2-3 sentence executive summary of attack surface"
}

If no exploitable issues are found in the diff, return an empty findings array.`;

  const raw = await callClaudeWithContext(
    SYSTEM_PROMPT,
    diffContext,
    taskPrompt,
    8192,
  );

  const result = parseJson<AttackerRawResult>(raw);

  return {
    findings: result.findings.map((f) => ({
      ...f,
      type: f.type as AttackerResult["findings"][0]["type"],
      severity: f.severity as AttackerResult["findings"][0]["severity"],
      payloads: f.payloads?.map((p) => ({
        ...p,
        type: p.type as AttackerResult["findings"][0]["payloads"][0]["type"],
      })),
    })),
    payloads: result.payloads.map((p) => ({
      ...p,
      type: p.type as AttackerResult["payloads"][0]["type"],
    })),
    summary: result.summary,
  };
}
