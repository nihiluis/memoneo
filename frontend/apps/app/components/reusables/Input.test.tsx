import React from "react"
import { describe, expect, it } from "vitest"

import { getByType, testingLibrary } from "../../test/react-native-testing"

const { Input } = await import("./Input")
const { render } = testingLibrary

describe("Input", () => {
  it("renders a text input with the default placeholder color", async () => {
    const result = await render(<Input placeholder="Email" value="pablo@example.com" />)

    const input = getByType(result, "TextInput")
    expect(input.props.placeholder).toBe("Email")
    expect(input.props.placeholderTextColor).toBe("#71717a")
  })

  it("marks non-editable inputs visually disabled", async () => {
    const result = await render(<Input editable={false} />)

    expect(getByType(result, "TextInput").props.className).toContain(
      "opacity-50"
    )
  })
})
