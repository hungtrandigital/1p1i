/* Tải lên và tải xuống mọi tệp bên cán bộ và chuyên gia. */
import * as M from '../models.ts';
import {Id, routes} from '../route.ts';
import {Binary, get, make} from './common.ts';

export const FILES = routes({
  uploadCaseFile: {...make, path: '/cases/{id}/files', summary: 'Tải lên bản quét phiếu giấy; tối đa 20 MB. Tệp này không nằm trong files của hồ sơ; đính kèm vào phân công rồi thì xem ở /reviews/{id}/paper', access: 'assignment.attach_paper', upload: true, params: Id, query: M.FileName, response: M.FileInfo},
  downloadFile: {...get, path: '/files/{id}/content', summary: 'Tải tệp của hồ sơ. Bản quét phiếu giấy cần quyền xem phiếu, nên người có thẩm quyền chỉ tải được khi vòng đã có biên bản', access: 'case.read', download: true, params: Id, response: Binary},
  downloadPaper: {...get, path: '/reviews/{id}/paper', summary: 'Tải bản quét phiếu giấy', access: 'review.read', download: true, params: Id, response: Binary},
  downloadMyFile: {...get, path: '/my/files/{id}/content', summary: 'Tải tệp của hồ sơ được giao', access: 'assignment.read_own', download: true, params: Id, response: Binary},
});
