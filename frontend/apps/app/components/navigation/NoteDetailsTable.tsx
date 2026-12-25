import type { Note } from "@memoneo/shared"
import { View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { cn } from "@/lib/reusables/utils"

type NoteDetailsTableProps = {
  note: Note
  lastSync?: string
}

export function NoteDetailsTable({ note, lastSync }: NoteDetailsTableProps) {
  const { t, intlLocale } = useI18n()
  const unknown = t("noteDetails.unknown")
  const rows = [
    [t("noteDetails.created"), formatDateTime(note.created_at, intlLocale, unknown)],
    [t("noteDetails.modified"), formatDateTime(note.updated_at, intlLocale, unknown)],
    [
      t("noteDetails.lastSync"),
      lastSync ? formatDateTime(lastSync, intlLocale, unknown) : t("noteDetails.notSynced"),
    ],
  ]

  return (
    <View
      role="table"
      accessibilityLabel={t("noteDetails.tableLabel")}
      className="my-2 overflow-hidden rounded-md border border-zinc-700"
    >
      {rows.map(([label, value], index) => (
        <View
          key={label}
          role="row"
          className={cn(
            "flex-row items-stretch",
            index > 0 && "border-t border-zinc-700"
          )}
        >
          <View role="rowheader" className="w-24 justify-center bg-zinc-800/50 px-3 py-2.5">
            <MText className="text-xs font-medium text-zinc-400">{label}</MText>
          </View>
          <View role="cell" className="min-w-0 flex-1 justify-center border-l border-zinc-700 px-3 py-2.5">
            <MText className="text-xs text-zinc-100">{value}</MText>
          </View>
        </View>
      ))}
    </View>
  )
}

function formatDateTime(
  value: string | null | undefined,
  intlLocale: string | undefined,
  unknownLabel: string
) {
  if (!value) return unknownLabel
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return unknownLabel

  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}
