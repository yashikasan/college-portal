import 'dotenv/config';
import express from 'express'; import cookieParser from 'cookie-parser'; import cors from 'cors';
import { Role, UserStatus } from '@prisma/client';
import { z } from 'zod';
import { allow, requireAuth, sameOrigin } from './auth.js';
import { cookieName,cookieOptions,createToken,passwordHash,passwordVerify,prisma,publicUser,sessionDays,sessionHash } from './lib.js';
import { academics } from './academics.js';
import { attendance } from './attendance.js';
import { materials } from './materials.js';
import { results } from './results.js';
import { assignments } from './assignments.js';
import { library } from './library.js';
import { hostel } from './hostel.js';
import { placements } from './placements.js';
import { fees } from './fees.js';
import { academicAssistant } from './assistant.js';
const credentials = z.object({username:z.string().min(3).max(80),password:z.string().min(12).max(128)});
const accountSchema = z.object({institutionalId:z.string().min(4).max(32).regex(/^[A-Za-z0-9-]+$/), username:z.string().min(3).max(80).regex(/^[a-zA-Z0-9._@-]+$/), displayName:z.string().min(2).max(120), email:z.string().email().optional(), role:z.nativeEnum(Role), temporaryPassword:z.string().min(12).max(128)});
const updateCredentials=z.object({username:z.string().min(3).max(80).regex(/^[a-zA-Z0-9._@-]+$/).optional(),currentPassword:z.string().min(12).max(128).optional(),newPassword:z.string().min(12).max(128).optional()}).refine(x=>x.username || (x.currentPassword&&x.newPassword),{message:'Provide a username or current and new passwords'});
const allowedCreates:Record<Role,Role[]>={SUPER_ADMIN:[Role.MANAGEMENT,Role.HOD,Role.TEACHER,Role.STUDENT],MANAGEMENT:[Role.TEACHER,Role.STUDENT],HOD:[],TEACHER:[],STUDENT:[]};
export const app=express(); app.use(cors({origin:process.env.WEB_ORIGIN||'http://localhost:5173',credentials:true})); app.use(express.json({limit:'100kb'})); app.use(cookieParser()); app.use(sameOrigin);
app.get('/api/health',(_,res)=>res.json({status:'ok',service:'campuscore-api'}));
app.use('/api/academics', requireAuth, academics);
app.use('/api/attendance', requireAuth, attendance);
app.use('/api/materials', requireAuth, materials);
app.use('/api/results', requireAuth, results);
app.use('/api/assignments', requireAuth, assignments);
app.use('/api/library', requireAuth, library);
app.use('/api/hostel', requireAuth, hostel);
app.use('/api/placements', requireAuth, placements);
app.use('/api/fees', requireAuth, fees);
import {guide} from './guide.js';
app.post('/api/guide',requireAuth,guide);
app.use('/api/assistant', requireAuth, academicAssistant);
app.post('/api/accounts/:id/reset-password',requireAuth,allow(Role.SUPER_ADMIN),async(req,res)=>{
 const input=z.object({currentPassword:z.string().min(1).max(128),temporaryPassword:z.string().min(12).max(128)}).safeParse(req.body)
 if(!input.success)return res.status(400).json({error:'Enter your current password and a temporary password of 12–128 characters.'})
 const actorId=req.auth!.userId
 const targetId=String(req.params.id)
 try{
  const actor=await prisma.user.findUniqueOrThrow({where:{id:actorId}})
  if(!await passwordVerify(actor.passwordHash,input.data.currentPassword))return res.status(403).json({error:'Incorrect administrator password.'})
  if(input.data.currentPassword===input.data.temporaryPassword)return res.status(400).json({error:'Choose a different temporary password.'})
  const hash=await passwordHash(input.data.temporaryPassword)
  const changed=await prisma.$transaction(async tx=>{
   const result=await tx.user.updateMany({where:{id:targetId,role:{not:Role.SUPER_ADMIN}},data:{passwordHash:hash,mustChangePassword:true}})
   if(!result.count)return false
   await tx.session.deleteMany({where:{userId:targetId}})
   await tx.auditLog.create({data:{actorId,targetId,action:'ACCOUNT_PASSWORD_RESET'}})
   return true
  })
  if(!changed)return res.status(404).json({error:'No eligible account found.'})
  return res.json({ok:true})
 }catch{return res.status(500).json({error:'Password reset failed. Please retry.'})}
})
app.post('/api/auth/login',async(req,res)=>{ const parsed=credentials.safeParse(req.body); if(!parsed.success)return res.status(400).json({error:'Invalid credentials format'}); const user=await prisma.user.findUnique({where:{username:parsed.data.username}}); if(!user||user.status!==UserStatus.ACTIVE||!await passwordVerify(user.passwordHash,parsed.data.password)) return res.status(401).json({error:'Invalid username or password'}); const token=createToken(); await prisma.session.create({data:{tokenHash:sessionHash(token),userId:user.id,expiresAt:new Date(Date.now()+sessionDays*86400000)}}); await prisma.auditLog.create({data:{action:'AUTH_LOGIN',actorId:user.id}}); res.cookie(cookieName,token,{...cookieOptions,maxAge:sessionDays*86400000}); res.json({user:publicUser(user)}); });
app.post('/api/auth/logout',requireAuth,async(req,res)=>{ const token=req.cookies[cookieName]; if(token)await prisma.session.deleteMany({where:{tokenHash:sessionHash(token)}}); await prisma.auditLog.create({data:{action:'AUTH_LOGOUT',actorId:req.auth!.userId}}); res.clearCookie(cookieName,cookieOptions);res.status(204).end();});
app.get('/api/auth/me',requireAuth,async(req,res)=>{const user=await prisma.user.findUniqueOrThrow({where:{id:req.auth!.userId}});res.json({user:publicUser(user)});});
app.patch('/api/auth/credentials',requireAuth,async(req,res)=>{const parsed=updateCredentials.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message});if(req.auth!.mustChangePassword && !parsed.data.newPassword)return res.status(403).json({error:'Password change required',code:'PASSWORD_CHANGE_REQUIRED'});const user=await prisma.user.findUniqueOrThrow({where:{id:req.auth!.userId}});if(parsed.data.newPassword && (!parsed.data.currentPassword || !await passwordVerify(user.passwordHash,parsed.data.currentPassword)))return res.status(400).json({error:'Current password is incorrect'}); const data:any={};if(parsed.data.username)data.username=parsed.data.username;if(parsed.data.newPassword){data.passwordHash=await passwordHash(parsed.data.newPassword);data.mustChangePassword=false;}try{const updated=await prisma.user.update({where:{id:user.id},data});await prisma.auditLog.create({data:{action:'AUTH_CREDENTIALS_CHANGED',actorId:user.id,targetId:user.id,metadata:{usernameChanged:!!parsed.data.username,passwordChanged:!!parsed.data.newPassword}}});res.json({user:publicUser(updated)});}catch{return res.status(409).json({error:'Username is already in use'});}});
app.get('/api/accounts',requireAuth,allow(Role.SUPER_ADMIN,Role.MANAGEMENT),async(req,res)=>{const users=await prisma.user.findMany({where:req.auth!.role===Role.MANAGEMENT?{role:{in:[Role.STUDENT,Role.TEACHER]}}:{},orderBy:{createdAt:'desc'},select:{id:true,institutionalId:true,username:true,displayName:true,role:true,status:true,mustChangePassword:true,createdAt:true}});res.json({users});});
app.post('/api/accounts',requireAuth,allow(Role.SUPER_ADMIN,Role.MANAGEMENT),async(req,res)=>{const parsed=accountSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message});if(!allowedCreates[req.auth!.role].includes(parsed.data.role))return res.status(403).json({error:'You cannot create this role'});const {temporaryPassword,...account}=parsed.data;try{const hash=await passwordHash(temporaryPassword);const user=await prisma.$transaction(async tx=>{const user=await tx.user.create({data:{...account,passwordHash:hash,mustChangePassword:true}});await tx.auditLog.create({data:{action:'ACCOUNT_CREATED',actorId:req.auth!.userId,targetId:user.id,metadata:{role:user.role,institutionalId:user.institutionalId}}});return user});res.status(201).json({user:publicUser(user)});}catch(error){if(error instanceof Error && 'code' in error && error.code==='P2002')return res.status(409).json({error:'Institutional ID, username or email is already in use'});return res.status(500).json({error:'Could not save the account. Check database availability and server logs.'});}});
app.get('/api/dashboard',requireAuth,async(req,res)=>{const role=req.auth!.role;const count=role===Role.SUPER_ADMIN||role===Role.MANAGEMENT?await prisma.user.count():undefined; const data={SUPER_ADMIN:{title:'Institution control center',items:['Manage roles and account lifecycle','Review audit and security records','Configure institutional setup']},MANAGEMENT:{title:'Administration workspace',items:['Create student and teacher accounts','Manage admissions and profiles','Academic and service modules are planned']},HOD:{title:'CSE academic overview',items:['Faculty allocation arrives in Phase 2','Review attendance and marks in Phase 4','Publish department notices in Phase 5']},TEACHER:{title:'Faculty workspace',items:['Class allocations arrive in Phase 2','Learning materials arrive in Phase 3','Attendance and marks arrive in Phase 4']},STUDENT:{title:'Student academic hub',items:['Your enrollment arrives in Phase 2','Study material arrives in Phase 3','Attendance and results arrive in Phase 4']}}[role];res.json({...data,accountCount:count});});
