import crypto from 'node:crypto';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
export const prisma = new PrismaClient();
export const sessionDays = 7;
export const sessionHash = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
export const createToken = () => crypto.randomBytes(32).toString('base64url');
export const passwordHash = (password: string) => argon2.hash(password, {type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1});
export const passwordVerify = (hash: string, password: string) => argon2.verify(hash, password);
export const publicUser = (u: {id:string; institutionalId:string; username:string; displayName:string; role:unknown; department:string; mustChangePassword:boolean; status:unknown}) => ({id:u.id,institutionalId:u.institutionalId,username:u.username,displayName:u.displayName,role:u.role,department:u.department,mustChangePassword:u.mustChangePassword,status:u.status});
export const cookieName = process.env.SESSION_COOKIE_NAME || 'campuscore_session';
export const cookieOptions = {
  httpOnly: true,
  sameSite: process.env.COOKIE_SECURE === 'true' ? 'none' as const : 'lax' as const,
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
};
