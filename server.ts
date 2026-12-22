import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

const components = [
  { id: "ryadom-clay", title: "Ryadom Clay", conflicts: [] },
  { id: "clay-sidebar", title: "Clay Sidebar", conflicts: ["unread-threads-highlight", "space-scope"] },
  { id: "clay-chat", title: "Clay Chat", conflicts: ["prompt-form-compact", "space-scope"] },
];
const theme = "plugin:ryadom-clay:clay";
const key = "sidebar.threadListProvider";
const inbox = "clay-sidebar/inbox";
const row = z.object({
  id: z.string(), title: z.string(), status: z.string(), detail: z.string(),
  busy: z.boolean(), ready: z.boolean(), version: z.string(), update: z.string(),
});
const snapshot = z.object({ rows: z.array(row), theme: z.boolean(), sidebar: z.boolean() });
export const contract = defineRpcContract({
  status: { input: z.null(), output: snapshot },
  install_missing: { input: z.null(), output: snapshot },
  activate: { input: z.enum(["theme", "sidebar"]), output: snapshot },
});

type Job = { id?: string; error?: string };
export default function plugin(bb: BbPluginApi) {
  const { plugins, system } = bb.sdk;
  const jobKey = (id: string) => "install:" + id;
  async function inspect() {
    const { plugins: installed } = await plugins.list();
    const rows = await Promise.all(components.map(async ({id, title, conflicts}) => {
      const current = installed.find(item => item.id === id);
      const legacy = conflicts.filter(other => installed.some(item => item.id === other && item.enabled));
      const data = {id, title, busy: false, ready: false, version: current?.version ?? "",
        update: current?.updateState?.availableVersion ?? "", detail: ""};
      if (legacy.length) return {...data, status: "conflict", detail: "Включены " + legacy.join(", ")};
      if (current) {
        if (id === "clay-sidebar" && /^0\.[0-3]\./.test(data.version))
          return {...data, status: "legacy", detail: "Для встроенной подсветки и Spaces нужна версия от 0.4.0"};
        return {...data, status: current.status, ready: current.status === "running", busy: current.status === "starting"};
      }
      const saved = await bb.storage.kv.get<Job>(jobKey(id));
      if (saved?.id) {
        const job = await plugins.installJobs.get({jobId: saved.id}).catch(() => null);
        if (!job) return {...data, status: "unknown", detail: "Задание недоступно. Проверьте установки BB."};
        if (job.state === "failed") return {...data, status: "failed", detail: job.error};
        if (job.state !== "cancelled" && job.state !== "succeeded")
          return {...data, status: job.state, busy: true};
      }
      return {...data, status: saved?.error ? "failed" : "missing", detail: saved?.error ?? ""};
    }));
    return { rows, self: installed.find(p => p.id === bb.pluginId) };
  }

  async function status() {
    const [{rows}, active, ui] = await Promise.all([inspect(), bb.sdk.theme.get(), system.uiPreferences.list()]);
    return {rows, theme: active.themeId === theme, sidebar: ui.preferences[key]?.value === inbox};
  }

  async function installFromCatalog(id: string) {
    const selector = { marketplace: "pavel-plugins", entryId: id };
    const plan = await plugins.catalog.installPlan(selector);
    if (plan.kind !== "marketplace" || plan.marketplace !== selector.marketplace ||
        plan.pluginId !== id || plan.entryId !== id || !plan.compatible) {
      throw new Error(plan.incompatibleReason ?? "Неверная запись каталога для " + id);
    }
    const source = plan.resolvedSource;
    const url = "https://github.com/markovpavel32/bb-plugin-" + id + ".git";
    if (source.kind !== "git" || source.url !== url || source.subdir || source.tagPrefix ||
        source.unresolvedReason || !source.resolvedCommit?.match(/^[0-9a-f]{40}$/i) ||
        !source.resolvedTag?.match(/^v\d+\.\d+\.\d+$/)) {
      throw new Error("Не удалось подтвердить источник релиза " + url);
    }
    // BB rechecks this exact plan at installation time, including the resolved commit.
    return plugins.catalog.startInstall({ ...selector, confirmedSource: source });
  }

  // Local builds only consume siblings from the same collection. Never resolve
  // a similarly named marketplace package when a local component is missing.
  async function enqueue() {
    const {rows, self} = await inspect();
    if (!self) throw new Error("Suite ещё не зарегистрирован в BB");
    for (const item of rows) {
      if (!["failed", "missing", "unknown"].includes(item.status)) continue;
      const id = item.id;
      try {
        const local = self.source.startsWith("path:");
        const root = dirname(self.rootDir);
        if (local) {
          const manifest = JSON.parse(await readFile(join(root, id, "package.json"), "utf8"));
          if (manifest.name !== "bb-plugin-" + id) throw new Error("Неверный пакет " + id);
        }
        // Never await installation inside onInstall. BB owns the job queue.
        const job = local
          ? await plugins.startInstall({source: "path:" + join(root, id)})
          : await installFromCatalog(id);
        await bb.storage.kv.set(jobKey(id), {id: job.id});
      } catch (error) {
        await bb.storage.kv.set(jobKey(id), {error: String(error).slice(0, 400)});
      }
    }
  }
  let pending: Promise<void> | undefined;
  function install() {
    return pending ??= enqueue().finally(() => { pending = undefined; });
  }
  bb.onInstall(install);
  bb.rpc.register(contract, {
    status,
    async install_missing() {
      await install();
      return status();
    },
    async activate(target) {
      const {rows} = await inspect();
      const id = target === "theme" ? "ryadom-clay" : "clay-sidebar";
      if (!rows.find(r => r.id === id)?.ready) throw new Error("Компонент не готов");
      if (target === "theme") await bb.sdk.theme.set(theme);
      else {
        const entry = (await system.uiPreferences.list()).preferences[key];
        if (!entry) throw new Error("BB не поддерживает выбор списка тредов");
        await system.uiPreferences.set({key, value: inbox, expectedRevision: entry.revision});
      }
      return status();
    },
  });
}
