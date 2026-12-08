import express, { Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const assignments = Router();
const teachers = allow(Role.TEACHER, Role.HOD);
const allocationDetails = { subject: { select: { code: true, name: true } }, division: { select: { name: true, semester: true } } } as const;
const attachmentDetails = { select: { id: true, fileName: true } } as const;

assignments.get('/', allow(Role.STUDENT, Role.TEACHER, Role.HOD), async (req, res) => {
  if (req.auth!.role !== Role.STUDENT) {
    const items = await prisma.assignment.findMany({ where: { allocation: { teacherId: req.auth!.userId } }, include: { attachment: attachmentDetails, allocation: { include: allocationDetails }, submissions: { include: { attachment: attachmentDetails, student: { select: { id: true, displayName: true, institutionalId: true } } } } }, orderBy: { dueAt: 'asc' } });
    return res.json({ assignments: items });
  }
  const enrollments = await prisma.enrollment.findMany({ where: { studentId: req.auth!.userId }, select: { divisionId: true, academicYear: true } });
  const items = await prisma.assignment.findMany({ where: { OR: enrollments.map(entry => ({ allocation: { divisionId: entry.divisionId, academicYear: entry.academicYear } })) }, include: { attachment: attachmentDetails, allocation: { include: allocationDetails }, submissions: { where: { studentId: req.auth!.userId }, include: { attachment: attachmentDetails } } }, orderBy: { dueAt: 'asc' } });
  return res.json({ assignments: items });
});

const pdf = express.raw({ type: 'application/pdf', limit: '10mb' });
function validPdf(body: unknown): body is Buffer { return Buffer.isBuffer(body) && body.length >= 5 && body.subarray(0, 5).toString() === '%PDF-'; }
const fileName = z.string().trim().min(1).max(120);

assignments.post('/:id/attachment', teachers, pdf, async (req, res) => {
  const name = fileName.safeParse(req.query.fileName);
  if (!name.success || !validPdf(req.body)) return res.status(400).json({ error: 'Provide a valid PDF and filename' });
  const assignment = await prisma.assignment.findFirst({ where: { id: String(req.params.id), allocation: { teacherId: req.auth!.userId } } });
  if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
  try {
    const attachment = await prisma.assignmentAttachment.create({ data: { assignmentId: assignment.id, fileName: name.data, content: Uint8Array.from(req.body) }, select: { id: true, fileName: true } });
    return res.status(201).json({ attachment });
  } catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Assignment already has an attachment' }); throw error; }
});

assignments.post('/submissions/:id/attachment', allow(Role.STUDENT), pdf, async (req, res) => {
  const name = fileName.safeParse(req.query.fileName);
  if (!name.success || !validPdf(req.body)) return res.status(400).json({ error: 'Provide a valid PDF and filename' });
  const submission = await prisma.assignmentSubmission.findFirst({ where: { id: String(req.params.id), studentId: req.auth!.userId }, include: { assignment: true } });
  if (!submission) return res.status(404).json({ error: 'Submission not found' });
  try {
    const attachment = await prisma.$transaction(async tx => {
      const lock = await tx.assignmentSubmission.updateMany({ where: { id: submission.id, gradedAt: null }, data: { isLate: submission.isLate || new Date() > submission.assignment.dueAt } });
      if (!lock.count) throw new Error('GRADED');
      return tx.assignmentAttachment.create({ data: { submissionId: submission.id, fileName: name.data, content: Uint8Array.from(req.body) }, select: { id: true, fileName: true } });
    });
    return res.status(201).json({ attachment });
  } catch (error) {
    if ((error instanceof Error && error.message === 'GRADED') || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) return res.status(409).json({ error: 'Submission is graded or already has an attachment' });
    throw error;
  }
});

assignments.get('/attachments/:id/file', allow(Role.STUDENT, Role.TEACHER, Role.HOD), async (req, res) => {
  const attachment = await prisma.assignmentAttachment.findUnique({ where: { id: String(req.params.id) }, include: { assignment: { include: { allocation: true } }, submission: { include: { assignment: { include: { allocation: true } } } } } });
  if (!attachment) return res.status(404).json({ error: 'Attachment not found' });
  const assignment = attachment.assignment ?? attachment.submission?.assignment;
  if (!assignment) return res.status(404).json({ error: 'Attachment not found' });
  let allowed = assignment.allocation.teacherId === req.auth!.userId;
  if (req.auth!.role === Role.STUDENT) allowed = attachment.submission ? attachment.submission.studentId === req.auth!.userId : !!(await prisma.enrollment.findFirst({ where: { studentId: req.auth!.userId, divisionId: assignment.allocation.divisionId, academicYear: assignment.allocation.academicYear } }));
  if (!allowed) return res.status(404).json({ error: 'Attachment not found' });
  res.setHeader('Content-Type', 'application/pdf'); res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `attachment; filename="${attachment.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}"`);
  return res.send(Buffer.from(attachment.content));
});

assignments.post('/', teachers, async (req, res) => {
  const input = z.object({ allocationId: z.string().min(1), title: z.string().trim().min(2).max(120), instructions: z.string().trim().min(1).max(10000), dueAt: z.string().datetime(), maximum: z.number().int().min(1).max(1000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide valid assignment details and an ISO deadline' });
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: input.data.allocationId, teacherId: req.auth!.userId } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const assignment = await prisma.assignment.create({ data: { ...input.data, dueAt: new Date(input.data.dueAt) } });
  return res.status(201).json({ assignment });
});

assignments.post('/:id/submissions', allow(Role.STUDENT), async (req, res) => {
  const input = z.object({ answer: z.string().trim().min(1).max(20000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide an answer' });
  const assignment = await prisma.assignment.findUnique({ where: { id: String(req.params.id) }, include: { allocation: true } });
  if (!assignment) return res.status(404).json({ error: 'Assignment not found' });
  const enrolled = await prisma.enrollment.findFirst({ where: { studentId: req.auth!.userId, divisionId: assignment.allocation.divisionId, academicYear: assignment.allocation.academicYear } });
  if (!enrolled) return res.status(404).json({ error: 'Assignment not found' });
  try {
    const submission = await prisma.assignmentSubmission.create({ data: { assignmentId: assignment.id, studentId: req.auth!.userId, answer: input.data.answer, isLate: new Date() > assignment.dueAt } });
    return res.status(201).json({ submission });
  } catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'You have already submitted this assignment' }); throw error; }
});

assignments.patch('/submissions/:id/grade', teachers, async (req, res) => {
  const input = z.object({ score: z.number().int().min(0), feedback: z.string().trim().max(5000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide valid score and feedback' });
  const submission = await prisma.assignmentSubmission.findFirst({ where: { id: String(req.params.id), assignment: { allocation: { teacherId: req.auth!.userId } } }, include: { assignment: true } });
  if (!submission) return res.status(404).json({ error: 'Submission not found' });
  if (input.data.score > submission.assignment.maximum) return res.status(400).json({ error: 'Score exceeds maximum marks' });
  const updated = await prisma.assignmentSubmission.update({ where: { id: submission.id }, data: { ...input.data, gradedAt: new Date() } });
  return res.json({ submission: updated });
});
