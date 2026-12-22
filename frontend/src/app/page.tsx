"use client";

import { useState } from "react";
import Link from "next/link";
import { connectWallet } from "@/lib/contract";

export default function HomePage() {
  const [wallet, setWallet] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  async function handleConnect() {
    setConnecting(true);
    try {
      const address = await connectWallet();
      setWallet(address);
    } catch (e) {
      alert("Could not connect wallet. Install MetaMask.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 text-white">
      {/* NAV */}
      <nav className="flex items-center justify-between px-8 py-4 border-b border-white/10">
        <span className="text-xl font-bold tracking-tight">
          Decent<span className="text-purple-400">Work</span>
        </span>
        <div className="flex gap-6 items-center text-sm">
          <Link href="/jobs" className="text-slate-300 hover:text-white transition">Browse Jobs</Link>
          <Link href="/post" className="text-slate-300 hover:text-white transition">Post a Job</Link>
          {wallet ? (
            <span className="bg-purple-900/60 border border-purple-500/40 text-purple-200 px-3 py-1 rounded-full text-xs font-mono">
              {wallet.slice(0, 6)}…{wallet.slice(-4)}
            </span>
          ) : (
            <button
              onClick={handleConnect}
              disabled={connecting}
              className="bg-purple-600 hover:bg-purple-500 disabled:opacity-50 px-4 py-1.5 rounded-lg text-sm font-semibold transition"
            >
              {connecting ? "Connecting…" : "Connect Wallet"}
            </button>
          )}
        </div>
      </nav>

      {/* HERO */}
      <section className="flex flex-col items-center justify-center text-center px-6 py-24 max-w-3xl mx-auto">
        <span className="bg-purple-500/20 text-purple-300 text-xs font-semibold uppercase tracking-widest px-4 py-1 rounded-full mb-6">
          Trustless Freelance Platform
        </span>
        <h1 className="text-5xl font-black leading-tight mb-6">
          Work. Get Paid.<br />
          <span className="text-purple-400">No Middleman.</span>
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mb-10">
          DecentWork uses Ethereum smart contracts to escrow payments trustlessly.
          Clients lock funds on-chain. Freelancers deliver. Smart contract releases payment —
          no disputes, no chargebacks, no payment delays.
        </p>
        <div className="flex gap-4">
          <Link
            href="/jobs"
            className="bg-purple-600 hover:bg-purple-500 px-8 py-3 rounded-xl font-bold text-lg transition"
          >
            Find Work
          </Link>
          <Link
            href="/post"
            className="border border-white/20 hover:border-white/40 px-8 py-3 rounded-xl font-bold text-lg transition"
          >
            Hire a Freelancer
          </Link>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="max-w-4xl mx-auto px-6 py-16">
        <h2 className="text-2xl font-bold text-center mb-12 text-slate-200">How It Works</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            { step: "01", title: "Post & Fund", desc: "Client posts job and locks payment in Ethereum escrow contract." },
            { step: "02", title: "Hire & Deliver", desc: "Freelancer applies, gets assigned, delivers work via IPFS." },
            { step: "03", title: "Get Paid", desc: "Client approves — smart contract instantly releases funds to freelancer." },
          ].map(({ step, title, desc }) => (
            <div key={step} className="bg-white/5 border border-white/10 rounded-xl p-6">
              <div className="text-purple-400 font-mono text-sm font-bold mb-2">{step}</div>
              <div className="font-bold text-lg mb-2">{title}</div>
              <div className="text-slate-400 text-sm">{desc}</div>
            </div>
          ))}
        </div>
      </section>

      {/* STATS */}
      <section className="border-t border-white/10 py-10">
        <div className="max-w-2xl mx-auto grid grid-cols-3 text-center gap-6">
          {[
            { label: "Platform Fee", value: "2%" },
            { label: "Network", value: "Ethereum" },
            { label: "Settlement", value: "Instant" },
          ].map(({ label, value }) => (
            <div key={label}>
              <div className="text-3xl font-black text-purple-400">{value}</div>
              <div className="text-slate-500 text-sm mt-1">{label}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
