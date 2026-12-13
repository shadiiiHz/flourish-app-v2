import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/asyncHandler.js";

export const adminGridColumnsRouter = Router();

type GridColumns = Record<string, Record<string, boolean>>;

const tableParam = z.string().regex(/^[a-z0-9-]{1,64}$/);
const modelSchema = z.record(z.string().min(1).max(100), z.boolean());

adminGridColumnsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const admin = await prisma.adminUser.findUnique({
      where: { id: req.admin!.sub },
      select: { gridColumns: true },
    });
    res.json((admin?.gridColumns ?? {}) as GridColumns);
  }),
);

adminGridColumnsRouter.put(
  "/:table",
  asyncHandler(async (req, res) => {
    const table = tableParam.safeParse(req.params.table);
    const model = modelSchema.safeParse(req.body);
    if (!table.success || !model.success) {
      res.status(400).json({ error: "داده نامعتبر" });
      return;
    }
    const admin = await prisma.adminUser.findUnique({
      where: { id: req.admin!.sub },
      select: { gridColumns: true },
    });
    if (!admin) {
      res.status(404).json({ error: "ادمین یافت نشد" });
      return;
    }
    const next = { ...(admin.gridColumns as GridColumns), [table.data]: model.data };
    await prisma.adminUser.update({ where: { id: req.admin!.sub }, data: { gridColumns: next } });
    res.status(204).end();
  }),
);
