import type { BrowserWindow, IpcMain, IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import { IPC } from '@shared/ipc-channels';
import type { IpcResult, Provider, StaffProfile, StaffSummary } from '@shared/types';
import type { TeamService } from '../services/team-service';
import { getLogger } from '../logger';
import { isFromMainWindow } from './guard';

const logger = getLogger('ipc.team');

const emptyArgsSchema = z.tuple([]);
const getProfileArgsSchema = z.tuple([z.string().trim().min(1).max(200)]);
const switchBackupProviderArgsSchema = z.tuple([z.string().trim().min(1).max(200), z.string().trim().min(1).max(200)]);

/** Phase 3 — `/team` (SPEC.md §6; design frame S3's profile panel). Reads
 * only — `TeamService`'s mutating path (install) belongs to `kho.ts`, since
 * the design never lets the boss create a staff row directly (§1: "Không
 * có luồng tạo nhân viên trong app"). */
export function registerTeamIpc(ipcMain: IpcMain, mainWindow: BrowserWindow, teamService: TeamService): void {
  const guard = (event: IpcMainInvokeEvent): boolean => isFromMainWindow(event, mainWindow);

  ipcMain.handle(IPC.team.list, (event, ...rawArgs): IpcResult<StaffSummary[]> => {
    const parsed = emptyArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.team.list.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    return { ok: true, data: teamService.list() };
  });

  ipcMain.handle(IPC.team.getProfile, (event, ...rawArgs): IpcResult<StaffProfile | null> => {
    const parsed = getProfileArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.team.getProfile.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const [staffId] = parsed.data;
    return { ok: true, data: teamService.getProfile(staffId) };
  });

  // EC-12 — the boss's explicit "Tạm đổi hãng khác" choice; never dispatched
  // automatically (SPEC.md §9's "Không bao giờ tự đổi").
  ipcMain.handle(IPC.team.switchBackupProvider, (event, ...rawArgs): IpcResult<{ provider: Provider; tier: string } | null> => {
    const parsed = switchBackupProviderArgsSchema.safeParse(rawArgs);
    if (!parsed.success || !guard(event)) {
      logger.warn('ipc.team.switchBackupProvider.rejected');
      return { ok: false, error: { code: 'bad_request', message: 'invalid caller or args' } };
    }
    const [staffId, channelId] = parsed.data;
    return { ok: true, data: teamService.switchToBackupProvider(staffId, channelId) };
  });
}
