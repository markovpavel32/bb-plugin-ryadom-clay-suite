# Ryadom Clay Suite

Install, update and activate Ryadom Clay, Clay Sidebar and Clay Chat together.

![BB preview with demo threads](./screenshots/settings.jpg)

## Installation

Add the marketplace once, then install the plugin.

```sh
bb marketplace add git:github.com/markovpavel32/bb-plugins@main
bb plugin install ryadom-clay-suite@pavel-plugins
```

On first install, Suite installs missing Clay plugins, updates older versions, enables the components and selects the Clay theme and thread list. This changes your BB appearance. Each plugin runs with full BB server privileges.

Open **Plugins → Installed → Ryadom Clay Suite → Settings** and click **Обновить и активировать всё** to repeat the process. Suite checks its own release last. Checks run on first installation and on demand. Removing Suite leaves the components installed.

Suite reads stable vX.Y.Z tags from the four markovpavel32/bb-plugin-* repositories on GitHub. Updates may cross major version boundaries. It uses Pavel’s BB Plugins when the catalog matches the release and direct Git installation otherwise. Incompatible, conflicting or pinned installations may require manual intervention. Local path updates switch BB to a new sibling directory and keep the original files. Local edits stay in the previous directory.

Requires BB 0.52 or later, Git, npm and access to GitHub. The settings panel uses Russian labels.

## Development

Use BB 0.52 and the matching plugin SDK. Run `npm ci`, `npm run typecheck` and `bb plugin build`. Screenshots use demonstration data.
