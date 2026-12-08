import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import PDFDocument from 'pdfkit';
import { Role } from '@prisma/client';
import { app } from './app.js';
import { passwordHash, prisma } from './lib.js';

const username = `integration-${Date.now()}`;
const password = 'Temporary!Password2026';
const newPassword = 'Replacement!Password2026';
const gradeYear = `${String(3000 + Math.floor(Math.random() * 5000))}-9999`;
let userId: string;
const agent = request.agent(app);
const managementAgent = request.agent(app);
let managementId: string;
let issuedId: string;
let hodId: string;
let subjectId: string;
let allocationId: string;
let reviewerId: string;
let teacherId: string;
let materialId: string;
let assessmentId: string;
let assignmentId: string;
let schemeId: string;
let marksheetId: string;
let assignmentAttachmentId: string;
let libraryBookId: string;
let libraryCopyId: string;
let libraryLoanId: string;
let hostelRoomId: string;
let hostelDestinationId: string;
let opportunityId: string;
let invoiceId: string;
let testFeePolicyCreated = false;

beforeAll(async () => {
  const user = await prisma.user.create({ data: {
    institutionalId: username, username, displayName: 'Synthetic Test Student',
    role: Role.STUDENT, passwordHash: await passwordHash(password), mustChangePassword: true,
  } });
  userId = user.id;
  const manager = await prisma.user.create({ data: {
    institutionalId: `M-${username}`, username: `m-${username}`, displayName: 'Synthetic Manager',
    role: Role.MANAGEMENT, passwordHash: await passwordHash(password), mustChangePassword: false,
  } });
  managementId = manager.id;
  const hod = await prisma.user.create({ data: {
    institutionalId: `H-${username}`, username: `h-${username}`, displayName: 'Synthetic HOD',
    role: Role.HOD, passwordHash: await passwordHash(password), mustChangePassword: false,
  } });
  hodId = hod.id;
  const reviewer = await prisma.user.create({ data: { institutionalId: `R-${username}`, username: `r-${username}`, displayName: 'Synthetic Reviewer', role: Role.HOD, passwordHash: await passwordHash(password), mustChangePassword: false } });
  reviewerId = reviewer.id;
  const teacher = await prisma.user.create({ data: { institutionalId: `T-${username}`, username: `t-${username}`, displayName: 'Synthetic Teacher', role: Role.TEACHER, passwordHash: await passwordHash(password), mustChangePassword: false } });
  teacherId = teacher.id;
});

afterAll(async () => {
  if (hostelRoomId || hostelDestinationId) await prisma.feeInvoice.deleteMany({ where: { hostelAllocation: { roomId: { in: [hostelRoomId, hostelDestinationId].filter(Boolean) } } } });
  if (testFeePolicyCreated) await prisma.hostelFeePolicy.deleteMany({ where: { id: 'default', amountPaise: 34567, dueDays: 21 } });
  if (invoiceId) await prisma.feeInvoice.delete({ where: { id: invoiceId } });
  if (opportunityId) { await prisma.placementApplication.deleteMany({ where: { opportunityId } }); await prisma.placementOpportunity.delete({ where: { id: opportunityId } }); }
  if (hostelRoomId) await prisma.hostelRequest.deleteMany({ where: { allocation: { roomId: hostelRoomId } } });
  if (hostelDestinationId) { await prisma.hostelRequest.deleteMany({ where: { allocation: { roomId: hostelDestinationId } } }); await prisma.hostelAllocation.deleteMany({ where: { roomId: hostelDestinationId } }); await prisma.hostelRoom.delete({ where: { id: hostelDestinationId } }); }
  if (hostelRoomId) { await prisma.hostelAllocation.deleteMany({ where: { roomId: hostelRoomId } }); await prisma.hostelRoom.delete({ where: { id: hostelRoomId } }); }
  if (userId || issuedId) await prisma.hostelApplication.deleteMany({ where: { studentId: { in: [userId, issuedId].filter(Boolean) } } });
  if (libraryCopyId) await prisma.libraryLoan.deleteMany({ where: { copyId: libraryCopyId } });
  if (libraryBookId) await prisma.libraryReservation.deleteMany({ where: { bookId: libraryBookId } });
  if (libraryBookId) { await prisma.libraryCopy.deleteMany({ where: { bookId: libraryBookId } }); await prisma.libraryBook.delete({ where: { id: libraryBookId } }); }
  if (userId) await prisma.marksheet.deleteMany({ where: { studentId: userId } });
  if (schemeId) { await prisma.gradeBand.deleteMany({ where: { schemeId } }); await prisma.gradeScheme.delete({ where: { id: schemeId } }); }
  if (allocationId) await prisma.assignment.deleteMany({ where: { allocationId } });
  if (allocationId) await prisma.assessment.deleteMany({ where: { allocationId } });
  if (allocationId) await prisma.learningMaterial.deleteMany({ where: { allocationId } });
  if (allocationId) await prisma.attendanceSession.deleteMany({ where: { allocationId } });
  if (reviewerId) {
    await prisma.auditLog.deleteMany({ where: { actorId: reviewerId } });
    await prisma.user.delete({ where: { id: reviewerId } });
  }
  if (teacherId) {
    await prisma.auditLog.deleteMany({ where: { actorId: teacherId } });
    await prisma.user.delete({ where: { id: teacherId } });
  }
  if (userId) await prisma.enrollment.deleteMany({ where: { studentId: userId } });
  if (hodId) await prisma.teacherAllocation.deleteMany({ where: { teacherId: hodId } });
  if (subjectId) await prisma.assessmentRequirement.deleteMany({ where: { subjectId } });
  if (subjectId) await prisma.subject.delete({ where: { id: subjectId } });
  if (hodId) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: hodId }, { targetId: hodId }] } });
    await prisma.user.delete({ where: { id: hodId } });
  }
  if (managementId) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: managementId }, { targetId: managementId }, ...(issuedId ? [{ targetId: issuedId }] : [])] } });
    if (issuedId) await prisma.user.delete({ where: { id: issuedId } });
    await prisma.user.delete({ where: { id: managementId } });
  }
  if (userId) {
    await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: userId }, { targetId: userId }] } });
    await prisma.user.delete({ where: { id: userId } });
  }
  await prisma.$disconnect();
});

describe('database-backed authentication', () => {
  it('restricts academic setup to academic administrators and persists units', async () => {
    const hod = request.agent(app);
    expect((await hod.post('/api/auth/login').send({ username: `h-${username}`, password })).status).toBe(200);
    const input = { code: `TEST-${Date.now()}`, name: 'Synthetic databases', semester: 5, credits: 4 };
    const created = await hod.post('/api/academics/subjects').send(input);
    expect(created.status).toBe(201);
    subjectId = created.body.subject.id;
    expect((await hod.post(`/api/academics/subjects/${subjectId}/units`).send({ number: 1, title: 'Relations' })).status).toBe(201);
    expect((await hod.post(`/api/academics/subjects/${subjectId}/units`).send({ number: 1, title: 'Duplicate' })).status).toBe(409);
    const list = await hod.get('/api/academics/subjects');
    const createdUnit = list.body.subjects.find((item: { id: string }) => item.id === subjectId).units[0];
    expect(createdUnit.title).toBe('Relations');
    expect((await hod.patch(`/api/academics/subjects/${subjectId}`).send({ name: 'Updated databases' })).status).toBe(200);
    expect((await hod.patch(`/api/academics/subjects/${subjectId}/units/${createdUnit.id}`).send({ title: 'Relational model' })).status).toBe(200);
    expect((await hod.patch(`/api/academics/subjects/incorrect/units/${createdUnit.id}`).send({ title: 'Wrong subject' })).status).toBe(404);
    expect((await managementAgent.post('/api/auth/login').send({ username: `m-${username}`, password })).status).toBe(200);
    const invoice = await managementAgent.post('/api/fees/invoices').send({ studentId: userId, category: 'HOSTEL', description: 'Synthetic hostel fee', amountPaise: 125000, dueAt: '2099-01-01T00:00:00.000Z' });
    expect(invoice.status).toBe(201);
    invoiceId = invoice.body.invoice.id;
    const book = await managementAgent.post('/api/library/books').send({ title: 'Synthetic library title', author: 'Example author' });
    expect(book.status).toBe(201);
    libraryBookId = book.body.book.id;
    const copy = await managementAgent.post('/api/library/copies').send({ bookId: libraryBookId, accessionNumber: `COPY-${username}` });
    expect(copy.status).toBe(201);
    libraryCopyId = copy.body.copy.id;
    const loanInput = { copyId: libraryCopyId, studentId: userId, dueAt: '2099-01-01T00:00:00.000Z' };
    const loanAttempts = await Promise.all([managementAgent.post('/api/library/loans').send(loanInput), managementAgent.post('/api/library/loans').send(loanInput)]);
    expect(loanAttempts.map(result => result.status).sort()).toEqual([201, 409]);
    libraryLoanId = loanAttempts.find(result => result.status === 201)!.body.loan.id;
    const bands = [{ minimumPercent: 80, grade: 'A', points: 9, passed: true }, { minimumPercent: 0, grade: 'F', points: 0, passed: false }];
    expect((await managementAgent.post('/api/results/grade-schemes').send({ academicYear: gradeYear, bands })).status).toBe(403);
    expect((await hod.post('/api/results/grade-schemes').send({ academicYear: gradeYear, bands: [bands[0]] })).status).toBe(400);
    const scheme = await hod.post('/api/results/grade-schemes').send({ academicYear: gradeYear, bands });
    expect(scheme.status).toBe(201);
    schemeId = scheme.body.scheme.id;
    expect((await hod.post('/api/results/grade-schemes').send({ academicYear: gradeYear, bands })).status).toBe(409);
    expect((await hod.get('/api/results/grade-schemes')).body.schemes.some((item: { id: string }) => item.id === schemeId)).toBe(true);
    expect((await managementAgent.post('/api/academics/subjects').send(input)).status).toBe(403);
    const divisions = await hod.get('/api/academics/divisions');
    const division = divisions.body.divisions.find((item: { semester: number }) => item.semester === 5);
    expect(division).toBeDefined();
    const enrollment = { studentId: userId, divisionId: division.id, academicYear: gradeYear };
    const enrolled = await managementAgent.post('/api/academics/enrollments').send(enrollment);
    expect(enrolled.status).toBe(201);
    expect((await managementAgent.post('/api/academics/enrollments').send(enrollment)).status).toBe(409);
    expect((await managementAgent.get('/api/academics/enrollments')).body.enrollments.some((entry: { studentId: string }) => entry.studentId === userId)).toBe(true);
    expect((await hod.get('/api/academics/enrollments')).status).toBe(200);
    const allocation = { teacherId: hodId, subjectId, divisionId: division.id, academicYear: gradeYear };
    expect((await managementAgent.post('/api/academics/allocations').send(allocation)).status).toBe(403);
    const allocated = await hod.post('/api/academics/allocations').send(allocation);
    expect(allocated.status).toBe(201);
    allocationId = allocated.body.allocation.id;
    const assignment = await hod.post('/api/assignments').send({ allocationId, title: 'Synthetic task', instructions: 'Explain a relation', dueAt: '2020-01-01T00:00:00.000Z', maximum: 10 });
    expect(assignment.status).toBe(201);
    assignmentId = assignment.body.assignment.id;
    const attached = await hod.post(`/api/assignments/${assignmentId}/attachment?fileName=task.pdf`).set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'));
    expect(attached.status).toBe(201);
    assignmentAttachmentId = attached.body.attachment.id;
    expect((await hod.post(`/api/assignments/${assignmentId}/attachment?fileName=task.pdf`).set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'))).status).toBe(409);
    const pdf = await new Promise<Buffer>(resolve => { const doc = new PDFDocument(); const chunks: Buffer[] = []; doc.on('data', chunk => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.text('Normalization organizes database relations to reduce duplication.'); doc.end(); });
    const params = new URLSearchParams({ allocationId, unitId: createdUnit.id, title: 'Synthetic notes', fileName: 'notes.pdf' });
    const uploaded = await hod.post(`/api/materials?${params}`).set('Content-Type', 'application/pdf').send(pdf);
    expect(uploaded.status).toBe(201);
    materialId = uploaded.body.material.id;
    const assessment = await hod.post('/api/results/assessments').send({ allocationId, name: 'Synthetic test', maximum: 100 });
    expect(assessment.status).toBe(201);
    assessmentId = assessment.body.assessment.id;
    expect((await hod.post('/api/results/marksheets').send({ enrollmentId: enrolled.body.enrollment.id, confirmComplete: true })).status).toBe(409);
    expect((await managementAgent.post('/api/results/requirements').send({ subjectId, academicYear: gradeYear, name: 'Synthetic test', maximum: 100 })).status).toBe(403);
    expect((await hod.post('/api/results/requirements').send({ subjectId, academicYear: gradeYear, name: 'Synthetic test', maximum: 100 })).status).toBe(201);
    expect((await hod.post(`/api/results/assessments/${assessmentId}/submit`)).status).toBe(409);
    expect((await managementAgent.put(`/api/results/assessments/${assessmentId}/marks`).send({ marks: [{ studentId: userId, score: 80 }] })).status).toBe(403);
    expect((await hod.put(`/api/results/assessments/${assessmentId}/marks`).send({ marks: [{ studentId: userId, score: 101 }] })).status).toBe(400);
    expect((await hod.put(`/api/results/assessments/${assessmentId}/marks`).send({ marks: [{ studentId: userId, score: 80 }] })).status).toBe(200);
    expect((await hod.post(`/api/results/assessments/${assessmentId}/submit`)).status).toBe(200);
    expect((await hod.put(`/api/results/assessments/${assessmentId}/marks`).send({ marks: [{ studentId: userId, score: 90 }] })).status).toBe(409);
    expect((await managementAgent.post(`/api/results/assessments/${assessmentId}/publish`)).status).toBe(403);
    expect((await hod.post(`/api/results/assessments/${assessmentId}/publish`)).status).toBe(200);
    const attempts = await Promise.all([hod.post('/api/results/marksheets').send({ enrollmentId: enrolled.body.enrollment.id, confirmComplete: true }), hod.post('/api/results/marksheets').send({ enrollmentId: enrolled.body.enrollment.id, confirmComplete: true })]);
    expect(attempts.map(result => result.status).sort()).toEqual([201, 409]);
    const issued = attempts.find(result => result.status === 201)!;
    marksheetId = issued.body.marksheet.id;
    expect(issued.body.marksheet.sgpa).toBe(9);
    expect((await hod.post('/api/results/requirements').send({ subjectId, academicYear: gradeYear, name: 'Extra test', maximum: 20 })).status).toBe(409);
    expect((await hod.post('/api/results/marksheets').send({ enrollmentId: enrolled.body.enrollment.id, confirmComplete: true })).status).toBe(409);
    expect((await managementAgent.get(`/api/materials/${materialId}/file`)).status).toBe(403);
    expect((await hod.post('/api/academics/allocations').send(allocation)).status).toBe(409);
    expect((await hod.get('/api/academics/allocations')).body.allocations.some((entry: { subjectId: string }) => entry.subjectId === subjectId)).toBe(true);
    expect((await managementAgent.get('/api/academics/allocations')).status).toBe(403);
    const attendance = { allocationId, date: '2026-10-01', period: 1, records: [{ studentId: userId, status: 'PRESENT' }] };
    expect((await managementAgent.post('/api/attendance/sessions').send(attendance)).status).toBe(403);
    expect((await hod.get(`/api/attendance/assignments/${allocationId}/students`)).body.students[0].id).toBe(userId);
    expect((await hod.post('/api/attendance/sessions').send({ ...attendance, records: [{ studentId: hodId, status: 'PRESENT' }] })).status).toBe(400);
    expect((await hod.post('/api/attendance/sessions').send(attendance)).status).toBe(201);
    expect((await hod.post('/api/attendance/sessions').send(attendance)).status).toBe(409);
    expect((await hod.post('/api/attendance/sessions').send({ ...attendance, date: '2026-11-01', records: [{ studentId: userId, status: 'ABSENT' }] })).status).toBe(201);
    const report = await hod.get(`/api/attendance/assignments/${allocationId}/report`);
    const recordId = report.body.records.find((entry: { status: string }) => entry.status === 'PRESENT').id;
    const correction = await hod.post('/api/attendance/corrections').send({ recordId, requestedStatus: 'LATE', reason: 'Entry correction' });
    expect(correction.status).toBe(201);
    expect((await hod.post(`/api/attendance/corrections/${correction.body.correction.id}/review`).send({ decision: 'APPROVED' })).status).toBe(403);
    const reviewer = request.agent(app);
    expect((await reviewer.post('/api/auth/login').send({ username: `r-${username}`, password })).status).toBe(200);
    expect((await reviewer.post(`/api/attendance/corrections/${correction.body.correction.id}/review`).send({ decision: 'APPROVED' })).status).toBe(200);
    expect((await reviewer.post(`/api/attendance/corrections/${correction.body.correction.id}/review`).send({ decision: 'APPROVED' })).status).toBe(409);
    expect((await hod.get(`/api/attendance/assignments/${allocationId}/report`)).body.records.find((entry: { id: string }) => entry.id === recordId).status).toBe('LATE');
    const departmentReport = await reviewer.get('/api/attendance/reports');
    expect(departmentReport.body.reports).toEqual(expect.arrayContaining([
      expect.objectContaining({ month: '2026-10', late: 1, total: 1, student: expect.objectContaining({ id: userId }) }),
      expect.objectContaining({ month: '2026-11', absent: 1, total: 1, student: expect.objectContaining({ id: userId }) }),
    ]));
    const teacher = request.agent(app);
    expect((await teacher.post('/api/auth/login').send({ username: `t-${username}`, password })).status).toBe(200);
    const teacherReport = await teacher.get('/api/attendance/reports');
    expect(teacherReport.body.reports.some((item: { student: { id: string } }) => item.student.id === userId)).toBe(false);
    expect((await managementAgent.get('/api/attendance/reports')).status).toBe(403);
    expect((await teacher.get(`/api/materials/${materialId}/file`)).status).toBe(404);
    expect((await teacher.get(`/api/assignments/attachments/${assignmentAttachmentId}/file`)).status).toBe(404);
  });
  it('allows management to create a student but rejects privileged roles', async () => {
    expect((await managementAgent.post('/api/auth/login').send({ username: `m-${username}`, password })).status).toBe(200);
    const details = { institutionalId: `I-${username}`, username: `i-${username}`, displayName: 'Issued Student', temporaryPassword: password };
    const denied = await managementAgent.post('/api/accounts').send({ ...details, role: Role.HOD });
    expect(denied.status).toBe(403);
    const created = await managementAgent.post('/api/accounts').send({ ...details, role: Role.STUDENT });
    expect(created.status).toBe(201);
    expect(created.body.user).not.toHaveProperty('passwordHash');
    expect(created.body.user.mustChangePassword).toBe(true);
    issuedId = created.body.user.id;
  });
  it('enforces password change and student authorization', async () => {
    const login = await agent.post('/api/auth/login').send({ username, password });
    expect(login.status).toBe(200);
    expect(login.body.user).not.toHaveProperty('passwordHash');
    expect((await agent.get('/api/dashboard')).status).toBe(403);
    expect((await agent.patch('/api/auth/credentials').send({ currentPassword: password, newPassword })).status).toBe(200);
    expect((await agent.get('/api/dashboard')).status).toBe(200);
    expect((await agent.get('/api/fees/invoices')).body.invoices.some((item: { id: string; amountPaise: number }) => item.id === invoiceId && item.amountPaise === 125000)).toBe(true);
    expect((await agent.post(`/api/fees/invoices/${invoiceId}/cancel`)).status).toBe(403);
    expect((await managementAgent.post(`/api/fees/invoices/${invoiceId}/cancel`)).status).toBe(200);
    expect((await managementAgent.post(`/api/fees/invoices/${invoiceId}/cancel`)).status).toBe(409);
    const opportunity = await managementAgent.post('/api/placements/opportunities').send({ company: 'Synthetic company', title: 'Engineer', description: 'Test placement', minimumCgpa: 8, minimumSemester: 5, graduationYear: 2029, maximumBacklogs: 0, deadline: '2099-01-01T00:00:00.000Z' });
    expect(opportunity.status).toBe(201);
    opportunityId = opportunity.body.opportunity.id;
    expect((await agent.post(`/api/placements/opportunities/${opportunityId}/apply`)).status).toBe(403);
    expect((await managementAgent.patch(`/api/placements/students/${userId}/graduation-year`).send({ graduationYear: 2029 })).status).toBe(200);
    for (let semester = 1; semester <= 4; semester++) await prisma.marksheet.create({ data: { studentId: userId, academicYear: `test-${semester}`, semester, sgpa: 9, totalCredits: 4, weightedPoints: 36, courses: [{ code: `TEST-${semester}`, passed: semester !== 1 }] } });
    expect((await agent.post(`/api/placements/opportunities/${opportunityId}/apply`)).status).toBe(403);
    const firstSheet = await prisma.marksheet.findFirstOrThrow({ where: { studentId: userId, semester: 1 } });
    await prisma.marksheet.update({ where: { id: firstSheet.id }, data: { courses: [{ code: 'TEST-1', passed: true }] } });
    const placement = await agent.post(`/api/placements/opportunities/${opportunityId}/apply`);
    expect(placement.status).toBe(201);
    expect((await managementAgent.get(`/api/placements/applications/${placement.body.application.id}/resume`)).status).toBe(404);
    expect((await agent.put('/api/placements/resume?fileName=resume.pdf').set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'))).status).toBe(200);
    expect((await agent.get('/api/placements/resume/file')).status).toBe(200);
    expect((await managementAgent.get(`/api/placements/applications/${placement.body.application.id}/resume`)).status).toBe(200);
    expect((await agent.get(`/api/placements/applications/${placement.body.application.id}/resume`)).status).toBe(403);
    expect((await agent.post(`/api/placements/opportunities/${opportunityId}/apply`)).status).toBe(409);
    expect((await agent.patch(`/api/placements/applications/${placement.body.application.id}`).send({ status: 'SELECTED' })).status).toBe(403);
    expect((await managementAgent.patch(`/api/placements/applications/${placement.body.application.id}`).send({ status: 'SHORTLISTED' })).status).toBe(200);
    const room = await managementAgent.post('/api/hostel/rooms').send({ building: `Test-${username}`, roomNumber: '101', capacity: 1 });
    expect(room.status).toBe(201);
    hostelRoomId = room.body.room.id;
    let feePolicy = await prisma.hostelFeePolicy.findUnique({ where: { id: 'default' } });
    if (!feePolicy) { feePolicy = await prisma.hostelFeePolicy.create({ data: { amountPaise: 34567, dueDays: 21 } }); testFeePolicyCreated = true; }
    const application = await agent.post('/api/hostel/applications').send({ note: 'Synthetic request' });
    expect(application.status).toBe(201);
    expect((await agent.post('/api/hostel/applications').send({ note: 'Duplicate' })).status).toBe(409);
    const secondApplication = await prisma.hostelApplication.create({ data: { studentId: issuedId, note: 'Synthetic second student' } });
    const allocationAttempts = await Promise.all([
      managementAgent.post(`/api/hostel/applications/${application.body.application.id}/allocate`).send({ roomId: hostelRoomId }),
      managementAgent.post(`/api/hostel/applications/${secondApplication.id}/allocate`).send({ roomId: hostelRoomId }),
    ]);
    expect(allocationAttempts.map(result => result.status).sort()).toEqual([201, 409]);
    expect(await prisma.hostelAllocation.count({ where: { roomId: hostelRoomId, endedAt: null } })).toBe(1);
    const occupied = await prisma.hostelAllocation.findFirstOrThrow({ where: { roomId: hostelRoomId, endedAt: null } });
    const automaticFees = await prisma.feeInvoice.findMany({ where: { hostelAllocationId: occupied.id } });
    expect(automaticFees.length).toBe(feePolicy.amountPaise > 0 ? 1 : 0);
    if (feePolicy.amountPaise > 0) expect(automaticFees[0].amountPaise).toBe(feePolicy.amountPaise);
    const resident = occupied.studentId === userId ? agent : request.agent(app);
    if (occupied.studentId !== userId) {
      expect((await resident.post('/api/auth/login').send({ username: `i-${username}`, password })).status).toBe(200);
      expect((await resident.patch('/api/auth/credentials').send({ currentPassword: password, newPassword })).status).toBe(200);
    }
    const complaint = await resident.post('/api/hostel/requests').send({ kind: 'MAINTENANCE', description: 'Synthetic water issue' });
    expect(complaint.status).toBe(201);
    expect((await resident.post(`/api/hostel/requests/${complaint.body.request.id}/review`).send({ status: 'RESOLVED', response: 'Done' })).status).toBe(403);
    expect((await managementAgent.post(`/api/hostel/requests/${complaint.body.request.id}/review`).send({ status: 'RESOLVED', response: 'Fixed' })).status).toBe(200);
    expect((await managementAgent.post(`/api/hostel/requests/${complaint.body.request.id}/review`).send({ status: 'RESOLVED', response: 'Again' })).status).toBe(409);
    expect((await resident.get('/api/hostel/requests')).body.requests.some((item: { id: string; status: string }) => item.id === complaint.body.request.id && item.status === 'RESOLVED')).toBe(true);
    const destination = await managementAgent.post('/api/hostel/rooms').send({ building: `Test-${username}`, roomNumber: '102', capacity: 1 });
    expect(destination.status).toBe(201);
    hostelDestinationId = destination.body.room.id;
    const transfer = await resident.post('/api/hostel/requests').send({ kind: 'ROOM_CHANGE', description: 'Synthetic room change' });
    expect(transfer.status).toBe(201);
    expect((await managementAgent.post(`/api/hostel/requests/${transfer.body.request.id}/review`).send({ status: 'RESOLVED', response: 'No destination' })).status).toBe(409);
    const moves = await Promise.all([
      managementAgent.post(`/api/hostel/requests/${transfer.body.request.id}/move`).send({ roomId: hostelDestinationId, response: 'Moved' }),
      managementAgent.post(`/api/hostel/requests/${transfer.body.request.id}/move`).send({ roomId: hostelDestinationId, response: 'Moved' }),
    ]);
    expect(moves.map(result => result.status).sort()).toEqual([201, 409]);
    expect(await prisma.hostelAllocation.count({ where: { studentId: occupied.studentId, endedAt: null, roomId: hostelDestinationId } })).toBe(1);
    expect(await prisma.feeInvoice.count({ where: { hostelAllocation: { roomId: hostelDestinationId } } })).toBe(0);
    expect((await prisma.hostelAllocation.findUniqueOrThrow({ where: { id: occupied.id } })).endedAt).not.toBeNull();
    expect((await agent.get('/api/library/loans')).body.loans.some((loan: { id: string }) => loan.id === libraryLoanId)).toBe(true);
    await prisma.libraryLoan.update({ where: { id: libraryLoanId }, data: { dueAt: new Date(Date.now() - 2 * 86400000), fineDailyPaise: 100 } });
    const overdue = (await agent.get('/api/library/loans')).body.loans.find((loan: { id: string }) => loan.id === libraryLoanId);
    expect(overdue.overdue).toBe(true);
    expect(overdue.finePaise).toBeGreaterThanOrEqual(200);
    expect((await agent.get('/api/library/notices')).body.overdue.some((item: { id: string }) => item.id === libraryLoanId)).toBe(true);
    expect((await agent.post(`/api/library/loans/${libraryLoanId}/return`)).status).toBe(403);
    expect((await managementAgent.post(`/api/library/loans/${libraryLoanId}/return`)).status).toBe(200);
    expect((await managementAgent.post(`/api/library/loans/${libraryLoanId}/return`)).status).toBe(409);
    expect((await agent.post('/api/library/reservations').send({ bookId: libraryBookId })).status).toBe(201);
    expect((await agent.get('/api/library/notices')).body.ready.some((item: { title: string }) => item.title === 'Synthetic library title')).toBe(true);
    expect((await agent.post('/api/library/reservations').send({ bookId: libraryBookId })).status).toBe(409);
    expect((await managementAgent.post('/api/library/loans').send({ copyId: libraryCopyId, studentId: issuedId, dueAt: '2099-01-01T00:00:00.000Z' })).status).toBe(409);
    expect((await managementAgent.post('/api/library/loans').send({ copyId: libraryCopyId, studentId: userId, dueAt: '2099-01-01T00:00:00.000Z' })).status).toBe(201);
    expect((await agent.get('/api/library/reservations')).body.reservations[0].status).toBe('FULFILLED');
    expect((await agent.get('/api/library/notices')).body.ready).toHaveLength(0);
    const sheets = await agent.get('/api/results/marksheets/mine');
    expect(sheets.body.marksheets[0].sgpa).toBe(9);
    expect(sheets.body.cgpa).toBe(9);
    const download = await agent.get(`/api/results/marksheets/${marksheetId}/pdf`);
    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toContain('application/pdf');
    expect((await agent.get('/api/results/marksheets/nonexistent/pdf')).status).toBe(404);
    expect((await agent.get('/api/assignments')).body.assignments.some((entry: { id: string }) => entry.id === assignmentId)).toBe(true);
    expect((await agent.get(`/api/assignments/attachments/${assignmentAttachmentId}/file`)).status).toBe(200);
    const submission = await agent.post(`/api/assignments/${assignmentId}/submissions`).send({ answer: 'A synthetic answer' });
    expect(submission.status).toBe(201);
    expect(submission.body.submission.isLate).toBe(true);
    const attached = await agent.post(`/api/assignments/submissions/${submission.body.submission.id}/attachment?fileName=answer.pdf`).set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'));
    expect(attached.status).toBe(201);
    expect((await agent.post(`/api/assignments/${assignmentId}/submissions`).send({ answer: 'Duplicate' })).status).toBe(409);
    const hod = request.agent(app);
    expect((await hod.post('/api/auth/login').send({ username: `h-${username}`, password })).status).toBe(200);
    expect((await hod.get(`/api/assignments/attachments/${attached.body.attachment.id}/file`)).status).toBe(200);
    expect((await hod.patch(`/api/assignments/submissions/${submission.body.submission.id}/grade`).send({ score: 11, feedback: 'Too high' })).status).toBe(400);
    expect((await hod.patch(`/api/assignments/submissions/${submission.body.submission.id}/grade`).send({ score: 8, feedback: 'Good work' })).status).toBe(200);
    expect((await agent.post(`/api/assignments/submissions/${submission.body.submission.id}/attachment?fileName=again.pdf`).set('Content-Type', 'application/pdf').send(Buffer.from('%PDF-1.4\n%%EOF'))).status).toBe(409);
    const ownAssignment = (await agent.get('/api/assignments')).body.assignments.find((entry: { id: string }) => entry.id === assignmentId);
    expect(ownAssignment.submissions[0].score).toBe(8);
    expect((await agent.get('/api/results/mine')).body.marks.some((entry: { assessmentId: string; score: number }) => entry.assessmentId === assessmentId && entry.score === 80)).toBe(true);
    expect((await agent.get('/api/materials')).body.materials.some((entry: { id: string }) => entry.id === materialId)).toBe(true);
    expect((await agent.get(`/api/materials/${materialId}/file`)).status).toBe(200);
    const mockedModel = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ message: { content: 'Normalization reduces duplication [1].' } }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    try {
      const answer = await agent.post('/api/assistant/ask').send({ question: 'Explain normalization' });
      expect(answer.status).toBe(200);
      expect(answer.body.sources[0].materialId).toBe(materialId);
      expect(answer.body.answer).toContain('[1]');
      expect(mockedModel).toHaveBeenCalledOnce();
      expect((await managementAgent.post('/api/assistant/ask').send({ question: 'Explain normalization' })).status).toBe(403);
    } finally { mockedModel.mockRestore(); }
    const attendance = await agent.get('/api/attendance/mine');
    expect(attendance.status).toBe(200);
    expect(attendance.body.records.some((entry: { status: string }) => entry.status === 'LATE')).toBe(true);
    expect(attendance.body.summaries).toEqual(expect.arrayContaining([
      expect.objectContaining({ month: '2026-10', total: 1, late: 1, present: 0, absent: 0 }),
      expect.objectContaining({ month: '2026-11', total: 1, late: 0, present: 0, absent: 1 }),
    ]));
    expect((await agent.get('/api/accounts')).status).toBe(403);
    expect((await agent.post('/api/auth/logout')).status).toBe(204);
    expect((await agent.get('/api/dashboard')).status).toBe(401);
  });
});
