// Example live snapshot. Copy to loupe/state/latest.js (gitignored) or import it.
// A snapshot is data, never an inference: unknown stays unknown.
Loupe.live.ingest({
  source: "factory-instance",
  revision: 42,
  observedAt: "2026-12-08T09:58:00Z",
  loops: {
    build: {
      status: "running",
      counts: { queued: 1, running: 7, blocked: 0 },
      currentItem: "lane 2 candidate",
      lastEvent: "candidate verified on the exact commit",
      artifacts: ["candidate commit", "check output"],
      actions: ["attempt journal"]
    },
    review: {
      status: "waiting",
      counts: { queued: 1, running: 0, blocked: 0 },
      currentItem: "PR #77",
      lastEvent: "escalated to a senior reviewer",
      artifacts: ["review verdicts"],
      actions: ["escalation ladder"]
    }
  },
  events: [
    { at: "09:58", stage: "build", text: "candidate verified on the exact commit" },
    { at: "09:52", stage: "review", text: "escalated to a senior reviewer" }
  ]
});
