import * as bcrypt from 'bcrypt';
import { seedAdmin } from './seed-admin';

// In-memory stand-in implementing just what seedAdmin uses (upsert + $setOnInsert semantics)
function fakeModel(store: any[]) {
  return {
    updateOne: async (q: any, upd: any, opts: any = {}) => {
      const doc = q.email ? store.find((u) => u.email === q.email) : store.find((u) => u._id === q._id);
      if (doc) {
        Object.assign(doc, upd.$set ?? {});
        for (const k of Object.keys(upd.$unset ?? {})) delete doc[k];
        return { upsertedCount: 0 };
      }
      if (opts.upsert) {
        store.push({ _id: `id${store.length + 1}`, email: q.email, ...upd.$setOnInsert });
        return { upsertedCount: 1 };
      }
      return { upsertedCount: 0 };
    },
    findOne: async (q: any) => store.find((u) => u.email === q.email) ?? null,
  } as any;
}

describe('seedAdmin (ACC-18)', () => {
  const opts = { email: ' Admin@Example.com ', password: 'Admin123pw' };

  it('creates an active admin with a bcrypt hash and normalised email', async () => {
    const store: any[] = [];
    expect(await seedAdmin(fakeModel(store), opts)).toBe('created');
    expect(store).toHaveLength(1);
    expect(store[0]).toMatchObject({ email: 'admin@example.com', role: 'admin', status: 'active', mustChangePassword: false });
    expect(store[0].passwordHash).not.toBe('Admin123pw');
    expect(await bcrypt.compare('Admin123pw', store[0].passwordHash)).toBe(true);
  });

  it('is idempotent: second run changes nothing, even if the .env password changed', async () => {
    const store: any[] = [];
    const m = fakeModel(store);
    await seedAdmin(m, opts);
    const hash = store[0].passwordHash;
    expect(await seedAdmin(m, { ...opts, password: 'Different999' })).toBe('exists');
    expect(store).toHaveLength(1);
    expect(store[0].passwordHash).toBe(hash);
  });

  it('refuses to touch an existing non-admin account', async () => {
    const store: any[] = [{ _id: 'u1', email: 'admin@example.com', role: 'user', passwordHash: 'x' }];
    await expect(seedAdmin(fakeModel(store), opts)).rejects.toThrow(/not an admin/);
    expect(store[0].role).toBe('user');
    expect(store[0].passwordHash).toBe('x');
  });

  it('--reset-password: new password, reactivated, unlocked, sessions cleared', async () => {
    const store: any[] = [];
    const m = fakeModel(store);
    await seedAdmin(m, opts);
    Object.assign(store[0], { status: 'suspended', failedLoginAttempts: 3, lockUntil: new Date(), refreshTokens: [{ tokenHash: 'a' }], mustChangePassword: true });
    expect(await seedAdmin(m, { ...opts, password: 'NewPass123', resetPassword: true })).toBe('reset');
    expect(await bcrypt.compare('NewPass123', store[0].passwordHash)).toBe(true);
    expect(store[0]).toMatchObject({ status: 'active', failedLoginAttempts: 0, refreshTokens: [], mustChangePassword: false });
    expect(store[0].lockUntil).toBeUndefined();
  });

  it('--reset-password never promotes a non-admin either', async () => {
    const store: any[] = [{ _id: 'u1', email: 'admin@example.com', role: 'user' }];
    await expect(seedAdmin(fakeModel(store), { ...opts, resetPassword: true })).rejects.toThrow(/not an admin/);
  });
});
