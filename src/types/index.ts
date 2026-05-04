export interface PRInfo {
  owner: string;
  repo: string;
  number: number;
  title: string;
  body: string | null;
  baseSha: string;
  headSha: string;
  author: string;
}

export interface FileDiff {
  filename: string;
  status: "added" | "modified" | "removed" | "renamed" | "copied" | "changed" | "unchanged";
  patch?: string;
  additions: number;
  deletions: number;
}

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type VulnType =
  | "XSS"
  | "SQLi"
  | "SSRF"
  | "IDOR"
  | "RCE"
  | "CSRF"
  | "Auth"
  | "InfoLeak"
  | "PathTraversal"
  | "InsecureDeserialization"
  | "Other";

export interface Payload {
  type: VulnType;
  value: string;
  description: string;
  context: string;
}

export interface Finding {
  id: string;
  type: VulnType;
  severity: Severity;
  title: string;
  description: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  codeSnippet?: string;
  payloads?: Payload[];
  cwe?: string;
  owasp?: string;
}

export interface AttackerResult {
  findings: Finding[];
  payloads: Payload[];
  summary: string;
}

export interface ReviewerFinding {
  id: string;
  type: VulnType;
  severity: Severity;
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

export interface ReviewerResult {
  findings: ReviewerFinding[];
  summary: string;
}

export type Exploitability = "trivial" | "moderate" | "complex";

export interface PrioritizedFinding {
  id: string;
  type: VulnType;
  severity: Severity;
  title: string;
  description: string;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  codeSnippet?: string;
  payloads?: Payload[];
  rootCause?: string;
  impact: string;
  exploitability: Exploitability;
  /** Risk score 0–100 */
  riskScore: number;
  cwe?: string;
  owasp?: string;
  sources: Array<"attacker" | "reviewer">;
}

export interface RiskResult {
  findings: PrioritizedFinding[];
  deduplicatedCount: number;
  summary: string;
}

export interface Fix {
  findingId: string;
  file: string;
  originalCode: string;
  fixedCode: string;
  explanation: string;
  testSuggestion?: string;
}

export interface FixerResult {
  fixes: Fix[];
  summary: string;
}

export interface ReportResult {
  commentUrl: string;
  body: string;
}

export interface OrchestratorContext {
  prInfo: PRInfo;
  diffs: FileDiff[];
  attackerResult?: AttackerResult;
  reviewerResult?: ReviewerResult;
  riskResult?: RiskResult;
  fixerResult?: FixerResult;
}
