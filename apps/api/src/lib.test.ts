import { describe, expect, it } from 'vitest';
import { publicUser } from './lib.js';

describe('public user serialization', () => {
  it('never exposes password hashes or other private database fields', () => {
    const record = {id:'1', institutionalId:'STU1', username:'student', displayName:'Student', role:'STUDENT', department:'CSE', mustChangePassword:true, status:'ACTIVE', passwordHash:'secret-hash', email:'private@example.test'};
    expect(publicUser(record)).not.toHaveProperty('passwordHash');
    expect(publicUser(record)).not.toHaveProperty('email');
    expect(publicUser(record)).toHaveProperty('username', 'student');
  });
});
