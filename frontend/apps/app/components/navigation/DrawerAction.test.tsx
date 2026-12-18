import React from "react"
import { describe, expect, it, vi } from "vitest"

import { getByType, testingLibrary } from "../../test/react-native-testing"

const { DrawerAction } = await import("./DrawerAction")
const { fireEvent, render } = testingLibrary

describe("DrawerAction", () => {
  it("renders a button and calls onPress", async () => {
    const onPress = vi.fn()
    const result = await render(
      <DrawerAction icon={<React.Fragment />} label="Sync" onPress={onPress} />
    )

    await fireEvent.press(result.getByText("Sync"))
    expect(onPress).toHaveBeenCalledOnce()
  })

  it("is disabled when no onPress is supplied", async () => {
    const result = await render(<DrawerAction icon={<React.Fragment />} label="Sync" />)

    expect(getByType(result, "Pressable").props.disabled).toBe(true)
  })
})
