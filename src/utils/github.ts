import { Octokit } from "@octokit/rest";
import type { FileDiff, PRInfo } from "../types/index.js";

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });

export async function getPRInfo(
  owner: string,
  repo: string,
  prNumber: number,
): Promise<PRInfo> {
  const { data } = await octokit.pulls.get({ owner, repo, pull_number: prNumber });
  return {
    owner,
    repo,
    number: prNumber,
    title: data.title,
    body: data.body ?? null,
    baseSha: data.base.sha,
    headSha: data.head.sha,
    author: data.user?.login ?? "unknown",
  };
}

export async function getPRDiffs(
  owner: string,
  repo: string,
  prNumber: number,
): Promise<FileDiff[]> {
  const { data } = await octokit.pulls.listFiles({
    owner,
    repo,
    pull_number: prNumber,
    per_page: 100,
  });

  return data.map((f) => ({
    filename: f.filename,
    status: f.status as FileDiff["status"],
    patch: f.patch,
    additions: f.additions,
    deletions: f.deletions,
  }));
}

export async function postPRComment(
  owner: string,
  repo: string,
  prNumber: number,
  body: string,
): Promise<string> {
  const { data } = await octokit.issues.createComment({
    owner,
    repo,
    issue_number: prNumber,
    body,
  });
  return data.html_url;
}

/** Format diffs into a single string suitable for Claude context. */
export function formatDiffsForPrompt(diffs: FileDiff[]): string {
  const relevant = diffs.filter((d) => d.patch && d.status !== "removed");
  if (relevant.length === 0) return "No changed files with patches found.";

  return relevant
    .map(
      (d) =>
        `=== ${d.filename} (${d.status}, +${d.additions}/-${d.deletions}) ===\n${d.patch ?? ""}`,
    )
    .join("\n\n");
}
