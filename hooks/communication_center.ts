import { useEffect, type Dispatch } from "react"
import { Action } from "../util/reducer"
import {
  MessageFromBackgroundToPopup,
  MessageFromPopupToBackground,
} from "../util/switchboard"

const unstableConnection = "Amanuensis may have difficulty communicating with the active tab. It may help to reload the page."

// send initial request for selected text and start listening
export const useCommunicationCenter = (dispatch: Dispatch<Action>) => {
  useEffect(() => {
    let active = true

    const showConnectionError = () => {
      if (active) {
        dispatch({ action: "error", message: unstableConnection })
      }
    }

    const handleInitialResponse = (
      response: MessageFromBackgroundToPopup | null | undefined,
    ) => {
      if (!active) return
      if (response == null) {
        console.error("received null response from background to popup; location 1")
        showConnectionError()
        return
      }
      switch (response.action) {
        case "error":
        case "noSelection":
        case "phraseSelected":
          dispatch(response)
          break
        default:
          console.error(
            "unhandled response from background to popup",
            response,
          )
          dispatch({
            action: "error",
            message: `Unhandled message from background to popup; type: ${response.action}`,
          })
      }
    }

    browser.runtime
      .sendMessage<
        MessageFromPopupToBackground,
        MessageFromBackgroundToPopup
      >({ action: "open" })
      .then(handleInitialResponse)
      .catch((error) => {
        console.error("could not send initial message to background", error)
        showConnectionError()
      })

    // for messages from background not triggered by the initial send message
    const listener = (message: MessageFromBackgroundToPopup | null) => {
      if (!active) return
      if (message == null) {
        console.error("received null message from background to popup; location 2")
        showConnectionError()
        return
      }
      switch (message.action) {
        case "open":
          console.log("content script has loaded after navigation change")
          break
        case "error":
          dispatch(message)
          break
        case "reloaded":
          dispatch({
            action: "message",
            messageLevel: "info",
            message: "The active tab has reloaded.",
          })
          break
        default:
          console.error("unhandled response from background to popup", message)
          dispatch({
            action: "error",
            message: `Unhandled message from background to popup; type: ${message.action}`,
          })
      }
    }
    browser.runtime.onMessage.addListener(listener)

    return () => {
      active = false
      browser.runtime.onMessage.removeListener(listener)
    }
  }, [dispatch])
}
