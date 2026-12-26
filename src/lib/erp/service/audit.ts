import { type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Prisma.TransactionClient;

export const audit = (staffId: string | null, action: string, target?: string, detail?: string, db: Db = prisma) =>
  db.auditLog.create({ data: { staffId, action, target, detail } });
