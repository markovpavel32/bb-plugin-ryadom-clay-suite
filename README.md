# Ryadom Clay Suite

Install Ryadom Clay, Clay Sidebar and Clay Chat together, then choose the theme and thread list in one place.

![BB preview with demo threads](./screenshots/settings.jpg)

## Installation

Add the marketplace once, then install the plugin.

```sh
bb marketplace add git:github.com/markovpavel32/bb-plugins@main
bb plugin install ryadom-clay-suite@pavel-plugins
```

On first install, Suite queues three independent plugins from [Pavel’s BB Plugins](https://github.com/markovpavel32/bb-plugins). Add that marketplace before installing Suite. Each component runs with BB plugin privileges. Suite checks the resolved GitHub repository, tag and commit before it queues a download.

Open **Plugins → Installed → Ryadom Clay Suite → Settings** to check versions, retry missing components, apply the theme or select the sidebar. Existing installations are preserved. Disable conflicting older plugins before retrying.

The settings panel uses Russian labels. Components update separately. Removing Suite leaves them installed. Switch back to your previous theme and sidebar before disabling individual components.

Requires BB 0.52 or later. No additional paid service is required.

## Development

Use BB 0.52 and the matching plugin SDK. Run `npm ci`, `npm run typecheck` and `bb plugin build`. Screenshots use demonstration data.
