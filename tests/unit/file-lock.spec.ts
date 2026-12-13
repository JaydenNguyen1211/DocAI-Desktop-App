import { describe, expect, it } from 'vitest';
import { FileLock, STALE_LOCK_MS } from '../../src/main/queue/file-lock';

/** TC-UNIT-019 (docs/test-plan/TEST_CASES.md, Phase 4) — §9 general rule 4 /
 * EC-10/EC-34. An injectable clock lets "simulate holding past 10 minutes"
 * be a plain function call, not a real 10-minute wait. */
describe('FileLock', () => {
  it('grants the lock immediately when the file is free', async () => {
    const lock = new FileLock();
    await expect(lock.acquire('file-1', 'task-a')).resolves.toBeUndefined();
    expect(lock.holder('file-1')).toBe('task-a');
  });

  it('queues a second task behind the holder, strictly in order (TC-UNIT-018/019)', async () => {
    const lock = new FileLock();
    await lock.acquire('file-1', 'task-a');

    const order: string[] = [];
    const bAcquired = lock.acquire('file-1', 'task-b').then(() => order.push('b'));
    const cAcquired = lock.acquire('file-1', 'task-c').then(() => order.push('c'));

    expect(lock.queueLength('file-1')).toBe(2);
    expect(order).toEqual([]); // neither B nor C has the lock yet

    lock.release('file-1', 'task-a');
    await bAcquired;
    expect(lock.holder('file-1')).toBe('task-b');
    expect(order).toEqual(['b']);

    // C must not have jumped the queue while B held it.
    expect(lock.queueLength('file-1')).toBe(1);

    lock.release('file-1', 'task-b');
    await cAcquired;
    expect(lock.holder('file-1')).toBe('task-c');
    expect(order).toEqual(['b', 'c']);
  });

  it('a lock on one file never blocks a different file', async () => {
    const lock = new FileLock();
    await lock.acquire('file-1', 'task-a');
    await expect(lock.acquire('file-2', 'task-b')).resolves.toBeUndefined();
    expect(lock.holder('file-2')).toBe('task-b');
  });

  it('never auto-releases a stale lock — checkStalled only reports it (TC-UNIT-019)', async () => {
    let now = 1_000_000;
    const lock = new FileLock(() => now);
    await lock.acquire('file-1', 'task-a');

    expect(lock.checkStalled()).toEqual([]);

    now += STALE_LOCK_MS + 1;
    const stale = lock.checkStalled();
    expect(stale).toEqual([{ fileId: 'file-1', taskId: 'task-a', heldMs: STALE_LOCK_MS + 1 }]);
    // Still held by task-a — "không tự nhả" (never auto-released).
    expect(lock.holder('file-1')).toBe('task-a');
  });

  it('release() by a non-holder is a no-op', async () => {
    const lock = new FileLock();
    await lock.acquire('file-1', 'task-a');
    lock.release('file-1', 'task-b');
    expect(lock.holder('file-1')).toBe('task-a');
  });
});
