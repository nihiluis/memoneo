import {
  applyColors,
  applyGradleProperties,
  applyStyles,
  darkColors,
} from "./withAndroidTheme"

describe("withAndroidTheme", () => {
  it("adds palette colors and keeps existing ones", () => {
    const colors = applyColors(
      {
        resources: {
          color: [{ $: { name: "splashscreen_background" }, _: "#09090b" }],
        },
      },
      darkColors
    )

    const byName = Object.fromEntries(
      colors.resources.color!.map((c) => [c.$.name, c._])
    )
    expect(byName.splashscreen_background).toBe("#09090b")
    expect(byName.windowBackground).toBe("#09090b")
    expect(byName.editTextColor).toBe("#ECEDEE")
  })

  it("themes AppTheme and adds the ResetEditText style", () => {
    const styles = applyStyles({
      resources: {
        style: [
          {
            $: {
              name: "AppTheme",
              parent: "Theme.AppCompat.DayNight.NoActionBar",
            },
            item: [{ $: { name: "colorPrimary" }, _: "@color/colorPrimary" }],
          },
        ],
      },
    })

    const appTheme = styles.resources.style!.find(
      (s) => s.$.name === "AppTheme"
    )!
    const items = Object.fromEntries(appTheme.item.map((i) => [i.$.name, i._]))
    expect(items.colorPrimary).toBe("@color/colorPrimary")
    expect(items["android:editTextStyle"]).toBe("@style/ResetEditText")
    expect(items["android:windowBackground"]).toBe("@color/windowBackground")

    const reset = styles.resources.style!.find(
      (s) => s.$.name === "ResetEditText"
    )!
    expect(reset.$.parent).toBe("@android:style/Widget.EditText")
    expect(reset.item).toContainEqual({
      $: { name: "android:padding" },
      _: "0dp",
    })
  })

  it("restricts native builds to arm64", () => {
    const properties = applyGradleProperties([
      { type: "comment", value: "architectures" },
      {
        type: "property",
        key: "reactNativeArchitectures",
        value: "armeabi-v7a,arm64-v8a,x86,x86_64",
      },
    ])

    expect(properties).toContainEqual({
      type: "property",
      key: "reactNativeArchitectures",
      value: "arm64-v8a",
    })
    expect(properties).toHaveLength(2)
  })
})
