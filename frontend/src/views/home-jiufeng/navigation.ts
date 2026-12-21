import type { NavigationGuard } from 'vue-router'

// Older Jiufeng bookmarks opened groups inside the admin dashboard.
export const redirectLegacyGroups: NavigationGuard = (to) => {
  if (to.query.view !== 'groups') return
  const query = { ...to.query }
  delete query.view
  return { name: 'AdminGroups', query, hash: to.hash, replace: true }
}
