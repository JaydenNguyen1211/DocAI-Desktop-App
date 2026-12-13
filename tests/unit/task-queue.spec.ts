import { describe, expect, it } from 'vitest';
import { FileLock } from '../../src/main/queue/file-lock';
import { TaskQueue } from '../../src/main/queue/task-queue';

function deferred<T = void>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/** TC-UNIT-018 (docs/test-plan/TEST_CASES.md, Phase 4) — SPEC.md §3's
 * "TaskQueue xếp hàng, FileLock khoá file mỗi task cần": same-file tasks
 * run strictly sequentially; a different-file task is free to interleave
 * rather than waiting its turn behind them. */
describe('TaskQueue', () => {
  it('serializes two tasks on the same file in enqueue order', async () => {
    const queue = new TaskQueue(new FileLock());
    const order: string[] = [];
    const aGate = deferred();

    const a = queue.enqueue({
      taskId: 'a',
      fileId: 'shared.xlsx',
      run: async () => {
        order.push('a-start');
        await aGate.promise;
        order.push('a-end');
      },
    });

    // Give task A a tick to actually acquire the lock and start running
    // before B is even enqueued, so B's wait is unambiguous.
    await Promise.resolve();

    const b = queue.enqueue({
      taskId: 'b',
      fileId: 'shared.xlsx',
      run: async () => {
        order.push('b-start');
      },
    });

    // B must not have started while A still holds the file.
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(['a-start']);

    aGate.resolve();
    await Promise.all([a, b]);
    expect(order).toEqual(['a-start', 'a-end', 'b-start']);
  });

  it('a task on a different file is free to interleave, not queued behind an in-progress same-file task', async () => {
    const queue = new TaskQueue(new FileLock());
    const order: string[] = [];
    const aGate = deferred();

    const a = queue.enqueue({
      taskId: 'a',
      fileId: 'one.xlsx',
      run: async () => {
        order.push('a-start');
        await aGate.promise;
        order.push('a-end');
      },
    });
    await Promise.resolve();

    const c = queue.enqueue({
      taskId: 'c',
      fileId: 'two.docx',
      run: async () => {
        order.push('c-start');
        order.push('c-end');
      },
    });

    await c;
    // C finished entirely before A even released its own file's lock.
    expect(order).toEqual(['a-start', 'c-start', 'c-end']);

    aGate.resolve();
    await a;
    expect(order).toEqual(['a-start', 'c-start', 'c-end', 'a-end']);
  });

  it('releases the lock even when the task throws, so a later task is never stuck forever', async () => {
    const fileLock = new FileLock();
    const queue = new TaskQueue(fileLock);

    await expect(
      queue.enqueue({
        taskId: 'a',
        fileId: 'x.docx',
        run: async () => {
          throw new Error('boom');
        },
      }),
    ).rejects.toThrow('boom');

    expect(fileLock.holder('x.docx')).toBeNull();
    await expect(
      queue.enqueue({
        taskId: 'b',
        fileId: 'x.docx',
        run: async () => undefined,
      }),
    ).resolves.toBeUndefined();
  });

  it('a task with no file never waits on anything', async () => {
    const queue = new TaskQueue(new FileLock());
    const order: string[] = [];
    await queue.enqueue({
      taskId: 'a',
      fileId: null,
      run: async () => {
        order.push('a');
      },
    });
    expect(order).toEqual(['a']);
  });
});
