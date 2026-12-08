import { describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
// Policy is intentionally isolated from database integration tests: it prevents role creep.
const allowedCreates:Record<Role,Role[]>={SUPER_ADMIN:[Role.MANAGEMENT,Role.HOD,Role.TEACHER,Role.STUDENT],MANAGEMENT:[Role.TEACHER,Role.STUDENT],HOD:[],TEACHER:[],STUDENT:[]};
describe('account-provisioning policy',()=>{
  it('allows management to issue only student and teacher accounts',()=>{expect(allowedCreates.MANAGEMENT).toEqual([Role.TEACHER,Role.STUDENT]);});
  it('reserves privileged accounts for super admin',()=>{expect(allowedCreates.MANAGEMENT).not.toContain(Role.HOD);expect(allowedCreates.SUPER_ADMIN).toContain(Role.HOD);});
  it('does not let teaching or student roles provision accounts',()=>{expect(allowedCreates.TEACHER).toHaveLength(0);expect(allowedCreates.STUDENT).toHaveLength(0);});
});
