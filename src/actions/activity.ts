"use server"

import { prisma } from "@/lib/db"

export async function logActivity(
  userId: string,
  action: string,
  resource: string,
  resourceId?: string,
  details?: string
) {
  await prisma.activityLog.create({
    data: { userId, action, resource, resourceId, details },
  })
}

export async function getActivityLogs(limit = 50) {
  return prisma.activityLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      user: { select: { name: true, email: true } },
    },
  })
}
