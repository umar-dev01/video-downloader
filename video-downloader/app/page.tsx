"use client";

import { useState, useRef, useCallback, useEffect } from "react";

interface DownloadTask {
  taskId: string;
  url: string;
  state: string;
  percent: number;
  filename: string;
  title: string;
  error: string;
  speed: number | null;
  eta: number | null;
}

export default function Home() {
  const [url, setUrl] = useState("");
  const [tvCompat, setTvCompat] = useState(true);
  const [audioOnly, setAudioOnly] = useState(false);
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  const [serverStatus, setServerStatus] = useState<string>("checking...");
  const [serverLoading, setServerLoading] = useState(true);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const polledTasksRef = useRef<Set<string>>(new Set());

  // Check server health on mount
  useEffect(() => {
    async function checkServer() {
      try {
        const res = await fetch("/api/health");
        const data = await res.json();
        setServerStatus(
          `Connected — ${data.aria2c ? "aria2c ✓ (16 connections)" : "native downloader (16 fragments)"}, saves to ${data.downloads_folder}`,
        );
      } catch {
        setServerStatus("Server not running — start the Python backend first");
      }
      setServerLoading(false);
    }
    checkServer();
  }, []);

  // Poll progress for a specific task
  const pollTask = useCallback((taskId: string) => {
    if (polledTasksRef.current.has(taskId)) return;
    polledTasksRef.current.add(taskId);
  }, []);

  // Global poller — polls all active tasks every 2 seconds
  useEffect(() => {
    if (pollRef.current) clearInterval(pollRef.current);

    pollRef.current = setInterval(async () => {
      const activeIds = tasks
        .filter(
          (t) => t.state !== "completed" && t.state !== "error" && t.taskId,
        )
        .map((t) => t.taskId);

      if (activeIds.length === 0) return;

      for (const taskId of activeIds) {
        try {
          const res = await fetch(`/api/progress/${taskId}`);
          const data = await res.json();

          setTasks((prev) =>
            prev.map((t) =>
              t.taskId === taskId
                ? {
                    ...t,
                    state: data.state,
                    percent: data.percent || 0,
                    filename: data.filename || t.filename,
                    title: data.title || t.title,
                    error: data.error || "",
                    speed: data.speed || null,
                    eta: data.eta || null,
                  }
                : t,
            ),
          );
        } catch {
          // server might be down
        }
      }
    }, 2000);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [tasks]);

  const handleDownload = async () => {
    const currentUrl = url.trim();
    if (!currentUrl) return;

    const alreadyActive = tasks.some(
      (t) =>
        t.url === currentUrl && t.state !== "completed" && t.state !== "error",
    );
    if (alreadyActive) {
      setUrl("");
      return;
    }

    const newTask: DownloadTask = {
      taskId: "",
      url: currentUrl,
      state: "starting",
      percent: 0,
      filename: "",
      title: "",
      error: "",
      speed: null,
      eta: null,
    };

    setTasks((prev) => [...prev, newTask]);
    setUrl("");

    try {
      const res = await fetch("/api/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: currentUrl,
          tv_compat: tvCompat,
          audio_only: audioOnly,
        }),
      });

      const data = await res.json();

      if (data.error) {
        setTasks((prev) =>
          prev.map((t) =>
            t.url === currentUrl && t.taskId === ""
              ? { ...t, state: "error", error: data.error }
              : t,
          ),
        );
        return;
      }

      setTasks((prev) =>
        prev.map((t) =>
          t.url === currentUrl && t.taskId === ""
            ? {
                ...t,
                taskId: data.task_id,
                state: data.status === "started" ? "downloading" : "queued",
              }
            : t,
        ),
      );

      pollTask(data.task_id);
    } catch {
      setTasks((prev) =>
        prev.map((t) =>
          t.url === currentUrl && t.taskId === ""
            ? {
                ...t,
                state: "error",
                error:
                  "Failed to connect to server. Is the Python backend running?",
              }
            : t,
        ),
      );
    }
  };

  const formatSpeed = (bytes: number | null) => {
    if (!bytes) return "";
    if (bytes > 1048576) return `${(bytes / 1048576).toFixed(1)} MB/s`;
    return `${(bytes / 1024).toFixed(0)} KB/s`;
  };

  const formatEta = (seconds: number | null) => {
    if (!seconds) return "";
    if (seconds > 60) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    return `${seconds}s`;
  };

  const activeTasks = tasks.filter(
    (t) => t.state !== "completed" && t.state !== "error",
  );
  const doneTasks = tasks.filter(
    (t) => t.state === "completed" || t.state === "error",
  );

  const stateLabel = (s: string) => {
    if (s === "queued") return "⏳ queued";
    if (s === "starting") return "🔄 starting";
    if (s === "downloading") return "⬇️ downloading";
    if (s === "processing") return "⚙️ processing";
    if (s === "completed") return "✅ done";
    if (s === "error") return "❌ error";
    return s;
  };

  const isConnected = serverStatus.includes("Connected");

  return (
    <div className="container">
      {/* ── Hero header ── */}
      <div className="hero">
        <div className="hero-icon">
          <svg
            width="34"
            height="34"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </div>
        <h1>Video Downloader</h1>
        <p className="subtitle">
          Save videos from YouTube, Instagram, TikTok, Twitter, and 1000+ sites
          — fast.
        </p>
        <div className="hero-tags">
          <span className="hero-tag hero-tag-yt">YouTube</span>
          <span className="hero-tag hero-tag-ig">Instagram</span>
          <span className="hero-tag hero-tag-tt">TikTok</span>
          <span className="hero-tag hero-tag-tw">Twitter</span>
          <span className="hero-tag hero-tag-more">+ 1000 more</span>
        </div>
      </div>

      {/* ── Server status pill ── */}
      <div
        className="card status-card"
        style={{
          padding: "10px 18px",
          fontSize: "0.8rem",
          marginBottom: "28px",
          ["--status-color" as string]: isConnected ? "#34d399" : "#fbbf24",
        }}
      >
        {serverLoading ? (
          <span className="skeleton-status-dot" />
        ) : (
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              color: isConnected ? "#34d399" : "#fbbf24",
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: isConnected ? "#34d399" : "#fbbf24",
                boxShadow: isConnected
                  ? "0 0 8px rgba(52,211,153,0.8)"
                  : "0 0 8px rgba(251,191,36,0.8)",
                flexShrink: 0,
                display: "inline-block",
              }}
            />
            {serverStatus}
          </span>
        )}
      </div>

      {/* ── URL input ── */}
      <div className="input-group">
        <div className="input-wrapper">
          <input
            type="text"
            placeholder="Paste a YouTube, TikTok, Instagram URL..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleDownload()}
            style={{ paddingRight: url ? "42px" : "20px" }}
          />
          <span className="input-icon">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
          </span>
          {url && (
            <button
              className="input-clear"
              onClick={() => setUrl("")}
              tabIndex={-1}
              aria-label="Clear URL"
            >
              <svg
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>
        <button
          className="btn btn-primary"
          onClick={handleDownload}
          disabled={!url.trim()}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ flexShrink: 0 }}
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          {activeTasks.length > 0 ? "Add to Queue" : "Download"}
        </button>
      </div>

      {/* ── Download options ── */}
      <div
        className="card"
        style={{
          padding: "16px 20px",
          marginBottom: "28px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <p
          style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.8px",
            color: "rgba(255,255,255,0.3)",
            marginBottom: "2px",
          }}
        >
          Download options
        </p>
        {/* Audio only */}
        <label className="toggle-row">
          <span
            className="toggle-row-label"
            style={{
              color: audioOnly ? "#c4b5fd" : "rgba(255,255,255,0.6)",
              fontWeight: audioOnly ? 600 : 400,
            }}
          >
            🎵 Audio only — download as M4A
          </span>
          <span className="toggle">
            <input
              type="checkbox"
              checked={audioOnly}
              onChange={(e) => {
                setAudioOnly(e.target.checked);
                if (e.target.checked) setTvCompat(false);
              }}
            />
            <span className="toggle-track" />
            <span className="toggle-thumb" />
          </span>
        </label>

        {/* TV compatible */}
        {!audioOnly && (
          <>
            <div
              style={{
                height: 1,
                background:
                  "linear-gradient(90deg, transparent, rgba(167,139,250,0.3), transparent)",
              }}
            />
            <label className="toggle-row">
              <span
                className="toggle-row-label"
                style={{
                  color: tvCompat
                    ? "rgba(255,255,255,0.8)"
                    : "rgba(255,255,255,0.4)",
                }}
              >
                📺 TV-compatible (H.264 · max 1080p) — plays on LCD/TV via USB
              </span>
              <span className="toggle">
                <input
                  type="checkbox"
                  checked={tvCompat}
                  onChange={(e) => setTvCompat(e.target.checked)}
                />
                <span className="toggle-track" />
                <span className="toggle-thumb" />
              </span>
            </label>
          </>
        )}
      </div>

      {/* ── Active downloads ── */}
      {activeTasks.length > 0 && (
        <div className="card">
          <h3 className="section-title">
            Active Downloads — {activeTasks.length}
          </h3>

          {activeTasks.map((task, i) => (
            <div
              key={task.taskId || i}
              style={{
                paddingBottom: i < activeTasks.length - 1 ? "18px" : 0,
                marginBottom: i < activeTasks.length - 1 ? "18px" : 0,
                borderBottom:
                  i < activeTasks.length - 1
                    ? "1px solid rgba(255,255,255,0.06)"
                    : "none",
              }}
            >
              {task.state === "starting" && !task.taskId ? (
                /* skeleton while backend hasn't responded */
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "12px",
                    }}
                  >
                    <div className="skeleton-line" style={{ width: "52%" }} />
                    <div className="skeleton-badge" />
                  </div>
                  <div className="skeleton-bar" style={{ width: "100%" }} />
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <div className="skeleton-line" style={{ width: "32px" }} />
                    <div className="skeleton-line" style={{ width: "72px" }} />
                    <div className="skeleton-line" style={{ width: "56px" }} />
                  </div>
                </>
              ) : (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: "12px",
                      marginBottom: "10px",
                    }}
                  >
                    <span
                      title={task.title || task.url}
                      style={{
                        fontWeight: 600,
                        fontSize: "0.95rem",
                        lineHeight: 1.4,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "72%",
                      }}
                    >
                      {task.title || task.url}
                    </span>
                    <span className={`status-badge status-${task.state}`}>
                      {stateLabel(task.state)}
                    </span>
                  </div>

                  <div className="progress-container">
                    <div className="progress-bar-bg">
                      <div
                        className="progress-bar"
                        style={{ width: `${task.percent}%` }}
                      />
                    </div>
                    <div className="progress-info">
                      <span>{task.percent.toFixed(1)}%</span>
                      {task.speed && <span>{formatSpeed(task.speed)}</span>}
                      {task.eta && <span>ETA {formatEta(task.eta)}</span>}
                      {task.filename && <span>{task.filename}</span>}
                    </div>
                  </div>

                  {task.error && (
                    <div className="error-message">{task.error}</div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── History ── */}
      {doneTasks.length > 0 && (
        <div className="card">
          <h3 className="section-title">Download History</h3>
          <ul className="history-list">
            {doneTasks.map((item, i) => (
              <li key={item.taskId || i}>
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    overflow: "hidden",
                  }}
                >
                  {item.state === "completed" ? (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ flexShrink: 0 }}
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#f87171"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ flexShrink: 0 }}
                    >
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  )}
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.title || item.filename || item.url}
                  </span>
                </span>
                <span className={`status-badge status-${item.state}`}>
                  {stateLabel(item.state)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Footer ── */}
      <footer className="site-footer">
        <p className="footer-label">
          Open source · free to use · contributions welcome
          <span
            style={{
              marginLeft: "10px",
              padding: "2px 8px",
              borderRadius: "10px",
              background: "rgba(167,139,250,0.15)",
              border: "1px solid rgba(167,139,250,0.25)",
              color: "#a78bfa",
              fontSize: "0.7rem",
              fontWeight: 700,
            }}
          >
            v1.0
          </span>
        </p>
        <p className="footer-label" style={{ marginTop: "-8px" }}>
          Made with <span style={{ color: "#f87171" }}>♥</span> by{" "}
          <a
            href="https://www.linkedin.com/in/umar-tech-dev/"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: "#a78bfa",
              textDecoration: "none",
              fontWeight: 600,
              borderBottom: "1px solid transparent",
              transition: "border-color 0.2s",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.borderBottomColor = "#a78bfa")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.borderBottomColor = "transparent")
            }
          >
            Umar Fazal
          </a>
        </p>
        <div className="footer-links">
          <a
            href="https://github.com/umar-dev01/video-downloader"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link footer-link-github"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.477 2 2 6.484 2 12.021c0 4.428 2.865 8.185 6.839 9.504.5.092.682-.217.682-.482 0-.237-.009-.868-.013-1.703-2.782.605-3.369-1.342-3.369-1.342-.454-1.154-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.026 2.747-1.026.546 1.378.202 2.397.1 2.65.64.7 1.028 1.595 1.028 2.688 0 3.848-2.338 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.579.688.481C19.138 20.203 22 16.447 22 12.021 22 6.484 17.523 2 12 2z" />
            </svg>
            Source Code
            <span
              style={{
                fontSize: "0.7rem",
                background: "rgba(255,255,255,0.1)",
                padding: "2px 7px",
                borderRadius: "10px",
                marginLeft: "2px",
              }}
            >
              ⭐ Star
            </span>
          </a>
          <a
            href="https://www.linkedin.com/in/umar-tech-dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link footer-link-linkedin"
          >
            {/* LinkedIn icon */}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
            </svg>
            LinkedIn
          </a>
        </div>
      </footer>
    </div>
  );
}
