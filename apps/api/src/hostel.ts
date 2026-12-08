import { Router } from 'express';
import { HostelRequestKind, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { allow } from './auth.js';
import { prisma } from './lib.js';

export const hostel = Router();
const staff = allow(Role.MANAGEMENT, Role.SUPER_ADMIN);

hostel.get('/fee-policy', staff, async (_req, res) => {
  const policy = await prisma.hostelFeePolicy.findUnique({ where: { id: 'default' } });
  res.json({ policy: policy ?? { amountPaise: 0, dueDays: 30 } });
});
hostel.put('/fee-policy', staff, async (req, res) => {
  const input = z.object({ amountPaise: z.number().int().min(0).max(100000000), dueDays: z.number().int().min(1).max(365) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide an amount in paise and due days between 1 and 365' });
  const policy = await prisma.hostelFeePolicy.upsert({ where: { id: 'default' }, create: input.data, update: input.data });
  res.json({ policy });
});

hostel.get('/rooms', staff, async (_req, res) => {
  const rooms = await prisma.hostelRoom.findMany({ include: { allocations: { where: { endedAt: null }, include: { student: { select: { id: true, displayName: true, institutionalId: true } } } } }, orderBy: [{ building: 'asc' }, { roomNumber: 'asc' }] });
  res.json({ rooms });
});
hostel.post('/rooms', staff, async (req, res) => {
  const input = z.object({ building: z.string().trim().min(1).max(80), roomNumber: z.string().trim().min(1).max(30), capacity: z.number().int().min(1).max(20) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Provide a building, room number and capacity' });
  try { return res.status(201).json({ room: await prisma.hostelRoom.create({ data: input.data }) }); }
  catch (error) { if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'Room already exists' }); throw error; }
});
hostel.get('/applications', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const applications = await prisma.hostelApplication.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { student: { select: { displayName: true, institutionalId: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ applications });
});
hostel.get('/allocations', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const allocations = await prisma.hostelAllocation.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { room: true, student: { select: { displayName: true, institutionalId: true } } }, orderBy: { allocatedAt: 'desc' } });
  res.json({ allocations });
});
hostel.get('/requests', allow(Role.STUDENT, Role.MANAGEMENT, Role.SUPER_ADMIN), async (req, res) => {
  const requests = await prisma.hostelRequest.findMany({ where: req.auth!.role === Role.STUDENT ? { studentId: req.auth!.userId } : {}, include: { student: { select: { displayName: true, institutionalId: true } }, allocation: { include: { room: true } } }, orderBy: { createdAt: 'desc' } });
  res.json({ requests });
});
hostel.post('/requests', allow(Role.STUDENT), async (req, res) => {
  const input = z.object({ kind: z.nativeEnum(HostelRequestKind), description: z.string().trim().min(5).max(2000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a request type and describe the issue' });
  const allocation = await prisma.hostelAllocation.findFirst({ where: { studentId: req.auth!.userId, endedAt: null } });
  if (!allocation) return res.status(409).json({ error: 'An active room allocation is required' });
  try {
    const request = await prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "HostelAllocation" WHERE id = ${allocation.id} AND "endedAt" IS NULL FOR UPDATE`;
      if (!locked.length) throw new Error('ENDED');
      return tx.hostelRequest.create({ data: { ...input.data, studentId: req.auth!.userId, allocationId: allocation.id } });
    });
    return res.status(201).json({ request });
  } catch (error) { if (error instanceof Error && error.message === 'ENDED') return res.status(409).json({ error: 'Allocation has ended' }); throw error; }
});
hostel.post('/requests/:id/review', staff, async (req, res) => {
  const input = z.object({ status: z.enum(['RESOLVED', 'REJECTED']), response: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a decision and provide a response' });
  const updated = await prisma.hostelRequest.updateMany({ where: { id: String(req.params.id), status: 'OPEN', ...(input.data.status === 'RESOLVED' ? { kind: 'MAINTENANCE' } : {}) }, data: { ...input.data, resolvedAt: new Date() } });
  if (!updated.count) return res.status(409).json({ error: 'Request not found or already reviewed' });
  return res.json({ status: input.data.status });
});
hostel.post('/requests/:id/move', staff, async (req, res) => {
  const input = z.object({ roomId: z.string().min(1), response: z.string().trim().min(1).max(2000) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a destination and provide a response' });
  const request = await prisma.hostelRequest.findFirst({ where: { id: String(req.params.id), kind: 'ROOM_CHANGE' }, include: { allocation: true } });
  if (!request) return res.status(404).json({ error: 'Room change request not found' });
  if (request.allocation.roomId === input.data.roomId) return res.status(400).json({ error: 'Choose a different room' });
  try {
    const allocation = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${request.studentId} FOR UPDATE`;
      const rooms = await tx.$queryRaw<Array<{ id: string; capacity: number }>>`SELECT id, capacity FROM "HostelRoom" WHERE id = ${input.data.roomId} FOR UPDATE`;
      if (!rooms.length) throw new Error('ROOM');
      const claimed = await tx.hostelRequest.updateMany({ where: { id: request.id, status: 'OPEN' }, data: { status: 'RESOLVED', response: input.data.response, resolvedAt: new Date() } });
      if (!claimed.count) throw new Error('HANDLED');
      const previous = await tx.hostelAllocation.updateMany({ where: { id: request.allocationId, studentId: request.studentId, endedAt: null }, data: { endedAt: new Date() } });
      if (!previous.count) throw new Error('ENDED');
      const occupied = await tx.hostelAllocation.count({ where: { roomId: input.data.roomId, endedAt: null } });
      if (occupied >= rooms[0].capacity) throw new Error('FULL');
      return tx.hostelAllocation.create({ data: { studentId: request.studentId, roomId: input.data.roomId } });
    });
    return res.status(201).json({ allocation });
  } catch (error) {
    if (error instanceof Error && ['ROOM', 'HANDLED', 'ENDED', 'FULL'].includes(error.message)) return res.status(error.message === 'ROOM' ? 404 : 409).json({ error: error.message === 'FULL' ? 'Destination room is full' : error.message === 'ROOM' ? 'Room not found' : error.message === 'ENDED' ? 'Original allocation is no longer active' : 'Request already reviewed' });
    throw error;
  }
});
hostel.post('/applications', allow(Role.STUDENT), async (req, res) => {
  const input = z.object({ note: z.string().trim().max(1000).default('') }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Invalid application note' });
  try {
    const application = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${req.auth!.userId} FOR UPDATE`;
      if (await tx.hostelApplication.findFirst({ where: { studentId: req.auth!.userId, status: 'PENDING' } }) || await tx.hostelAllocation.findFirst({ where: { studentId: req.auth!.userId, endedAt: null } })) throw new Error('EXISTS');
      return tx.hostelApplication.create({ data: { studentId: req.auth!.userId, note: input.data.note } });
    });
    return res.status(201).json({ application });
  } catch (error) { if (error instanceof Error && error.message === 'EXISTS') return res.status(409).json({ error: 'You already have a pending application or room' }); throw error; }
});
hostel.post('/applications/:id/allocate', staff, async (req, res) => {
  const input = z.object({ roomId: z.string().min(1) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Select a room' });
  const application = await prisma.hostelApplication.findUnique({ where: { id: String(req.params.id) } });
  if (!application) return res.status(404).json({ error: 'Application not found' });
  try {
    const allocation = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${application.studentId} FOR UPDATE`;
      const locked = await tx.$queryRaw<Array<{ id: string; capacity: number }>>`SELECT id, capacity FROM "HostelRoom" WHERE id = ${input.data.roomId} FOR UPDATE`;
      if (!locked.length) throw new Error('ROOM');
      const claimed = await tx.hostelApplication.updateMany({ where: { id: application.id, status: 'PENDING' }, data: { status: 'ALLOCATED' } });
      if (!claimed.count || await tx.hostelAllocation.findFirst({ where: { studentId: application.studentId, endedAt: null } })) throw new Error('APPLICATION');
      const occupied = await tx.hostelAllocation.count({ where: { roomId: input.data.roomId, endedAt: null } });
      if (occupied >= locked[0].capacity) throw new Error('FULL');
      const created = await tx.hostelAllocation.create({ data: { roomId: input.data.roomId, studentId: application.studentId } });
      const policy = await tx.hostelFeePolicy.findUnique({ where: { id: 'default' } });
      if (policy && policy.amountPaise > 0) {
        const invoice = await tx.feeInvoice.create({ data: { studentId: application.studentId, category: 'HOSTEL', description: 'Hostel allocation fee', amountPaise: policy.amountPaise, dueAt: new Date(Date.now() + policy.dueDays * 86400000), hostelAllocationId: created.id } });
        await tx.auditLog.create({ data: { action: 'HOSTEL_FEE_CREATED', actorId: req.auth!.userId, targetId: application.studentId, metadata: { invoiceId: invoice.id, allocationId: created.id, amountPaise: invoice.amountPaise } } });
      }
      return created;
    });
    return res.status(201).json({ allocation });
  } catch (error) {
    if (error instanceof Error && ['ROOM', 'APPLICATION', 'FULL'].includes(error.message)) return res.status(error.message === 'ROOM' ? 404 : 409).json({ error: error.message === 'FULL' ? 'Room is full' : error.message === 'ROOM' ? 'Room not found' : 'Application already handled or student already allocated' });
    throw error;
  }
});
hostel.post('/applications/:id/reject', staff, async (req, res) => {
  const updated = await prisma.hostelApplication.updateMany({ where: { id: String(req.params.id), status: 'PENDING' }, data: { status: 'REJECTED' } });
  if (!updated.count) return res.status(409).json({ error: 'Application not found or already handled' });
  return res.json({ status: 'REJECTED' });
});
hostel.post('/allocations/:id/end', staff, async (req, res) => {
  const updated = await prisma.hostelAllocation.updateMany({ where: { id: String(req.params.id), endedAt: null }, data: { endedAt: new Date() } });
  if (!updated.count) return res.status(404).json({ error: 'Active allocation not found' });
  return res.json({ ended: true });
});
