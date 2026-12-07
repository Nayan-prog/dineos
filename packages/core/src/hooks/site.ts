import { useMutation, useQuery } from '@tanstack/react-query';
import type { LandingContent, MenuList, UploadResult, WebsiteResult } from '@dineos/shared';
import { useCore } from '../provider';
import { qk } from '../keys';
import { rt } from '../runtime';
import { invalidate, type QueryOpts } from './util';

/** The public menu (no sign-in): categories with their available dishes */
export function usePublicMenu(opts: QueryOpts = {}) {
  const { api } = useCore();
  return useQuery({ queryKey: qk.publicMenu(), queryFn: () => api<MenuList>('/site/menu', { token: null }), enabled: opts.enabled, refetchInterval: opts.refetchInterval });
}

/** What an owner or manager can change about the restaurant's website: its content and its logo, and picture uploads (a File or Blob) */
export function useWebsite() {
  const { api, queryClient: qc } = useCore();
  return {
    save: useMutation({
      mutationFn: (v: { landing?: LandingContent; logoUrl?: string }) => api<WebsiteResult>('/manage/website', { method: 'PATCH', body: v }),
      onSuccess: () => invalidate(qc, qk.tenant()),
    }),
    /** sends one picture; gives back its address to put in `landing` or `logoUrl` */
    /** deletes one of the restaurant's own uploaded pictures, by its address (/uploads/<id>/<name>) */
    remove: useMutation({ mutationFn: (url: string) => api<{ ok: true }>('/manage/upload/' + (url.split('/').pop() ?? ''), { method: 'DELETE' }) }),
    upload: useMutation({
      mutationFn: (file: { name?: string }) => { const f = new rt.FormData(); f.append('file', file, file.name); return api<UploadResult>('/manage/upload', { method: 'POST', body: f }); },
    }),
  };
}
