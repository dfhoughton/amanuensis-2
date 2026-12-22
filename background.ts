import { citationToPhrase } from "./util/database"
import { getActiveTab } from "./util/extension"
import { detectLocale } from "./util/locale"
import { cleanUrl } from "./util/magic_url"
import {
  MessageFromBackgroundToContent,
  MessageFromBackgroundToPopup,
  MessageFromContentToBackground,
  MessageFromPopupToBackground,
} from "./util/switchboard"

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function sendToContent(
  msg: MessageFromBackgroundToContent,
): Promise<MessageFromBackgroundToPopup | undefined> {
  const tab = await getActiveTab()
  if (tab?.id === undefined) {
    return { action: "error", message: "No active tab." }
  }

  const message = (await browser.tabs.sendMessage(tab.id, msg)) as
    | MessageFromContentToBackground
    | null
    | undefined
  if (message == null) return undefined

  switch (message.action) {
    case "noSelection":
    case "phraseSelected":
    case "goingTo":
    case "error":
      return message
    case "selection": {
      try {
        const { selection } = message
        selection.title = selection.title || tab.title
        selection.url = cleanUrl(selection.url || tab.url || "")
        const text = `${selection.before}${selection.phrase}${selection.after}`
        const locale = await detectLocale(text)
        const phrase = await citationToPhrase(selection, locale)
        return { action: "phraseSelected", phrase }
      } catch (error) {
        console.error("trouble getting citations for phrase", error)
        return { action: "error", message: errorMessage(error) }
      }
    }
    default:
      return {
        action: "error",
        message: `We do not yet handle content action ${message.action}.`,
      }
  }
}

async function sendToPopup(
  msg: MessageFromBackgroundToPopup,
): Promise<unknown> {
  try {
    return await browser.runtime.sendMessage(msg)
  } catch (error) {
    // The popup is commonly closed when a content script checks in.
    console.log("no popup available for background message", error)
    return undefined
  }
}

async function handlePopupMessage(
  msg: MessageFromPopupToBackground,
): Promise<MessageFromBackgroundToPopup | undefined> {
  switch (msg.action) {
    case "open":
      return sendToContent({ action: "getSelection" })
    case "help":
    case "goto":
      return sendToContent(msg)
    default:
      console.error("could not handle popup action", msg)
      return {
        action: "error",
        message: `Could not handle popup action ${JSON.stringify(msg)}.`,
      }
  }
}

async function handleContentMessage(
  msg: MessageFromContentToBackground,
): Promise<unknown> {
  switch (msg.action) {
    case "open":
      // This should be a reload, but send back the active URL to confirm it
      // is what the popup expects.
      console.log("a tab just checked in!")
      return { action: "welcome" }
    case "noSelection":
    case "goingTo":
    case "error":
      return sendToPopup(msg)
    default:
      return undefined
  }
}

type IncomingMessage =
  | MessageFromPopupToBackground
  | MessageFromContentToBackground

browser.runtime.onMessage.addListener(
  (message: IncomingMessage, sender) => {
    const response = sender.tab
      ? handleContentMessage(message as MessageFromContentToBackground)
      : handlePopupMessage(message as MessageFromPopupToBackground)

    return response.catch((error: unknown) => {
      console.error("could not handle extension message", error)
      return { action: "error", message: errorMessage(error) }
    })
  },
)
