import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";

const CreateJobSchema = z.object({
  title: z.string().min(5).max(120),
  description: z.string().min(20).max(2000),
  budget: z.number().positive(),
  skills: z.array(z.string()).min(1).max(10),
  deadlineTimestamp: z.number().int().positive(),
  walletAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  ipfsCid: z.string().optional(),
  chainJobId: z.number().int().optional(),
});

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const skill = searchParams.get("skill");
  const q = searchParams.get("q");
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = 20;

  const jobs = await prisma.job.findMany({
    where: {
      status: "OPEN",
      ...(skill ? { skills: { has: skill } } : {}),
      ...(q ? { OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ]} : {}),
    },
    include: { client: { select: { username: true, walletAddress: true } } },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * limit,
    take: limit,
  });

  return NextResponse.json({ jobs, page, limit });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const parsed = CreateJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { title, description, budget, skills, deadlineTimestamp, walletAddress, ipfsCid, chainJobId } = parsed.data;

  // Upsert user by wallet address
  const user = await prisma.user.upsert({
    where: { walletAddress },
    update: {},
    create: { walletAddress },
  });

  const job = await prisma.job.create({
    data: {
      title,
      description,
      budget,
      skills,
      deadline: new Date(deadlineTimestamp * 1000),
      clientId: user.id,
      status: "OPEN",
      ipfsCid,
      chainJobId,
    },
  });

  return NextResponse.json({ job }, { status: 201 });
}
