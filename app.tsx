import { useState, useEffect, useRef } from "react";
import { definePluginApp, useRpc } from "@get-bb/plugin-sdk/app";
import type { contract } from "./server";
import "./app.css";

const labels: Record<string,string> = {
  running: "Работает", missing: "Не установлен", failed: "Ошибка", conflict: "Конфликт",
  queued: "В очереди", starting: "Запуск", disabled: "Отключён", legacy: "Старая версия",
  unknown: "Нет данных", incompatible: "Несовместим", error: "Ошибка", installing: "Установка",
};
function Settings() {
  const rpc = useRpc<typeof contract>();
  const load = () => rpc.call("status");
  type Snapshot = Awaited<ReturnType<typeof load>>;
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  async function run(action: () => Promise<Snapshot>) {
    const request = ++seq.current;
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (seq.current === request) setData(result);
    } catch (e) {
      if (seq.current === request) setError(String(e));
    } finally {
      if (seq.current === request) setBusy(false);
    }
  }
  useEffect(() => {
    void run(load);
    return () => { seq.current++; };
  }, []);
  useEffect(() => {
    if (busy || error || !data?.syncing) return;
    const timer = window.setTimeout(() => void run(load), 1800);
    return () => window.clearTimeout(timer);
  }, [busy, data, error]);
  return <section className="ry-suite">
    <p>Suite установит недостающие плагины, обновит комплект до последних стабильных версий и включит тему, сайдбар и чат Clay.</p>
    {data?.rows.map(r => {
      const target = r.id === "clay-sidebar" ? "sidebar" : r.id === "ryadom-clay" ? "theme" : null;
      return <div key={r.id} className="ry-component">
        <div><strong>{r.title}</strong> {r.version}
          <div>{r.busy ? r.detail : labels[r.status] ?? r.status}
            {r.update && " · Доступна " + r.update}</div>
          {!r.busy && r.detail && <small>{r.detail}</small>}
        </div>
        {r.ready && target && (data[target] ? <span>Выбрано</span> :
          <button disabled={busy || data.syncing} onClick={() => run(() => rpc.call("activate", target))}>
            {target === "theme" ? "Применить тему" : "Выбрать сайдбар"}
          </button>)}
      </div>;
    })}
    {data?.checked && !data.syncing && data.theme && data.sidebar && !error &&
      <p role="status">Комплект актуален и активен</p>}
    {error && <p role="alert">{error}</p>}
    <div className="ry-actions">
      <button className="ry-sync" disabled={busy || data?.syncing} onClick={() => run(() => rpc.call("sync"))}>
        {data?.syncing ? "Синхронизация…" : "Обновить и активировать всё"}
      </button>
      <button disabled={busy} onClick={() => run(load)}>Проверить статус</button>
    </div>
  </section>;
}
export default definePluginApp(app => {
  app.slots.settingsSection({id: "clay-suite", title: "Ryadom Clay Suite", component: Settings});
});
