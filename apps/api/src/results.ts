import { Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';
import { calculateTerm, validateGradeBands } from './grading.js';
import PDFDocument from 'pdfkit';

export const results = Router();
const teachers = allow(Role.TEACHER, Role.HOD);
const details = { allocation: { include: { subject: true, division: true } }, marks: { include: { student: { select: { id: true, displayName: true, institutionalId: true } } } } } as const;

results.get('/requirements', allow(Role.HOD, Role.SUPER_ADMIN), async (_req, res) => {
  const requirements = await prisma.assessmentRequirement.findMany({ include: { subject: { select: { code: true, name: true } } }, orderBy: [{ academicYear: 'desc' }, { name: 'asc' }] });
  res.json({ requirements });
});

results.post('/requirements', allow(Role.HOD), async (req, res) => {
  const input = z.object({ subjectId: z.string().min(1), academicYear: z.string().regex(/^\d{4}-\d{4}$/), name: z.string().trim().min(2).max(80), maximum: z.number().int().min(1).max(1000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide subject, year, assessment name and maximum marks' });
  const subject = await prisma.subject.findUnique({ where: { id: input.data.subjectId } });
  if (!subject) return res.status(404).json({ error: 'Subject not found' });
  if (await prisma.marksheet.findFirst({ where: { academicYear: input.data.academicYear, semester: subject.semester } })) return res.status(409).json({ error: 'Assessment plan is locked after marksheets have been issued' });
  try { return res.status(201).json({ requirement: await prisma.assessmentRequirement.create({ data: input.data }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Requirement already exists' }); throw error; }
});

results.post('/marksheets', allow(Role.HOD), async (req, res) => {
  const input = z.object({ enrollmentId: z.string().min(1), confirmComplete: z.literal(true) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select an enrollment and confirm all assessments are complete' });
  const enrollment = await prisma.enrollment.findUnique({ where: { id: input.data.enrollmentId }, include: { division: true } });
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' });
  const scheme = await prisma.gradeScheme.findUnique({ where: { academicYear: enrollment.academicYear }, include: { bands: true } });
  if (!scheme) return res.status(409).json({ error: 'No grading scheme exists for this academic year' });
  const subjects = await prisma.subject.findMany({ where: { semester: enrollment.division.semester } });
  const allocations = await prisma.teacherAllocation.findMany({ where: { divisionId: enrollment.divisionId, academicYear: enrollment.academicYear }, include: { subject: true, assessments: { include: { marks: { where: { studentId: enrollment.studentId } } } } } });
  const requirements = await prisma.assessmentRequirement.findMany({ where: { academicYear: enrollment.academicYear, subjectId: { in: subjects.map(subject => subject.id) } } });
  if (!subjects.length || allocations.length !== subjects.length || subjects.some(subject => !allocations.some(allocation => allocation.subjectId === subject.id))) return res.status(409).json({ error: 'Every semester subject must have a teaching assignment' });
  for (const allocation of allocations) {
    const expected = requirements.filter(item => item.subjectId === allocation.subjectId);
    if (!expected.length || expected.length !== allocation.assessments.length || expected.some(item => !allocation.assessments.some(assessment => assessment.name === item.name && assessment.maximum === item.maximum))) return res.status(409).json({ error: 'Assessment plan is missing or does not match the assessments' });
  }
  const courses = allocations.map(allocation => ({
    code: allocation.subject.code, credits: allocation.subject.credits,
    score: allocation.assessments.reduce((total, assessment) => total + (assessment.marks[0]?.score ?? 0), 0),
    maximum: allocation.assessments.reduce((total, assessment) => total + assessment.maximum, 0),
    complete: allocation.assessments.length > 0 && allocation.assessments.every(assessment => assessment.state === 'PUBLISHED' && assessment.marks.length === 1),
  }));
  const term = calculateTerm(courses, scheme.bands);
  if (!term.complete) return res.status(409).json({ error: 'All subjects need published assessments and marks with nonzero credits' });
  try {
    const sheet = await prisma.marksheet.create({ data: { studentId: enrollment.studentId, academicYear: enrollment.academicYear, semester: enrollment.division.semester, sgpa: term.sgpa, totalCredits: term.totalCredits, weightedPoints: term.weightedPoints, courses: term.courses }, });
    return res.status(201).json({ marksheet: sheet });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'A marksheet has already been issued for this semester' });
    throw error;
  }
});

results.get('/marksheets/mine', allow(Role.STUDENT), async (req, res) => {
  const marksheets = await prisma.marksheet.findMany({ where: { studentId: req.auth!.userId }, orderBy: [{ semester: 'asc' }, { academicYear: 'asc' }] });
  const uniqueSemesters = new Set(marksheets.map(sheet => sheet.semester));
  const continuous = marksheets.length > 0 && uniqueSemesters.size === marksheets.length && marksheets.every((sheet, index) => sheet.semester === index + 1);
  const credits = marksheets.reduce((sum, sheet) => sum + sheet.totalCredits, 0);
  const cgpa = continuous && credits > 0 ? Math.round(marksheets.reduce((sum, sheet) => sum + sheet.weightedPoints, 0) / credits * 100) / 100 : null;
  res.json({ marksheets, cgpa });
});

results.get('/marksheets/:id/pdf', allow(Role.STUDENT), async (req, res) => {
  const sheet = await prisma.marksheet.findFirst({ where: { id: String(req.params.id), studentId: req.auth!.userId }, include: { student: { select: { displayName: true, institutionalId: true } } } });
  if (!sheet) return res.status(404).json({ error: 'Marksheet not found' });
  const courses = z.array(z.object({ code: z.string(), score: z.number(), maximum: z.number(), grade: z.string(), points: z.number(), credits: z.number() })).safeParse(sheet.courses);
  if (!courses.success) return res.status(500).json({ error: 'Marksheet data is invalid' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="marksheet-semester-${sheet.semester}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  const pdf = new PDFDocument({ margin: 50 });
  pdf.pipe(res);
  pdf.fontSize(19).text('Aster Institute of Technology', { align: 'center' });
  pdf.fontSize(14).text('Semester Marksheet', { align: 'center' }).moveDown();
  pdf.fontSize(10).text(`Student: ${sheet.student.displayName}`).text(`Institutional ID: ${sheet.student.institutionalId}`).text(`Academic year: ${sheet.academicYear}    Semester: ${sheet.semester}`).moveDown();
  for (const course of courses.data) pdf.text(`${course.code}    ${course.score}/${course.maximum}    Grade ${course.grade}    Points ${course.points}    Credits ${course.credits}`).moveDown(0.4);
  pdf.moveDown().fontSize(12).text(`SGPA: ${sheet.sgpa.toFixed(2)}     Total credits: ${sheet.totalCredits}`);
  pdf.fontSize(9).moveDown().text(`Issued ${sheet.publishedAt.toISOString().slice(0, 10)} · CampusCore`);
  pdf.end();
});

results.get('/grade-schemes', allow(Role.HOD, Role.SUPER_ADMIN), async (_req, res) => {
  const schemes = await prisma.gradeScheme.findMany({ include: { bands: { orderBy: { minimumPercent: 'desc' } } }, orderBy: { academicYear: 'desc' } });
  res.json({ schemes });
});

results.post('/grade-schemes', allow(Role.HOD, Role.SUPER_ADMIN), async (req, res) => {
  const input = z.object({ academicYear: z.string().regex(/^\d{4}-\d{4}$/), bands: z.array(z.object({ minimumPercent: z.number().min(0).max(100), grade: z.string().trim().min(1).max(20), points: z.number().min(0).max(10), passed: z.boolean().optional() })).min(1).max(30) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide an academic year and valid grading bands' });
  try { validateGradeBands(input.data.bands); } catch { return res.status(400).json({ error: 'Grading bands must have unique thresholds and include zero' }); }
  try {
    const scheme = await prisma.gradeScheme.create({ data: { academicYear: input.data.academicYear, bands: { create: input.data.bands } }, include: { bands: true } });
    return res.status(201).json({ scheme });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'A grading scheme already exists for this year' });
    throw error;
  }
});

results.get('/assessments', teachers, async (req, res) => {
  const assessments = await prisma.assessment.findMany({ where: req.auth!.role === Role.HOD ? { OR: [{ allocation: { teacherId: req.auth!.userId } }, { state: { in: ['SUBMITTED', 'PUBLISHED'] } }] } : { allocation: { teacherId: req.auth!.userId } }, include: details, orderBy: { createdAt: 'desc' } });
  res.json({ assessments });
});

results.post('/assessments', teachers, async (req, res) => {
  const input = z.object({ allocationId: z.string().min(1), name: z.string().trim().min(2).max(80), maximum: z.number().int().min(1).max(1000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a class, assessment name, and maximum marks' });
  const allocation = await prisma.teacherAllocation.findFirst({ where: { id: input.data.allocationId, teacherId: req.auth!.userId }, include: { division: true } });
  if (!allocation) return res.status(404).json({ error: 'Teaching assignment not found' });
  const issued = await prisma.marksheet.findFirst({ where: { academicYear: allocation.academicYear, semester: allocation.division.semester, student: { enrollments: { some: { divisionId: allocation.divisionId, academicYear: allocation.academicYear } } } } });
  if (issued) return res.status(409).json({ error: 'Assessments are locked after a class marksheet is issued' });
  try { return res.status(201).json({ assessment: await prisma.assessment.create({ data: input.data }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Assessment name already exists for this class' }); throw error; }
});

results.put('/assessments/:id/marks', teachers, async (req, res) => {
  const input = z.object({ marks: z.array(z.object({ studentId: z.string().min(1), score: z.number().int().min(0) })).min(1).max(500) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide valid marks' });
  const assessment = await prisma.assessment.findFirst({ where: { id: String(req.params.id), allocation: { teacherId: req.auth!.userId } }, include: { allocation: true } });
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  const enrolled = await prisma.enrollment.findMany({ where: { divisionId: assessment.allocation.divisionId, academicYear: assessment.allocation.academicYear, student: { status: 'ACTIVE' } }, select: { studentId: true } });
  const ids = new Set(input.data.marks.map(mark => mark.studentId));
  if (ids.size !== input.data.marks.length || ids.size !== enrolled.length || enrolled.some(entry => !ids.has(entry.studentId)) || input.data.marks.some(mark => mark.score > assessment.maximum)) return res.status(400).json({ error: 'Provide one valid score for each enrolled student' });
  try {
    await prisma.$transaction(async tx => {
      const lock = await tx.assessment.updateMany({ where: { id: assessment.id, state: 'DRAFT' }, data: { state: 'DRAFT' } });
      if (!lock.count) throw new Error('LOCKED');
      for (const mark of input.data.marks) await tx.mark.upsert({ where: { assessmentId_studentId: { assessmentId: assessment.id, studentId: mark.studentId } }, create: { assessmentId: assessment.id, ...mark }, update: { score: mark.score } });
    });
    return res.json({ saved: true });
  } catch (error) { if (error instanceof Error && error.message === 'LOCKED') return res.status(409).json({ error: 'Assessment is locked' }); throw error; }
});

results.post('/assessments/:id/submit', teachers, async (req, res) => {
  const assessment = await prisma.assessment.findFirst({ where: { id: String(req.params.id), allocation: { teacherId: req.auth!.userId } }, include: { allocation: true } });
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });
  try {
    await prisma.$transaction(async tx => {
      const lock = await tx.assessment.updateMany({ where: { id: assessment.id, state: 'DRAFT' }, data: { state: 'DRAFT' } });
      if (!lock.count) throw new Error('LOCKED');
      const enrolled = await tx.enrollment.findMany({ where: { divisionId: assessment.allocation.divisionId, academicYear: assessment.allocation.academicYear, student: { status: 'ACTIVE' } }, select: { studentId: true } });
      const marks = await tx.mark.findMany({ where: { assessmentId: assessment.id }, select: { studentId: true } });
      const ids = new Set(marks.map(mark => mark.studentId));
      if (!enrolled.length || enrolled.length !== marks.length || enrolled.some(entry => !ids.has(entry.studentId))) throw new Error('INCOMPLETE');
      await tx.assessment.update({ where: { id: assessment.id }, data: { state: 'SUBMITTED' } });
    });
    return res.json({ state: 'SUBMITTED' });
  } catch (error) { if (error instanceof Error && ['LOCKED', 'INCOMPLETE'].includes(error.message)) return res.status(409).json({ error: error.message === 'INCOMPLETE' ? 'Marks are incomplete' : 'Assessment is locked' }); throw error; }
});

results.post('/assessments/:id/publish', allow(Role.HOD), async (req, res) => {
  const id = String(req.params.id);
  const changed = await prisma.assessment.updateMany({ where: { id, state: 'SUBMITTED' }, data: { state: 'PUBLISHED' } });
  if (!changed.count) return res.status(409).json({ error: 'Assessment is not awaiting publication' });
  await prisma.auditLog.create({ data: { action: 'RESULT_PUBLISHED', actorId: req.auth!.userId, metadata: { assessmentId: id } } });
  return res.json({ state: 'PUBLISHED' });
});

results.get('/mine', allow(Role.STUDENT), async (req, res) => {
  const marks = await prisma.mark.findMany({ where: { studentId: req.auth!.userId, assessment: { state: 'PUBLISHED' } }, include: { assessment: { include: { allocation: { include: { subject: { select: { code: true, name: true } } } } } } }, orderBy: { assessment: { createdAt: 'desc' } } });
  res.json({ marks });
});
