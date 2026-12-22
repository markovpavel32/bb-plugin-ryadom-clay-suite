import { execFile } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

const exec = promisify(execFile);
const components = [
  { id: "ryadom-clay", title: "Ryadom Clay", conflicts: [] },
  { id: "clay-sidebar", title: "Clay Sidebar", conflicts: ["unread-threads-highlight", "space-scope"] },
  { id: "clay-chat", title: "Clay Chat", conflicts: ["prompt-form-compact", "space-scope"] },
  { id: "ryadom-clay-suite", title: "Ryadom Clay Suite", conflicts: [] },
];
const theme = "plugin:ryadom-clay:clay";
const key = "sidebar.threadListProvider";
const inbox = "clay-sidebar/inbox";
const row = z.object({
  id: z.string(), title: z.string(), status: z.string(), detail: z.string(),
  busy: z.boolean(), ready: z.boolean(), version: z.string(), update: z.string(),
});
const snapshot = z.object({ rows: z.array(row), theme: z.boolean(), sidebar: z.boolean(), syncing: z.boolean(), checked: z.boolean() });
export const contract = defineRpcContract({
  status: { input: z.null(), output: snapshot },
  sync: { input: z.null(), output: snapshot },
  install_missing: { input: z.null(), output: snapshot },
  activate: { input: z.enum(["theme", "sidebar"]), output: snapshot },
});

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
function compare(a: string, b: string) {
  const other = b.split(".").map(Number);
  return a.split(".").map((n,i) => Number(n) - other[i]).find(Boolean) ?? 0;
}
const gitOptions = {timeout: 30000, env: {...process.env, GIT_TERMINAL_PROMPT: "0"}};
async function latest(id: string) {
  const url = "https://github.com/markovpavel32/bb-plugin-" + id + ".git";
  const {stdout} = await exec("git", ["ls-remote", "--tags", url, "refs/tags/v*"], gitOptions);
  const tags = new Map(stdout.trim().split("\n").map(line => {
    const [sha, ref] = line.split("\t");
    return [ref, sha];
  }));
  const version = [...tags.keys()].map(ref => ref?.replace(/^refs\/tags\/v/, ""))
    .filter(v => stable.test(v)).sort(compare).at(-1);
  const ref = "refs/tags/v" + version;
  const commit = tags.get(ref+"^{}") ?? tags.get(ref);
  if (!version || !commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Стабильный релиз не найден");
  return {version, url, commit};
}
type Release = Awaited<ReturnType<typeof latest>>;

// BB can move a direct path installation without removing its storage.
// Never write over the original checkout or run npm lifecycle scripts.
async function stage(id: string, root: string, release: Release) {
  const manifest = async (dir: string) => JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
  const name = "bb-plugin-" + id;
  if ((await manifest(root)).name !== name) throw new Error("Неизвестный локальный пакет");
  const dir = await mkdtemp(join(dirname(root), id + "-" + release.version + "-"));
  await exec("git", ["clone", "--quiet", "--depth", "1", "--branch", "v"+release.version, release.url, dir], gitOptions);
  const head = await exec("git", ["-C", dir, "rev-parse", "HEAD"], gitOptions);
  const pkg = await manifest(dir);
  if (head.stdout.trim() !== release.commit || pkg.name !== name || pkg.version !== release.version)
    throw new Error("Релиз не совпадает с проверенным тегом");
  if (Object.keys(pkg.dependencies ?? {}).length)
    await exec("npm", ["ci","--ignore-scripts","--omit=dev","--no-audit","--no-fund"], {cwd: dir, timeout: 180000});
  return "path:" + dir;
}

export default function plugin(bb: BbPluginApi) {
  const { plugins, system } = bb.sdk;
  const progress = new Map<string, {step?: string; error?: string; latest?: string}>();
  let pending: Promise<void> | undefined;
  const installed = async () => (await plugins.list()).plugins;
  async function status() {
    const [all, active, ui] = await Promise.all([installed(), bb.sdk.theme.get(), system.uiPreferences.list()]);
    const rows = components.map(({id, title, conflicts}) => {
      const current = all.find(item => item.id === id);
      const legacy = conflicts.filter(other => all.some(item => item.id === other && item.enabled));
      const {step, error, latest} = progress.get(id) ?? {};
      const version = current?.version ?? "";
      const update = latest ? (!version || compare(latest,version)>0 ? latest : "") : current?.updateState?.availableVersion ?? "";
      const detail = legacy.length ? "Включены " + legacy.join(", ") : error || step || "";
      const state = legacy.length ? "conflict" : error ? "failed" : current?.status ?? "missing";
      return {id, title, version, detail, update, status: state, busy: !!step,
        ready: state === "running" && !step && !(id === "clay-sidebar" && compare(version,"0.4.0")<0)};
    });
    return {rows, checked: rows.every(r => r.ready && !r.update && !!progress.get(r.id)?.latest), syncing: !!pending, theme: active.themeId === theme, sidebar: ui.preferences[key]?.value === inbox};
  }
  async function select(id: string) {
    if (id === "ryadom-clay" && (await bb.sdk.theme.get()).themeId !== theme) await bb.sdk.theme.set(theme);
    if (id === "clay-sidebar") {
      const entry = (await system.uiPreferences.list()).preferences[key];
      if (!entry) throw new Error("BB не поддерживает выбор списка тредов");
      if (entry.value !== inbox) await system.uiPreferences.set({key, value: inbox, expectedRevision: entry.revision});
    }
  }

  async function waitForInstall(jobId: string) {
    for (;;) {
      const job = await plugins.installJobs.get({jobId});
      if (job.state === "succeeded") return;
      if (job.state === "failed") throw new Error(job.error);
      if (job.state === "cancelled") throw new Error("Установка отменена");
      await new Promise(resolve => setTimeout(resolve, 750));
    }
  }

  async function update(pluginId: string, release: Release) {
    // For Git sources BB checks the commit, not the human-readable tag.
    const {id: jobId} = await plugins.experimental_startUpdate({
      pluginId, range: "^"+release.version, expectedVersion: release.commit,
    });
    for (;;) {
      const job = await plugins.experimental_updateJobs.get({jobId});
      if (job.state === "failed") throw new Error(job.error);
      if (job.state === "completed") {
        if (!job.result.applied) throw new Error(job.result.detail ?? "Обновление не применено");
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 750));
    }
  }

  async function install(id: string, release: Release) {
    const selector = {marketplace: "pavel-plugins", entryId: id};
    const plan = await plugins.catalog.installPlan(selector).catch(() => null);
    if (plan?.kind === "marketplace") {
      const source = plan.resolvedSource;
      if (plan.marketplace !== selector.marketplace || plan.pluginId !== id ||
          plan.entryId !== id || source.kind !== "git" || source.url !== release.url || source.subdir || source.tagPrefix)
        throw new Error("Неверная запись каталога для " + id);
      if (source.resolvedTag === "v"+release.version) {
        if (!plan.compatible || source.resolvedCommit !== release.commit)
          throw new Error(plan.incompatibleReason ?? "Изменился коммит релиза");
        return waitForInstall((await plugins.catalog.startInstall({...selector, confirmedSource: source})).id);
      }
    }
    // A standalone Suite or a catalog still pointing to an older release line.
    const source = "git:"+release.url+"@semver:"+release.version;
    await waitForInstall((await plugins.startInstall({source})).id);
  }

  async function synchronize(missingOnly: boolean) {
    progress.clear();
    for (const {id, status: state, version} of (await status()).rows) {
      if (state === "conflict" || (missingOnly && version)) continue;
      if (id === bb.pluginId && [...progress.values()].some(p => p.error)) continue;
      const info = {step: "Проверка релизов", latest: "", error: ""};
      progress.set(id, info);
      try {
        const current = (await installed()).find(p => p.id === id);
        const release = await latest(id);
        info.latest = release.version;
        if (!current) {
          info.step = "Установка";
          await install(id, release);
        } else if (!current.version || !stable.test(current.version)) {
          throw new Error("Неизвестная версия, требуется ручная проверка");
        } else if (compare(release.version, current.version) > 0) {
          info.step = "Обновление";
          // Suite comes last. Its own reload terminates this worker.
          if (current.source.startsWith("path:")) {
            const source = await stage(id, current.rootDir, release);
            await waitForInstall((await plugins.startInstall({source})).id);
          } else if (current.source.startsWith("git:"+release.url+"@semver:")) {
            await update(id, release);
          } else throw new Error("Проверьте источник установки или закреплённый тег");
        }
        let item = (await installed()).find(p => p.id === id);
        if (!item?.version || compare(item.version,release.version)<0) throw new Error("Не удалось подтвердить версию");
        if (!item.enabled) {
          info.step = "Включение";
          await plugins.enable({pluginId: id});
          item = (await installed()).find(p => p.id === id);
        }
        if (item?.status !== "running") throw new Error("Компонент не запущен, проверьте журнал BB");
        if (!missingOnly) await select(id);
      } catch (error) {
        info.error = (error instanceof Error ? error.message : String(error)).slice(0, 360);
      } finally {
        info.step = "";
      }
    }
  }
  function start(missingOnly = false) {
    pending ??= synchronize(missingOnly).catch(error => {
      progress.set(bb.pluginId, {error: String(error).slice(0,360)});
    }).finally(() => { pending = undefined; });
  }
  bb.onInstall(async () => { start(); });
  bb.rpc.register(contract, {
    status,
    async sync() { start(); return status(); },
    async install_missing() { start(true); return status(); },
    async activate(target) {
      const id = target === "theme" ? "ryadom-clay" : "clay-sidebar";
      if (!(await status()).rows.find(r => r.id === id)?.ready) throw new Error("Компонент не готов");
      await select(id);
      return status();
    },
  });
}
