/* Tải lên và tải xuống mọi tệp bên cán bộ và chuyên gia. */
import {randomUUID} from 'node:crypto';
import {widest} from '../../contracts/permissions.ts';
import type {FILES} from '../../contracts/staff/files.ts';
import {Problem} from '../../core/errors.ts';
import type {Handlers} from '../../core/server.ts';
import type {Case} from '../data.ts';
import {now, type Kit} from './kit.ts';

export const files = ({db, seen, isOwn, findCase, reviewsOf, mine}: Kit): Handlers<typeof FILES, null> => ({
  uploadCaseFile: async c => { const x = findCase(c, c.params.id), f = {id: randomUUID(), name: c.query.name, mime: 'application/pdf', size: c.body.size, scan: 'clean' as const, createdAt: now()}; x.scans.push(f); return f; },
  downloadFile: async c => { const scope = widest(c.actor!, 'review.read'), may = (x: Case, id: string) => { const r = x.rounds.find(y => y.assignments.some(a => a.review?.fileId === id)); return scope === 'unit' || scope === 'unit_after_minutes' && !!r && ['minuted', 'decided'].includes(r.state); };
    const f = db.cases.filter(x => seen(c, x.unitId) && !isOwn(c, x)).flatMap(x => [...x.files, ...x.scans.filter(s => may(x, s.id))]).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
  downloadPaper: async c => { const {r} = reviewsOf(c, y => y.assignments.some(a => a.review?.id === c.params.id)); if (r.assignments.find(a => a.review?.id === c.params.id)!.review!.channel !== 'paper') throw new Problem('not_found'); return {body: Buffer.from('Bản quét mẫu'), name: 'phieu-giay.pdf', mime: 'application/pdf'}; },
  downloadMyFile: async c => { const f = mine(c).filter(m => m.live).flatMap(m => m.c.files).find(y => y.id === c.params.id); if (!f) throw new Problem('not_found'); return {body: Buffer.from('Nội dung mẫu'), name: f.name, mime: f.mime}; },
});
