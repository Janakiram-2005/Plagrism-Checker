import React, { useState } from "react";
import {
  UserPlus,
  Users,
  Clock,
  Activity,
  Check,
  X,
  PauseCircle,
  PlayCircle,
  Trash2,
  Shield,
  RefreshCw,
  HardDrive,
} from "lucide-react";

export default function AdminPanel({
  adminState,
  loading,
  onRefresh,
  onAddFriend,
  onToggleStatus,
  onUpdateLimit,
  onRemoveFriend,
  onDismissRequest,
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [dailyLimit, setDailyLimit] = useState(25);
  const [busyEmail, setBusyEmail] = useState("");

  const friends = adminState?.friends || [];
  const pending = adminState?.pending_requests || [];
  const stats = adminState?.stats || {
    total_friends: 0,
    active_friends: 0,
    pending_count: 0,
    runs_today: 0,
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusyEmail("add");
    const ok = await onAddFriend({
      email: email.trim(),
      name: name.trim(),
      daily_limit: Number(dailyLimit) || 25,
    });
    setBusyEmail("");
    if (ok) {
      setEmail("");
      setName("");
    }
  };

  const handleQuickApprove = async (req) => {
    setBusyEmail(req.email);
    await onAddFriend({
      email: req.email,
      name: req.name || "",
      daily_limit: 25,
    });
    setBusyEmail("");
  };

  return (
    <div className="space-y-4">
      {/* Header + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-white">
              Admin Access Manager
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-300">
              <HardDrive className="h-3 w-3 text-cyan-400" />
              {adminState?.storage_mode === "gcs"
                ? "Cloud Storage Allowlist"
                : "Local JSON Allowlist"}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Admin: <span className="font-mono text-slate-200">{adminState?.admin_email}</span> · Add friends&apos; Gmail addresses, pause access, or adjust daily Vertex API limits.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Friends</span>
            <Users className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-white">
            {stats.total_friends}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Access</span>
            <PlayCircle className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
            {stats.active_friends}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Requests</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-300">
            {stats.pending_count}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Friend Runs Today</span>
            <Activity className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-violet-300">
            {stats.runs_today}
          </p>
        </div>
      </div>

      {/* Grant Access Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
          <UserPlus className="h-4 w-4 text-emerald-400" />
          <span>Add Friend Email</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="friend@gmail.com"
            className="md:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nickname (optional)"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={1000}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              title="Daily API run limit"
              className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyEmail === "add"}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Grant</span>
            </button>
          </div>
        </div>
      </form>

      {/* Pending Requests Queue */}
      {pending.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <Clock className="h-4 w-4 text-amber-400" />
            <span>Pending Access Requests ({pending.length})</span>
          </div>
          <div className="space-y-2">
            {pending.map((req) => (
              <div
                key={req.email}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/90 px-3.5 py-2.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      {req.name}
                    </span>
                    <span className="font-mono text-xs text-amber-300">
                      {req.email}
                    </span>
                  </div>
                  {req.note && (
                    <p className="text-[11px] text-slate-400">
                      &ldquo;{req.note}&rdquo;
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyEmail === req.email}
                    onClick={() => handleQuickApprove(req)}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 transition cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissRequest(req.email)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:text-rose-300 transition cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Dismiss</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Approved Friends Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/75 overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-3 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Allowed Friends ({friends.length})
          </h3>
        </div>

        {friends.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No friends added yet. Enter a friend&apos;s Gmail address above to
            grant access.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Friend</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Today / Limit</th>
                  <th className="px-4 py-2.5">Total Runs</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {friends.map((friend) => {
                  const isActive = friend.status === "active";
                  return (
                    <tr key={friend.email} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-100">
                          {friend.name}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {friend.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            isActive
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : "border-amber-500/35 bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {isActive ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200">
                        <span>
                          {friend.used_today} / {friend.daily_limit}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateLimit(friend.email, friend.daily_limit + 10)
                          }
                          className="ml-2 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-300 hover:border-emerald-500/50 cursor-pointer"
                          title="Increase daily limit by +10"
                        >
                          +10
                        </button>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-400">
                        {friend.total_runs}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onToggleStatus(
                                friend.email,
                                isActive ? "paused" : "active"
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-slate-500 transition cursor-pointer"
                          >
                            {isActive ? (
                              <>
                                <PauseCircle className="h-3.5 w-3.5 text-amber-400" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Enable</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFriend(friend.email)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900 px-2 py-1 text-[11px] text-slate-400 hover:border-rose-500/40 hover:text-rose-300 transition cursor-pointer"
                            title="Remove access"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
