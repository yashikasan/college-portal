import { Router } from 'express';
import { AttendanceStatus, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const attendance = Router();
const teaching = allow(Role.TEACHER, Role.HOD);

function summarize(records: Array<{ status: AttendanceStatus; session: { date: Date; allocation: { academicYear: string; subject: { id: string; code: string; name: string } } } }>) {
  const groups = new Map<string, { subject: { id: string; code: string; name: string }; academicYear: string; month: string; present: number; absent: number; late: number; total: number }>();
  for (const record of records) {
    const { subject, academicYear } = record.session.allocation;
    const month = record.session.date.toISOString().slice(0, 7);
    const key = `${subject.id}:${academicYear}:${month}`;
    const group = groups.get(key) ?? { subject, academicYear, month, present: 0, absent: 0, late: 0, total: 0 };
    group[record.status.toLowerCase() as 'present' | 'absent' | 'late']++;
    group.total++;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.month.localeCompare(a.month) || a.subject.code.localeCompare(b.subject.code));
}

attendance.get('/reports', teaching, async (req, res) => {
  const records = await prisma.attendanceRecord.findMany({
    where: req.auth!.role === Role.HOD ? {} : { session: { allocation: { teacherId: req.auth!.userId } } },
    include: {
      student: { select: { id: true, institutionalId: true, displayName: true } },
      session: { include: { allocation: { include: {
        subject: { select: { id: true, code: true, name: true } },
        division: { select: { id: true, name: true, semester: true } },
        teacher: { select: { displayName: true } },
      } } } },
    },
  });
  type Group = { student: typeof records[number]['student']; subject: typeof records[number]['session']['allocation']['subject']; division: typeof records[number]['session']['allocation']['division']; teacher: string; academicYear: string; month: string; present: number; absent: number; late: number; total: number };
  const groups = new Map<string, Group>();
  for (const record of records) {
    const allocation = record.session.allocation;
    const month = record.session.date.toISOString().slice(0, 7);
    const key = `${allocation.id}:${record.student.id}:${month}`;
    const row = groups.get(key) ?? { student: record.student, subject: allocation.subject, division: allocation.division, teacher: allocation.teacher.displayName, academicYear: allocation.academicYear, month, present: 0, absent: 0, late: 0, total: 0 };
    row[record.status.toLowerCase() as 'present' | 'absent' | 'late']++;
    row.total++;
    groups.set(key, row);
  }
  res.json({ reports: [...groups.values()].sort((a, b) => b.month.localeCompare(a.month) || a.subject.code.localeCompare(b.subject.code) || a.student.displayName.localeCompare(b.student.displayName)) });
});

attendance.get('/assignments', teaching, async (req, res) => {
  const assignments = await prisma.teacherAllocation.findMany({
    where: { teacherId: req.auth!.userId },
    include: { subject: { select: { id: true, name: true, code: true } }, division: { select: { name: true, semester: true } } },
    orderBy: [{ academicYear: 'desc' }, { subject: { code: 'asc' } }],
  });
  res.json({ assignments });
});

attendance.get('/assignments/:id/students', teaching, async (req, res) => {
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: String(req.params.id), teacherId: req.auth!.userId } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const enrollments = await prisma.enrollment.findMany({
    where: { divisionId: allocation.divisionId, academicYear: allocation.academicYear, student: { status: 'ACTIVE' } },
    include: { student: { select: { id: true, displayName: true, institutionalId: true } } },
    orderBy: { student: { displayName: 'asc' } },
  });
  return res.json({ students: enrollments.map(entry => entry.student) });
});

attendance.get('/assignments/:id/report', teaching, async (req, res) => {
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: String(req.params.id), teacherId: req.auth!.userId } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const records = await prisma.attendanceRecord.findMany({
    where: { session: { allocationId: allocation.id } },
    include: { student: { select: { id: true, displayName: true, institutionalId: true } }, session: { select: { date: true, period: true } } },
    orderBy: [{ session: { date: 'desc' } }, { student: { displayName: 'asc' } }],
  });
  return res.json({ records });
});

attendance.post('/corrections', teaching, async (req, res) => {
  const input = z.object({ recordId: z.string().min(1), requestedStatus: z.nativeEnum(AttendanceStatus), reason: z.string().trim().min(5).max(500) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a record, new status and reason (at least five characters)' });
  const record = await prisma.attendanceRecord.findFirst({ where: { id: input.data.recordId, session: { allocation: { teacherId: req.auth!.userId } } } });
  if (!record) return res.status(404).json({ error: 'Attendance record not found' });
  if (record.status === input.data.requestedStatus) return res.status(400).json({ error: 'New status must differ from current status' });
  const correction = await prisma.attendanceCorrection.create({ data: { ...input.data, requesterId: req.auth!.userId, originalStatus: record.status } });
  return res.status(201).json({ correction });
});

attendance.get('/corrections', teaching, async (req, res) => {
  const corrections = await prisma.attendanceCorrection.findMany({
    where: req.auth!.role === Role.HOD ? {} : { requesterId: req.auth!.userId },
    include: {
      requester: { select: { displayName: true } },
      record: { include: {
        student: { select: { displayName: true, institutionalId: true } },
        session: { include: { allocation: { include: { subject: { select: { code: true } } } } } },
      } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ corrections });
});

attendance.post('/corrections/:id/review', allow(Role.HOD), async (req, res) => {
  const input = z.object({ decision: z.enum(['APPROVED', 'REJECTED']) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select approve or reject' });
  const id = String(req.params.id);
  const request = await prisma.attendanceCorrection.findUnique({ where: { id } });
  if (!request) return res.status(404).json({ error: 'Correction request not found' });
  if (request.requesterId === req.auth!.userId) return res.status(403).json({ error: 'You cannot review your own request' });
  try {
    await prisma.$transaction(async tx => {
      const claimed = await tx.attendanceCorrection.updateMany({ where: { id, status: 'PENDING' }, data: { status: input.data.decision, reviewerId: req.auth!.userId, reviewedAt: new Date() } });
      if (!claimed.count) throw new Error('ALREADY_REVIEWED');
      if (input.data.decision === 'APPROVED') {
        const changed = await tx.attendanceRecord.updateMany({ where: { id: request.recordId, status: request.originalStatus }, data: { status: request.requestedStatus } });
        if (!changed.count) throw new Error('STALE_RECORD');
      }
      await tx.auditLog.create({ data: { action: `ATTENDANCE_CORRECTION_${input.data.decision}`, actorId: req.auth!.userId, targetId: request.requesterId, metadata: { correctionId: id, recordId: request.recordId } } });
    });
    return res.json({ status: input.data.decision });
  } catch (error) {
    if (error instanceof Error && ['ALREADY_REVIEWED', 'STALE_RECORD'].includes(error.message)) return res.status(409).json({ error: 'Request was already reviewed or the attendance record has changed' });
    throw error;
  }
});

attendance.post('/sessions', teaching, async (req, res) => {
  const schema = z.object({
    allocationId: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), period: z.number().int().min(1).max(20),
    records: z.array(z.object({ studentId: z.string().min(1), status: z.nativeEnum(AttendanceStatus) })).min(1).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Provide an assignment, date, period and valid attendance records' });
  const { allocationId, date, period, records } = parsed.data;
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return res.status(400).json({ error: 'Invalid date' });
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: allocationId, teacherId: req.auth!.userId } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const enrolled = await prisma.enrollment.findMany({ where: { divisionId: allocation.divisionId, academicYear: allocation.academicYear, student: { status: 'ACTIVE' } }, select: { studentId: true } });
  const ids = new Set(records.map(record => record.studentId));
  if (ids.size !== records.length || ids.size !== enrolled.length || enrolled.some(entry => !ids.has(entry.studentId))) return res.status(400).json({ error: 'Provide exactly one record for each active enrolled student' });
  try {
    const session = await prisma.attendanceSession.create({ data: { allocationId, date: parsedDate, period, records: { create: records } } });
    return res.status(201).json({ session });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Attendance already recorded for this class, date and period' });
    throw error;
  }
});

attendance.get('/mine', allow(Role.STUDENT), async (req, res) => {
  const records = await prisma.attendanceRecord.findMany({
    where: { studentId: req.auth!.userId },
    include: { session: { include: { allocation: { include: { subject: { select: { id: true, code: true, name: true } } } } } } },
    orderBy: { session: { date: 'desc' } },
  });
  res.json({ records, summaries: summarize(records) });
});
