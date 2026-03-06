"use client";

import { useState, useEffect, useCallback } from "react";
import type { ProjectContext } from "@/types/search";

interface ContextPanelProps {
  onClose: () => void;
}

function emptyProject(): ProjectContext {
  return { name: "", description: "", goals: [""] };
}

const CLAUDE_PROMPT = `Explore my machine to understand everything I'm building. Check these locations:

1. ~/.claude/projects/ — read every MEMORY.md file you find
2. Look at project directories referenced in those paths
3. Check ~/Desktop, ~/Documents, ~/Projects, ~/dev, ~/code, ~/repos for any code projects
4. Read any CLAUDE.md, README.md, or package.json files you find in project roots

From everything you discover, return ONLY a JSON object (no markdown, no explanation):

{"projects":[{"name":"project name","description":"what it does in one sentence","goals":["goal1","goal2"]}],"interests":"comma-separated areas of interest based on patterns you see across all my work"}

Include ALL projects you find, not just the current one. Focus on intent and problem domain, not languages or frameworks.`;

type View = "form" | "import";

export function ContextPanel({ onClose }: ContextPanelProps) {
  const [view, setView] = useState<View>("form");
  const [projects, setProjects] = useState<ProjectContext[]>([emptyProject()]);
  const [interests, setInterests] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pasteValue, setPasteValue] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadContext = useCallback(async () => {
    try {
      const res = await fetch("/api/context");
      const data = await res.json();
      if (data.contexts?.length > 0) {
        const ctx = data.contexts[0];
        if (ctx.projects?.length > 0) setProjects(ctx.projects);
        if (ctx.interests) setInterests(ctx.interests);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  const handleSave = async () => {
    const validProjects = projects.filter((p) => p.name && p.description);
    if (validProjects.length === 0) return;

    setSaving(true);
    try {
      const res = await fetch("/api/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projects: validProjects.map((p) => ({
            ...p,
            goals: p.goals.filter(Boolean),
          })),
          interests: interests || undefined,
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPrompt = async () => {
    await navigator.clipboard.writeText(CLAUDE_PROMPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleImportPaste = () => {
    setPasteError("");
    try {
      // Strip markdown fences, collapse whitespace/newlines from terminal wrapping
      const cleaned = pasteValue
        .trim()
        .replace(/^```(?:json)?\s*/, "")
        .replace(/\s*```$/, "")
        .replace(/\n\s*/g, " ");
      const parsed = JSON.parse(cleaned);

      if (!parsed.projects || !Array.isArray(parsed.projects)) {
        setPasteError("JSON must have a \"projects\" array.");
        return;
      }

      const imported: ProjectContext[] = parsed.projects.map(
        (p: Record<string, unknown>) => ({
          name: String(p.name || ""),
          description: String(p.description || ""),
          goals: Array.isArray(p.goals)
            ? p.goals.map(String)
            : [""],
        }),
      );

      if (imported.length === 0 || !imported[0].name) {
        setPasteError("No valid projects found in JSON.");
        return;
      }

      setProjects(imported);
      if (parsed.interests) setInterests(String(parsed.interests));
      setPasteValue("");
      setView("form");
    } catch {
      setPasteError("Invalid JSON. Make sure you copied the full response.");
    }
  };

  const updateProject = (
    idx: number,
    field: keyof ProjectContext,
    value: string | string[],
  ) => {
    setProjects((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)),
    );
  };

  const addGoal = (projectIdx: number) => {
    setProjects((prev) =>
      prev.map((p, i) =>
        i === projectIdx ? { ...p, goals: [...p.goals, ""] } : p,
      ),
    );
  };

  const updateGoal = (projectIdx: number, goalIdx: number, value: string) => {
    setProjects((prev) =>
      prev.map((p, i) =>
        i === projectIdx
          ? { ...p, goals: p.goals.map((g, gi) => (gi === goalIdx ? value : g)) }
          : p,
      ),
    );
  };

  const removeGoal = (projectIdx: number, goalIdx: number) => {
    setProjects((prev) =>
      prev.map((p, i) =>
        i === projectIdx
          ? { ...p, goals: p.goals.filter((_, gi) => gi !== goalIdx) }
          : p,
      ),
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-center pt-20">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg mx-4 max-h-[70vh] overflow-y-auto">
        <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 px-5 py-3 flex items-center justify-between">
          <h2 className="font-semibold text-zinc-100">
            {view === "form" ? "What are you building?" : "Import from Claude Code"}
          </h2>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-300 text-lg"
          >
            &times;
          </button>
        </div>

        {loading ? (
          <div className="p-5 space-y-3">
            <div className="h-8 bg-zinc-800 rounded animate-pulse" />
            <div className="h-20 bg-zinc-800 rounded animate-pulse" />
          </div>
        ) : view === "import" ? (
          <div className="p-5 space-y-4">
            <div>
              <p className="text-sm text-zinc-300 mb-3">
                1. Copy this prompt and paste it into any Claude Code session:
              </p>
              <div className="relative">
                <pre className="text-xs bg-zinc-800 border border-zinc-700 rounded-lg p-3 text-zinc-300 whitespace-pre-wrap">
                  {CLAUDE_PROMPT}
                </pre>
                <button
                  onClick={handleCopyPrompt}
                  className="absolute top-2 right-2 text-xs bg-zinc-700 hover:bg-zinc-600 text-zinc-300 px-2 py-1 rounded transition-colors"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm text-zinc-300 mb-2">
                2. Paste the JSON response here:
              </p>
              <textarea
                placeholder='{"projects":[{"name":"...","description":"...","goals":["..."]}]}'
                value={pasteValue}
                onChange={(e) => {
                  setPasteValue(e.target.value);
                  setPasteError("");
                }}
                rows={5}
                className="w-full text-xs font-mono bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500 resize-none"
              />
              {pasteError && (
                <p className="text-xs text-red-400 mt-1">{pasteError}</p>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleImportPaste}
                disabled={!pasteValue.trim()}
                className="text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors"
              >
                Import
              </button>
              <button
                onClick={() => setView("form")}
                className="text-sm text-zinc-500 hover:text-zinc-300"
              >
                Back to form
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-6">
            {/* Import button */}
            <button
              onClick={() => setView("import")}
              className="w-full text-sm text-left bg-zinc-800/50 border border-zinc-700/50 border-dashed rounded-lg px-4 py-3 text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 transition-colors"
            >
              Import from Claude Code &rarr;
              <span className="block text-xs text-zinc-600 mt-0.5">
                Auto-detect your projects from any Claude Code session
              </span>
            </button>

            {projects.map((project, pIdx) => (
              <div
                key={pIdx}
                className="space-y-3 pb-4 border-b border-zinc-800 last:border-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500 uppercase tracking-wider">
                    Project {pIdx + 1}
                  </span>
                  {projects.length > 1 && (
                    <button
                      onClick={() =>
                        setProjects((prev) => prev.filter((_, i) => i !== pIdx))
                      }
                      className="text-xs text-zinc-600 hover:text-red-400"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  placeholder="Project name"
                  value={project.name}
                  onChange={(e) => updateProject(pIdx, "name", e.target.value)}
                  className="w-full text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
                />

                <textarea
                  placeholder="What does this project do?"
                  value={project.description}
                  onChange={(e) =>
                    updateProject(pIdx, "description", e.target.value)
                  }
                  rows={2}
                  className="w-full text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500 resize-none"
                />

                <div className="space-y-2">
                  <span className="text-xs text-zinc-500">Goals</span>
                  {project.goals.map((goal, gIdx) => (
                    <div key={gIdx} className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g., personalization engine"
                        value={goal}
                        onChange={(e) =>
                          updateGoal(pIdx, gIdx, e.target.value)
                        }
                        className="flex-1 text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
                      />
                      {project.goals.length > 1 && (
                        <button
                          onClick={() => removeGoal(pIdx, gIdx)}
                          className="text-zinc-600 hover:text-red-400 px-2"
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    onClick={() => addGoal(pIdx)}
                    className="text-xs text-emerald-400 hover:text-emerald-300"
                  >
                    + Add goal
                  </button>
                </div>
              </div>
            ))}

            <button
              onClick={() => setProjects((prev) => [...prev, emptyProject()])}
              className="text-sm text-emerald-400 hover:text-emerald-300"
            >
              + Add another project
            </button>

            <div>
              <label className="text-xs text-zinc-500 block mb-1">
                Other interests (optional)
              </label>
              <input
                type="text"
                placeholder="e.g., AI agents, real-time systems, dev tools"
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                className="w-full text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors"
              >
                {saving ? "Saving..." : saved ? "Saved!" : "Save context"}
              </button>
              <button
                onClick={onClose}
                className="text-sm text-zinc-500 hover:text-zinc-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
