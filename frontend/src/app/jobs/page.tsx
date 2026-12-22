import { prisma } from "@/lib/db";
import Link from "next/link";

export const revalidate = 60;

export default async function JobsPage({
  searchParams,
}: {
  searchParams: { skill?: string; q?: string };
}) {
  const jobs = await prisma.job.findMany({
    where: {
      status: "OPEN",
      ...(searchParams.skill
        ? { skills: { has: searchParams.skill } }
        : {}),
      ...(searchParams.q
        ? { OR: [
            { title: { contains: searchParams.q, mode: "insensitive" } },
            { description: { contains: searchParams.q, mode: "insensitive" } },
          ]}
        : {}),
    },
    include: { client: { select: { username: true, walletAddress: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <h1 className="text-3xl font-black mb-2 text-white">Browse Jobs</h1>
      <p className="text-slate-400 mb-8">{jobs.length} open positions</p>

      {/* SEARCH + FILTER (client-side would need "use client"; simplified here) */}
      <form className="flex gap-3 mb-8">
        <input
          name="q"
          defaultValue={searchParams.q}
          placeholder="Search jobs…"
          className="flex-1 bg-white/5 border border-white/20 rounded-lg px-4 py-2 text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
        />
        <button
          type="submit"
          className="bg-purple-600 hover:bg-purple-500 px-6 py-2 rounded-lg font-semibold transition text-white"
        >
          Search
        </button>
      </form>

      <div className="space-y-4">
        {jobs.map((job) => (
          <Link
            key={job.id}
            href={`/jobs/${job.id}`}
            className="block bg-white/5 border border-white/10 hover:border-purple-500/40 rounded-xl p-5 transition"
          >
            <div className="flex justify-between items-start">
              <h2 className="font-bold text-white text-lg">{job.title}</h2>
              <span className="text-purple-400 font-bold text-sm ml-4">${job.budget}</span>
            </div>
            <p className="text-slate-400 text-sm mt-2 line-clamp-2">{job.description}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {job.skills.map((s) => (
                <span key={s} className="bg-purple-900/40 text-purple-300 text-xs px-2 py-0.5 rounded-full">
                  {s}
                </span>
              ))}
            </div>
            <div className="flex justify-between items-center mt-3 text-xs text-slate-500">
              <span>By {job.client.username ?? job.client.walletAddress.slice(0, 10) + "…"}</span>
              <span>Deadline: {job.deadline.toLocaleDateString()}</span>
            </div>
          </Link>
        ))}

        {jobs.length === 0 && (
          <div className="text-center py-16 text-slate-500">
            No jobs found. <Link href="/post" className="text-purple-400 underline">Post the first one →</Link>
          </div>
        )}
      </div>
    </div>
  );
}
