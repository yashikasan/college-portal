import express, { Router } from 'express';
import { PlacementApplicationStatus, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const placements = Router();
const staff = allow(Role.MANAGEMENT, Role.SUPER_ADMIN);

placements.get('/resume', allow(Role.STUDENT), async (req, res) => {
  const resume = await prisma.placementResume.findUnique({ where: { studentId: req.auth!.userId }, select: { fileName: true, updatedAt: true } });
  res.json({ resume });
});
placements.put('/resume', allow(Role.STUDENT), express.raw({ type: 'application/pdf', limit: '10mb' }), async (req, res) => {
  const name = z.string().trim().min(1).max(120).safeParse(req.query.fileName);
  if (!name.success || !Buffer.isBuffer(req.body) || req.body.length < 5 || req.body.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'Provide a valid PDF and filename' });
  const content = Uint8Array.from(req.body);
  const resume = await prisma.placementResume.upsert({ where: { studentId: req.auth!.userId }, create: { studentId: req.auth!.userId, fileName: name.data, content }, update: { fileName: name.data, content }, select: { fileName: true, updatedAt: true } });
  return res.json({ resume });
});
placements.get('/resume/file', allow(Role.STUDENT), async (req, res) => {
  const resume = await prisma.placementResume.findUnique({ where: { studentId: req.auth!.userId } });
  if (!resume) return res.status(404).json({ error: 'Resume not found' });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `attachment; filename="${resume.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  return res.send(Buffer.from(resume.content));
});
placements.get('/applications/:id/resume', staff, async (req, res) => {
  const application = await prisma.placementApplication.findUnique({ where: { id: String(req.params.id) }, include: { student: { include: { placementResume: true } } } });
  const resume = application?.student.placementResume;
  if (!resume) return res.status(404).json({ error: 'Resume not found' });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `attachment; filename="${resume.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  return res.send(Buffer.from(resume.content));
});

placements.get('/opportunities', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const opportunities = await prisma.placementOpportunity.findMany({ include: { applications: { where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { student: { select: { displayName: true, institutionalId: true } } } } }, orderBy: { deadline: 'asc' } });
  res.json({ opportunities });
});
placements.post('/opportunities', staff, async (req, res) => {
  const input = z.object({ company: z.string().trim().min(1).max(120), title: z.string().trim().min(2).max(120), description: z.string().trim().min(1).max(5000), minimumCgpa: z.number().min(0).max(10), minimumSemester: z.number().int().min(1).max(8), graduationYear: z.number().int().min(2000).max(2200).nullable().optional(), maximumBacklogs: z.number().int().min(0).max(100).nullable().optional(), deadline: z.string().datetime() }).safeParse(req.body);
  if (!input.success || new Date(input.success ? input.data.deadline : 0) <= new Date()) return res.status(400).json({ error: 'Provide valid opportunity details and a future deadline' });
  const opportunity = await prisma.placementOpportunity.create({ data: { ...input.data, deadline: new Date(input.data.deadline) } });
  return res.status(201).json({ opportunity });
});
placements.patch('/students/:id/graduation-year', staff, async (req, res) => {
  const input = z.object({ graduationYear: z.number().int().min(2000).max(2200) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a valid graduation year' });
  const changed = await prisma.user.updateMany({ where: { id: String(req.params.id), role: Role.STUDENT }, data: input.data });
  if (!changed.count) return res.status(404).json({ error: 'Student not found' });
  return res.json({ updated: true });
});
placements.post('/opportunities/:id/apply', allow(Role.STUDENT), async (req, res) => {
  const opportunity = await prisma.placementOpportunity.findUnique({ where: { id: String(req.params.id) } });
  if (!opportunity) return res.status(404).json({ error: 'Opportunity not found' });
  if (opportunity.deadline <= new Date()) return res.status(409).json({ error: 'Application deadline has passed' });
  const student = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId }, select: { graduationYear: true } });
  if (opportunity.graduationYear !== null && student.graduationYear !== opportunity.graduationYear) return res.status(403).json({ error: 'Graduation year does not match the opportunity' });
  const sheets = await prisma.marksheet.findMany({ where: { studentId: req.auth!.userId }, orderBy: { semester: 'asc' } });
  const continuous = sheets.length >= opportunity.minimumSemester && new Set(sheets.map(sheet => sheet.semester)).size === sheets.length && sheets.every((sheet, index) => sheet.semester === index + 1);
  const credits = sheets.reduce((sum, sheet) => sum + sheet.totalCredits, 0);
  const cgpa = credits ? sheets.reduce((sum, sheet) => sum + sheet.weightedPoints, 0) / credits : 0;
  if (!continuous || !credits || cgpa < opportunity.minimumCgpa) return res.status(403).json({ error: 'Published marksheets do not meet the semester and CGPA requirements' });
  if (opportunity.maximumBacklogs !== null) {
    const courseSchema = z.array(z.object({ code: z.string(), passed: z.boolean() })).min(1);
    const latest = new Map<string, boolean>();
    for (const sheet of sheets) {
      const courses = courseSchema.safeParse(sheet.courses);
      if (!courses.success) return res.status(403).json({ error: 'Pass/fail data is incomplete; contact the department' });
      for (const course of courses.data) latest.set(course.code, course.passed);
    }
    if ([...latest.values()].filter(passed => !passed).length > opportunity.maximumBacklogs) return res.status(403).json({ error: 'Backlog requirement not met' });
  }
  try { return res.status(201).json({ application: await prisma.placementApplication.create({ data: { opportunityId: opportunity.id, studentId: req.auth!.userId } }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Already applied' }); throw error; }
});
placements.patch('/applications/:id', staff, async (req, res) => {
  const input = z.object({ status: z.nativeEnum(PlacementApplicationStatus) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Invalid application status' });
  const updated = await prisma.placementApplication.updateMany({ where: { id: String(req.params.id) }, data: input.data });
  if (!updated.count) return res.status(404).json({ error: 'Application not found' });
  return res.json({ updated: true });
});
