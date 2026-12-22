import type { Citation } from "./types/common"
import { magicUrl } from "./util/magic_url"
import { squish } from "./util/string"
import {
  MessageFromBackgroundToContent,
  MessageFromContentToBackground,
} from "./util/switchboard"

/*
Send non-trivial selections to the background process to prepare for annotation.

Selections are serialized as the selection and its context -- text before and after
*/

const amanuensisUrl = "https://dfhoughton.github.io/amanuensis-2/"

function parents(node: Node) {
  const ar = [node]
  let n = node.parentNode as Node
  while (n) {
    ar.unshift(n)
    n = n.parentNode as Node
  }
  return ar
}

function commonParent(anchor: Node, focus: Node) {
  if (anchor === focus) {
    return anchor // null signifies anchor and focus are the same node
  }
  const aParents = parents(anchor),
    fParents = parents(focus)
  let i = 2 // skip the document and html nodes
  while (true) {
    if (aParents[i] !== fParents[i]) {
      return aParents[i - 1]
    }
    i += 1
  }
}

type NodeDescription = {
  offset: number
  node: Node
  path?: string
  parentOffset?: number
  parent?: Node | null
}

function describeSelectionNode(n: Node, offset: number): NodeDescription {
  if (n.nodeType === Node.TEXT_NODE) {
    const ar = n.parentNode?.childNodes ?? []
    for (let i = 0; i < ar.length; i++) {
      if (ar[i] === n) {
        return { offset, node: n, parentOffset: i, parent: n.parentNode }
      }
    }
  }
  return { offset, node: n }
}

// extract the useful information out of a selection
function wrapSelection(): Citation | undefined {
  const selection = document.getSelection()
  if (!selection || selection.isCollapsed) {
    return
  }
  let phrase = selection.toString()
  if (!/\S/.test(phrase)) {
    return
  }
  phrase = squish(phrase)!
  const anchor = describeSelectionNode(
    selection.anchorNode!,
    selection.anchorOffset
  )
  const focus = describeSelectionNode(selection.focusNode!, selection.focusOffset)
  const ap = anchor.parent || anchor.node,
    fp = focus.parent || focus.node
  const parent = commonParent(ap, fp)
  const context = squish(parent.textContent ?? "") ?? ""
  const i = context.indexOf(phrase)
  const before = context.substring(0, i),
    after = context.substring(i + phrase.length)
  return {
    phrase: phrase,
    before,
    after,
    when: new Date(),
  }
}

/** Look for anything the page intends to be understood as a title */
function getTitle(): string {
  // title element
  const titleElement = document.head.getElementsByTagName("title")[0]
  if (titleElement) return titleElement.innerText
  // open graph title
  const ogMetaTitle = Array.from(document.head.getElementsByTagName("meta"))
    .find(
      (e) =>
        e.getAttribute("data-rh") === "true" &&
        e.getAttribute("property") === "og:title"
    )
    ?.getAttribute("content")
  if (ogMetaTitle) return ogMetaTitle
  // Xitter title
  const twitterTitle = Array.from(document.head.getElementsByTagName("meta"))
    .find(
      (e) =>
        e.getAttribute("data-rh") === "true" &&
        e.getAttribute("name") === "twitter:title"
    )
    ?.getAttribute("content")
  if (twitterTitle) return twitterTitle
  // first h1
  const firstH1 = document.body.getElementsByTagName("h1")[0]
  if (firstH1) return firstH1.innerText
  // give up
  return ""
}

browser.runtime.onMessage.addListener(
  async (
    request: MessageFromBackgroundToContent,
  ): Promise<MessageFromContentToBackground> => {
    switch (request.action) {
      case "goto": {
        const { citation } = request
        const magic = magicUrl(citation)
        if (magic) {
          window.location.assign(magic)
          return { action: "goingTo", url: magic }
        }
        return { action: "error", message: "received no URL" }
      }
      case "help": { // load documentation into current tab
        const { anchor } = request
        const url = `${amanuensisUrl}${anchor ? `#${anchor}` : ""}`
        window.location.assign(url)
        return { action: "goingTo", url }
      }
      case "getSelection": {
        const selection = wrapSelection()
        if (selection) {
          selection.title = getTitle()
          selection.url = document.URL
          return { action: "selection", selection }
        }
        return { action: "noSelection", url: window.location.href }
      }
      default:
        return {
          action: "error",
          message: `unexpected request: ${JSON.stringify(request)}`,
        }
    }
  },
)

// tell background we're ready
browser.runtime
  .sendMessage({ action: "open" })
  .then((response) =>
    console.log("Amanuensis received this confirmation", response),
  )
  .catch((error) =>
    console.error("Amanuensis could not check in with the background", error),
  )

// leave a calling card in the console
console.log('Amanuensis is ready on this page', amanuensisUrl)
