import { useT as useTr } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import { Modal, useAction } from '../../components/ui';
import { useSession } from '../../session';

/**
 * Printers of the branch. A printer is either on the network (tcp://ip:port), installed on a restaurant computer that
 * runs the print agent (local://<name>, chosen from the list that agent reports), or "browser" for receipts.
 */
export function Printers() {
  const tr = useTr();
  const { branchId } = useSession();
  const [rows, setRows] = useState<any[] | null>(null);
  const [stations, setStations] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [f, setF] = useState<any>(null);
  const run = useAction();
  const load = useCallback(() => {
    api.get('/printers').then(setRows).catch(() => setRows([]));
    api.get('/prep-stations').then(setStations).catch(() => undefined);
    api.get<any[]>('/devices').then((d) => setAgents(d.filter((x) => x.mode === 'print_agent' && !x.revoked_at))).catch(() => undefined);
  }, []);
  useEffect(() => { load(); }, [load, branchId]);

  // Split the stored connection into the form's fields.
  const edit = (p: any) => {
    const c: string = p.connection ?? '';
    const m = /^tcp:\/\/(.+):(\d+)$/.exec(c);
    setF({
      ...p, type: c.startsWith('local://') ? 'local' : c === 'browser' ? 'browser' : 'network',
      ip: m?.[1] ?? '', port: m?.[2] ?? '9100', local: c.startsWith('local://') ? c.slice(8) : '',
    });
  };
  const agentName = (id: number | null) => agents.find((a) => a.id === id)?.name ?? '?';
  const describe = (p: any) => (p.connection?.startsWith('local://')
    ? `🖨 ${p.connection.slice(8)} · ${tr("on {0}", agentName(p.agent_device_id))}`
    : p.connection?.startsWith('tcp://') ? `🌐 ${p.connection.slice(6)}` : p.connection);
  const agent = f && agents.find((a) => a.id === f.agent_device_id);
  const invalid = !f?.name || (f.kind === 'kot' && !f.station_id) || (f.type === 'network' && !f.ip.trim()) || (f.type === 'local' && (!f.agent_device_id || !f.local));

  const save = async () => {
    const connection = f.type === 'network' ? `tcp://${f.ip.trim()}:${f.port || 9100}` : f.type === 'local' ? `local://${f.local}` : 'browser';
    const body = {
      name: f.name, kind: f.kind, station_id: f.kind === 'kot' ? f.station_id : null, connection,
      agent_device_id: f.type === 'local' ? f.agent_device_id : null, escpos: f.type !== 'local' || f.escpos !== false, chars_per_line: Number(f.chars_per_line) || 42, active: !!f.active,
    };
    if (await run(() => (f.id ? api.patch(`/printers/${f.id}`, body) : api.post('/printers', body)), tr("Saved"))) { setF(null); load(); }
  };

  return (
    <div className="stack">
      <div className="row between">
        <h1>{tr("Printers (per branch)")}</h1>
        <button className="primary" onClick={() => edit({ name: '', kind: 'kot', station_id: stations[0]?.id ?? null, connection: '', agent_device_id: agents[0]?.id ?? null, chars_per_line: 42, active: true })}>{tr("+ New")}</button>
      </div>
      <p className="muted">{tr("A printer can be on the network (IP address) or installed on a restaurant computer that runs the print agent. Installed printers are listed automatically from each computer.")}</p>
      <div className="table-wrap"><table className="data">
        <thead><tr><th>{tr("Name")}</th><th>{tr("Kind")}</th><th>{tr("Kitchen / bar")}</th><th>{tr("Printer")}</th><th>{tr("Active")}</th></tr></thead>
        <tbody>
          {rows === null && <tr><td colSpan={5} className="muted">{tr("Loading…")}</td></tr>}
          {rows?.length === 0 && <tr><td colSpan={5} className="muted">{tr("Nothing here yet.")}</td></tr>}
          {rows?.map((p) => (
            <tr key={p.id} className="click" onClick={() => edit(p)}>
              <td>{p.name}</td><td>{p.kind === 'kot' ? tr("Kitchen ticket (KOT)") : tr("Receipt")}</td>
              <td>{stations.find((s) => s.id === p.station_id)?.name ?? ''}</td><td>{describe(p)}</td>
              <td>{p.active ? <span className="pill ok">{tr("Yes")}</span> : <span className="pill">{tr("No")}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {f && (
        <Modal title={f.id ? tr("Edit") : tr("+ New")} onClose={() => setF(null)}>
          <div className="stack">
            <div className="grid2">
              <label className="field">{tr("Name")} *<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
              <label className="field">{tr("Kind")}
                <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, type: e.target.value === 'kot' && f.type === 'browser' ? 'network' : f.type })}>
                  <option value="kot">{tr("Kitchen ticket (KOT)")}</option><option value="receipt">{tr("Receipt")}</option>
                </select></label>
              {f.kind === 'kot' && <label className="field">{tr("Kitchen / bar")} *
                <select value={f.station_id ?? ''} onChange={(e) => setF({ ...f, station_id: Number(e.target.value) || null })}>
                  {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select></label>}
              <label className="field">{tr("Printer connection")}
                <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
                  <option value="network">{tr("Network printer (IP address)")}</option>
                  <option value="local">{tr("Printer installed on a computer")}</option>
                  {f.kind === 'receipt' && <option value="browser">{tr("Browser print dialog")}</option>}
                </select></label>
            </div>
            {f.type === 'network' && <div className="grid2">
              <label className="field">{tr("IP address")} *<input value={f.ip} placeholder="192.168.1.50" onChange={(e) => setF({ ...f, ip: e.target.value })} /></label>
              <label className="field">{tr("Port")}<input type="number" value={f.port} onChange={(e) => setF({ ...f, port: e.target.value })} /></label>
            </div>}
            {f.type === 'local' && (agents.length === 0
              ? <div className="card warn">{tr("No print agent yet. Register one under Settings → Devices (mode: In-store print agent) and start it on the computer the printer is installed on.")}</div>
              : <div className="grid2">
                <label className="field">{tr("Computer (print agent)")}
                  <select value={f.agent_device_id ?? ''} onChange={(e) => setF({ ...f, agent_device_id: Number(e.target.value) || null, local: '' })}>
                    {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select></label>
                <label className="field">{tr("Installed printer")} *
                  <select value={f.local} onChange={(e) => setF({ ...f, local: e.target.value, escpos: !/pdf|xps|onenote|fax|anydesk/i.test(e.target.value) })}>
                    <option value="">—</option>
                    {[...new Set<string>([...(agent?.installed_printers ?? []), ...(f.local ? [f.local] : [])])].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  {agent && !agent.installed_printers?.length && <span className="small">{tr("No printers reported yet — start the print agent on this computer, then refresh.")}</span>}
                  <button type="button" className="sm" style={{ marginTop: 4 }} onClick={load}>{tr("Refresh list")}</button>
                </label>
                <label className="field">{tr("Printer type")}
                  <select value={f.escpos === false ? 'text' : 'escpos'} onChange={(e) => setF({ ...f, escpos: e.target.value === 'escpos' })}>
                    <option value="escpos">{tr("Receipt / kitchen printer (ESC/POS)")}</option>
                    <option value="text">{tr("Normal printer (A4, PDF…)")}</option>
                  </select></label>
              </div>)}
            <div className="grid2">
              <label className="field">{tr("Characters per line")}<input type="number" value={f.chars_per_line} onChange={(e) => setF({ ...f, chars_per_line: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {tr("Active")}</label>
            </div>
            <button className="primary lg" disabled={invalid} onClick={save}>{tr("Save")}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
