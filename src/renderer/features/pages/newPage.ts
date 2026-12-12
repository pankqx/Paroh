import type { Navigate } from '../../app/App';

/** "New page" from the command palette or Home: makes a blank page, then opens it in Pages. */
export async function openNewPage(onNavigate: Navigate): Promise<void> {
  const r = await window.paroh.pages.create();
  onNavigate(r.ok ? { name: 'pages', id: r.value.id } : { name: 'pages' });
}
