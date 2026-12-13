# Spellcheck dictionaries

`en-GB-10-1.bdic` and `en-US-10-1.bdic` are Chromium's Hunspell dictionaries for British and American English,
unchanged, taken from Electron v44.12.2's `hunspell_dictionaries.zip` release asset. They come from SCOWL
(wordlist.sourceforge.net) with words added by Chromium.

Chromium offers these files under a tri-licence: MPL 1.1, GPL 2.0 or LGPL 2.1. Paroh uses them under the
**Mozilla Public License 1.1** (`COPYING.MPL`), which covers these two files only, not the rest of Paroh.
Their source (`.dic`, `.aff` and the `convert_dict` tool that builds `.bdic` files) is at
https://chromium.googlesource.com/chromium/deps/hunspell_dictionaries.

Paroh copies them into its config folder (`~/.config/paroh/Dictionaries/`) on Linux at start-up, so Chromium
never downloads a dictionary from Google. Windows and macOS use the system's own spellchecker.

SHA-256:

```
eaed4a709abdbd2f14aa143f25fe9c4c1b44591c7cb1942f75f968fb2fcd3cf8  en-GB-10-1.bdic
a075b01d9b015c616511a9e87da77da3d9881621db32f584e4606ddabf1c1100  en-US-10-1.bdic
```
