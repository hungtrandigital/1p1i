import {api} from '../app.ts';
import {Failed, PageHead} from '../ui/bits.tsx';
import {CommandForm, Rescue} from '../ui/form.tsx';
import {useSupport, type Support} from '../ui/help.tsx';

export function SettingsPage() {
  const load = useSupport(), s = load.data;
  return <><PageHead title="Cài đặt" /><Rescue scope="settings" actions={['support.manage']} />
    <section className="panel"><h2>Liên hệ hỗ trợ chuyên gia</h2><p>Hiện ở trang đăng nhập, cuối trang của chuyên gia và trong tin nhắn gửi tài khoản. Lưu là có hiệu lực ngay.</p>
      {load.error && <Failed error={load.error} retry={() => void load.reload()} what="Chưa tải được phần này." />}
      {!s ? !load.error && <p className="loading" role="status">Đang tải…</p> : <CommandForm<Support> command={{id: 'support', scope: 'settings', action: 'support.manage', title: 'Liên hệ hỗ trợ chuyên gia', submit: 'Lưu', said: 'Đã lưu liên hệ hỗ trợ.', version: s.version, initial: {name: s.name ?? '', phone: s.phone ?? '', email: s.email ?? ''},
        fields: [{name: 'name', label: 'Tên người hoặc bộ phận'}, {name: 'phone', label: 'Số điện thoại', rule: {like: 'phone'}}, {name: 'email', label: 'Email', kind: 'email', rule: {like: 'email'}, hint: 'Để trống cả số điện thoại và email thì trang hướng dẫn chuyên gia hỏi cán bộ đã gửi tài khoản.'}],
        send: (v, {version}) => api.put('/support', {body: {version, name: v.name || null, phone: v.phone || null, email: v.email || null}}), done: x => load.put(x), stale: load.reload}} />}</section></>;
}
