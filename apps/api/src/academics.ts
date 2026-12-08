import { Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const academics = Router();
const editors = allow(Role.HOD, Role.SUPER_ADMIN);
const subjectSchema = z.object({
  code: z.string().trim().min(2).max(30),
  name: z.string().trim().min(2).max(120),
  semester: z.number().int().min(1).max(8),
  credits: z.number().int().min(0).max(30),
});
const unitSchema = z.object({ number: z.number().int().min(1).max(100), title: z.string().trim().min(2).max(150) });
const year = z.string().regex(/^\d{4}-\d{4}$/);

academics.get('/divisions', async (_req, res) => {
  res.json({ divisions: await prisma.division.findMany({ include: { program: true }, orderBy: [{ semester: 'asc' }, { name: 'asc' }] }) });
});

academics.get('/people', allow(Role.HOD, Role.MANAGEMENT, Role.SUPER_ADMIN), async (_req, res) => {
  const people = await prisma.user.findMany({ where: { role: { in: [Role.STUDENT, Role.TEACHER, Role.HOD] }, status: 'ACTIVE' }, select: { id: true, institutionalId: true, displayName: true, role: true }, orderBy: { displayName: 'asc' } });
  res.json({ people });
});

academics.get('/enrollments', allow(Role.HOD, Role.MANAGEMENT, Role.SUPER_ADMIN), async (_req, res) => {
  const enrollments = await prisma.enrollment.findMany({
    include: { student: { select: { displayName: true, institutionalId: true } }, division: { select: { name: true, semester: true } } },
    orderBy: [{ academicYear: 'desc' }, { student: { displayName: 'asc' } }],
  });
  res.json({ enrollments });
});

academics.get('/allocations', allow(Role.HOD, Role.SUPER_ADMIN), async (_req, res) => {
  const allocations = await prisma.teacherAllocation.findMany({
    include: { teacher: { select: { displayName: true, institutionalId: true } }, subject: { select: { name: true, code: true } }, division: { select: { name: true, semester: true } } },
    orderBy: [{ academicYear: 'desc' }, { subject: { code: 'asc' } }],
  });
  res.json({ allocations });
});

academics.post('/enrollments', allow(Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const parsed = z.object({ studentId: z.string().min(1), divisionId: z.string().min(1), academicYear: year }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Provide a student, division, and academic year (YYYY-YYYY)' });
  const student = await prisma.user.findFirst({ where: { id: parsed.data.studentId, role: Role.STUDENT, status: 'ACTIVE' } });
  const division = await prisma.division.findUnique({ where: { id: parsed.data.divisionId } });
  if (!student || !division) return res.status(400).json({ error: 'Active student and division required' });
  try {
    const enrollment = await prisma.enrollment.create({ data: parsed.data });
    return res.status(201).json({ enrollment });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Student already enrolled for this academic year' });
    throw error;
  }
});

academics.post('/allocations', editors, async (req, res) => {
  const parsed = z.object({ teacherId: z.string().min(1), subjectId: z.string().min(1), divisionId: z.string().min(1), academicYear: year }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Provide a teacher, subject, division, and academic year (YYYY-YYYY)' });
  const [teacher, subject, division] = await Promise.all([
    prisma.user.findFirst({ where: { id: parsed.data.teacherId, role: { in: [Role.TEACHER, Role.HOD] }, status: 'ACTIVE' } }),
    prisma.subject.findUnique({ where: { id: parsed.data.subjectId } }),
    prisma.division.findUnique({ where: { id: parsed.data.divisionId } }),
  ]);
  if (!teacher || !subject || !division || subject.semester !== division.semester) return res.status(400).json({ error: 'Active teacher and matching subject and division required' });
  try {
    const allocation = await prisma.teacherAllocation.create({ data: parsed.data });
    return res.status(201).json({ allocation });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Subject already allocated for this division and academic year' });
    throw error;
  }
});

academics.get('/subjects', async (_req, res) => {
  const subjects = await prisma.subject.findMany({ include: { units: { orderBy: { number: 'asc' } } }, orderBy: [{ semester: 'asc' }, { code: 'asc' }] });
  res.json({ subjects });
});

academics.post('/subjects', editors, async (req, res) => {
  const result = subjectSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
  try {
    const subject = await prisma.subject.create({ data: result.data });
    return res.status(201).json({ subject });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Subject code already exists' });
    throw error;
  }
});

academics.patch('/subjects/:subjectId', editors, async (req, res) => {
  const result = subjectSchema.partial().refine(value => Object.keys(value).length > 0).safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Provide valid subject details' });
  try {
    const subject = await prisma.subject.update({ where: { id: String(req.params.subjectId) }, data: result.data });
    return res.json({ subject });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return res.status(404).json({ error: 'Subject not found' });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Subject code already exists' });
    throw error;
  }
});

academics.post('/subjects/:subjectId/units', editors, async (req, res) => {
  const result = unitSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.issues[0].message });
  try {
    const subjectId = String(req.params.subjectId);
    const unit = await prisma.subjectUnit.create({ data: { ...result.data, subjectId } });
    return res.status(201).json({ unit });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Unit number already exists for this subject' });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return res.status(404).json({ error: 'Subject not found' });
    throw error;
  }
});

academics.patch('/subjects/:subjectId/units/:unitId', editors, async (req, res) => {
  const result = unitSchema.partial().refine(value => Object.keys(value).length > 0).safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Provide valid unit details' });
  try {
    const updated = await prisma.subjectUnit.updateMany({ where: { id: String(req.params.unitId), subjectId: String(req.params.subjectId) }, data: result.data });
    if (!updated.count) return res.status(404).json({ error: 'Unit not found for this subject' });
    return res.json({ updated: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Unit number already exists for this subject' });
    throw error;
  }
});
