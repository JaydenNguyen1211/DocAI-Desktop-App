import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { ChannelSummary, ChatMessage, IpcResult, SendMessageResult } from '@shared/types';
import type { ChatService } from '../services/chat-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.chat');

const emptyArgsSchema = z.tuple([]);
const channelIdArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const sendArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(8_000)]);

/** Phase 3 — `/chat/:channelId` (SPEC.md §6, design frames E4–E6, Đội
 * S1–S3). `IPC.chat.onMessage` stays an unregistered, reserved channel name
 * here — it is Phase 4's push/SSE event, not a Phase 3 `invoke` handler. */
export function registerChatIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, chatService: ChatService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.chat.listChannels, (event, ...rawArgs): IpcResult<ChannelSummary[]> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.chat.listChannels.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: chatService.listChannels() };
  });

  ipcMain.handle(IPC.chat.listMessages, (event, ...rawArgs): IpcResult<ChatMessage[]> => {
    const parsed = channelIdArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.chat.listMessages.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: chatService.listMessages(...parsed.data) };
  });

  ipcMain.handle(IPC.chat.send, async (event, ...rawArgs): Promise<IpcResult<SendMessageResult>> => {
    const parsed = sendArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.chat.send.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    try {
      const [channelId, text] = parsed.data;
      return { ok: true, data: await chatService.send(channelId, text) };
    } catch (err) {
      return { ok: false, error: { code: 'unknown', message: err instanceof Error ? err.message : 'Có lỗi xảy ra.' } };
    }
  });
}
