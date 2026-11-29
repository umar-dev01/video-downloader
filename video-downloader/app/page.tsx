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
          `Connected — ${data.aria2c ? "aria2c ✓ (16 connections)" : "native downloader (16 fragments)"}, saves to ${data.downloads_folder}`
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
        .filter((t) => t.state !== "completed" && t.state !== "error" && t.taskId)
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
                : t
            )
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
        t.url === currentUrl &&
        t.state !== "completed" &&
        t.state !== "error"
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
              : t
          )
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
            : t
        )
      );

      pollTask(data.task_id);
    } catch {
      setTasks((prev) =>
        prev.map((t) =>
          t.url === currentUrl && t.taskId === ""
            ? {
                ...t,
                state: "error",
                error: "Failed to connect to server. Is the Python backend running?",
              }
            : t
        )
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
    (t) => t.state !== "completed" && t.state !== "error"
  );
  const doneTasks = tasks.filter(
    (t) => t.state === "completed" || t.state === "error"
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
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
        </div>
        <h1>Video Downloader</h1>
        <p className="subtitle">
          Save videos from YouTube, Instagram, TikTok, Twitter, and 1000+ sites — fast.
        </p>
        <div className="hero-tags">
          <span className="hero-tag">YouTube</span>
          <span className="hero-tag">Instagram</span>
          <span className="hero-tag">TikTok</span>
          <span className="hero-tag">Twitter</span>
          <span className="hero-tag">+ 1000 more</span>
        </div>
      </div>

      {/* ── Server status pill ── */}
      <div
        className="card"
        style={{ padding: "10px 18px", fontSize: "0.8rem", marginBottom: "28px" }}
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
        <input
          type="text"
          placeholder="Paste video URL here..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleDownload()}
        />
        <button
          className="btn btn-primary"
          onClick={handleDownload}
          disabled={!url.trim()}
        >
          {activeTasks.length > 0 ? "Add to Queue" : "Download"}
        </button>
      </div>

      {/* ── Download options ── */}
      <div
        className="card"
        style={{ padding: "16px 20px", marginBottom: "28px", display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontSize: "0.9rem",
            color: audioOnly ? "#a78bfa" : "rgba(255,255,255,0.6)",
            cursor: "pointer",
            fontWeight: audioOnly ? 600 : 400,
            transition: "color 0.2s",
          }}
        >
          <input
            type="checkbox"
            checked={audioOnly}
            onChange={(e) => {
              setAudioOnly(e.target.checked);
              if (e.target.checked) setTvCompat(false);
            }}
          />
          🎵 Audio only — download as M4A
        </label>

        {!audioOnly && (
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "0.85rem",
              color: tvCompat ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.4)",
              cursor: "pointer",
              transition: "color 0.2s",
            }}
          >
            <input
              type="checkbox"
              checked={tvCompat}
              onChange={(e) => setTvCompat(e.target.checked)}
            />
            📺 TV-compatible (H.264 · max 1080p) — plays on LCD/TV via USB
          </label>
        )}
      </div>

      {/* ── Active downloads ── */}
      {activeTasks.length > 0 && (
        <div className="card">
          <h3
            style={{
              marginBottom: "16px",
              fontSize: "0.85rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.8px",
              color: "rgba(255,255,255,0.4)",
            }}
          >
            ⬇️ Active — {activeTasks.length}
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
                      style={{
                        fontWeight: 600,
                        fontSize: "0.95rem",
                        lineHeight: 1.4,
                        wordBreak: "break-all",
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
          <h3
            style={{
              marginBottom: "12px",
              fontSize: "0.85rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.8px",
              color: "rgba(255,255,255,0.4)",
            }}
          >
            📋 History
          </h3>
          <ul className="history-list">
            {doneTasks.map((item, i) => (
              <li key={item.taskId || i}>
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: "75%",
                  }}
                >
                  {item.title || item.filename || item.url}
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
      <p
        style={{
          textAlign: "center",
          marginTop: "48px",
          color: "rgba(255,255,255,0.2)",
          fontSize: "0.78rem",
        }}
      >
        Powered by yt-dlp · YouTube · Instagram · TikTok · Twitter · Reddit · Vimeo · 1000+ sites
      </p>
    </div>
  );
}
