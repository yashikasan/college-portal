import type { NextFunction, Request, Response } from 'express';
import { Role, UserStatus } from '@prisma/client';
import { cookieName, prisma, sessionHash } from './lib.js';
export async function requireAuth(req:Request,res:Response,next:NextFunction) {
  const token=req.cookies?.[cookieName]; if (!token) return res.status(401).json({error:'Authentication required'});
  const session=await prisma.session.findUnique({where:{tokenHash:sessionHash(token)},include:{user:true}});
  if (!session || session.expiresAt < new Date() || session.user.status !== UserStatus.ACTIVE) return res.status(401).json({error:'Session is invalid or expired'});
  req.auth={userId:session.userId,role:session.user.role,mustChangePassword:session.user.mustChangePassword};
  const allowDuringPasswordChange =
    req.path === '/api/auth/credentials' ||
    req.path === '/api/auth/change-password' ||
    req.path === '/api/auth/logout' ||
    (req.method === 'GET' && req.path === '/api/auth/me');
  if (req.auth.mustChangePassword && !allowDuringPasswordChange) return res.status(403).json({error:'Password change required',code:'PASSWORD_CHANGE_REQUIRED'});
  next();
}
export const allow = (...roles:Role[]) => (req:Request,res:Response,next:NextFunction) => !req.auth ? res.status(401).json({error:'Authentication required'}) : roles.includes(req.auth.role) ? next() : res.status(403).json({error:'Insufficient permissions'});
export function sameOrigin(req:Request,res:Response,next:NextFunction) { const origin=req.get('origin'); const allowed=process.env.WEB_ORIGIN || 'http://localhost:5173'; if (origin && origin !== allowed) return res.status(403).json({error:'Untrusted request origin'}); next(); }
