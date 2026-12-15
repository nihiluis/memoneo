import React from "react"
import { describe, expect, it, vi } from "vitest"

import { getByType, testingLibrary } from "../../test/react-native-testing"

const { MText } = await import("./MText")
const { Button } = await import("./Button")
const { fireEvent, render } = testingLibrary

describe("Button", () => {
  it("renders children and calls onPress", async () => {
    const onPress = vi.fn()

    const result = await render(
      <Button onPress={onPress}>
        <MText>Save</MText>
      </Button>
    )

    await fireEvent.press(result.getByText("Save"))
    expect(onPress).toHaveBeenCalledOnce()
  })

  it("disables presses when marked disabled", async () => {
    const onPress = vi.fn()

    const result = await render(
      <Button isDisabled onPress={onPress}>
        <MText>Save</MText>
      </Button>
    )

    expect(getByType(result, "Pressable").props.disabled).toBe(true)
  })
})
