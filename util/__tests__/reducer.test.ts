if (typeof self === "undefined") {
  Object.assign(globalThis, { self: globalThis })
}

import { errorHandler } from "../reducer"

describe("errorHandler", () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it.each([
    [new Error("Error failure"), "Error failure"],
    [{ message: "Plain object failure", stack: "stack" }, "Plain object failure"],
    ["String failure", "String failure"],
    [undefined, "unknown error"],
  ])("dispatches a readable message for %p", (error, expected) => {
    jest.spyOn(console, "error").mockImplementation(() => {})
    const dispatch = jest.fn()

    errorHandler(dispatch, "test")(error)

    expect(dispatch).toHaveBeenCalledWith({
      action: "message",
      message: expected,
      messageLevel: "error",
    })
  })
})
