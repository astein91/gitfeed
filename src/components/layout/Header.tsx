"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/providers/AuthProvider";
import { ContextPanel } from "@/components/context/ContextPanel";

export function Header() {
  const { user, loading, signOut } = useAuth();
  const [showLogin, setShowLogin] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const [email, setEmail] = useState("");
  const [sendingLink, setSendingLink] = useState(false);
  const [linkSent, setLinkSent] = useState(false);

  const handleSendLink = async () => {
    if (!email) return;
    setSendingLink(true);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.ok) {
        setLinkSent(true);
      }
    } finally {
      setSendingLink(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setShowLogin(false);
    setShowContext(false);
  };

  return (
    <>
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/feed" className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight">
              <span className="text-emerald-400">Git</span>Feed
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {loading ? (
              <div className="w-16 h-8 bg-zinc-800 rounded animate-pulse" />
            ) : user ? (
              <>
                <button
                  onClick={() => setShowContext(true)}
                  className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors px-2 py-1 rounded hover:bg-zinc-800"
                  title="Edit your project context"
                >
                  Context
                </button>
                <div className="relative group">
                  <button className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors px-2 py-1 rounded hover:bg-zinc-800 max-w-[120px] sm:max-w-none truncate">
                    {user.email}
                  </button>
                  <div className="absolute right-0 top-full mt-1 bg-zinc-900 border border-zinc-700 rounded-lg shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity py-1 min-w-[120px]">
                    <button
                      onClick={handleSignOut}
                      className="block w-full text-left px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <button
                onClick={() => setShowLogin(!showLogin)}
                className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors px-3 py-1.5 rounded-lg border border-emerald-400/30 hover:border-emerald-400/50"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {/* Login dropdown */}
        {showLogin && !user && (
          <div className="max-w-3xl mx-auto px-4 pb-3">
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
              {linkSent ? (
                <p className="text-sm text-emerald-400">
                  Check your email for a magic link.
                </p>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="email"
                    placeholder="your@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSendLink()}
                    className="flex-1 text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={handleSendLink}
                    disabled={sendingLink || !email}
                    className="text-sm bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    {sendingLink ? "Sending..." : "Send link"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Context panel modal */}
      {showContext && (
        <ContextPanel onClose={() => setShowContext(false)} />
      )}
    </>
  );
}
