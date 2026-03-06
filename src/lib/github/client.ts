import type { GitHubSearchResponse, GitHubSearchResult } from "@/types/pipeline";

const GITHUB_API = "https://api.github.com";

let remainingRequests = 5000;
let resetTime = 0;

async function githubFetch<T>(path: string): Promise<T> {
  if (remainingRequests < 10 && Date.now() / 1000 < resetTime) {
    const waitMs = (resetTime - Date.now() / 1000 + 1) * 1000;
    console.log(`Rate limit near, waiting ${Math.ceil(waitMs / 1000)}s`);
    await new Promise((r) => setTimeout(r, waitMs));
  }

  const res = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    next: { revalidate: 0 },
  });

  remainingRequests = parseInt(
    res.headers.get("x-ratelimit-remaining") || "5000",
  );
  resetTime = parseInt(res.headers.get("x-ratelimit-reset") || "0");

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status}: ${body}`);
  }

  return res.json();
}

export async function searchRepos(
  query: string,
  sort: string = "stars",
  perPage: number = 30,
): Promise<GitHubSearchResponse> {
  const encoded = encodeURIComponent(query);
  return githubFetch(
    `/search/repositories?q=${encoded}&sort=${sort}&order=desc&per_page=${perPage}`,
  );
}

export async function fetchRepo(fullName: string): Promise<GitHubSearchResult> {
  return githubFetch<GitHubSearchResult>(`/repos/${fullName}`);
}

export async function fetchReadme(fullName: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${fullName}/HEAD/README.md`,
      { next: { revalidate: 0 } },
    );
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 2000);
  } catch {
    return null;
  }
}
