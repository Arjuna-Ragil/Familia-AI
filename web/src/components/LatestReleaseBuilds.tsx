'use client';

import { useEffect, useState } from 'react';

const REPO = 'Arjuna-Ragil/Familia-AI';
const LATEST_DOWNLOAD_BASE = `https://github.com/${REPO}/releases/latest/download`;
const LATEST_RELEASE_PAGE = `https://github.com/${REPO}/releases/latest`;
const ALL_RELEASES_PAGE = `https://github.com/${REPO}/releases`;

interface GitHubAsset {
  name: string;
  size: number;
  browser_download_url: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubAsset[];
}

interface BuildArtifact {
  label: string;
  filename: string;
  primary?: boolean;
}

interface DesktopBuildGroup {
  os: string;
  arch: string;
  notes: string;
  artifacts: BuildArtifact[];
}

const DESKTOP_BUILDS: DesktopBuildGroup[] = [
  {
    os: 'Windows',
    arch: 'amd64',
    notes:
      'Official installer & portable executable. Includes Ghost Mode (Win+Alt+H) and Proactive Companion.',
    artifacts: [
      {
        label: 'Download Installer (.exe)',
        filename: 'Familia-PC-windows-amd64-installer.exe',
        primary: true,
      },
      {
        label: 'Download Portable (.exe)',
        filename: 'Familia-PC-windows-amd64-portable.exe',
      },
    ],
  },
  {
    os: 'macOS',
    arch: 'Universal',
    notes:
      'Apple Silicon & Intel universal disk image. Includes Ghost Mode (Cmd+Option+H).',
    artifacts: [
      {
        label: 'Download Universal (.dmg)',
        filename: 'Familia-PC-macOS-universal.dmg',
        primary: true,
      },
    ],
  },
  {
    os: 'Linux',
    arch: 'amd64',
    notes:
      'Portable archive or buildable via Wails CLI (GTK3 / WebKit2GTK).',
    artifacts: [
      {
        label: 'Download Archive (.tar.gz)',
        filename: 'Familia-PC-Linux-amd64.tar.gz',
        primary: true,
      },
    ],
  },
];

function formatBytes(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function LatestReleaseBuilds() {
  const [releaseTag, setReleaseTag] = useState<string | null>(null);
  const [releaseUrl, setReleaseUrl] = useState<string>(LATEST_RELEASE_PAGE);
  const [assetMap, setAssetMap] = useState<Record<string, GitHubAsset>>({});

  useEffect(() => {
    const controller = new AbortController();

    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: GitHubReleaseResponse | null) => {
        if (!data) return;
        if (data.tag_name) setReleaseTag(data.tag_name);
        if (data.html_url) setReleaseUrl(data.html_url);
        if (Array.isArray(data.assets)) {
          const map: Record<string, GitHubAsset> = {};
          for (const asset of data.assets) {
            map[asset.name] = asset;
          }
          setAssetMap(map);
        }
      })
      .catch(() => {
        // Fallback silently to permanent /releases/latest/download/* links
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="mb-14">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-pink-200 bg-pink-50 px-3.5 py-1 text-xs font-mono text-pink-700">
          <span className="h-1.5 w-1.5 rounded-full bg-pink-500" />
          <span>
            {releaseTag
              ? `Latest Release · ${releaseTag}`
              : 'Direct Latest Release Downloads'}
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono">
          <a
            href={releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-gray-600 hover:text-gray-950 transition-colors"
          >
            Release Notes ↗
          </a>
          <a
            href={ALL_RELEASES_PAGE}
            target="_blank"
            rel="noopener noreferrer"
            className="text-gray-500 hover:text-gray-950 transition-colors"
          >
            All Versions ↗
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {DESKTOP_BUILDS.map((item) => (
          <div
            key={item.os}
            className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-950">{item.os}</h2>
                <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-mono text-gray-600">
                  {item.arch}
                </span>
              </div>
              <p className="text-sm text-gray-600 leading-relaxed mb-5">
                {item.notes}
              </p>

              <ul className="space-y-2 mb-6">
                {item.artifacts.map((art) => {
                  const live = assetMap[art.filename];
                  const sizeLabel = formatBytes(live?.size);
                  const href =
                    live?.browser_download_url ??
                    `${LATEST_DOWNLOAD_BASE}/${art.filename}`;

                  return (
                    <li key={art.filename}>
                      <a
                        href={href}
                        className="group flex items-center justify-between gap-2 rounded-lg bg-gray-50 border border-gray-200/80 px-3 py-2 text-xs font-mono text-gray-700 hover:border-pink-300 hover:bg-pink-50/40 transition-colors"
                      >
                        <span className="truncate">{art.filename}</span>
                        {sizeLabel ? (
                          <span className="shrink-0 text-[10px] text-gray-400 group-hover:text-pink-600">
                            {sizeLabel}
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] text-gray-400 group-hover:text-pink-600">
                            ↓
                          </span>
                        )}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="space-y-2">
              {item.artifacts.map((art) => {
                const live = assetMap[art.filename];
                const href =
                  live?.browser_download_url ??
                  `${LATEST_DOWNLOAD_BASE}/${art.filename}`;

                return (
                  <a
                    key={`btn-${art.filename}`}
                    href={href}
                    className={
                      art.primary
                        ? 'inline-flex w-full items-center justify-center gap-2 rounded-full bg-gray-950 text-white px-5 py-2.5 text-sm font-semibold hover:bg-gray-800 transition-colors'
                        : 'inline-flex w-full items-center justify-center gap-2 rounded-full border border-gray-200 bg-white text-gray-800 px-5 py-2 text-xs font-semibold hover:border-pink-300 hover:bg-pink-50/40 transition-colors'
                    }
                  >
                    <span>↓</span>
                    <span>{art.label}</span>
                  </a>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
