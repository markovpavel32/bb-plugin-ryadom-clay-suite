On first install, Suite installs missing Clay plugins, updates older versions, enables the components and selects the Clay theme and thread list. This changes your BB appearance. Each plugin runs with full BB server privileges.

Open **Plugins → Installed → Ryadom Clay Suite → Settings** and click **Обновить и активировать всё** to repeat the process. Suite checks its own release last. Checks run on first installation and on demand. Removing Suite leaves the components installed.

Suite reads stable vX.Y.Z tags from the four markovpavel32/bb-plugin-* repositories on GitHub. Updates may cross major version boundaries. It uses Pavel’s BB Plugins when the catalog matches the release and direct Git installation otherwise. Incompatible, conflicting or pinned installations may require manual intervention. Local path updates switch BB to a new sibling directory and keep the original files. Local edits stay in the previous directory.

Requires BB 0.52 or later, Git, npm and access to GitHub. The settings panel uses Russian labels.
