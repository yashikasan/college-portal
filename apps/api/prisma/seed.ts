import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient, Role } from '@prisma/client';
const prisma = new PrismaClient();
const hash = (value: string) => argon2.hash(value, { type: argon2.argon2id });
async function main() {
  const program = await prisma.academicProgram.upsert({ where:{code:'BTECH-CSE'}, update:{}, create:{code:'BTECH-CSE',name:'BTech Computer Science & Engineering',department:'CSE',durationSemesters:8} });
  for (let semester=1; semester<=8; semester++) for (const name of ['A','B']) await prisma.division.upsert({where:{programId_semester_name:{programId:program.id,semester,name}},update:{},create:{programId:program.id,semester,name}});
  const admins = [
    ['ADM2026001','admin@aster.local','Aster Super Admin',Role.SUPER_ADMIN],
    ['MGT2026001','management@aster.local','Aster Management',Role.MANAGEMENT],
    ['HOD2026001','hod@aster.local','Dr. Meera Rao',Role.HOD],
    ['FAC2026001','teacher@aster.local','Prof. Arjun Shah',Role.TEACHER],
    ['STU2026001','student@aster.local','Ananya Sharma',Role.STUDENT],
  ] as const;
  for (const [institutionalId,username,displayName,role] of admins) await prisma.user.upsert({where:{institutionalId},update:{},create:{institutionalId,username,displayName,role,passwordHash:await hash('ChangeMe!2026'),mustChangePassword:true}});
}
main().finally(()=>prisma.$disconnect());
