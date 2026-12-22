export type ExtensionTab = {
  id?: number
  title?: string
  url?: string
}

/**
 * Find the active tab, with the same current-window fallback used by the
 * popup. Keeping this in one place avoids subtle differences between browsers.
 */
export async function getActiveTab(): Promise<ExtensionTab | undefined> {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true,
  })
  if (tab) return tab

  const tabs = await browser.tabs.query({
    active: true,
    currentWindow: true,
  })
  return tabs.length === 1 ? tabs[0] : undefined
}

export async function sendMessageToActiveTab<Message, Response>(
  message: Message,
): Promise<Response | undefined> {
  const tab = await getActiveTab()
  if (tab?.id === undefined) return undefined
  return browser.tabs.sendMessage<Message, Response>(tab.id, message)
}
