# Amanuensis

This is a reboot of an earlier project, a chrome extension I wrote also called Amanuensis. Manifest v2 died, so that
extension died. I'm rewriting it now in more idiomatic React and using more modern technologies, like indexeddb.

An amanuensis is a literary or artistic assistant. Your amanuensis copies down your art. The amanuensis extension
copies down your thoughts as you browse the web. In particular, it notes phrases you found interesting.

The intended purpose of Amanuensis is to facilitate language acquisition by keeping track of words you needed to
look up. The idea is that retaining words in a useful form requires not only remembering their meaning but the sort
of context they tend to appear in and other words they are used alongside. Amanuensis captures phrases in their
context.

More detailed documentation can be found at https://dfhoughton.github.io/amanuensis-2/.

## Installation

Development builds are written to `dist/chrome`, `dist/firefox`, and `dist/safari`. Chrome requires version 148 or
later; Firefox requires version 140 or later on desktop. Safari uses the macOS Xcode project in `safari/`.
See [the cross-browser development and deployment guide](docs/deployment.md) for loading, testing, packaging, and
store-submission instructions.

## For Developers

```sh
npm install --legacy-peer-deps
npm run build:all
npm test
```

Use `npm run build:chrome`, `npm run build:firefox`, or `npm run build:safari` for one target. The `release:*`
commands create minified packages in `artifacts/`; they do not upload anything to a store. Safari's generated web
resources are refreshed with `npm run safari:sync` after `npm run build:safari`.

## Dedication

This, like everything I write, is dedicated to my son Jude, a.k.a. [TurkeyMcMac](https://github.com/turkeymcmac).
He died on February 1st, 2023. He was brilliant, quirky, funny, kind, and generally amazing. He was a better person
than I will ever be. I want people to know that he existed, so I dedicate stuff to him. I love you, Jude.
