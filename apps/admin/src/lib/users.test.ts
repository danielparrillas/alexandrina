import { describe, expect, it } from 'vitest';
import { emptyUserForm, userChanges, userCreatePayload, type UserForm } from './users.ts';

const saved: UserForm = { email: 'ana@example.com', name: 'Ana', role: 'EDITOR' };

describe('userCreatePayload', () => {
  it('quita espacios y pasa el correo a minúsculas', () => {
    expect(userCreatePayload({ email: '  Ana@Example.COM ', name: ' Ana ', role: 'ADMIN' })).toEqual({
      email: 'ana@example.com',
      name: 'Ana',
      role: 'ADMIN',
    });
  });

  it('empieza vacío y con el rol de editor', () => {
    expect(emptyUserForm()).toEqual({ email: '', name: '', role: 'EDITOR' });
  });
});

describe('userChanges', () => {
  it('devuelve null si no cambió nada, aunque el nombre tenga espacios de más', () => {
    expect(userChanges(saved, { ...saved, name: '  Ana ' })).toBeNull();
  });

  it('envía solo los campos que cambiaron', () => {
    expect(userChanges(saved, { ...saved, role: 'ADMIN' })).toEqual({ role: 'ADMIN' });
    expect(userChanges(saved, { ...saved, name: 'Ana López ' })).toEqual({ name: 'Ana López' });
  });

  it('nunca envía el correo', () => {
    expect(userChanges(saved, { ...saved, email: 'otra@example.com' })).toBeNull();
  });
});
