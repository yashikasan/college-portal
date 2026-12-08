import { Router } from 'express';
import { FeeCategory, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const fees = Router();
const staff = allow(Role.MANAGEMENT, Role.SUPER_ADMIN);

fees.get('/invoices', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const invoices = await prisma.feeInvoice.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { student: { select: { displayName: true, institutionalId: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ invoices });
});

fees.post('/invoices', staff, async (req, res) => {
  const input = z.object({ studentId: z.string().min(1), category: z.nativeEnum(FeeCategory), description: z.string().trim().min(2).max(200), amountPaise: z.number().int().min(1).max(100000000), dueAt: z.string().datetime() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a valid student, category, description, amount and due date' });
  const student = await prisma.user.findFirst({ where: { id: input.data.studentId, role: Role.STUDENT, status: 'ACTIVE' } });
  if (!student) return res.status(400).json({ error: 'Active student required' });
  const invoice = await prisma.$transaction(async tx => {
    const created = await tx.feeInvoice.create({ data: { ...input.data, dueAt: new Date(input.data.dueAt) } });
    await tx.auditLog.create({ data: { action: 'FEE_INVOICE_CREATED', actorId: req.auth!.userId, targetId: student.id, metadata: { invoiceId: created.id, amountPaise: created.amountPaise, category: created.category } } });
    return created;
  });
  return res.status(201).json({ invoice });
});

fees.post('/invoices/:id/cancel', staff, async (req, res) => {
  const id = String(req.params.id);
  const changed = await prisma.$transaction(async tx => {
    const updated = await tx.feeInvoice.updateMany({ where: { id, status: 'OPEN' }, data: { status: 'CANCELLED' } });
    if (updated.count) await tx.auditLog.create({ data: { action: 'FEE_INVOICE_CANCELLED', actorId: req.auth!.userId, metadata: { invoiceId: id } } });
    return updated.count;
  });
  if (!changed) return res.status(409).json({ error: 'Invoice not found or cannot be cancelled' });
  return res.json({ cancelled: true });
});
