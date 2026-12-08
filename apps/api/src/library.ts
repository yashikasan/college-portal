import { Router } from 'express';
import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const library = Router();
const staff = allow(Role.MANAGEMENT, Role.SUPER_ADMIN);
const dayMs = 24 * 60 * 60 * 1000;

library.get('/notices', allow(Role.STUDENT), async (req, res) => {
  const [overdue, waiting] = await Promise.all([
    prisma.libraryLoan.findMany({ where: { studentId: req.auth!.userId, returnedAt: null, dueAt: { lt: new Date() } }, include: { copy: { include: { book: { select: { title: true } } } } } }),
    prisma.libraryReservation.findMany({ where: { studentId: req.auth!.userId, status: 'WAITING' }, include: { book: { select: { id: true, title: true } } } }),
  ]);
  const ready = [];
  for (const reservation of waiting) {
    const [available, ahead] = await Promise.all([
      prisma.libraryCopy.count({ where: { bookId: reservation.bookId, available: true } }),
      prisma.libraryReservation.count({ where: { bookId: reservation.bookId, status: 'WAITING', OR: [{ createdAt: { lt: reservation.createdAt } }, { createdAt: reservation.createdAt, id: { lt: reservation.id } }] } }),
    ]);
    if (available > 0 && ahead === 0) ready.push({ id: reservation.id, title: reservation.book.title });
  }
  res.json({ overdue: overdue.map(loan => ({ id: loan.id, title: loan.copy.book.title, dueAt: loan.dueAt })), ready });
});

library.get('/policy', async (_req, res) => {
  const policy = await prisma.libraryPolicy.findUnique({ where: { id: 'default' } });
  res.json({ fineDailyPaise: policy?.fineDailyPaise ?? 0 });
});
library.put('/policy', staff, async (req, res) => {
  const input = z.object({ fineDailyPaise: z.number().int().min(0).max(1000000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a valid daily fine in paise' });
  const policy = await prisma.libraryPolicy.upsert({ where: { id: 'default' }, create: input.data, update: input.data });
  return res.json({ policy });
});

library.get('/reservations', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const reservations = await prisma.libraryReservation.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : { status: 'WAITING' }, include: { book: { select: { title: true } }, student: { select: { displayName: true, institutionalId: true } } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  res.json({ reservations });
});
library.post('/reservations', allow(Role.STUDENT), async (req, res) => {
  const input = z.object({ bookId: z.string().min(1) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a book' });
  try {
    const reservation = await prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "LibraryBook" WHERE id = ${input.data.bookId} FOR UPDATE`;
      if (!locked.length) throw new Error('NOT_FOUND');
      const existing = await tx.libraryReservation.findUnique({ where: { bookId_studentId: { bookId: input.data.bookId, studentId: req.auth!.userId } } });
      if (existing?.status === 'WAITING') throw new Error('WAITING');
      return tx.libraryReservation.upsert({ where: { bookId_studentId: { bookId: input.data.bookId, studentId: req.auth!.userId } }, create: { bookId: input.data.bookId, studentId: req.auth!.userId }, update: { status: 'WAITING', createdAt: new Date() } });
    });
    return res.status(201).json({ reservation });
  } catch (error) { if (error instanceof Error && error.message === 'NOT_FOUND') return res.status(404).json({ error: 'Book not found' }); if (error instanceof Error && error.message === 'WAITING') return res.status(409).json({ error: 'Already reserved' }); throw error; }
});
library.post('/reservations/:id/cancel', allow(Role.STUDENT), async (req, res) => {
  const reservation = await prisma.libraryReservation.findFirst({ where: { id: String(req.params.id), studentId: req.auth!.userId } });
  if (!reservation) return res.status(404).json({ error: 'Active reservation not found' });
  const updated = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "LibraryBook" WHERE id = ${reservation.bookId} FOR UPDATE`;
    return tx.libraryReservation.updateMany({ where: { id: reservation.id, studentId: req.auth!.userId, status: 'WAITING' }, data: { status: 'CANCELLED' } });
  });
  if (!updated.count) return res.status(404).json({ error: 'Active reservation not found' });
  return res.json({ cancelled: true });
});

library.get('/books', async (_req, res) => {
  const books = await prisma.libraryBook.findMany({ include: { copies: { select: { id: true, accessionNumber: true, available: true } } }, orderBy: { title: 'asc' } });
  res.json({ books });
});
library.post('/books', staff, async (req, res) => {
  const input = z.object({ title: z.string().trim().min(1).max(200), author: z.string().trim().min(1).max(200), isbn: z.string().trim().min(1).max(30).optional() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a title and author' });
  try { return res.status(201).json({ book: await prisma.libraryBook.create({ data: input.data }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'ISBN already exists' }); throw error; }
});
library.post('/copies', staff, async (req, res) => {
  const input = z.object({ bookId: z.string().min(1), accessionNumber: z.string().trim().min(1).max(60) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a book and accession number' });
  try { return res.status(201).json({ copy: await prisma.libraryCopy.create({ data: input.data }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Accession number already exists' }); if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') return res.status(404).json({ error: 'Book not found' }); throw error; }
});
library.get('/loans', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const loans = await prisma.libraryLoan.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { copy: { include: { book: true } }, student: { select: { displayName: true, institutionalId: true } } }, orderBy: { issuedAt: 'desc' } });
  const now = Date.now();
  res.json({ loans: loans.map(loan => { const end = loan.returnedAt?.getTime() ?? now; const overdueDays = Math.max(0, Math.ceil((end - loan.dueAt.getTime()) / dayMs)); return { ...loan, overdueDays, finePaise: overdueDays * loan.fineDailyPaise, overdue: !loan.returnedAt && overdueDays > 0 }; }) });
});
library.post('/loans', staff, async (req, res) => {
  const input = z.object({ copyId: z.string().min(1), studentId: z.string().min(1), dueAt: z.string().datetime() }).safeParse(req.body);
  if (!input.success || new Date(input.success ? input.data.dueAt : 0) <= new Date()) return res.status(400).json({ error: 'Provide a copy, student and future due date' });
  const student = await prisma.user.findFirst({ where: { id: input.data.studentId, role: Role.STUDENT, status: 'ACTIVE' } });
  if (!student) return res.status(400).json({ error: 'Active student required' });
  try {
    const loan = await prisma.$transaction(async tx => {
      const copy = await tx.libraryCopy.findUnique({ where: { id: input.data.copyId } });
      if (!copy) throw new Error('UNAVAILABLE');
      await tx.$queryRaw`SELECT id FROM "LibraryBook" WHERE id = ${copy.bookId} FOR UPDATE`;
      const next = await tx.libraryReservation.findFirst({ where: { bookId: copy.bookId, status: 'WAITING' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
      if (next && next.studentId !== input.data.studentId) throw new Error('RESERVED');
      const claimed = await tx.libraryCopy.updateMany({ where: { id: input.data.copyId, available: true }, data: { available: false } });
      if (!claimed.count) throw new Error('UNAVAILABLE');
      if (next) await tx.libraryReservation.update({ where: { id: next.id }, data: { status: 'FULFILLED' } });
      const policy = await tx.libraryPolicy.findUnique({ where: { id: 'default' } });
      return tx.libraryLoan.create({ data: { copyId: input.data.copyId, studentId: input.data.studentId, dueAt: new Date(input.data.dueAt), fineDailyPaise: policy?.fineDailyPaise ?? 0 } });
    });
    return res.status(201).json({ loan });
  } catch (error) { if (error instanceof Error && ['UNAVAILABLE', 'RESERVED'].includes(error.message)) return res.status(409).json({ error: error.message === 'RESERVED' ? 'This title is reserved for another student' : 'Copy is unavailable' }); throw error; }
});
library.post('/loans/:id/return', staff, async (req, res) => {
  const loan = await prisma.libraryLoan.findUnique({ where: { id: String(req.params.id) } });
  if (!loan) return res.status(404).json({ error: 'Loan not found' });
  try {
    await prisma.$transaction(async tx => {
      const closed = await tx.libraryLoan.updateMany({ where: { id: loan.id, returnedAt: null }, data: { returnedAt: new Date() } });
      if (!closed.count) throw new Error('RETURNED');
      await tx.libraryCopy.update({ where: { id: loan.copyId }, data: { available: true } });
    });
    return res.json({ returned: true });
  } catch (error) { if (error instanceof Error && error.message === 'RETURNED') return res.status(409).json({ error: 'Loan already returned' }); throw error; }
});
