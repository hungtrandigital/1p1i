/* Tệp của hồ sơ. */
import {randomUUID} from 'node:crypto';
import type {FILES} from '../../contracts/portal/files.ts';
import {Problem} from '../../core/errors.ts';
import {type Handlers} from '../../core/server.ts';
import {now, MIME, type OwnFile, type Kit} from './kit.ts';

export const files = ({db, store, scanMs, seat, file, find}: Kit): Handlers<typeof FILES, null> => ({
  uploadFile: async c => { const x = find(c, c.params.id, 'case.edit_draft'), mime = MIME[/\.([a-z]+)$/i.exec(c.query.name)?.[1]?.toLowerCase() ?? '']; if (!mime) throw new Problem('unsupported_type'); const bytes = store.blobs.get(c.body.key)!; const f: OwnFile = {id: randomUUID(), name: c.query.name, mime, size: bytes.length, scan: 'pending', createdAt: now(), bytes, readyAt: Date.now() + scanMs}; x.draft.files.push(f); const {bytes: _, readyAt: __, ...info} = f; return info; },
  removeFile: async c => { const x = find(c, c.params.id, 'case.edit_draft'), i = x.draft.files.findIndex(f => f.id === c.params.fileId); if (i < 0) throw new Problem('not_found'); x.draft.files.splice(i, 1); return null; },
  downloadFile: async c => { const f = db.cases.filter(x => seat(c, x)).flatMap(x => [...x.draft.files, ...x.versions.flatMap(v => v.files)]).find(f => f.id === c.params.id); if (!f) throw new Problem('not_found'); if (file(f).scan !== 'clean') throw new Problem('state_conflict'); return {body: f.bytes, name: f.name, mime: f.mime}; },
});
