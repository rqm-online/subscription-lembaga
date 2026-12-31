import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import { validateWebUrl } from "@/lib/infra-crypto";

export interface GitHubTargetParsed {
  owner: string;
  repo: string;
  htmlUrl: string;
}

export interface GitHubPushResult {
  success: boolean;
  htmlUrl?: string;
  branch?: string;
  commitSha?: string;
  filesPushed?: number;
  durationMs?: number;
  error?: string;
}

export interface GitHubTemplateCreateResult {
  success: boolean;
  htmlUrl?: string;
  fullName?: string;
  error?: string;
}

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  ".vercel",
  "dist",
  "out",
  "build",
  "coverage",
  ".turbo",
  "scratch",
]);

const EXCLUDED_EXACT_FILES = new Set([
  ".ds_store",
  "thumbs.db",
  "tsconfig.tsbuildinfo",
  "next-env.d.ts",
  "nul",
]);

export function shouldExcludeFileForGitHub(relativePosixPath: string): boolean {
  const clean = relativePosixPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean) return true;

  const segments = clean.split("/");
  for (let i = 0; i < segments.length - 1; i++) {
    if (EXCLUDED_DIRS.has(segments[i])) return true;
  }

  const baseName = segments[segments.length - 1].toLowerCase();
  if (EXCLUDED_DIRS.has(baseName)) return true;
  if (EXCLUDED_EXACT_FILES.has(baseName)) return true;

  // Blokir seluruh file .env rahasia (kecuali .env.example)
  if (baseName === ".env" || (baseName.startsWith(".env.") && baseName !== ".env.example")) {
    return true;
  }

  // Blokir file database lokal & log
  if (
    baseName.endsWith(".db") ||
    baseName.endsWith(".db-journal") ||
    baseName.endsWith(".db-wal") ||
    baseName.endsWith(".db-shm") ||
    baseName.endsWith(".sqlite") ||
    baseName.endsWith(".sqlite3") ||
    baseName.endsWith(".log")
  ) {
    return true;
  }

  return false;
}

export function parseGitHubRepoInput(raw: string): GitHubTargetParsed | null {
  const trimmed = raw.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  if (!trimmed) return null;

  // Mendukung format "owner/repo" atau "https://github.com/owner/repo"
  const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shortMatch) {
    return {
      owner: shortMatch[1],
      repo: shortMatch[2],
      htmlUrl: `https://github.com/${shortMatch[1]}/${shortMatch[2]}`,
    };
  }

  const webCheck = validateWebUrl(trimmed, "Link GitHub");
  if (!webCheck.ok || !webCheck.value) return null;

  try {
    const parsed = new URL(webCheck.value);
    if (parsed.hostname.toLowerCase() !== "github.com") return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, "");
    if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) {
      return null;
    }
    return {
      owner,
      repo,
      htmlUrl: `https://github.com/${owner}/${repo}`,
    };
  } catch {
    return null;
  }
}

async function githubFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; rawText: string }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers || {}),
    },
    signal: AbortSignal.timeout(30000),
  });
  const rawText = await res.text();
  let data: T | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as T) : null;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data, rawText };
}

function formatGitHubApiError(status: number, rawMessage?: string, fallback?: string): string {
  const msg = rawMessage || "";
  if (
    status === 403 ||
    /resource not accessible by personal access token/i.test(msg)
  ) {
    return 'Token GitHub tidak memiliki izin tulis ke repository ini ("Resource not accessible by personal access token"). Solusi: gunakan "Tokens (classic)" (ghp_...) dengan centang scope "repo", atau jika memakai Fine-grained token (github_pat_...) wajib beri Repository Access "All repositories" dan izin "Contents: Read and write" (+ "Administration: Read and write" untuk Template).';
  }
  if (status === 401) {
    return "Token GitHub tidak valid atau sudah kedaluwarsa. Periksa kembali token Anda.";
  }
  return msg || fallback || `Permintaan GitHub API gagal (HTTP ${status}).`;
}

function collectLocalWorkspaceFiles(rootDir: string): Array<{ path: string; content: Buffer }> {
  const results: Array<{ path: string; content: Buffer }> = [];

  function walk(currentDir: string, relPrefix: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name)) continue;
        walk(path.join(currentDir, entry.name), relPath);
      } else if (entry.isFile()) {
        if (shouldExcludeFileForGitHub(relPath)) continue;
        const absPath = path.join(currentDir, entry.name);
        const stat = fs.statSync(absPath);
        // Batasi file > 15 MB agar tidak melebihi batas blob API
        if (stat.size > 15 * 1024 * 1024) continue;
        results.push({ path: relPath, content: fs.readFileSync(absPath) });
      }
    }
  }

  walk(rootDir, "");
  return results;
}

function parsePosixTarEntries(tarBuffer: Buffer): Array<{ path: string; content: Buffer }> {
  const files: Array<{ path: string; content: Buffer }> = [];
  let offset = 0;

  while (offset + 512 <= tarBuffer.length) {
    const header = tarBuffer.subarray(offset, offset + 512);
    // End of archive (all-zero block)
    if (header.every((b) => b === 0)) break;

    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const rawPrefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const fullName = rawPrefix ? `${rawPrefix}/${rawName}` : rawName;
    const sizeOctal = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
    const fileSize = sizeOctal ? parseInt(sizeOctal, 8) : 0;
    const typeFlag = String.fromCharCode(header[156] || 48);

    offset += 512;
    const dataEnd = offset + fileSize;
    const paddedBlocks = Math.ceil(fileSize / 512) * 512;

    if ((typeFlag === "0" || typeFlag === "\0") && fullName && fileSize >= 0) {
      // GitHub tarball selalu punya 1 folder root (owner-repo-sha/...), buang segmen pertama
      const slashIdx = fullName.indexOf("/");
      const relPath = slashIdx >= 0 ? fullName.slice(slashIdx + 1) : fullName;
      if (relPath && !shouldExcludeFileForGitHub(relPath)) {
        files.push({
          path: relPath,
          content: Buffer.from(tarBuffer.subarray(offset, dataEnd)),
        });
      }
    }

    offset += paddedBlocks;
  }

  return files;
}

async function fetchMasterRepoFilesViaTarball(
  masterOwner: string,
  masterRepo: string,
  branch: string,
  token: string
): Promise<Array<{ path: string; content: Buffer }>> {
  const res = await fetch(
    `https://api.github.com/repos/${masterOwner}/${masterRepo}/tarball/${encodeURIComponent(branch)}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(45000),
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal mengunduh master repo (${res.status}): ${await res.text()}`);
  }
  const gzBuffer = Buffer.from(await res.arrayBuffer());
  const tarBuffer = zlib.gunzipSync(gzBuffer);
  return parsePosixTarEntries(tarBuffer);
}

export async function createGithubRepoFromTemplate(params: {
  token: string;
  templateRepoInput: string;
  targetRepoInput: string;
  isPrivate: boolean;
  description?: string;
}): Promise<GitHubTemplateCreateResult> {
  const templateParsed = parseGitHubRepoInput(params.templateRepoInput);
  if (!templateParsed) {
    return {
      success: false,
      error: "Format Repo Master Template tidak valid (gunakan owner/repo atau URL GitHub).",
    };
  }

  const targetParsed = parseGitHubRepoInput(params.targetRepoInput);
  if (!targetParsed) {
    return {
      success: false,
      error: "Format Repo Target tidak valid (gunakan owner/repo atau URL GitHub).",
    };
  }

  const res = await githubFetch<{ html_url?: string; full_name?: string; message?: string }>(
    `https://api.github.com/repos/${templateParsed.owner}/${templateParsed.repo}/generate`,
    params.token,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        owner: targetParsed.owner,
        name: targetParsed.repo,
        description: params.description || `Repository aplikasi ${targetParsed.repo}`,
        private: params.isPrivate,
        include_all_branches: false,
      }),
    }
  );

  if (!res.ok || !res.data?.html_url) {
    return {
      success: false,
      error: formatGitHubApiError(
        res.status,
        res.data?.message,
        `Gagal membuat repo dari template (HTTP ${res.status}). Pastikan repo master sudah dicentang sebagai "Template repository" di GitHub Settings.`
      ),
    };
  }

  return {
    success: true,
    htmlUrl: res.data.html_url,
    fullName: res.data.full_name || `${targetParsed.owner}/${targetParsed.repo}`,
  };
}

export async function pushProjectToGithubRepo(params: {
  token: string;
  targetRepoInput: string;
  branch?: string;
  sourceMode: "local" | "github_master";
  masterRepoInput?: string;
  masterBranch?: string;
  commitMessage?: string;
}): Promise<GitHubPushResult> {
  const start = Date.now();
  const target = parseGitHubRepoInput(params.targetRepoInput);
  if (!target) {
    return {
      success: false,
      error: "Link Repository GitHub tujuan tidak valid (contoh: https://github.com/owner/repo).",
    };
  }

  const token = params.token.trim();
  if (!token) {
    return {
      success: false,
      error: "GITHUB_TOKEN belum tersedia di .env ataupun form.",
    };
  }

  try {
    // 1. Cek akses & metadata repo tujuan
    const repoInfo = await githubFetch<{
      default_branch?: string;
      html_url?: string;
      message?: string;
    }>(`https://api.github.com/repos/${target.owner}/${target.repo}`, token);

    if (!repoInfo.ok) {
      return {
        success: false,
        error:
          repoInfo.status === 404
            ? `Repository ${target.owner}/${target.repo} tidak ditemukan atau token tidak memiliki akses.`
            : formatGitHubApiError(repoInfo.status, repoInfo.data?.message),
      };
    }

    const branch = (params.branch || repoInfo.data?.default_branch || "main").trim();

    // 2. Kumpulkan file proyek (dari lokal atau tarball master repo GitHub)
    let projectFiles: Array<{ path: string; content: Buffer }>;
    if (params.sourceMode === "github_master") {
      const master = parseGitHubRepoInput(params.masterRepoInput || "");
      if (!master) {
        return {
          success: false,
          error: "Repo Master GitHub wajib diisi jika memilih mode sumber Master Repo.",
        };
      }
      projectFiles = await fetchMasterRepoFilesViaTarball(
        master.owner,
        master.repo,
        params.masterBranch?.trim() || "main",
        token
      );
    } else {
      const cwd = process.cwd();
      if (!fs.existsSync(path.join(cwd, "package.json"))) {
        return {
          success: false,
          error:
            "Source code lokal tidak tersedia di server ini (mis. production Vercel). Gunakan mode sumber Repo Master GitHub.",
        };
      }
      projectFiles = collectLocalWorkspaceFiles(cwd);
    }

    if (projectFiles.length === 0) {
      return { success: false, error: "Tidak ada file proyek yang ditemukan untuk di-push." };
    }

    // 2b. Fast-path di lingkungan lokal: gunakan git CLI dalam folder temp terisolasi (packfile ~3-6 detik)
    if (process.env.VERCEL !== "1") {
      const cliAttempt = tryPushViaLocalGitCli({
        projectFiles,
        owner: target.owner,
        repo: target.repo,
        branch,
        token,
        commitMessage: params.commitMessage?.trim() || "chore: deploy institution codebase",
        htmlUrl: repoInfo.data?.html_url || target.htmlUrl,
        startedAt: start,
      });
      if (cliAttempt) {
        return cliAttempt;
      }
    }

    // 3. Fallback REST API (untuk Vercel serverless): Cek apakah branch sudah ada
    let parentCommitSha: string | null = null;
    const refRes = await githubFetch<{ object?: { sha?: string } }>(
      `https://api.github.com/repos/${target.owner}/${target.repo}/git/ref/heads/${encodeURIComponent(branch)}`,
      token
    );

    if (refRes.ok && refRes.data?.object?.sha) {
      parentCommitSha = refRes.data.object.sha;
    } else {
      const initRes = await githubFetch<{ commit?: { sha?: string }; message?: string }>(
        `https://api.github.com/repos/${target.owner}/${target.repo}/contents/README.md`,
        token,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: "chore: initialize repository",
            content: Buffer.from(`# ${target.repo}\n`).toString("base64"),
            branch,
          }),
        }
      );

      if (!initRes.ok) {
        // Mungkin branch default bukan `branch`, coba cek ref lagi sebelum gagal
        const retryRef = await githubFetch<{ object?: { sha?: string } }>(
          `https://api.github.com/repos/${target.owner}/${target.repo}/git/ref/heads/${encodeURIComponent(branch)}`,
          token
        );
        if (retryRef.ok && retryRef.data?.object?.sha) {
          parentCommitSha = retryRef.data.object.sha;
        } else {
          return {
            success: false,
            error: formatGitHubApiError(
              initRes.status,
              initRes.data?.message,
              `Gagal menginisialisasi repository kosong (HTTP ${initRes.status}).`
            ),
          };
        }
      } else {
        parentCommitSha = initRes.data?.commit?.sha ?? null;
      }
    }

    // 4. Upload blobs dalam batch (konkurensi 10 + retry rate-limit agar aman untuk ratusan file)
    const treeEntries: Array<{
      path: string;
      mode: "100644";
      type: "blob";
      sha: string;
    }> = [];

    const uploadBlobWithRetry = async (file: { path: string; content: Buffer }) => {
      const encoded = file.content.toString("base64");
      let lastStatus = 0;
      let lastMsg = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        const blobRes = await githubFetch<{ sha?: string; message?: string }>(
          `https://api.github.com/repos/${target.owner}/${target.repo}/git/blobs`,
          token,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: encoded,
              encoding: "base64",
            }),
          }
        );
        if (blobRes.ok && blobRes.data?.sha) {
          return {
            path: file.path,
            mode: "100644" as const,
            type: "blob" as const,
            sha: blobRes.data.sha,
          };
        }
        lastStatus = blobRes.status;
        lastMsg = blobRes.data?.message || "";
        const isRetryable =
          blobRes.status === 429 ||
          blobRes.status >= 500 ||
          (blobRes.status === 403 && /rate limit|abuse/i.test(lastMsg));
        if (!isRetryable || attempt === 2) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
      throw new Error(
        `Gagal upload blob "${file.path}": ${formatGitHubApiError(lastStatus, lastMsg)}`
      );
    };

    const concurrency = 10;
    for (let i = 0; i < projectFiles.length; i += concurrency) {
      const chunk = projectFiles.slice(i, i + concurrency);
      const uploaded = await Promise.all(chunk.map(uploadBlobWithRetry));
      treeEntries.push(...uploaded);
      if (i + concurrency < projectFiles.length) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    // 5. Buat Git Tree lengkap (tanpa base_tree agar snapshot bersih sesuai source)
    const treeRes = await githubFetch<{ sha?: string; message?: string }>(
      `https://api.github.com/repos/${target.owner}/${target.repo}/git/trees`,
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tree: treeEntries }),
      }
    );
    if (!treeRes.ok || !treeRes.data?.sha) {
      return {
        success: false,
        error: treeRes.data?.message || `Gagal membuat Git tree (HTTP ${treeRes.status}).`,
      };
    }

    // 6. Buat Commit
    const commitRes = await githubFetch<{ sha?: string; message?: string }>(
      `https://api.github.com/repos/${target.owner}/${target.repo}/git/commits`,
      token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: params.commitMessage?.trim() || "chore: deploy institution codebase",
          tree: treeRes.data.sha,
          parents: parentCommitSha ? [parentCommitSha] : [],
        }),
      }
    );
    if (!commitRes.ok || !commitRes.data?.sha) {
      return {
        success: false,
        error: commitRes.data?.message || `Gagal membuat commit (HTTP ${commitRes.status}).`,
      };
    }

    // 7. Update atau buat branch ref
    const updateRefRes = await githubFetch<{ message?: string }>(
      `https://api.github.com/repos/${target.owner}/${target.repo}/git/refs/heads/${encodeURIComponent(branch)}`,
      token,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sha: commitRes.data.sha, force: true }),
      }
    );

    if (!updateRefRes.ok) {
      const createRefRes = await githubFetch<{ message?: string }>(
        `https://api.github.com/repos/${target.owner}/${target.repo}/git/refs`,
        token,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ref: `refs/heads/${branch}`,
            sha: commitRes.data.sha,
          }),
        }
      );
      if (!createRefRes.ok) {
        return {
          success: false,
          error:
            createRefRes.data?.message ||
            `Gagal memperbarui branch ${branch} (HTTP ${createRefRes.status}).`,
        };
      }
    }

    return {
      success: true,
      htmlUrl: repoInfo.data?.html_url || target.htmlUrl,
      branch,
      commitSha: commitRes.data.sha,
      filesPushed: treeEntries.length,
      durationMs: Date.now() - start,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Gagal melakukan push ke GitHub.",
    };
  }
}

function tryPushViaLocalGitCli(opts: {
  projectFiles: Array<{ path: string; content: Buffer }>;
  owner: string;
  repo: string;
  branch: string;
  token: string;
  commitMessage: string;
  htmlUrl: string;
  startedAt: number;
}): GitHubPushResult | null {
  try {
    execFileSync("git", ["--version"], { stdio: "ignore", timeout: 5000 });
  } catch {
    return null;
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "rq-gh-push-"));
  try {
    for (const file of opts.projectFiles) {
      const destPath = path.join(tempDir, file.path);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, file.content);
    }

    const runGit = (args: string[], timeoutMs: number = 60000) =>
      execFileSync("git", args, {
        cwd: tempDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: timeoutMs,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: "0",
          GCM_INTERACTIVE: "never",
        },
      });

    runGit(["init", "-b", opts.branch]);
    runGit(["config", "user.name", "Superadmin Deployer"]);
    runGit(["config", "user.email", "noreply@rumahquran.local"]);
    runGit(["add", "-A"]);
    runGit(["commit", "-m", opts.commitMessage]);
    const commitSha = runGit(["rev-parse", "HEAD"]).trim();

    const basicAuth = Buffer.from(`x-access-token:${opts.token}`, "utf8").toString("base64");
    const remoteUrl = `https://github.com/${opts.owner}/${opts.repo}.git`;
    runGit(
      [
        "-c",
        "credential.helper=",
        "-c",
        `http.https://github.com/.extraheader=AUTHORIZATION: basic ${basicAuth}`,
        "push",
        "--force",
        remoteUrl,
        `HEAD:${opts.branch}`,
      ],
      120000
    );

    return {
      success: true,
      htmlUrl: opts.htmlUrl,
      branch: opts.branch,
      commitSha,
      filesPushed: opts.projectFiles.length,
      durationMs: Date.now() - opts.startedAt,
    };
  } catch (error: unknown) {
    const rawMsg =
      error instanceof Error ? error.message : "Gagal melakukan git push lokal.";
    const redacted = rawMsg.split(opts.token).join("[REDACTED]");
    return {
      success: false,
      error: redacted,
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Abaikan error cleanup folder sementara
    }
  }
}
