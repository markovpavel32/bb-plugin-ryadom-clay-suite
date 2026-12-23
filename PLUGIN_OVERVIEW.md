## What changes on install

Suite installs missing components, updates older versions, enables them and selects the Clay theme and thread list. Each plugin runs with full BB server privileges.

- **Ryadom Clay** sets the light and dark palettes.
- **Clay Sidebar** groups threads by project and marks unread replies.
- **Clay Chat** folds the composer as you scroll through history.

## Updates and removal

In Suite settings, select **Обновить и активировать всё** to update and activate the collection. Settings use Russian labels. Checks run on first install and on demand. Suite checks its own release last. Removing Suite leaves the components installed.

Suite reads stable GitHub tags from the four Clay repositories owned by markovpavel32. It uses Pavel’s BB Plugins for matching releases and Git directly otherwise. Updates can cross major versions. A local installation moves to a sibling folder, leaving edits in the old copy. Conflicts or pinned versions can require manual action.

Requires BB 0.52+, Git, npm and access to GitHub.
