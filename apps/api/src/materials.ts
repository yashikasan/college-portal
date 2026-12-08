import express, { Router } from 'express';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const materials = Router();
const metadata = { id: true, title: true, fileName: true, createdAt: true, unit: { select: { id: true, number: true, title: true } }, allocation: { select: { academicYear: true, subject: { select: { code: true, name: true } }, division: { select: { name: true, semester: true } } } } } as const;

materials.get('/', allow(Role.STUDENT, Role.TEACHER, Role.HOD), async (req, res) => {
  if (req.auth!.role !== Role.STUDENT) return res.json({ materials: await prisma.learningMaterial.findMany({ where: { allocation: { teacherId: req.auth!.userId } }, select: metadata, orderBy: { createdAt: 'desc' } }) });
  const enrollments = await prisma.enrollment.findMany({ where: { studentId: req.auth!.userId }, select: { divisionId: true, academicYear: true } });
  const list = await prisma.learningMaterial.findMany({ where: { OR: enrollments.map(entry => ({ allocation: { divisionId: entry.divisionId, academicYear: entry.academicYear } })) }, select: metadata, orderBy: { createdAt: 'desc' } });
  return res.json({ materials: list });
});

materials.post('/', allow(Role.TEACHER, Role.HOD), express.raw({ type: 'application/pdf', limit: '10mb' }), async (req, res) => {
  const parsed = z.object({ allocationId: z.string().min(1), unitId: z.string().min(1), title: z.string().trim().min(2).max(120), fileName: z.string().trim().min(1).max(120) }).safeParse(req.query);
  if (!parsed.success || !Buffer.isBuffer(req.body) || req.body.length < 5 || req.body.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'Provide a valid PDF and material details' });
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: parsed.data.allocationId, teacherId: req.auth!.userId } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const unit = await prisma.subjectUnit.findFirst({ where: { id: parsed.data.unitId, subjectId: allocation.subjectId } });
  if (!unit) return res.status(400).json({ error: 'Unit must belong to the assigned subject' });
  const item = await prisma.learningMaterial.create({ data: { ...parsed.data, content: Uint8Array.from(req.body) }, select: metadata });
  return res.status(201).json({ material: item });
});

materials.get('/:id/file', allow(Role.STUDENT, Role.TEACHER, Role.HOD), async (req, res) => {
  const item = await prisma.learningMaterial.findUnique({ where: { id: String(req.params.id) }, include: { allocation: true } });
  if (!item) return res.status(404).json({ error: 'Material not found' });
  const permitted = req.auth!.role === Role.STUDENT
    ? !!(await prisma.enrollment.findFirst({ where: { studentId: req.auth!.userId, divisionId: item.allocation.divisionId, academicYear: item.allocation.academicYear } }))
    : item.allocation.teacherId === req.auth!.userId;
  if (!permitted) return res.status(404).json({ error: 'Material not found' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${item.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.send(Buffer.from(item.content));
});
