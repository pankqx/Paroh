import { clipboard, Menu, type MenuItemConstructorOptions, type WebContents } from 'electron';

/**
 * The right-click menu a desktop app is expected to have: spelling suggestions, then cut, copy and paste in
 * text, copy for a selection, and copy for a link. Without it a right-click does nothing, which feels like a web page.
 */
export function attachContextMenu(contents: WebContents): void {
  contents.on('context-menu', (_e, params) => {
    const items: MenuItemConstructorOptions[] = [];
    if (params.misspelledWord) {
      for (const word of params.dictionarySuggestions.slice(0, 5)) items.push({ label: word, click: () => contents.replaceMisspelling(word) });
      if (!params.dictionarySuggestions.length) items.push({ label: 'No suggestions', enabled: false });
      items.push({ label: 'Add to dictionary', click: () => contents.session.addWordToSpellCheckerDictionary(params.misspelledWord) }, { type: 'separator' });
    }
    if (params.isEditable) {
      const f = params.editFlags;
      items.push(
        { label: 'Undo', role: 'undo', enabled: f.canUndo },
        { label: 'Redo', role: 'redo', enabled: f.canRedo },
        { type: 'separator' },
        { label: 'Cut', role: 'cut', enabled: f.canCut },
        { label: 'Copy', role: 'copy', enabled: f.canCopy },
        { label: 'Paste', role: 'paste', enabled: f.canPaste },
        { label: 'Paste as plain text', role: 'pasteAndMatchStyle', enabled: f.canPaste },
        { type: 'separator' },
        { label: 'Select all', role: 'selectAll', enabled: f.canSelectAll },
      );
    } else if (params.selectionText.trim()) {
      items.push({ label: 'Copy', role: 'copy' });
    }
    if (params.linkURL && /^https?:\/\//.test(params.linkURL)) {
      if (items.length) items.push({ type: 'separator' });
      items.push({ label: 'Copy link address', click: () => clipboard.writeText(params.linkURL) });
    }
    while (items.at(-1)?.type === 'separator') items.pop();
    if (items.length) Menu.buildFromTemplate(items).popup();
  });
}
