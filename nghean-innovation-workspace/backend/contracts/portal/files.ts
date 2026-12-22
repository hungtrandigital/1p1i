/* Tệp của hồ sơ. */
import {Type} from 'typebox';
import * as M from '../models.ts';
import {Empty, Id, obj, routes, Uuid} from '../route.ts';

export const FILES = routes({
  uploadFile: {method: 'POST', path: '/cases/{id}/files', summary: 'Thêm tệp vào bản đang soạn; tối đa 20 MB', access: 'case.edit_draft', key: true, upload: true, params: Id, query: M.FileName, response: M.FileInfo, status: 201},
  removeFile: {method: 'DELETE', path: '/cases/{id}/files/{fileId}', summary: 'Bỏ tệp khỏi bản đang soạn', access: 'case.edit_draft', params: obj({id: Uuid, fileId: Uuid}), response: Empty, status: 204},
  downloadFile: {method: 'GET', path: '/files/{id}/content', summary: 'Tải tệp đã quét sạch', access: 'case.read_own', download: true, params: Id, response: Type.Unsafe<string>({type: 'string', format: 'binary'}), status: 200},
});
